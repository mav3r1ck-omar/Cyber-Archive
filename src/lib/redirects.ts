// =============================================================================
// Redirect & Route Classification Utilities
// Security: Open-redirect prevention, auth route classification
// =============================================================================

export const DASHBOARD_PATH = '/';

const AUTH_ROUTES = ['/login', '/register'] as const;
const PUBLIC_API_ROUTES = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/cron/transition',
] as const;

type AuthRoute = (typeof AUTH_ROUTES)[number];
type PublicApiRoute = (typeof PUBLIC_API_ROUTES)[number];

/**
 * Determine if a pathname is a public authentication route (login or register).
 *
 * Used by the middleware to skip session validation on auth pages.
 *
 * @param {string} pathname — The URL pathname to check.
 * @returns {boolean} `true` if the path is `/login` or `/register`.
 */
export function isAuthRoute(pathname: string): boolean {
  return AUTH_ROUTES.includes(pathname as AuthRoute);
}

/**
 * Determine if a pathname is a public API route that does not require authentication.
 *
 * @param {string} pathname — The URL pathname to check.
 * @returns {boolean} `true` if the path is a public API route (login, register, cron transition).
 */
export function isPublicApiRoute(pathname: string): boolean {
  return PUBLIC_API_ROUTES.includes(pathname as PublicApiRoute);
}

/**
 * Safely extract a redirect path from a user-supplied `next` query parameter.
 *
 * Guards against open-redirect attacks (CWE-601) by:
 * 1. Accepting only relative paths (must start with `/`, not `//`).
 * 2. Rejecting absolute URLs or paths pointing to external origins.
 * 3. Preventing redirect loops by blocking redirects back to auth routes.
 *
 * @param {string | string[] | null | undefined} value — The raw `next` parameter from the URL.
 * @param {string} [fallback='/'] — Fallback path if the value is invalid.
 * @returns {string} A safe, validated relative redirect path.
 *
 * @security
 *   - Blocks `//evil.com` and absolute URL redirects (open-redirect prevention).
 *   - Blocks redirects to auth routes (prevents login loops).
 *   - Uses a dummy origin for URL parsing to safely validate the path structure.
 */
export function getSafeRedirectPath(
  value: string | string[] | null | undefined,
  fallback = DASHBOARD_PATH
): string {
  const candidate = Array.isArray(value) ? value[0] : value;

  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//')) {
    return fallback;
  }

  try {
    const parsed = new URL(candidate, 'http://cyber-archive.local');
    if (parsed.origin !== 'http://cyber-archive.local') {
      return fallback;
    }
    if (isAuthRoute(parsed.pathname)) {
      return fallback;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
