// =============================================================================
// Answers API — POST /api/threads/[id]/answers
// Security: RBAC (MEMBER, ELDER, ALUMNI), Sanitization
// =============================================================================

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';
import { createAnswerSchema } from '@/lib/validators';
import { sanitizeRichContent } from '@/lib/sanitize';
import { logAction } from '@/lib/auditLog';
import { getClientIp } from '@/lib/auth';
import { parseJsonBody } from '@/lib/apiValidation';

/**
 * POST /api/threads/[id]/answers — Post a new answer to a discussion thread.
 *
 * Validates that the thread exists and is not closed, then validates and
 * sanitizes the answer body before persisting. The action is audit-logged.
 *
 * @param {Request} request — The incoming HTTP request with JSON body containing `body`.
 * @param {{ params: Promise<{ id: string }> }} context — Route params containing the thread UUID.
 * @returns {Promise<NextResponse>}
 *   - 201: Answer created successfully with the new answer object.
 *   - 400: Zod validation failure with field-level error details.
 *   - 401: Unauthenticated.
 *   - 403: Thread is closed (no further replies allowed) or insufficient role.
 *   - 404: Thread not found.
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: MEMBER, ELDER, ALUMNI, and MODERATOR can post answers.
 *   - Answer body validated with Zod (5–10,000 chars) and sanitized via DOMPurify.
 *   - Closed threads reject new answers (prevents stale-thread manipulation).
 *   - Action recorded in immutable audit log.
 *   - Prisma parameterised queries prevent SQL injection.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // Members, Elders, Alumni can post answers
  const auth = await requireRole(request, ['MEMBER', 'ELDER', 'ALUMNI', 'MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  const ip = getClientIp(request);

  try {
    const { id: threadId } = await params;
    
    // Check if thread exists
    const thread = await prisma.thread.findUnique({ where: { id: threadId } });
    if (!thread) {
      return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
    }

    // Prevent replies on closed threads
    if (thread.isClosed) {
      return NextResponse.json({ error: 'This thread has been closed. No further replies can be added.' }, { status: 403 });
    }

    const json = await parseJsonBody(request);
    if (json.response) return json.response;

    const body = json.data;
    const parsed = createAnswerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const cleanBody = sanitizeRichContent(parsed.data.body);

    const answer = await prisma.answer.create({
      data: {
        body: cleanBody,
        threadId,
        authorId: user.id,
      },
    });

    await logAction({
      userId: user.id,
      ipAddress: ip,
      action: 'ANSWER_CREATE',
      resourceId: answer.id,
    });

    return NextResponse.json(answer, { status: 201 });
  } catch (error) {
    console.error('Error creating answer:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
