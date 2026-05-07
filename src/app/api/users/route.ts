// =============================================================================
// Users API — GET /api/users
// Security: MODERATOR only, Data exposure control
// =============================================================================

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';

/**
 * GET /api/users — Retrieve a list of all registered users (MODERATOR only).
 *
 * Returns basic profile data, role, and trust score for management purposes.
 * Sensitive fields (passwordHash, privateKeyEnc, session tokens) are excluded.
 *
 * @param {Request} request — The incoming HTTP request.
 * @returns {Promise<NextResponse>}
 *   - 200: JSON array of user profiles.
 *   - 401/403: Auth or RBAC failure.
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: Strictly restricted to MODERATOR role.
 *   - Data Exposure: Explicitly selects only non-sensitive fields from the database.
 */
export async function GET(request: Request) {
  // Only MODERATOR can view the users list
  const auth = await requireRole(request, ['MODERATOR']);
  if (auth instanceof NextResponse) return auth;

  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        studentId: true,
        fullName: true,
        role: true,
        email: true,
        trustScore: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return NextResponse.json(users);
  } catch (error) {
    console.error('Error fetching users:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
