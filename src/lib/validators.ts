// =============================================================================
// Input Validation Schemas (Zod)
// Security: All API inputs validated before processing (NFR4, CWE-20)
// Prevents injection, overflow, and malformed data attacks
// =============================================================================

import { z } from 'zod';

const emptyStringToUndefined = (value: unknown) => {
  if (typeof value === 'string' && value.trim() === '') return undefined;
  return value;
};

const listLimitSchema = z.coerce.number().int().min(1).max(50).default(50);

const auditLimitSchema = z.preprocess((value) => {
  if (value === undefined) return undefined;
  if (typeof value === 'string' && value.trim() === '') return Number.NaN;
  return Number(value);
}, z.number().int().min(1).default(50).transform((value) => Math.min(value, 200)));

// --- Authentication Schemas ---

/**
 * Registration schema with strict validation rules
 * - Student ID: Alphanumeric, max 20 chars
 * - Email: Must be valid email format
 * - Password: Minimum 8 chars, requires uppercase, lowercase, number, special char
 * - Batch grad year: Reasonable range validation
 */
export const registerSchema = z.object({
  studentId: z
    .string()
    .min(1, 'Student ID is required')
    .max(20, 'Student ID too long')
    .regex(/^[a-zA-Z0-9-]+$/, 'Student ID must be alphanumeric'),
  email: z
    .string()
    .email('Invalid email format')
    .max(255, 'Email too long'),
  fullName: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name too long')
    .regex(/^[a-zA-Z\s.'-]+$/, 'Name contains invalid characters'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password too long')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain a special character'),
  batchGradYear: z
    .number()
    .int()
    .min(2020, 'Invalid graduation year')
    .max(2035, 'Invalid graduation year'),
});

/**
 * Login schema — generic error messages prevent user enumeration
 */
export const loginSchema = z.object({
  email: z.string().email('Invalid credentials').max(255),
  password: z.string().min(1, 'Invalid credentials').max(128),
});

// --- Thread Schemas ---

export const createThreadSchema = z.object({
  title: z
    .string()
    .min(5, 'Title must be at least 5 characters')
    .max(200, 'Title too long'),
  body: z
    .string()
    .min(10, 'Body must be at least 10 characters')
    .max(10000, 'Body too long'),
  courseCode: z
    .string()
    .min(2, 'Course code required')
    .max(20, 'Course code too long')
    .regex(/^[A-Za-z0-9-]+$/, 'Invalid course code format'),
  topic: z
    .string()
    .max(100, 'Topic too long')
    .optional(),
});

// --- Answer Schemas ---

export const createAnswerSchema = z.object({
  body: z
    .string()
    .min(5, 'Answer must be at least 5 characters')
    .max(10000, 'Answer too long'),
});

export const verifyAnswerSchema = z.object({
  answerId: z.string().uuid('Invalid answer ID'),
  isVerified: z.boolean(),
});

// --- Notice Schemas ---

export const createNoticeSchema = z.object({
  title: z
    .string()
    .min(5, 'Title must be at least 5 characters')
    .max(200, 'Title too long'),
  body: z
    .string()
    .min(10, 'Body must be at least 10 characters')
    .max(50000, 'Body too long'),
  category: z.enum(['ACADEMIC', 'CAREER', 'URGENT'] as const),
});

// --- Resource Schemas ---

export const uploadResourceSchema = z.object({
  semester: z
    .string()
    .trim()
    .min(1, 'Semester is required')
    .max(20, 'Semester too long'),
  courseCode: z
    .string()
    .trim()
    .min(2, 'Course code required')
    .max(20, 'Course code too long')
    .regex(/^[A-Za-z0-9-]+$/, 'Invalid course code format'),
  assessmentType: z
    .string()
    .trim()
    .min(1, 'Assessment type required')
    .max(50, 'Assessment type too long'),
  year: z
    .preprocess(emptyStringToUndefined, z.coerce.number().int().min(2000).max(2035).optional()),
  instructorName: z
    .preprocess(emptyStringToUndefined, z.string().trim().max(100).optional()),
});

export const reviewResourceSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'QUARANTINED'] as const),
  reviewNote: z.string().max(1000).optional(),
});

// --- Role Promotion Schema ---

/**
 * Promotion requires re-authentication via password
 * Security: Chain-of-authority validated server-side (NFR10)
 */
export const promoteSchema = z.object({
  targetUserId: z.string().uuid('Invalid user ID'),
  newRole: z.enum(['ELDER', 'ALUMNI'] as const),
  password: z.string().min(1, 'Password confirmation required'), // Re-auth
});

export const manageTrustSchema = z.object({
  action: z.enum(['DECREMENT', 'REVOKE'] as const),
});

// --- Search Schema ---

export const searchSchema = z.object({
  q: z
    .string()
    .trim()
    .min(1, 'Search query required')
    .max(200, 'Query too long'),
  type: z.enum(['threads', 'notices', 'resources', 'all'] as const).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const threadsListQuerySchema = z.object({
  courseCode: z
    .preprocess(emptyStringToUndefined, z.string()
      .min(2, 'Course code required')
      .max(20, 'Course code too long')
      .regex(/^[A-Za-z0-9-]+$/, 'Invalid course code format')
      .optional()),
  topic: z
    .preprocess(emptyStringToUndefined, z.string().max(100, 'Topic too long').optional()),
  limit: listLimitSchema,
});

export const noticesListQuerySchema = z.object({
  limit: listLimitSchema,
});

export const resourceStatusSchema = z.enum([
  'PENDING',
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
  'QUARANTINED',
] as const);

export const resourcesListQuerySchema = z.object({
  status: z.preprocess(emptyStringToUndefined, resourceStatusSchema.optional()),
  limit: listLimitSchema,
});

export const auditListQuerySchema = z.object({
  action: z.preprocess(emptyStringToUndefined, z.string().max(100, 'Action too long').optional()),
  limit: auditLimitSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateThreadInput = z.infer<typeof createThreadSchema>;
export type CreateAnswerInput = z.infer<typeof createAnswerSchema>;
export type CreateNoticeInput = z.infer<typeof createNoticeSchema>;
export type UploadResourceInput = z.infer<typeof uploadResourceSchema>;
export type ReviewResourceInput = z.infer<typeof reviewResourceSchema>;
export type PromoteInput = z.infer<typeof promoteSchema>;
export type SearchInput = z.infer<typeof searchSchema>;
export type ThreadsListQuery = z.infer<typeof threadsListQuerySchema>;
export type NoticesListQuery = z.infer<typeof noticesListQuerySchema>;
export type ResourcesListQuery = z.infer<typeof resourcesListQuerySchema>;
export type AuditListQuery = z.infer<typeof auditListQuerySchema>;
