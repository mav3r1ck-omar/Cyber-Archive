import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';

import { validateFile } from './fileValidation';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

function zipBuffer(entries: Record<string, string>): Buffer {
  const zipped = zipSync(
    Object.fromEntries(
      Object.entries(entries).map(([name, content]) => [name, strToU8(content)])
    )
  );
  return Buffer.from(zipped);
}

describe('validateFile', () => {
  it('accepts a minimal PDF by magic bytes', () => {
    const result = validateFile(Buffer.from('%PDF-1.7\n'), 'application/pdf', 'paper.pdf');

    expect(result).toBeNull();
  });

  it('rejects MIME and extension mismatches', () => {
    const result = validateFile(Buffer.from('%PDF-1.7\n'), 'application/pdf', 'paper.docx');

    expect(result).toBe('File extension does not match declared type');
  });

  it('rejects arbitrary ZIP files renamed as DOCX', () => {
    const buffer = zipBuffer({ 'notes.txt': 'not an office document' });

    const result = validateFile(buffer, DOCX_MIME, 'paper.docx');

    expect(result).toBe('Office document structure is invalid');
  });

  it('accepts valid DOCX OpenXML markers', () => {
    const buffer = zipBuffer({
      '[Content_Types].xml': '<Types />',
      '_rels/.rels': '<Relationships />',
      'word/document.xml': '<w:document />',
    });

    const result = validateFile(buffer, DOCX_MIME, 'paper.docx');

    expect(result).toBeNull();
  });

  it('accepts valid PPTX OpenXML markers', () => {
    const buffer = zipBuffer({
      '[Content_Types].xml': '<Types />',
      '_rels/.rels': '<Relationships />',
      'ppt/presentation.xml': '<p:presentation />',
    });

    const result = validateFile(buffer, PPTX_MIME, 'slides.pptx');

    expect(result).toBeNull();
  });
});
