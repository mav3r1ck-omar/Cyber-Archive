// =============================================================================
// Answer Verification API — PATCH /api/answers/verify
// Security: RBAC (MODERATOR), Moderation Action, Audit Logging
// =============================================================================

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';
import { verifyAnswerSchema } from '@/lib/validators';
import { logAction } from '@/lib/auditLog';
import { getClientIp } from '@/lib/auth';
import { parseJsonBody } from '@/lib/apiValidation';

/**
 * PATCH /api/answers/verify — Mark an answer as verified (MODERATOR only).
 *
 * Verified answers are highlighted in thread views. This action is
 * recorded in the audit log for traceability.
 *
 * @param {Request} request — JSON body: `answerId` and `isVerified` (boolean).
 * @returns {Promise<NextResponse>}
 *   - 200: Answer verification status updated.
 *   - 400: Validation failure.
 *   - 401/403: Auth or RBAC failure.
 *   - 404: Answer not found.
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: Restricted to MODERATOR role.
 *   - Audit Logging: Action recorded with answer ID and verification status.
 *   - Input Validation: Payload validated via Zod.
 */
export async function PATCH(request: Request) {
  // Only MODERATOR can verify answers
  const auth = await requireRole(request, ['MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  const ip = getClientIp(request);

  try {
    const json = await parseJsonBody(request);
    if (json.response) return json.response;

    const body = json.data;
    const parsed = verifyAnswerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { answerId, isVerified } = parsed.data;

    const answer = await prisma.answer.findUnique({ where: { id: answerId } });
    if (!answer) {
      return NextResponse.json({ error: 'Answer not found' }, { status: 404 });
    }

    const updatedAnswer = await prisma.answer.update({
      where: { id: answerId },
      data: {
        isVerified,
        verifiedBy: isVerified ? user.id : null,
      },
    });

    await logAction({
      userId: user.id,
      ipAddress: ip,
      action: 'ANSWER_VERIFY',
      resourceId: answerId,
      details: `Answer marked as ${isVerified ? 'verified' : 'unverified'}`,
    });

    return NextResponse.json(updatedAnswer);
  } catch (error) {
    console.error('Error verifying answer:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
