// =============================================================================
// Session API — GET /api/auth/session
// Security: Returns current user's session data if valid
// =============================================================================

import { NextResponse } from 'next/server';
import { validateSession, getClientIpFromHeaders } from '@/lib/auth';

/**
 * GET /api/auth/session — Retrieve the current authenticated user's profile.
 *
 * Used by the client to check login state and obtain user data (role, name, etc.)
 * without exposing sensitive fields like `passwordHash` or `privateKeyEnc`.
 *
 * @param {Request} request — The incoming HTTP request (session cookie read internally).
 * @returns {Promise<NextResponse>}
 *   - 200: JSON object with the authenticated user's profile.
 *   - 401: No valid session found.
 *
 * @security
 *   - Validates the session token (SHA-256 hash comparison) and checks expiry.
 *   - IP-pinning enforced for Moderator accounts via `validateSession`.
 *   - Only safe, non-sensitive user fields are included in the response.
 */
export async function GET(request: Request) {
  const ip = getClientIpFromHeaders(request.headers);
  const session = await validateSession(ip);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ user: session.user });
}
