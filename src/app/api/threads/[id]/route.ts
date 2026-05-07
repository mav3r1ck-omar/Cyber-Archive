// =============================================================================
// Thread Detail API — GET, PATCH, DELETE /api/threads/[id]
// Security: RBAC, Parameterised Queries, Audit Logging
// =============================================================================

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';
import { logAction } from '@/lib/auditLog';
import { getClientIp } from '@/lib/auth';

/**
 * GET /api/threads/[id] — Retrieve a single thread with all its answers.
 *
 * Returns the full thread object including author details and all answers
 * (with their authors), ordered chronologically.
 *
 * @param {Request} request — The incoming HTTP request.
 * @param {{ params: Promise<{ id: string }> }} context — Route params containing the thread UUID.
 * @returns {Promise<NextResponse>}
 *   - 200: JSON object with the thread and its answers.
 *   - 401: Unauthenticated.
 *   - 404: Thread not found.
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: All authenticated roles can view thread details.
 *   - Thread ID used in a parameterised Prisma query (SQL injection prevention).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(request, ['MEMBER', 'ALUMNI', 'ELDER', 'MODERATOR']);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id: threadId } = await params;

    const thread = await prisma.thread.findUnique({
      where: { id: threadId },
      include: {
        author: {
          select: { id: true, fullName: true, role: true },
        },
        answers: {
          include: {
            author: {
              select: { id: true, fullName: true, role: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!thread) {
      return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
    }

    return NextResponse.json({ thread });
  } catch (error) {
    console.error('Error fetching thread:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * PATCH /api/threads/[id] — Toggle a thread's closed/open status (MODERATOR only).
 *
 * Flips the `isClosed` boolean. Closed threads prevent further replies.
 * The action is recorded in the immutable audit log.
 *
 * @param {Request} request — The incoming HTTP request.
 * @param {{ params: Promise<{ id: string }> }} context — Route params containing the thread UUID.
 * @returns {Promise<NextResponse>}
 *   - 200: Thread closed/reopened with the new `isClosed` value.
 *   - 401: Unauthenticated.
 *   - 403: Only MODERATOR role permitted.
 *   - 404: Thread not found.
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: Restricted to MODERATOR role only.
 *   - Action audit-logged with thread ID and title for traceability.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(request, ['MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  const ip = getClientIp(request);

  try {
    const { id: threadId } = await params;

    const thread = await prisma.thread.findUnique({ where: { id: threadId } });
    if (!thread) {
      return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
    }

    const updated = await prisma.thread.update({
      where: { id: threadId },
      data: { isClosed: !thread.isClosed },
    });

    await logAction({
      userId: user.id,
      ipAddress: ip,
      action: updated.isClosed ? 'THREAD_CLOSED' : 'THREAD_REOPENED',
      resourceId: threadId,
      details: `Thread "${thread.title}" ${updated.isClosed ? 'closed' : 'reopened'}`,
    });

    return NextResponse.json({ message: `Thread ${updated.isClosed ? 'closed' : 'reopened'}`, isClosed: updated.isClosed });
  } catch (error) {
    console.error('Error updating thread:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * DELETE /api/threads/[id] — Permanently delete a thread (MODERATOR only).
 *
 * Removes the thread and all associated answers from the database.
 * The deletion is recorded in the immutable audit log.
 *
 * @param {Request} request — The incoming HTTP request.
 * @param {{ params: Promise<{ id: string }> }} context — Route params containing the thread UUID.
 * @returns {Promise<NextResponse>}
 *   - 200: Thread deleted successfully.
 *   - 401: Unauthenticated.
 *   - 403: Only MODERATOR role permitted.
 *   - 404: Thread not found.
 *   - 500: Internal server error.
 *
 * @security
 *   - RBAC: Restricted to MODERATOR role only.
 *   - Deletion audit-logged with thread title for forensic traceability.
 *   - Parameterised Prisma query prevents SQL injection.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(request, ['MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  const ip = getClientIp(request);

  try {
    const { id: threadId } = await params;

    const thread = await prisma.thread.findUnique({ where: { id: threadId } });
    if (!thread) {
      return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
    }

    await prisma.thread.delete({ where: { id: threadId } });

    await logAction({
      userId: user.id,
      ipAddress: ip,
      action: 'THREAD_DELETE',
      resourceId: threadId,
      details: `Deleted thread: "${thread.title}"`,
    });

    return NextResponse.json({ message: 'Thread deleted' });
  } catch (error) {
    console.error('Error deleting thread:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
