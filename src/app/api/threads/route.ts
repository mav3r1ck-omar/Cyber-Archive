// =============================================================================
// Threads API — GET /api/threads, POST /api/threads
// Security: RBAC (MEMBER, ELDER), Input Validation, Sanitization, Parameterised Queries
// =============================================================================

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';
import { createThreadSchema, threadsListQuerySchema } from '@/lib/validators';
import { sanitizeRichContent, sanitizeInput } from '@/lib/sanitize';
import { parseJsonBody, parseSearchParams } from '@/lib/apiValidation';

/**
 * GET /api/threads — Retrieve a paginated list of discussion threads.
 *
 * Returns threads with their author info, answer count, and verified-answer status.
 * Supports optional filtering by `courseCode` and `topic` query parameters.
 *
 * @param {Request} request — The incoming HTTP request with optional query params
 *   `courseCode`, `topic`, and `limit`.
 * @returns {Promise<NextResponse>}
 *   - 200: JSON array of thread objects.
 *   - 401: Unauthenticated.
 *   - 403: Insufficient role permissions.
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: All authenticated roles (MEMBER, ALUMNI, ELDER, MODERATOR) can view.
 *   - Query parameters validated via Zod schema before use.
 *   - Filter values sanitized via DOMPurify before being passed to Prisma.
 *   - Prisma parameterised queries prevent SQL injection.
 */
export async function GET(request: Request) {
  // Validate session (all roles can view threads)
  const auth = await requireRole(request, ['MEMBER', 'ALUMNI', 'ELDER', 'MODERATOR']);
  if (auth instanceof NextResponse) return auth;

  const query = parseSearchParams(threadsListQuerySchema, request.url);
  if (query.response) return query.response;
  const { courseCode, topic, limit } = query.data;

  try {
    const threads = await prisma.thread.findMany({
      where: {
        ...(courseCode && { courseCode: sanitizeInput(courseCode) }),
        ...(topic && { topic: sanitizeInput(topic) }),
      },
      include: {
        author: {
          select: { id: true, fullName: true, role: true },
        },
        _count: { select: { answers: true } },
        answers: {
          where: { isVerified: true },
          take: 1, // Just to check if there is a verified answer
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    const formattedThreads = threads.map((t) => ({
      ...t,
      hasVerifiedAnswer: t.answers.length > 0,
      answers: undefined, // Don't send the full answer object in the list view
    }));

    return NextResponse.json(formattedThreads);
  } catch (error) {
    console.error('Error fetching threads:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * POST /api/threads — Create a new discussion thread.
 *
 * Validates and sanitizes the thread title, body, course code, and optional topic
 * before persisting to the database.
 *
 * @param {Request} request — The incoming HTTP request with JSON body containing
 *   `title`, `body`, `courseCode`, and optionally `topic`.
 * @returns {Promise<NextResponse>}
 *   - 201: Thread created successfully with the new thread object.
 *   - 400: Zod validation failure with field-level error details.
 *   - 401: Unauthenticated.
 *   - 403: Only MEMBER and ELDER roles can create threads.
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: Only MEMBER and ELDER roles are permitted.
 *   - All text inputs validated with Zod (length limits, format checks).
 *   - Title and course code sanitized with `sanitizeInput` (strips all HTML).
 *   - Body sanitized with `sanitizeRichContent` (allows safe formatting tags only).
 *   - Prisma parameterised queries prevent SQL injection.
 */
export async function POST(request: Request) {
  // Only MEMBER and ELDER can post threads (based on RBAC design in plan)
  const auth = await requireRole(request, ['MEMBER', 'ELDER']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;

  try {
    const json = await parseJsonBody(request);
    if (json.response) return json.response;

    const body = json.data;
    const parsed = createThreadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { title, body: threadBody, courseCode, topic } = parsed.data;

    // Sanitize input
    const cleanTitle = sanitizeInput(title);
    const cleanBody = sanitizeRichContent(threadBody);
    const cleanCourseCode = sanitizeInput(courseCode).toUpperCase();
    const cleanTopic = topic ? sanitizeInput(topic) : null;

    const thread = await prisma.thread.create({
      data: {
        title: cleanTitle,
        body: cleanBody,
        courseCode: cleanCourseCode,
        topic: cleanTopic,
        authorId: user.id,
      },
    });

    return NextResponse.json(thread, { status: 201 });
  } catch (error) {
    console.error('Error creating thread:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
