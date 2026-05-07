// =============================================================================
// Role Promotion API — POST /api/roles/promote
// Security: Re-authentication (password check), Chain-of-Authority verification
// =============================================================================

import { NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import prisma from '@/lib/prisma';
import { requireRole, validatePromotion } from '@/lib/rbac';
import { promoteSchema } from '@/lib/validators';
import { getClientIp } from '@/lib/auth';
import { logAction } from '@/lib/auditLog';
import { parseJsonBody } from '@/lib/apiValidation';

/**
 * POST /api/roles/promote — Promote a user to a higher role (MODERATOR only).
 *
 * Implements a high-security promotion workflow:
 * 1. RBAC check (MODERATOR only).
 * 2. Re-authentication of the promoter (password verification).
 * 3. Chain-of-Authority validation (ensures promotion is upward).
 * 4. Atomic database transaction (update role, record promotion, invalidate target sessions).
 * 5. Immutable audit logging.
 *
 * @param {Request} request — JSON body: `targetUserId`, `newRole`, `password`.
 * @returns {Promise<NextResponse>}
 *   - 200: User promoted successfully.
 *   - 400: Validation failure.
 *   - 401: Re-authentication failed (incorrect password).
 *   - 403: Chain-of-authority violation or insufficient role.
 *   - 404: Target user not found.
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: Restricted to MODERATOR role.
 *   - Re-auth: Protects against session hijacking for high-privilege actions.
 *   - Chain-of-Authority: Prevents MODERATOR self-creation and lateral moves (NFR10).
 *   - Session Invalidation: Forces target user to re-authenticate to obtain new role token.
 *   - Atomic Transaction: Guarantees consistency between role change and audit trail.
 */
export async function POST(request: Request) {
  // Only MODERATOR can promote
  const auth = await requireRole(request, ['MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const { user: promoter } = auth;
  const ip = getClientIp(request);

  try {
    const json = await parseJsonBody(request);
    if (json.response) return json.response;

    const body = json.data;
    const parsed = promoteSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { targetUserId, newRole, password } = parsed.data;

    // 1. Re-authenticate promoter
    const validPassword = await bcrypt.compare(password, promoter.passwordHash);
    if (!validPassword) {
      return NextResponse.json(
        { error: 'Re-authentication failed. Incorrect password.' },
        { status: 401 }
      );
    }

    // 2. Fetch target user
    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
    });

    if (!targetUser) {
      return NextResponse.json({ error: 'Target user not found' }, { status: 404 });
    }

    // 3. Check Chain-of-Authority (NFR10)
    const authCheck = validatePromotion(promoter.role, targetUser.role, newRole);
    if (!authCheck.valid) {
      return NextResponse.json({ error: authCheck.error }, { status: 403 });
    }

    // 4. Atomic transaction for promotion
    await prisma.$transaction(async (tx) => {
      // Update role
      await tx.user.update({
        where: { id: targetUserId },
        data: { role: newRole },
      });

      // Record promotion
      await tx.promotion.create({
        data: {
          promoterId: promoter.id,
          promotedId: targetUserId,
          oldRole: targetUser.role,
          newRole,
        },
      });

      // Invalidate target user's sessions to force re-login with new token
      await tx.session.deleteMany({
        where: { userId: targetUserId },
      });
    });

    // 5. Immutable Audit Log
    await logAction({
      userId: promoter.id,
      ipAddress: ip,
      action: 'ROLE_PROMOTE',
      resourceId: targetUserId,
      details: `Promoted ${targetUser.studentId} from ${targetUser.role} to ${newRole}`,
    });

    return NextResponse.json({ message: 'User promoted successfully' });
  } catch (error) {
    console.error('Promotion error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
