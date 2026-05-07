// =============================================================================
// Rate Limiter (NFR2) — Brute-force protection
// In-memory sliding window rate limiter
// =============================================================================

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

/** In-memory store mapping rate-limit keys to their current window state. */
const store = new Map<string, RateLimitEntry>();

// Clean up expired entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (now > entry.resetAt) store.delete(key);
  }
}, 5 * 60 * 1000);

/**
 * Check whether a given key has exceeded its rate limit within the current window.
 *
 * Uses a fixed-window counter strategy: the first request in a window sets the
 * expiry timestamp, and subsequent requests increment the counter. When the
 * counter exceeds `maxRequests`, `true` is returned.
 *
 * @param {string} key — A unique identifier for the rate limit bucket (e.g., `auth:192.168.1.1`).
 * @param {number} [maxRequests=30] — Maximum number of requests allowed within the window.
 * @param {number} [windowMs=60000] — Duration of the rate limit window in milliseconds.
 * @returns {boolean} `true` if the rate limit has been exceeded; `false` otherwise.
 *
 * @security
 *   - Prevents brute-force, credential-stuffing, and denial-of-service attacks.
 *   - Expired entries are garbage-collected every 5 minutes to prevent memory leaks.
 */
export function isRateLimited(
  key: string,
  maxRequests: number = 30,
  windowMs: number = 60 * 1000
): boolean {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || now > entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }

  entry.count++;
  if (entry.count > maxRequests) return true;
  return false;
}

/**
 * Stricter rate limit specifically for authentication endpoints.
 *
 * Allows only 5 requests per 15-minute window per IP address, mitigating
 * online brute-force attacks against login and registration endpoints.
 *
 * @param {string} ip — The client's IP address.
 * @returns {boolean} `true` if the auth rate limit has been exceeded.
 *
 * @security
 *   - 5 requests / 15 minutes is intentionally strict for authentication routes (NFR2).
 *   - Uses a namespaced key (`auth:<ip>`) to avoid collisions with general rate limits.
 */
export function isAuthRateLimited(ip: string): boolean {
  return isRateLimited(`auth:${ip}`, 5, 15 * 60 * 1000);
}
