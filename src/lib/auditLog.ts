// =============================================================================
// Immutable Audit Log (NFR12)
// APPEND-ONLY: No UPDATE or DELETE operations exposed
// =============================================================================

import prisma from './prisma';

export type AuditAction =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'REGISTER'
  | 'FILE_UPLOAD'
  | 'FILE_REVIEW'
  | 'FILE_QUARANTINED'
  | 'ROLE_PROMOTE'
  | 'ROLE_TRANSITION'
  | 'NOTICE_CREATE'
  | 'THREAD_CREATE'
  | 'ANSWER_CREATE'
  | 'ANSWER_VERIFY'
  | 'SESSION_ANOMALY'
  | 'THREAD_DELETE'
  | 'THREAD_CLOSED'
  | 'THREAD_REOPENED';

/**
 * Append an entry to the immutable, append-only security audit log.
 *
 * This is the **only** write function exposed for the audit log table —
 * no update or delete operations exist, preserving log integrity for
 * forensic analysis and compliance (NFR12).
 *
 * @param {Object} params — The audit log entry fields.
 * @param {string} params.userId — UUID of the user who performed the action.
 * @param {string} params.ipAddress — Client IP address at the time of the action.
 * @param {AuditAction} params.action — The action type (e.g., LOGIN_SUCCESS, FILE_UPLOAD).
 * @param {string} [params.resourceId] — Optional UUID of the affected resource (file, thread, etc.).
 * @param {string} [params.details] — Optional human-readable description of the action.
 * @returns {Promise<void>}
 *
 * @security
 *   - Append-only design: no `UPDATE` or `DELETE` is ever exposed.
 *   - Records are timestamped automatically by the database (`createdAt` default).
 *   - All security-relevant events (login, promotion, quarantine, etc.) are captured.
 */
export async function logAction(params: {
  userId: string;
  ipAddress: string;
  action: AuditAction;
  resourceId?: string;
  details?: string;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      userId: params.userId,
      ipAddress: params.ipAddress,
      action: params.action,
      resourceId: params.resourceId || null,
      details: params.details || null,
    },
  });
}
