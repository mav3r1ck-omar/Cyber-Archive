// =============================================================================
// Resources API — POST /api/resources, GET /api/resources
// Security: Magic-byte MIME validation, path traversal prevention,
//           Trust Score-based auto-approval vs review queue
// Storage: Supabase Storage (bucket: 'papers')
// =============================================================================

import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';
import { validateFile, getExtension } from '@/lib/fileValidation';
import { sanitizeInput } from '@/lib/sanitize';
import { getClientIp } from '@/lib/auth';
import { logAction } from '@/lib/auditLog';
import { resourcesListQuerySchema, uploadResourceSchema } from '@/lib/validators';
import { parseSearchParams } from '@/lib/apiValidation';
import { supabaseAdmin } from '@/lib/supabase';

const STORAGE_BUCKET = 'papers';

/**
 * Extract a string value from a FormData entry, defaulting to empty string for File entries.
 *
 * @param {FormDataEntryValue | null} value — The raw FormData entry.
 * @returns {string} The string value, or `''` if the entry is null or a File.
 */
function getFormString(value: FormDataEntryValue | null): string {
  return typeof value === 'string' ? value : '';
}

/**
 * POST /api/resources — Upload a new academic resource (PDF, DOCX, PPTX).
 *
 * Pipeline: RBAC → file extraction → multi-step file validation (size, MIME,
 * magic bytes, extension, ZIP structure) → UUID path rename → metadata validation
 * → trust-score auto-approval → Supabase Storage upload → DB record → audit log.
 *
 * @param {Request} request — Multipart form-data with `file`, `semester`, `courseCode`,
 *   `assessmentType`, and optional `year` and `instructorName`.
 * @returns {Promise<NextResponse>}
 *   - 201: Resource uploaded with DB record.
 *   - 400: File validation or metadata validation failure.
 *   - 401/403: Auth or RBAC failure.
 *   - 429: Rate limit exceeded.
 *   - 500: Storage or internal error (with Supabase rollback on DB failure).
 *
 * @security
 *   - RBAC: MEMBER and ELDER only.
 *   - 5-step file validation: size (20 MB), MIME whitelist, magic bytes, extension, ZIP structure.
 *   - Path traversal prevention: files renamed to `uploads/<UUID>.<ext>`.
 *   - Trust-score pipeline: score ≥ 5 → auto-APPROVED, otherwise PENDING review.
 *   - Supabase upload rolled back if DB insert fails (atomic consistency).
 *   - All uploads audit-logged.
 */
export async function POST(request: Request) {
  // Only MEMBER and ELDER can upload
  const auth = await requireRole(request, ['MEMBER', 'ELDER']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  const ip = getClientIp(request);

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    
    // 1. File Validation (NFR7, NFR8)
    const validationError = validateFile(buffer, file.type, file.name);
    if (validationError) {
      // If malware or bad file, log and penalize
      await logAction({
        userId: user.id,
        ipAddress: ip,
        action: 'FILE_QUARANTINED',
        details: `Upload failed validation: ${validationError}. File: ${file.name}`,
      });
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    // 2. Prevent Path Traversal (NFR9) — UUID rename
    const ext = getExtension(file.type);
    const safeStoragePath = `uploads/${uuidv4()}.${ext}`;

    // Extract and validate metadata
    const parsedMetadata = uploadResourceSchema.safeParse({
      semester: getFormString(formData.get('semester')),
      courseCode: getFormString(formData.get('courseCode')),
      assessmentType: getFormString(formData.get('assessmentType')),
      year: getFormString(formData.get('year')),
      instructorName: getFormString(formData.get('instructorName')),
    });

    if (!parsedMetadata.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsedMetadata.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const {
      semester,
      courseCode,
      assessmentType,
      year,
      instructorName,
    } = parsedMetadata.data;

    const cleanSemester = sanitizeInput(semester);
    const cleanCourseCode = sanitizeInput(courseCode).toUpperCase();
    const cleanAssessmentType = sanitizeInput(assessmentType);
    const cleanInstructorName = instructorName ? sanitizeInput(instructorName) : null;

    // 3. Trust Score Pipeline
    const isTrusted = user.trustScore >= 5;
    const initialStatus = isTrusted ? 'APPROVED' : 'PENDING';

    // 4. Upload to Supabase Storage first
    const { error: uploadError } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .upload(safeStoragePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error('Supabase upload error:', uploadError);
      return NextResponse.json(
        { error: 'File storage upload failed' },
        { status: 500 }
      );
    }

    // 5. Save to Database
    try {
      const resource = await prisma.resource.create({
        data: {
          fileName: sanitizeInput(file.name),
          storagePath: safeStoragePath,
          semester: cleanSemester,
          courseCode: cleanCourseCode,
          assessmentType: cleanAssessmentType,
          year: year ?? null,
          instructorName: cleanInstructorName,
          fileSize: file.size,
          mimeType: file.type,
          status: initialStatus,
          uploaderId: user.id,
        },
      });

      await logAction({
        userId: user.id,
        ipAddress: ip,
        action: 'FILE_UPLOAD',
        resourceId: resource.id,
        details: `Uploaded ${file.name} to ${STORAGE_BUCKET}/${safeStoragePath} (Status: ${initialStatus})`,
      });

      return NextResponse.json(resource, { status: 201 });
    } catch (dbError) {
      // Rollback Supabase upload if DB fails
      await supabaseAdmin.storage.from(STORAGE_BUCKET).remove([safeStoragePath]);
      throw dbError;
    }

  } catch (error) {
    console.error('File upload error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * GET /api/resources — List academic resources with role-based status filtering.
 *
 * MODERATORs can filter by any status. Non-moderators only see APPROVED resources
 * unless no filter is specified (in which case APPROVED is the default).
 *
 * @param {Request} request — HTTP request with optional `status` and `limit` query params.
 * @returns {Promise<NextResponse>} 200 with resource array, 401/403/500 on error.
 *
 * @security RBAC (MEMBER, ELDER, MODERATOR), status filter restricted by role,
 *   Prisma parameterised queries.
 */
export async function GET(request: Request) {
  const auth = await requireRole(request, ['MEMBER', 'ELDER', 'MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;

  const query = parseSearchParams(resourcesListQuerySchema, request.url);
  if (query.response) return query.response;
  const { status: statusFilter, limit } = query.data;

  try {
    const whereClause: Prisma.ResourceWhereInput = {};

    if (statusFilter) {
      if (user.role !== 'MODERATOR' && statusFilter !== 'APPROVED') {
        return NextResponse.json({ error: 'Insufficient permissions to filter resources by status' }, { status: 403 });
      }
      whereClause.status = statusFilter;
    } else {
      if (user.role !== 'MODERATOR') {
        whereClause.status = 'APPROVED';
      }
    }

    const resources = await prisma.resource.findMany({
      where: whereClause,
      include: {
        uploader: {
          select: { id: true, fullName: true, trustScore: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return NextResponse.json(resources);
  } catch (error) {
    console.error('Error fetching resources:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
