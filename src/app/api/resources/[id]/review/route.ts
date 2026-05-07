// =============================================================================
// Resource Review API — PATCH /api/resources/[id]/review
// Security: MODERATOR only. Updates Trust Score on approval/quarantine.
// =============================================================================

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';
import { reviewResourceSchema } from '@/lib/validators';
import { logAction } from '@/lib/auditLog';
import { getClientIp } from '@/lib/auth';
import { sanitizeInput } from '@/lib/sanitize';
import { parseJsonBody } from '@/lib/apiValidation';

/**
 * PATCH /api/resources/[id]/review — Review an uploaded resource (MODERATOR only).
 *
 * Sets the resource status to APPROVED, REJECTED, or QUARANTINED and atomically
 * adjusts the uploader's trust score within a Prisma transaction:
 *   - APPROVED: trust score +1 (rewards valid contributions).
 *   - REJECTED: trust score -1 (minimum 0).
 *   - QUARANTINED: trust score reset to 0 (malicious/dangerous file).
 *
 * @param {Request} request — JSON body: `status` (APPROVED|REJECTED|QUARANTINED), optional `reviewNote`.
 * @param {{ params: Promise<{ id: string }> }} context — Route params with resource UUID.
 * @returns {Promise<NextResponse>} 200 on success, 400/401/403/404/500 on error.
 *
 * @security
 *   - RBAC: MODERATOR only.
 *   - Atomic transaction: status update and trust score change are all-or-nothing.
 *   - Review note sanitized via DOMPurify.
 *   - Action audit-logged (FILE_REVIEW or FILE_QUARANTINED).
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // Only MODERATORS can review resources
  const auth = await requireRole(request, ['MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  const ip = getClientIp(request);

  try {
    const { id: resourceId } = await params;
    
    const resource = await prisma.resource.findUnique({ where: { id: resourceId }, include: { uploader: true } });
    if (!resource) {
      return NextResponse.json({ error: 'Resource not found' }, { status: 404 });
    }

    const json = await parseJsonBody(request);
    if (json.response) return json.response;

    const body = json.data;
    const parsed = reviewResourceSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { status, reviewNote } = parsed.data;
    const cleanNote = reviewNote ? sanitizeInput(reviewNote) : null;

    // Atomic transaction for review and trust score update
    await prisma.$transaction(async (tx) => {
      // 1. Update resource status
      await tx.resource.update({
        where: { id: resourceId },
        data: {
          status,
          reviewedById: user.id,
          reviewNote: cleanNote,
        },
      });

      // 2. Adjust Trust Score
      if (status === 'APPROVED' && resource.status !== 'APPROVED') {
        // Increment trust score for valid contributions
        await tx.user.update({
          where: { id: resource.uploaderId },
          data: { trustScore: { increment: 1 } },
        });
      } else if (status === 'REJECTED' && resource.status !== 'REJECTED') {
        // Decrement trust score for invalid contributions, minimum 0
        const currentScore = resource.uploader.trustScore;
        const newScore = Math.max(0, currentScore - 1);
        await tx.user.update({
          where: { id: resource.uploaderId },
          data: { trustScore: newScore },
        });
      } else if (status === 'QUARANTINED') {
        // Reset trust score to 0 on malware/dangerous file
        await tx.user.update({
          where: { id: resource.uploaderId },
          data: { trustScore: 0 },
        });
      }
    });

    await logAction({
      userId: user.id,
      ipAddress: ip,
      action: status === 'QUARANTINED' ? 'FILE_QUARANTINED' : 'FILE_REVIEW',
      resourceId,
      details: `Resource marked as ${status}`,
    });

    return NextResponse.json({ message: 'Resource reviewed successfully' });
  } catch (error) {
    console.error('Error reviewing resource:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
