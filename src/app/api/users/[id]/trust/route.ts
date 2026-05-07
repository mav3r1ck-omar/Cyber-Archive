// =============================================================================
// Trust Management API — PATCH /api/users/[id]/trust
// Security: MODERATOR only, Audit logging
// =============================================================================

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';
import { manageTrustSchema } from '@/lib/validators';
import { parseJsonBody } from '@/lib/apiValidation';
import { getClientIp } from '@/lib/auth';
import { logAction } from '@/lib/auditLog';

/**
 * PATCH /api/users/[id]/trust — Manually adjust a user's trust score (MODERATOR only).
 *
 * Supports DECREMENT (subtract 1 point, min 0) and REVOKE (reset to 0).
 * Trust scores determine automated resource approval thresholds.
 *
 * @param {Request} request — JSON body: `action` (DECREMENT|REVOKE).
 * @param {{ params: Promise<{ id: string }> }} context — Route params with target user UUID.
 * @returns {Promise<NextResponse>}
 *   - 200: Trust score updated successfully.
 *   - 400: Validation failure.
 *   - 401/403: Auth or RBAC failure.
 *   - 404: Target user not found.
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: Strictly restricted to MODERATOR role.
 *   - Audit Logging: Action recorded with old/new score context.
 *   - Input Validation: Action type validated via Zod.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // Only MODERATOR can manage trust points
  const auth = await requireRole(request, ['MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  const ip = getClientIp(request);

  try {
    const { id: targetUserId } = await params;

    const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const json = await parseJsonBody(request);
    if (json.response) return json.response;

    const parsed = manageTrustSchema.safeParse(json.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { action } = parsed.data;
    let newScore = targetUser.trustScore;

    if (action === 'REVOKE') {
      newScore = 0;
    } else if (action === 'DECREMENT') {
      newScore = Math.max(0, newScore - 1);
    }

    const updatedUser = await prisma.user.update({
      where: { id: targetUserId },
      data: { trustScore: newScore },
    });

    await logAction({
      userId: user.id,
      ipAddress: ip,
      action: 'ROLE_TRANSITION', // Reusing role transition action for audit
      resourceId: targetUser.id,
      details: `Trust score ${action.toLowerCase()}ed to ${newScore} for user ${targetUser.studentId}`,
    });

    return NextResponse.json({ message: 'Trust score updated', trustScore: newScore });
  } catch (error) {
    console.error('Error updating trust score:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
