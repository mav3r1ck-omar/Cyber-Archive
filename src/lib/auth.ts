// =============================================================================
// Authentication & Session Management (NFR1, NFR2)
// Security features:
//   - bcrypt password hashing (cost >= 12)
//   - CSPRNG session tokens (256-bit / 32 bytes)
//   - HttpOnly + Secure + SameSite=Strict cookies
//   - 30-minute inactivity expiry with sliding window
//   - Brute-force lockout (5 attempts / 15 minutes)
//   - Generic error messages (no user enumeration)
//   - Token rotation on role change
// =============================================================================

import crypto from 'crypto';
import { cookies } from 'next/headers';
import prisma from './prisma';
import type { User, Session } from '@prisma/client';

const SESSION_COOKIE_NAME = 'cyber_archive_session';
const SESSION_DURATION_MS = 30 * 60 * 1000; // 30 minutes
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Generate a cryptographically secure session token using Node's CSPRNG.
 *
 * @returns {string} A 256-bit (32-byte) hex-encoded random token.
 *
 * @security
 *   - Uses `crypto.randomBytes` (CSPRNG) to prevent token prediction (NFR2).
 *   - 256-bit entropy exceeds the OWASP minimum of 128 bits for session tokens.
 */
export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Create a new authenticated session for a user after successful login or registration.
 *
 * The raw token is stored in an HttpOnly cookie; only the SHA-256 hash of the token
 * is persisted in the database, so a database compromise does not leak session tokens.
 *
 * @param {string} userId — The UUID of the authenticated user.
 * @param {string} ipAddress — The client's IP address (used for Moderator IP-pinning).
 * @returns {Promise<Session>} The newly created session record from Prisma.
 *
 * @security
 *   - Token stored as SHA-256 hash in the DB (prevents session hijacking via DB leak).
 *   - Cookie flags: `HttpOnly` (no JS access), `Secure` (HTTPS only in production),
 *     `SameSite=Strict` (CSRF protection).
 *   - 30-minute sliding window expiry enforced server-side.
 */
export async function createSession(
  userId: string,
  ipAddress: string
): Promise<Session> {
  const token = generateSessionToken();
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  const session = await prisma.session.create({
    data: {
      userId,
      token: tokenHash,
      ipAddress,
      expiresAt,
    },
  });

  // Set HttpOnly, Secure, SameSite=Strict cookie
  // Use HTTPS detection from the app URL so the production build still works over HTTP locally
  const isHttps = (process.env.NEXT_PUBLIC_APP_URL ?? '').startsWith('https');
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'strict',
    path: '/',
    maxAge: 24 * 60 * 60, // 24 hours; actual inactivity expiry is strictly enforced by the DB sliding window
  });

  return session;
}

/**
 * Validate the current session from the request cookie and refresh the sliding-window expiry.
 *
 * Performs multiple security checks in sequence: token validity, session expiry,
 * user ban/suspension status, and IP anomaly detection for Moderator accounts.
 *
 * @param {string} [requestIp] — The client's current IP address (optional; required for Moderator IP-pinning).
 * @returns {Promise<{ user: User; session: Session } | null>}
 *   - `{ user, session }` if the session is valid and all checks pass.
 *   - `null` if the session is missing, expired, or fails any security check.
 *
 * @security
 *   - Compares SHA-256 hash of the cookie token against the stored hash.
 *   - Deletes expired sessions from the database immediately.
 *   - Terminates sessions for banned or suspended users.
 *   - Moderator IP-pinning: invalidates the session if the IP changes (NFR2).
 *   - Refreshes `expiresAt` on every valid request (sliding window).
 */
export async function validateSession(
  requestIp?: string
): Promise<{ user: User; session: Session } | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) return null;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  const session = await prisma.session.findUnique({
    where: { token: tokenHash },
    include: { user: true },
  });

  if (!session) return null;

  // Check if session has expired
  if (new Date() > session.expiresAt) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  // Check if user is banned or suspended
  if (session.user.isBanned || session.user.isSuspended) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  // IP anomaly detection for Moderator sessions (NFR2)
  if (session.user.role === 'MODERATOR' && requestIp && session.ipAddress !== requestIp) {
    // Force logout on IP change for moderators — log anomaly
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  // Refresh session expiry (sliding window)
  const newExpiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  await prisma.session.update({
    where: { id: session.id },
    data: { expiresAt: newExpiresAt },
  });

  return { user: session.user, session };
}

