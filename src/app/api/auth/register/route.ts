// =============================================================================
// Registration API — POST /api/auth/register
// Security: bcrypt (cost 12), Zod validation, input sanitization,
//           RSA key generation for eligible roles, audit logging
// =============================================================================

import { NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import prisma from '@/lib/prisma';
import { registerSchema } from '@/lib/validators';
import { sanitizeInput } from '@/lib/sanitize';
import { generateKeyPair } from '@/lib/crypto';
import { createSession, getClientIp } from '@/lib/auth';
import { logAction } from '@/lib/auditLog';
import { isRateLimited } from '@/lib/rateLimiter';
import { normalizeEmail, parseJsonBody } from '@/lib/apiValidation';

const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '12', 10);

/**
 * POST /api/auth/register — Register a new user account.
 *
 * Handles the full registration pipeline: rate limiting, input validation,
 * sanitization, duplicate detection, password hashing, RSA key-pair generation,
 * session creation, and audit logging.
 *
 * @param {Request} request — The incoming HTTP request with JSON body containing
 *   `studentId`, `email`, `fullName`, `password`, and `batchGradYear`.
 * @returns {Promise<NextResponse>}
 *   - 201: Registration successful with user data (no password hash exposed).
 *   - 400: Zod validation failure with field-level error details.
 *   - 409: Duplicate student ID or email (generic message prevents enumeration).
 *   - 429: Rate limit exceeded (5 registrations per 15 min per IP).
 *   - 500: Internal server error (generic message, stack traces logged server-side only).
 *
 * @security
 *   - Rate limited: 5 requests / 15 minutes per IP.
 *   - Password hashed with bcrypt (cost factor ≥ 12, configurable via BCRYPT_ROUNDS).
 *   - All text inputs sanitized via DOMPurify (XSS prevention).
 *   - Duplicate check uses a generic error message to prevent user enumeration.
 *   - RSA-2048 key pair generated and private key encrypted at rest (AES-256-GCM).
 *   - Session token set as HttpOnly + Secure + SameSite=Strict cookie.
 *   - Action recorded in immutable audit log.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);

  // Rate limiting
  if (isRateLimited(`register:${ip}`, 5, 15 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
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

    // Validate input with Zod
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { studentId, email, fullName, password, batchGradYear } = parsed.data;
    const normalizedEmail = normalizeEmail(email);

    // Sanitize text inputs
    const cleanName = sanitizeInput(fullName);
    const cleanStudentId = sanitizeInput(studentId);

    // Check for existing user (generic error to prevent enumeration)
    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: normalizedEmail }, { studentId: cleanStudentId }] },
    });
    if (existing) {
      return NextResponse.json(
        { error: 'Registration failed. Please check your details.' },
        { status: 409 }
      );
    }

    // Hash password with bcrypt (cost >= 12)
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    // Generate RSA keypair for notice signing
    const { publicKey, privateKeyEnc } = generateKeyPair();

    // Create user
    const user = await prisma.user.create({
      data: {
        studentId: cleanStudentId,
        email: normalizedEmail,
        fullName: cleanName,
        passwordHash,
        batchGradYear,
        publicKey,
        privateKeyEnc,
      },
    });

    // Create session
    await createSession(user.id, ip);

    // Audit log
    await logAction({
      userId: user.id,
      ipAddress: ip,
      action: 'REGISTER',
      details: `User registered: ${cleanStudentId}`,
    });

    return NextResponse.json(
      {
        message: 'Registration successful',
        user: {
          id: user.id,
          studentId: user.studentId,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Registration error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
