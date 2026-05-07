// =============================================================================
// Automated Elder -> Alumni Transition Endpoint
// Security: Protected by CRON_KEY secret
// Run via scheduled job (e.g., Vercel Cron or standard crontab)
// =============================================================================

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

/**
 * POST /api/cron/transition — Automated Role Transition (ELDER -> ALUMNI).
 *
 * Triggered by a scheduled cron job. Identifies ELDERs whose graduation year
 * has passed and transitions them to ALUMNI. Performs the update in an
 * atomic transaction, invalidating existing sessions to force privilege refresh.
 *
 * @param {Request} request — HTTP request with `Authorization: Bearer <CRON_KEY>`.
 * @returns {Promise<NextResponse>}
 *   - 200: Successfully transitioned users.
 *   - 401: Unauthorized (missing or invalid CRON_KEY).
 *   - 500: Internal server error.
 *
 * @security
 *   - Secret Protection: Endpoint is restricted via `CRON_KEY` header.
 *   - Atomic Transaction: Guarantees consistency across role updates, session invalidation, and audit logs.
 *   - Session Invalidation: Prevents users from retaining ELDER privileges after transitioning to ALUMNI.
 *   - Immutable Audit Logging: Records every transition for compliance (NFR12).
 */
export async function POST(request: Request) {
  // Validate Cron Secret
  const authHeader = request.headers.get('authorization');
  const cronKey = process.env.CRON_KEY;
  
  if (!cronKey || authHeader !== `Bearer ${cronKey}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const currentYear = new Date().getFullYear();

    // Find all ELDERs whose graduation year has passed
    const eligibleElders = await prisma.user.findMany({
      where: {
        role: 'ELDER',
        batchGradYear: { lte: currentYear },
      },
      select: { id: true },
    });

    if (eligibleElders.length === 0) {
      return NextResponse.json({ message: 'No eligible transitions found' });
    }

    const elderIds = eligibleElders.map((u) => u.id);

    // Perform atomic batch update
    await prisma.$transaction(async (tx) => {
      // 1. Update roles to ALUMNI
      await tx.user.updateMany({
        where: { id: { in: elderIds } },
        data: { role: 'ALUMNI' },
      });

      // 2. Invalidate their sessions (force re-login)
      await tx.session.deleteMany({
        where: { userId: { in: elderIds } },
      });

      // 3. Audit log for each transition
      const auditLogs = elderIds.map((id) => ({
        userId: id,
        ipAddress: '127.0.0.1', // System action
        action: 'ROLE_TRANSITION',
        details: 'Automated transition from ELDER to ALUMNI (graduation year reached)',
      }));
      
      await tx.auditLog.createMany({
        data: auditLogs as any, // Cast due to internal Prisma type mismatch in some versions
      });
    });

    return NextResponse.json({
      message: `Successfully transitioned ${elderIds.length} Elders to Alumni`,
    });
  } catch (error) {
    console.error('Transition error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
