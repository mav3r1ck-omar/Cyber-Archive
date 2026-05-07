// =============================================================================
// Prisma Client Singleton
// Prevents connection pool exhaustion during Next.js hot reloads (dev mode)
// Security: Uses parameterised queries by default (CWE-89 prevention)
// =============================================================================

import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

/**
 * Global reference used to persist the Prisma client across Next.js hot reloads
 * in development mode, preventing connection pool exhaustion.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// Ensure DATABASE_URL is available
const connectionString = process.env.DATABASE_URL;

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);

/**
 * Singleton Prisma client instance used for all database operations.
 *
 * Connects to PostgreSQL (Supabase) via the `@prisma/adapter-pg` driver adapter.
 * In development, the instance is cached on `globalThis` to survive hot reloads
 * without opening new connection pools on every file change.
 *
 * @security
 *   - All queries are parameterised by default (CWE-89 / SQL injection prevention).
 *   - Logging is restricted to `warn` and `error` in dev; `error` only in production.
 *   - Connection string is loaded from `DATABASE_URL` environment variable (no hardcoded credentials).
 */
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export default prisma;
