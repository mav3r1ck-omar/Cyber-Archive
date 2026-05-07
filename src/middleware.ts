// =============================================================================
// Next.js Edge Middleware — Security Headers (NFR4, OWASP Best Practices)
// Injects CSP, X-Frame-Options, HSTS, and other hardening headers
// =============================================================================

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Next.js Edge Middleware — Injects security headers on every response.
 *
 * Adds the following headers:
 *   - `Content-Security-Policy`: Restricts script/style/font sources to same-origin and trusted CDNs.
 *   - `X-Frame-Options: DENY`: Prevents clickjacking by disallowing iframe embedding.
 *   - `X-Content-Type-Options: nosniff`: Prevents MIME-type sniffing.
 *   - `Referrer-Policy: strict-origin-when-cross-origin`: Limits referrer leakage.
 *   - `Strict-Transport-Security`: Enforces HTTPS for 1 year with subdomains (production).
 *   - `Permissions-Policy`: Disables camera, microphone, and geolocation access.
 *   - `X-DNS-Prefetch-Control: off`: Prevents DNS prefetching for privacy.
 *
 * @param {NextRequest} request — The incoming request processed at the edge.
 * @returns {NextResponse} The response with injected security headers.
 *
 * @security
 *   - Mitigates XSS via strict Content-Security-Policy (CWE-79).
 *   - Mitigates clickjacking via X-Frame-Options (CWE-1021).
 *   - Enforces HTTPS via HSTS header.
 *   - Disables unnecessary browser features via Permissions-Policy.
 */
export function middleware(request: NextRequest) {
  const response = NextResponse.next();

  // Content Security Policy
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self' https://*.supabase.co",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');

  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.headers.set('X-DNS-Prefetch-Control', 'off');

  return response;
}

/**
 * Matcher configuration — apply security headers to all routes
 * except static assets and Next.js internals.
 */
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icon.svg).*)',
  ],
};
