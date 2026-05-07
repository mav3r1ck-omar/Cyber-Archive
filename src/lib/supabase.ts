// =============================================================================
// Supabase Admin Client — Server-side only (uses Service Role Key)
// Used for Storage uploads and privileged operations
// =============================================================================

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing Supabase environment variables');
}

/**
 * Supabase admin client configured with the **Service Role Key** for
 * privileged server-side operations (file uploads, signed URL generation).
 *
 * This client bypasses Row-Level Security (RLS) policies, so it must
 * NEVER be exposed to the client side.
 *
 * @security
 *   - Uses the Service Role Key (not the anon key) for elevated privileges.
 *   - `autoRefreshToken` and `persistSession` are disabled — this is a
 *     stateless server-side client, not a user session.
 *   - Environment variables are validated at module load; missing values
 *     cause an immediate crash rather than silent failures.
 */
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});
