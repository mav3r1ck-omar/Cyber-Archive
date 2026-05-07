// =============================================================================
// Search API — GET /api/search
// Security: Parameterised queries (Prisma default), RBAC filtering, Rate Limiting
// =============================================================================

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';
import { searchSchema } from '@/lib/validators';
import { isRateLimited } from '@/lib/rateLimiter';
import { parseSearchParams } from '@/lib/apiValidation';

type SearchResults = {
  threads?: Array<{ id: string; title: string; courseCode: string; createdAt: Date }>;
  notices?: Array<{ id: string; title: string; category: string; createdAt: Date }>;
  resources?: Array<{ id: string; fileName: string; courseCode: string; semester: string }>;
};

/**
 * GET /api/search — Perform a global search across threads, notices, and resources.
 *
 * Implements a case-insensitive keyword search with RBAC-aware filtering
 * (e.g., resources must be APPROVED). Results are limited by the `limit` parameter.
 *
 * @param {Request} request — HTTP request with query params `q` (query), `type`, and `limit`.
 * @returns {Promise<NextResponse>}
 *   - 200: JSON object containing categorized results.
 *   - 401/403: Auth or RBAC failure.
 *   - 429: Rate limit exceeded (30 requests/min).
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: All authenticated roles can search.
 *   - Rate Limiting: 30 requests per minute per user to prevent DoS.
 *   - Input Validation: Query parameters validated via Zod.
 *   - SQL Injection Prevention: Uses Prisma `contains` with `mode: 'insensitive'` (parameterised).
 *   - Access Control: Only APPROVED resources and non-archived notices are returned.
 */
export async function GET(request: Request) {
  const auth = await requireRole(request, ['MEMBER', 'ALUMNI', 'ELDER', 'MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;

  // Rate Limiting (30 requests / minute)
  if (isRateLimited(`search:${user.id}`, 30, 60 * 1000)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const parsed = parseSearchParams(searchSchema, request.url);
  if (parsed.response) return parsed.response;

  const query = parsed.data.q;
  const { type, limit } = parsed.data;

  try {
    const results: SearchResults = {};

    // Search Threads
    if (['all', 'threads'].includes(type)) {
      results.threads = await prisma.thread.findMany({
        where: {
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { body: { contains: query, mode: 'insensitive' } },
            { courseCode: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: limit,
        select: { id: true, title: true, courseCode: true, createdAt: true },
      });
    }

    // Search Notices
    if (['all', 'notices'].includes(type)) {
      results.notices = await prisma.notice.findMany({
        where: {
          isArchived: false,
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { body: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: limit,
        select: { id: true, title: true, category: true, createdAt: true },
      });
    }

    // Search Resources
    if (['all', 'resources'].includes(type)) {
      results.resources = await prisma.resource.findMany({
        where: {
          status: 'APPROVED',
          OR: [
            { fileName: { contains: query, mode: 'insensitive' } },
            { courseCode: { contains: query, mode: 'insensitive' } },
            { instructorName: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: limit,
        select: { id: true, fileName: true, courseCode: true, semester: true },
      });
    }

    return NextResponse.json(results);
  } catch (error) {
    console.error('Search error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
