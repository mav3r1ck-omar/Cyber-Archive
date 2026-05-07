// =============================================================================
// Resource Download API — GET /api/resources/[id]/download
// Security: Signed URLs (Supabase), RBAC, Access Control
// =============================================================================

import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/rbac';
import prisma from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase';

const STORAGE_BUCKET = 'papers';

/**
 * GET /api/resources/[id]/download — Generate a time-limited signed URL for file download.
 *
 * Verifies the resource exists and is APPROVED (unless the user is a MODERATOR).
 * Generates a signed URL via Supabase Storage that expires in 60 seconds,
 * ensuring the raw file link is never exposed and cannot be reused or hotlinked.
 *
 * @param {Request} request — The incoming HTTP request.
 * @param {{ params: Promise<{ id: string }> }} context — Route params containing the resource UUID.
 * @returns {Promise<NextResponse>}
 *   - 200: JSON object with the `signedUrl`.
 *   - 401/403: Authentication or RBAC failure.
 *   - 404: Resource not found.
 *   - 500: Internal server error or Supabase error.
 *
 * @security
 *   - RBAC: MEMBER, ELDER, and MODERATOR only.
 *   - Signed URLs: Prevents unauthorized access and hotlinking (NFR9).
 *   - Access Control: Non-moderators can only download APPROVED resources.
 *   - Short Expiry: URL is only valid for 60 seconds.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(request, ['MEMBER', 'ELDER', 'MODERATOR']);
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;

  try {
    const { id: resourceId } = await params;

    const resource = await prisma.resource.findUnique({
      where: { id: resourceId },
    });

    if (!resource) {
      return NextResponse.json({ error: 'Resource not found' }, { status: 404 });
    }

    // Only MODERATOR can download non-approved resources
    if (resource.status !== 'APPROVED' && user.role !== 'MODERATOR') {
      return NextResponse.json({ error: 'Resource not available' }, { status: 403 });
    }

    // Generate signed URL (expires in 60 seconds)
    const { data, error } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(resource.storagePath, 60);

    if (error || !data) {
      console.error('Supabase signed URL error:', error);
      return NextResponse.json({ error: 'Failed to generate download link' }, { status: 500 });
    }

    return NextResponse.json({ signedUrl: data.signedUrl });
  } catch (error) {
    console.error('Download error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
