// =============================================================================
// Security Audit Log API — GET /api/audit
// Security: MODERATOR only (NFR12)
// =============================================================================

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';
import { auditListQuerySchema } from '@/lib/validators';
import { parseSearchParams } from '@/lib/apiValidation';

/**
 * GET /api/audit — Retrieve the security audit log (MODERATOR only).
 *
 * Provides a searchable, paginated view of the append-only audit log.
 * Supports filtering by `action` type. Each log entry includes the
 * performing user's basic profile.
 *
 * @param {Request} request — HTTP request with optional `action` and `limit` query params.
 * @returns {Promise<NextResponse>}
 *   - 200: JSON array of audit log entries.
 *   - 401/403: Auth or RBAC failure.
 *   - 400: Invalid query parameters.
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: Strictly restricted to MODERATOR role (NFR12).
 *   - Append-only source: Reads from the immutable `auditLog` table.
 *   - Prisma parameterised queries prevent SQL injection.
 */
export async function GET(request: Request) {
  // Only MODERATORS can view the audit log
  const auth = await requireRole(request, ['MODERATOR']);
  if (auth instanceof NextResponse) return auth;

  const query = parseSearchParams(auditListQuerySchema, request.url);
  if (query.response) return query.response;
  const { action, limit } = query.data;

  try {
    const logs = await prisma.auditLog.findMany({
      where: {
        ...(action && { action }),
      },
      include: {
        user: {
          select: { studentId: true, email: true, role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return NextResponse.json(logs);
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