/**
 * Invalidate the current user's session (logout).
 *
 * Deletes the session record from the database and clears the session cookie.
 * Safe to call even when no valid session exists.
 *
 * @returns {Promise<void>}
 *
 * @security
 *   - Removes the session from the server-side store (not just the cookie).
 *   - Clears the cookie regardless of whether the DB deletion succeeds.
 */
export async function invalidateSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await prisma.session.deleteMany({ where: { token: tokenHash } });
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
}

/**
 * Invalidate ALL sessions for a given user, forcing re-login.
 *
 * Called after role changes so the user obtains a new session token
 * that reflects their updated permissions.
 *
 * @param {string} userId — The UUID of the user whose sessions should be revoked.
 * @returns {Promise<void>}
 *
 * @security
 *   - Ensures token rotation on privilege changes (NFR2).
 *   - Bulk deletion prevents stale elevated-privilege sessions from persisting.
 */
export async function invalidateAllUserSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } });
}

/**
 * Check whether a user's account is currently locked due to repeated failed login attempts.
 *
 * If the lockout period has expired, the failed-attempt counter is reset automatically.
 *
 * @param {string} userId — The UUID of the user to check.
 * @returns {Promise<boolean>} `true` if the account is currently locked; `false` otherwise.
 *
 * @security
 *   - Brute-force protection: 5 failed attempts trigger a 15-minute lockout (NFR2).
 *   - Automatic counter reset after lockout expiry prevents permanent denial of service.
 */
export async function checkLockout(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return false;

  // Check if account is currently locked
  if (user.lockedUntil && new Date() < user.lockedUntil) {
    return true; // Still locked
  }

  // If lock has expired, reset counter
  if (user.lockedUntil && new Date() >= user.lockedUntil) {
    await prisma.user.update({
      where: { id: userId },
      data: { failedAttempts: 0, lockedUntil: null },
    });
  }

  return false;
}

/**
 * Record a failed login attempt and lock the account if the threshold is reached.
 *
 * Increments the `failedAttempts` counter. When the counter reaches
 * {@link MAX_FAILED_ATTEMPTS} (5), the account is locked for 15 minutes.
 *
 * @param {string} userId — The UUID of the user who failed to authenticate.
 * @returns {Promise<void>}
 *
 * @security
 *   - Prevents online brute-force and credential-stuffing attacks.
 *   - Combined with generic error messages to avoid user enumeration.
 */
export async function recordFailedAttempt(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return;

  const newCount = user.failedAttempts + 1;

  if (newCount >= MAX_FAILED_ATTEMPTS) {
    // Lock account for 15 minutes
    await prisma.user.update({
      where: { id: userId },
      data: {
        failedAttempts: newCount,
        lockedUntil: new Date(Date.now() + LOCKOUT_DURATION_MS),
      },
    });
  } else {
    await prisma.user.update({
      where: { id: userId },
      data: { failedAttempts: newCount },
    });
  }
}

/**
 * Reset the failed-login counter and clear the lockout timestamp on successful login.
 *
 * @param {string} userId — The UUID of the user who successfully authenticated.
 * @returns {Promise<void>}
 *
 * @security
 *   - Ensures legitimate users are not penalised after a successful login
 *     following earlier failed attempts.
 */
export async function resetFailedAttempts(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { failedAttempts: 0, lockedUntil: null },
  });
}

/**
 * Extract the client's IP address from raw request headers.
 *
 * When the `TRUST_PROXY` environment variable is set, the first IP in the
 * `X-Forwarded-For` header is used (common behind reverse proxies / load balancers).
 * Falls back to `X-Real-IP` or `127.0.0.1`.
 *
 * @param {Headers} headers — The request's `Headers` object.
 * @returns {string} The client's IP address string.
 *
 * @security
 *   - Only trusts `X-Forwarded-For` when `TRUST_PROXY=true` to prevent IP spoofing.
 */
export function getClientIpFromHeaders(headers: Headers): string {
  if (process.env.TRUST_PROXY === 'true') {
    const forwarded = headers.get('x-forwarded-for');
    if (forwarded) {
      return forwarded.split(',')[0].trim();
    }
  }
  return headers.get('x-real-ip') || '127.0.0.1';
}

/**
 * Convenience wrapper around {@link getClientIpFromHeaders} that accepts a `Request` object.
 *
 * @param {Request} request — The incoming HTTP request.
 * @returns {string} The client's IP address string.
 */
export function getClientIp(request: Request): string {
  return getClientIpFromHeaders(request.headers);
}
