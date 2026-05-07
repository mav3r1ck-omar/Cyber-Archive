// =============================================================================
// File Validation (NFR7, NFR8, NFR9)
// Magic-byte MIME inspection + whitelist enforcement
// Prevents malicious file uploads via extension spoofing
// =============================================================================

import { unzipSync } from 'fflate';

/**
 * Allowed MIME types and their magic byte signatures
 */
const ALLOWED_TYPES: Record<string, { magic: number[]; ext: string; requiredZipEntries?: string[] }> = {
  'application/pdf': {
    magic: [0x25, 0x50, 0x44, 0x46], // %PDF
    ext: 'pdf',
  },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    magic: [0x50, 0x4b, 0x03, 0x04], // PK (ZIP header for DOCX)
    ext: 'docx',
    requiredZipEntries: ['[Content_Types].xml', '_rels/.rels', 'word/document.xml'],
  },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    magic: [0x50, 0x4b, 0x03, 0x04], // PK (ZIP header for PPTX)
    ext: 'pptx',
    requiredZipEntries: ['[Content_Types].xml', '_rels/.rels', 'ppt/presentation.xml'],
  },
};

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

/**
 * Validate an uploaded file against size limits, MIME whitelist, magic-byte
 * signatures, extension consistency, and (for Office files) internal structure.
 *
 * Validation steps performed in order:
 * 1. **Size check** — rejects files larger than 20 MB.
 * 2. **Empty file check** — rejects zero-byte uploads.
 * 3. **MIME whitelist** — only PDF, DOCX, and PPTX are accepted.
 * 4. **Magic-byte verification** — compares file header bytes against known
 *    signatures to detect MIME spoofing (e.g., a `.exe` renamed to `.pdf`).
 * 5. **Extension match** — ensures the file extension matches the declared MIME type.
 * 6. **OpenXML structure validation** — for DOCX/PPTX, unzips the archive and
 *    verifies that required XML entries exist (prevents ZIP-bombs disguised as documents).
 *
 * @param {Buffer} buffer — The raw file content as a Node.js Buffer.
 * @param {string} declaredMime — The MIME type declared by the client (from `file.type`).
 * @param {string} fileName — The original file name (used for extension verification).
 * @returns {string | null}
 *   - `null` if the file passes all validation checks.
 *   - A human-readable error string describing the first failed check.
 *
 * @security
 *   - Prevents extension spoofing (CWE-434) via magic-byte verification.
 *   - Prevents oversized uploads (denial of service).
 *   - Validates internal ZIP structure to block malicious ZIP archives.
 *   - Whitelist-only approach — anything not explicitly allowed is rejected.
 */
export function validateFile(
  buffer: Buffer,
  declaredMime: string,
  fileName: string
): string | null {
  // 1. Check file size
  if (buffer.length > MAX_FILE_SIZE) {
    return 'File exceeds maximum size of 20MB';
  }

  if (buffer.length === 0) {
    return 'Empty file';
  }

  // 2. Check declared MIME against whitelist
  if (!ALLOWED_TYPES[declaredMime]) {
    return 'File type not allowed. Only PDF, DOCX, and PPTX are accepted';
  }
  const allowedType = ALLOWED_TYPES[declaredMime];

  // 3. Verify magic bytes match declared MIME
  const expectedMagic = allowedType.magic;
  const fileMagic = Array.from(buffer.subarray(0, expectedMagic.length));

  const magicMatch = expectedMagic.every((byte, i) => fileMagic[i] === byte);
  if (!magicMatch) {
    return 'File content does not match declared type (magic byte mismatch)';
  }

  // 4. Verify file extension matches
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (!ext || ext !== allowedType.ext) {
    return 'File extension does not match declared type';
  }

  // 5. Verify OpenXML packages contain expected document markers
  if (allowedType.requiredZipEntries) {
    try {
      const entries = unzipSync(buffer, {
        filter: (file) => allowedType.requiredZipEntries!.includes(file.name)
      });
      const missingEntry = allowedType.requiredZipEntries.find((entry) => !entries[entry] || entries[entry].length === 0);
      if (missingEntry) {
        return 'Office document structure is invalid';
      }
    } catch {
      return 'Office document structure is invalid';
    }
  }

  return null; // Valid
}

/**
 * Look up the canonical file extension for a given MIME type.
 *
 * @param {string} mimeType — The MIME type to look up (e.g., `application/pdf`).
 * @returns {string} The file extension (e.g., `pdf`), or `bin` if the MIME type is unknown.
 */
export function getExtension(mimeType: string): string {
  return ALLOWED_TYPES[mimeType]?.ext || 'bin';
}
