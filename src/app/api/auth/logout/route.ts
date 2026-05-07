// =============================================================================
// Logout API — POST /api/auth/logout
// Security: Invalidates session, clears cookie, audit log
// =============================================================================

import { NextResponse } from 'next/server';
import { invalidateSession, validateSession, getClientIp } from '@/lib/auth';
import { logAction } from '@/lib/auditLog';

/**
 * POST /api/auth/logout — Terminate the current user's authenticated session.
 *
 * Validates the current session (for audit logging purposes), records the
 * logout event, then deletes the session from the database and clears the
 * session cookie. The cookie is always cleared, even if an error occurs.
 *
 * @param {Request} request — The incoming HTTP request (session cookie read internally).
 * @returns {Promise<NextResponse>}
 *   - 200: Logged out successfully.
 *
 * @security
 *   - Session record deleted from the DB (not just the cookie), preventing reuse.
 *   - Cookie cleared even on error to ensure the client cannot retry with a stale token.
 *   - Logout event recorded in the immutable audit log.
 */
export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const session = await validateSession(ip);

    if (session) {
      await logAction({
        userId: session.user.id,
        ipAddress: ip,
        action: 'LOGOUT',
      });
    }

    await invalidateSession();

    return NextResponse.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    await invalidateSession();
    return NextResponse.json({ message: 'Logged out' });
  }
}
