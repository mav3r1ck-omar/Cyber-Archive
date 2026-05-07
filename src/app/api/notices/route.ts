// =============================================================================
// Notices API — GET /api/notices, POST /api/notices
// Security: Digital Signatures (RSA-2048), Signature Verification, RBAC
// =============================================================================

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';
import { createNoticeSchema, noticesListQuerySchema } from '@/lib/validators';
import { sanitizeRichContent, sanitizeInput } from '@/lib/sanitize';
import { signData, verifySignature } from '@/lib/crypto';
import { logAction } from '@/lib/auditLog';
import { getClientIp } from '@/lib/auth';
import { parseJsonBody, parseSearchParams } from '@/lib/apiValidation';

/**
 * GET /api/notices — Retrieve active notices with RSA-SHA256 signature verification.
 *
 * @param {Request} request — HTTP request with optional `limit` query param.
 * @returns {Promise<NextResponse>} 200 with verified notices, 401/500 on error.
 *
 * @security RBAC (all roles), digital signature verification on read (NFR6).
 */
export async function GET(request: Request) {
  const auth = await requireRole(request, ['MEMBER', 'ALUMNI', 'ELDER', 'MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const query = parseSearchParams(noticesListQuerySchema, request.url);
  if (query.response) return query.response;

  try {
    const notices = await prisma.notice.findMany({
      where: { isArchived: false },
      include: {
        author: {
          select: { id: true, fullName: true, role: true, publicKey: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: query.data.limit,
    });

    const verifiedNotices = notices.map((notice) => {
      let isVerified = false;
      if (notice.author.publicKey) {
        const dataToVerify = `${notice.title}:${notice.body}:${notice.category}`;
        isVerified = verifySignature(dataToVerify, notice.signature, notice.author.publicKey);
      }
      return {
        id: notice.id, title: notice.title, body: notice.body,
        category: notice.category, createdAt: notice.createdAt,
        author: { fullName: notice.author.fullName, role: notice.author.role },
        isCryptographicallyVerified: isVerified,
      };
    });

    return NextResponse.json(verifiedNotices);
  } catch (error) {
    console.error('Error fetching notices:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * POST /api/notices — Create a digitally signed notice.
 *
 * Signs `title:body:category` with the author's RSA private key (AES-256-GCM vault).
 *
 * @param {Request} request — JSON body: `title`, `body`, `category` (ACADEMIC|CAREER|URGENT).
 * @returns {Promise<NextResponse>} 201 on success, 400/401/403/500 on error.
 *
 * @security RBAC (ALUMNI, MODERATOR only), RSA-SHA256 signing (NFR6),
 *   DOMPurify sanitization, immutable audit log.
 */
export async function POST(request: Request) {
  const auth = await requireRole(request, ['ALUMNI', 'MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  const ip = getClientIp(request);

  if (!user.privateKeyEnc) {
    return NextResponse.json({ error: 'Keypair not found. Cannot sign notice.' }, { status: 500 });
  }

  try {
    const json = await parseJsonBody(request);
    if (json.response) return json.response;

    const parsed = createNoticeSchema.safeParse(json.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const cleanTitle = sanitizeInput(parsed.data.title);
    const cleanBody = sanitizeRichContent(parsed.data.body);
    const category = parsed.data.category;

    const dataToSign = `${cleanTitle}:${cleanBody}:${category}`;
    const signature = signData(dataToSign, user.privateKeyEnc);

    const notice = await prisma.notice.create({
      data: { title: cleanTitle, body: cleanBody, category, signature, authorId: user.id },
    });

    await logAction({
      userId: user.id, ipAddress: ip, action: 'NOTICE_CREATE',
      resourceId: notice.id, details: `Created notice: ${cleanTitle}`,
    });

    return NextResponse.json(notice, { status: 201 });
  } catch (error) {
    console.error('Error creating notice:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
