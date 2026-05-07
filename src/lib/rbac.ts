// =============================================================================
// Role-Based Access Control (RBAC) Middleware (NFR3)
// Security: Role hierarchy, ownership checks, chain-of-authority promotion
// =============================================================================

import { NextResponse } from 'next/server';
import { validateSession, getClientIp } from './auth';
import type { Role, User } from '@prisma/client';

/** Numeric weight for each role — higher number = more privilege. */
const ROLE_HIERARCHY: Record<Role, number> = {
  MEMBER: 0, ALUMNI: 1, ELDER: 2, MODERATOR: 3,
};

/**
 * Verify that the incoming request has a valid, non-expired session.
 *
 * Extracts the client IP for Moderator IP-pinning checks and delegates
 * to {@link validateSession} for token + expiry validation.
 *
 * @param {Request} request — The incoming HTTP request object.
 * @returns {Promise<{ user: User } | NextResponse>}
 *   - `{ user }` on success (authenticated user record from Prisma).
 *   - `NextResponse` with 401 if session is missing, expired, or invalid.
 *
 * @security
 *   - Session token is read from an HttpOnly cookie (not from headers/body).
 *   - Moderator sessions are IP-pinned; an IP change invalidates the session.
 */
export async function isAuthenticated(request: Request): Promise<{ user: User } | NextResponse> {
  const clientIp = getClientIp(request);
  const result = await validateSession(clientIp);
  if (!result) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }
  return { user: result.user };
}

/**
 * Check if the user's role is in the explicit allow-list.
 *
 * @param {Role} userRole — The authenticated user's current role.
 * @param {Role[]} allowedRoles — Array of roles permitted for the action.
 * @returns {boolean} `true` if the user's role matches one of the allowed roles.
 */
export function hasExactRoles(userRole: Role, allowedRoles: Role[]): boolean {
  return allowedRoles.includes(userRole);
}

/**
 * Check if the user meets a minimum privilege level in the role hierarchy.
 *
 * @param {Role} userRole — The authenticated user's current role.
 * @param {Role} minRole — The minimum role required (e.g., ELDER).
 * @returns {boolean} `true` if `userRole` is at or above `minRole` in the hierarchy.
 */
export function hasMinimumRole(userRole: Role, minRole: Role): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[minRole];
}

/**
 * Combined authentication + authorisation guard for API route handlers.
 *
 * Validates the session and then checks if the user's role is in the
 * `allowedRoles` list. Returns the user on success or a JSON error response.
 *
 * @param {Request} request — The incoming HTTP request object.
 * @param {Role[]} allowedRoles — Array of roles permitted for this endpoint.
 * @returns {Promise<{ user: User } | NextResponse>}
 *   - `{ user }` on success.
 *   - `NextResponse` with 401 (unauthenticated) or 403 (insufficient permissions).
 *
 * @security
 *   - Enforces exact role matching (not hierarchy-based) to prevent privilege escalation.
 *   - Generic error messages avoid leaking role information.
 */
export async function requireRole(
  request: Request,
  allowedRoles: Role[]
): Promise<{ user: User } | NextResponse> {
  const authResult = await isAuthenticated(request);
  if (authResult instanceof NextResponse) return authResult;
  if (!hasExactRoles(authResult.user.role, allowedRoles)) {
    return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
  }
  return authResult;
}

/**
 * Determine whether a user is allowed to modify a specific resource.
 *
 * MODERATORs have implicit ownership of all resources; other roles must
 * be the original creator.
 *
 * @param {string} userId — The authenticated user's ID.
 * @param {string} resourceOwnerId — The ID of the user who created the resource.
 * @param {Role} userRole — The authenticated user's current role.
 * @returns {boolean} `true` if the user owns the resource or is a MODERATOR.
 */
export function checkOwnership(userId: string, resourceOwnerId: string, userRole: Role): boolean {
  if (userRole === 'MODERATOR') return true;
  return userId === resourceOwnerId;
}

/**
 * Validate a role promotion request against the chain-of-authority policy (NFR10).
 *
 * Rules enforced:
 * 1. Target role must be strictly higher than the user's current role.
 * 2. The MODERATOR role cannot be granted via this API (requires direct DB action).
 * 3. Only MODERATORs have authority to promote other users.
 *
 * @param {Role} promoterRole — The role of the user performing the promotion.
 * @param {Role} currentRole — The target user's current role.
 * @param {Role} targetRole — The desired new role for the target user.
 * @returns {{ valid: boolean, error?: string }}
 *   - `{ valid: true }` if the promotion is allowed.
 *   - `{ valid: false, error: string }` with a human-readable reason otherwise.
 *
 * @security
 *   - Prevents lateral or downward role changes (privilege escalation).
 *   - Blocks MODERATOR self-creation via the API.
 */
export function validatePromotion(
  promoterRole: Role, currentRole: Role, targetRole: Role
): { valid: boolean; error?: string } {
  if (ROLE_HIERARCHY[targetRole] <= ROLE_HIERARCHY[currentRole]) {
    return { valid: false, error: 'Target role must be higher than current role' };
  }
  if (targetRole === 'MODERATOR') {
    return { valid: false, error: 'Cannot grant MODERATOR role via API' };
  }
  if (promoterRole === 'MODERATOR') {
    return { valid: true };
  }
  return { valid: false, error: 'Insufficient authority for promotions' };
}
