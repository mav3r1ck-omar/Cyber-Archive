// =============================================================================
// Login API — POST /api/auth/login
// Security: brute-force lockout (5 attempts/15min), generic error messages,
//           CSPRNG session tokens, audit logging
// =============================================================================

import { NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import prisma from '@/lib/prisma';
import { loginSchema } from '@/lib/validators';
import {
  createSession,
  checkLockout,
  recordFailedAttempt,
  resetFailedAttempts,
  getClientIp,
} from '@/lib/auth';
import { logAction } from '@/lib/auditLog';
import { isAuthRateLimited } from '@/lib/rateLimiter';
import { normalizeEmail, parseJsonBody } from '@/lib/apiValidation';

/**
 * POST /api/auth/login — Authenticate a user with email and password.
 *
 * Performs a multi-layered security pipeline: rate limiting, input validation,
 * user lookup, lockout checks, ban/suspension checks, bcrypt password verification,
 * session creation, and audit logging.
 *
 * @param {Request} request — The incoming HTTP request with JSON body containing
 *   `email` and `password`.
 * @returns {Promise<NextResponse>}
 *   - 200: Login successful with user profile (no sensitive fields exposed).
 *   - 401: Invalid credentials (generic message — no user enumeration).
 *   - 403: Account banned or suspended.
 *   - 423: Account temporarily locked (too many failed attempts).
 *   - 429: Rate limit exceeded (5 auth attempts per 15 min per IP).
 *   - 500: Internal server error.
 *
 * @security
 *   - Rate limited: 5 requests / 15 minutes per IP via `isAuthRateLimited`.
 *   - Brute-force lockout: account locked for 15 minutes after 5 failed attempts.
 *   - Generic "Invalid email or password" errors prevent user enumeration.
 *   - Password verified with `bcrypt.compare` (timing-safe comparison).
 *   - Failed attempts logged to immutable audit log with attempt count.
 *   - Session token generated via CSPRNG (256-bit) and stored as HttpOnly cookie.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);

  // Rate limiting for auth endpoints
  if (isAuthRateLimited(ip)) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
  }

  try {
    const json = await parseJsonBody(request);
    if (json.response) return json.response;

    const body = typeof json.data === 'object' && json.data !== null
      ? {
          ...json.data,
          email: typeof (json.data as { email?: unknown }).email === 'string'
            ? normalizeEmail((json.data as { email: string }).email)
            : (json.data as { email?: unknown }).email,
        }
      : json.data;
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const { email, password } = parsed.data;

    // Find user — generic error if not found (no user enumeration)
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    // Check lockout status
    if (await checkLockout(user.id)) {
      await logAction({
        userId: user.id,
        ipAddress: ip,
        action: 'LOGIN_FAILED',
        details: 'Account locked due to too many failed attempts',
      });
      return NextResponse.json(
        { error: 'Account temporarily locked. Try again in 15 minutes.' },
        { status: 423 }
      );
    }

    // Check banned/suspended
    if (user.isBanned) {
      return NextResponse.json({ error: 'Account has been banned' }, { status: 403 });
    }
    if (user.isSuspended) {
      return NextResponse.json({ error: 'Account is suspended' }, { status: 403 });
    }

    // Verify password
    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      await recordFailedAttempt(user.id);
      await logAction({
        userId: user.id,
        ipAddress: ip,
        action: 'LOGIN_FAILED',
        details: `Failed attempt ${user.failedAttempts + 1}`,
      });
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    // Reset failed attempts on successful login
    await resetFailedAttempts(user.id);

    // Create session with CSPRNG token
    await createSession(user.id, ip);

    // Audit log
    await logAction({
      userId: user.id,
      ipAddress: ip,
      action: 'LOGIN_SUCCESS',
    });

    return NextResponse.json({
      message: 'Login successful',
      user: {
        id: user.id,
        studentId: user.studentId,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        trustScore: user.trustScore,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
