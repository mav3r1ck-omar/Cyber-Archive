import { describe, expect, it } from 'vitest';

import {
  DASHBOARD_PATH,
  getSafeRedirectPath,
  isAuthRoute,
  isPublicApiRoute,
} from './redirects';

describe('redirect helpers', () => {
  it('allows internal application paths', () => {
    expect(getSafeRedirectPath('/threads/abc?tab=answers#latest')).toBe(
      '/threads/abc?tab=answers#latest'
    );
  });

  it('falls back for external or protocol-relative redirects', () => {
    expect(getSafeRedirectPath('https://example.com')).toBe(DASHBOARD_PATH);
    expect(getSafeRedirectPath('//example.com')).toBe(DASHBOARD_PATH);
  });

  it('falls back when the target is another auth page', () => {
    expect(getSafeRedirectPath('/login')).toBe(DASHBOARD_PATH);
    expect(getSafeRedirectPath('/register?next=/admin')).toBe(DASHBOARD_PATH);
  });

  it('identifies public auth and API routes', () => {
    expect(isAuthRoute('/login')).toBe(true);
    expect(isAuthRoute('/notices')).toBe(false);
    expect(isPublicApiRoute('/api/auth/login')).toBe(true);
    expect(isPublicApiRoute('/api/notices')).toBe(false);
  });
});
