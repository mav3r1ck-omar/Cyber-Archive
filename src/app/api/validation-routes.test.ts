import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => ({
  user: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  resource: {
    create: vi.fn(),
    findMany: vi.fn(),
  },
  auditLog: {
    findMany: vi.fn(),
    create: vi.fn(),
  },
  session: {
    create: vi.fn(),
    deleteMany: vi.fn(),
  },
}));

const authMock = vi.hoisted(() => ({
  createSession: vi.fn(),
  getClientIp: vi.fn(() => '127.0.0.1'),
  checkLockout: vi.fn(),
  recordFailedAttempt: vi.fn(),
  resetFailedAttempts: vi.fn(),
}));

const rateLimiterMock = vi.hoisted(() => ({
  isRateLimited: vi.fn(() => false),
  isAuthRateLimited: vi.fn(() => false),
}));

const rbacMock = vi.hoisted(() => ({
  requireRole: vi.fn(),
  validatePromotion: vi.fn(),
}));

const auditLogMock = vi.hoisted(() => ({
  logAction: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  default: prismaMock,
}));

vi.mock('@/lib/auth', () => authMock);
vi.mock('@/lib/rateLimiter', () => rateLimiterMock);
vi.mock('@/lib/rbac', () => rbacMock);
vi.mock('@/lib/auditLog', () => auditLogMock);

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('route input validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rateLimiterMock.isRateLimited.mockReturnValue(false);
    rateLimiterMock.isAuthRateLimited.mockReturnValue(false);
    authMock.getClientIp.mockReturnValue('127.0.0.1');
    rbacMock.requireRole.mockResolvedValue({
      user: {
        id: 'user-1',
        role: 'MODERATOR',
        trustScore: 0,
      },
    });
  });

  it('returns 400 for malformed JSON', async () => {
    const { POST } = await import('@/app/api/auth/login/route');

    const response = await POST(jsonRequest('http://localhost/api/auth/login', '{"email":'));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'Malformed JSON body' });
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it('checks duplicate registration emails case-insensitively', async () => {
    const { POST } = await import('@/app/api/auth/register/route');
    prismaMock.user.findFirst.mockResolvedValue({ id: 'existing-user' });

    const response = await POST(jsonRequest('http://localhost/api/auth/register', {
      fullName: 'Case Tester',
      studentId: 'S12345',
      email: '  Student@Example.edu  ',
      password: 'Password1!',
      batchGradYear: 2026,
    }));

    expect(response.status).toBe(409);
    expect(prismaMock.user.findFirst).toHaveBeenCalledWith({
      where: {
        OR: [{ email: 'student@example.edu' }, { studentId: 'S12345' }],
      },
    });
    expect(prismaMock.user.create).not.toHaveBeenCalled();
  });

  it('returns 400 for invalid resource metadata', async () => {
    const { POST } = await import('@/app/api/resources/route');
    const formData = new FormData();
    formData.set('file', new File([Buffer.from('%PDF-1.7\n')], 'paper.pdf', {
      type: 'application/pdf',
    }));
    formData.set('semester', 'x'.repeat(21));
    formData.set('courseCode', 'CS101');
    formData.set('assessmentType', 'Midterm');

    const response = await POST(new Request('http://localhost/api/resources', {
      method: 'POST',
      body: formData,
    }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.details.semester).toContain('Semester too long');
    expect(prismaMock.resource.create).not.toHaveBeenCalled();
  });

  it('returns 400 for an invalid resource status query', async () => {
    const { GET } = await import('@/app/api/resources/route');

    const response = await GET(new Request('http://localhost/api/resources?status=INVALID'));

    expect(response.status).toBe(400);
    expect(prismaMock.resource.findMany).not.toHaveBeenCalled();
  });

  it('returns 400 for an invalid audit limit', async () => {
    const { GET } = await import('@/app/api/audit/route');

    const response = await GET(new Request('http://localhost/api/audit?limit=abc'));

    expect(response.status).toBe(400);
    expect(prismaMock.auditLog.findMany).not.toHaveBeenCalled();
  });

  it('clamps high audit limits to 200', async () => {
    const { GET } = await import('@/app/api/audit/route');
    prismaMock.auditLog.findMany.mockResolvedValue([]);

    const response = await GET(new Request('http://localhost/api/audit?limit=500'));

    expect(response.status).toBe(200);
    expect(prismaMock.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 200 })
    );
  });
});
