// =============================================================================
// API Request Validation Helpers
// Centralised JSON parsing, email normalisation, and query-param validation
// =============================================================================

import { NextResponse } from 'next/server';
import type { z } from 'zod';

type ValidationResult<T> =
  | { data: T; response?: never }
  | { data?: never; response: NextResponse };

/**
 * Safely parse the JSON body of an incoming request.
 *
 * Returns a discriminated union: either the parsed data or a 400 error response.
 * This centralises malformed-JSON handling so individual route handlers don't
 * need their own try/catch around `request.json()`.
 *
 * @param {Request} request — The incoming HTTP request.
 * @returns {Promise<ValidationResult<unknown>>}
 *   - `{ data }` containing the parsed JSON on success.
 *   - `{ response }` with a 400 "Malformed JSON body" error on failure.
 *
 * @security
 *   - Catches JSON parse errors gracefully, preventing unhandled exceptions.
 *   - Returns a generic error message — no internal details are leaked.
 */
export async function parseJsonBody(request: Request): Promise<ValidationResult<unknown>> {
  try {
    return { data: await request.json() };
  } catch {
    return {
      response: NextResponse.json({ error: 'Malformed JSON body' }, { status: 400 }),
    };
  }
}

/**
 * Normalise an email address by trimming whitespace and converting to lowercase.
 *
 * Ensures consistent storage and lookup regardless of the casing or padding
 * used during registration or login.
 *
 * @param {string} email — Raw email string from user input.
 * @returns {string} Trimmed, lowercased email address.
 *
 * @security
 *   - Prevents case-based duplicate accounts (e.g., `User@Example.com` vs `user@example.com`).
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Parse and validate URL search (query) parameters against a Zod schema.
 *
 * Converts query parameters to a plain object and validates with `safeParse`.
 * Returns a discriminated union: either the validated data or a 400 error response.
 *
 * @template TSchema — A Zod schema type.
 * @param {TSchema} schema — The Zod schema to validate against.
 * @param {string} url — The full request URL containing the query string.
 * @returns {ValidationResult<z.infer<TSchema>>}
 *   - `{ data }` containing the validated and typed parameters on success.
 *   - `{ response }` with a 400 error and field-level details on failure.
 *
 * @security
 *   - Server-side validation prevents injection via manipulated query parameters.
 *   - Field-level error details help developers debug without leaking internal schema info.
 */
export function parseSearchParams<TSchema extends z.ZodType>(
  schema: TSchema,
  url: string
): ValidationResult<z.infer<TSchema>> {
  const { searchParams } = new URL(url);
  const params = Object.fromEntries(searchParams.entries());
  const parsed = schema.safeParse(params);

  if (!parsed.success) {
    return {
      response: NextResponse.json(
        {
          error: 'Invalid query parameters',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      ),
    };
  }

  return { data: parsed.data };
}
