// =============================================================================
// Input Sanitization (NFR4, CWE-79 prevention)
// Uses DOMPurify for server-side HTML sanitization
// =============================================================================

import DOMPurify from 'isomorphic-dompurify';

/**
 * Sanitize user-generated plain-text input by stripping ALL HTML tags and attributes.
 *
 * Used for fields where no formatting is allowed (e.g., student IDs, names,
 * course codes). The result is trimmed of leading/trailing whitespace.
 *
 * @param {string} input — Raw user-supplied string.
 * @returns {string} Sanitized plain-text string with all HTML removed.
 *
 * @security
 *   - Prevents Stored XSS (CWE-79) by removing every HTML tag and attribute.
 *   - Uses DOMPurify's server-side implementation (`isomorphic-dompurify`).
 */
export function sanitizeInput(input: string): string {
  return DOMPurify.sanitize(input, {
    ALLOWED_TAGS: [], // Strip ALL HTML tags
    ALLOWED_ATTR: [],
  }).trim();
}

/**
 * Sanitize user-generated rich content, allowing only safe formatting tags.
 *
 * Used for notice bodies and thread/answer bodies where basic formatting
 * (bold, italic, lists, code blocks) is needed. All attributes and
 * dangerous tags (e.g., `<script>`, `<iframe>`, `<img>`) are stripped.
 *
 * @param {string} input — Raw HTML string from the user.
 * @returns {string} Sanitized HTML containing only the allowed formatting tags.
 *
 * @security
 *   - Allows: `<b>`, `<i>`, `<em>`, `<strong>`, `<p>`, `<br>`, `<ul>`, `<ol>`, `<li>`, `<code>`, `<pre>`.
 *   - Strips all attributes (e.g., `onclick`, `style`, `href`) to prevent attribute-based XSS.
 *   - Blocks event handlers, script injection, and CSS-based attacks.
 */
export function sanitizeRichContent(input: string): string {
  return DOMPurify.sanitize(input, {
    ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'p', 'br', 'ul', 'ol', 'li', 'code', 'pre'],
    ALLOWED_ATTR: [],
  }).trim();
}
