#!/usr/bin/env python3
"""Generate the Security Documentation .docx for Assignment 3 submission."""

from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT

doc = Document()

# -- Styles --
style = doc.styles['Normal']
style.font.name = 'Calibri'
style.font.size = Pt(11)

# ============ TITLE PAGE ============
doc.add_paragraph()
doc.add_paragraph()

title = doc.add_paragraph()
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = title.add_run('CYBER ARCHIVE')
run.bold = True
run.font.size = Pt(28)
run.font.color.rgb = RGBColor(0x1A, 0x23, 0x7E)

subtitle = doc.add_paragraph()
subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = subtitle.add_run('A Secure Departmental Knowledge & Resource Portal')
run.font.size = Pt(14)
run.font.color.rgb = RGBColor(0x55, 0x55, 0x55)

doc.add_paragraph()

info = doc.add_paragraph()
info.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = info.add_run('Secure Software Design — Spring 2026\n')
run.font.size = Pt(12)
run = info.add_run('Assignment 3: Secure Implementation & Code Submission')
run.bold = True
run.font.size = Pt(12)

doc.add_paragraph()

names = doc.add_paragraph()
names.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = names.add_run('M. Omar Malik (23i-2060)\nHammad Ahmed (23i-2045)\nShaheer Shaban (23i-2040)')
run.font.size = Pt(12)

doc.add_paragraph()

date_p = doc.add_paragraph()
date_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = date_p.add_run('April 2026')
run.font.size = Pt(11)
run.font.color.rgb = RGBColor(0x88, 0x88, 0x88)

doc.add_page_break()

# ============ SECTION 1: Authentication ============
doc.add_heading('1. Authentication Method', level=2)

doc.add_heading('1.1 Password Security', level=3)
doc.add_paragraph(
    'All user passwords are hashed using bcrypt with a configurable cost factor '
    '(minimum 12, set via the BCRYPT_ROUNDS environment variable). bcrypt automatically '
    'generates a unique random salt per password, so no two users share the same salt. '
    'The raw password is never stored or logged — only the bcrypt hash ($2b$12$...) is '
    'persisted in the passwordHash column of the User table.'
)
doc.add_paragraph('Implementation: src/lib/auth.ts, src/app/api/auth/register/route.ts')

doc.add_heading('1.2 Session Management', level=3)
doc.add_paragraph(
    'Session tokens are 256-bit (32-byte) values generated using Node.js crypto.randomBytes() '
    '(CSPRNG), which exceeds the OWASP minimum recommendation of 128 bits. '
    'Only the SHA-256 hash of the token is stored in the database — a database breach '
    'does not expose usable session tokens.'
)

t = doc.add_table(rows=5, cols=2)
t.style = 'Light List Accent 1'
t.alignment = WD_TABLE_ALIGNMENT.CENTER
cells = t.rows[0].cells; cells[0].text = 'Cookie Flag'; cells[1].text = 'Purpose'
cells = t.rows[1].cells; cells[0].text = 'HttpOnly'; cells[1].text = 'Prevents JavaScript from accessing the cookie (XSS protection)'
cells = t.rows[2].cells; cells[0].text = 'Secure'; cells[1].text = 'Cookie only sent over HTTPS in production'
cells = t.rows[3].cells; cells[0].text = 'SameSite=Strict'; cells[1].text = 'Cookie not sent on cross-site requests (CSRF mitigation)'
cells = t.rows[4].cells; cells[0].text = 'Sliding Window (30 min)'; cells[1].text = 'Session expiry refreshed on every valid request'

doc.add_paragraph()

doc.add_heading('1.3 Brute-Force Protection', level=3)
doc.add_paragraph(
    'After 5 consecutive failed login attempts, the account is locked for 15 minutes. '
    'Authentication endpoints are additionally rate-limited to 5 requests per 15 minutes '
    'per IP address. All login error messages are generic ("Invalid email or password") '
    'to prevent user enumeration.'
)
doc.add_paragraph('Implementation: src/lib/auth.ts (checkLockout, recordFailedAttempt), src/lib/rateLimiter.ts')

# ============ SECTION 2: Authorization ============
doc.add_heading('2. Authorization Model', level=2)

doc.add_paragraph(
    'The application enforces a 4-tier Role-Based Access Control (RBAC) hierarchy:'
)

t = doc.add_table(rows=5, cols=3)
t.style = 'Light List Accent 1'
t.alignment = WD_TABLE_ALIGNMENT.CENTER
cells = t.rows[0].cells; cells[0].text = 'Role'; cells[1].text = 'Level'; cells[2].text = 'Permissions'
cells = t.rows[1].cells; cells[0].text = 'MODERATOR'; cells[1].text = '3 (highest)'; cells[2].text = 'Full admin access: review files, manage roles, view audit logs, verify answers'
cells = t.rows[2].cells; cells[0].text = 'ELDER'; cells[1].text = '2'; cells[2].text = 'Create threads, post answers, upload resources'
cells = t.rows[3].cells; cells[0].text = 'ALUMNI'; cells[1].text = '1'; cells[2].text = 'Post notices (digitally signed), answer threads'
cells = t.rows[4].cells; cells[0].text = 'MEMBER'; cells[1].text = '0'; cells[2].text = 'Create threads, upload resources'

doc.add_paragraph()
doc.add_paragraph(
    'The requireRole() middleware function is called at the top of every protected API route. '
    'It validates the session, checks the user\'s role against an explicit allow-list, and '
    'returns a 403 Forbidden response if the role is not permitted. Role promotion requires '
    're-authentication (password confirmation) and chain-of-authority validation.'
)
doc.add_paragraph('Implementation: src/lib/rbac.ts')

# ============ SECTION 3: Encryption ============
doc.add_heading('3. Encryption Used', level=2)

doc.add_heading('3.1 RSA-2048 Digital Signatures (Notice Signing)', level=3)
doc.add_paragraph(
    'When an ALUMNI or MODERATOR posts a notice, the server decrypts their private key '
    'from the vault, signs the payload (title:body:category) using RSA-SHA256, and stores '
    'the Base64-encoded signature. On read, the signature is cryptographically verified '
    'against the author\'s public key to ensure content integrity and non-repudiation.'
)

doc.add_heading('3.2 AES-256-GCM Key Vault', level=3)
doc.add_paragraph(
    'RSA private keys are encrypted at rest using AES-256-GCM. The encryption key is derived '
    'from the KEY_VAULT_SECRET environment variable using scryptSync (CPU-hard KDF). Each '
    'encryption uses a random 128-bit IV and produces a 128-bit GCM authentication tag to '
    'guarantee ciphertext integrity. Format: iv:authTag:ciphertext (all hex-encoded).'
)

doc.add_heading('3.3 bcrypt Password Hashing', level=3)
doc.add_paragraph(
    'User passwords are hashed with bcrypt (cost factor >= 12). bcrypt is an adaptive hash '
    'function specifically designed for password storage, incorporating automatic salting '
    'and a configurable work factor that makes brute-force attacks computationally expensive.'
)
doc.add_paragraph('Implementation: src/lib/crypto.ts')

# ============ SECTION 4: API Security ============
doc.add_heading('4. API Security Controls', level=2)

t = doc.add_table(rows=8, cols=2)
t.style = 'Light List Accent 1'
t.alignment = WD_TABLE_ALIGNMENT.CENTER
cells = t.rows[0].cells; cells[0].text = 'Control'; cells[1].text = 'Implementation'
cells = t.rows[1].cells; cells[0].text = 'Authentication'; cells[1].text = 'Session-based with CSPRNG tokens in HttpOnly cookies'
cells = t.rows[2].cells; cells[0].text = 'Authorization'; cells[1].text = 'RBAC middleware (requireRole) on every endpoint'
cells = t.rows[3].cells; cells[0].text = 'Input Validation'; cells[1].text = 'Zod schemas on all API inputs (server-side)'
cells = t.rows[4].cells; cells[0].text = 'Rate Limiting'; cells[1].text = 'Auth: 5/15min per IP; Search: 30/min per user'
cells = t.rows[5].cells; cells[0].text = 'Security Headers'; cells[1].text = 'CSP, HSTS, X-Frame-Options, X-Content-Type-Options via middleware.ts'
cells = t.rows[6].cells; cells[0].text = 'Token Expiration'; cells[1].text = '30-minute sliding window with server-side enforcement'
cells = t.rows[7].cells; cells[0].text = 'Error Handling'; cells[1].text = 'Generic error messages to clients; detailed logging server-side only'

doc.add_paragraph()
doc.add_paragraph('Implementation: src/middleware.ts, src/lib/rateLimiter.ts, src/lib/apiValidation.ts')

# ============ SECTION 5: Cloud Security ============
doc.add_heading('5. Cloud Security Measures', level=2)

doc.add_paragraph(
    'The application is deployed on Supabase (PostgreSQL + Storage) with the following controls:'
)

bullets = [
    'Secure Environment Variables: All secrets stored in .env.local (gitignored). Template provided in .env.example with documentation.',
    'No Secrets in Source Code: Verified via grep scan — zero hardcoded credentials.',
    'IAM / Role-Based Access: Supabase Service Role Key used server-side only. The admin client disables autoRefreshToken and persistSession.',
    'Secure Storage: Files stored in Supabase Storage buckets. Downloads use time-limited signed URLs (60-second expiry).',
    'HTTPS Only: Enforced via Strict-Transport-Security header (max-age=31536000).',
    'Database Access Restrictions: All queries go through Prisma ORM (parameterised). No raw SQL. Connection string from environment variable.',
]
for b in bullets:
    doc.add_paragraph(b, style='List Bullet')

doc.add_paragraph('Implementation: src/lib/supabase.ts, src/lib/prisma.ts, .env.example')

# ============ SECTION 6: Input Validation ============
doc.add_heading('6. Input Validation Strategy', level=2)

doc.add_paragraph(
    'Every API endpoint validates its input using Zod schemas before any business logic executes. '
    'This is a defense-in-depth approach with multiple layers:'
)

doc.add_heading('6.1 Zod Schema Validation', level=3)
bullets = [
    'Registration: Student ID (alphanumeric, max 20), email (valid format), password (8-128 chars, complexity rules), graduation year (2020-2035).',
    'Login: Email + password with generic error messages to prevent enumeration.',
    'Threads: Title (5-200 chars), body (10-10000 chars), course code (regex validated).',
    'Notices: Title (5-200 chars), body (10-50000 chars), category (ACADEMIC|CAREER|URGENT enum).',
    'Resources: Semester, course code, assessment type — all length-limited and format-checked.',
    'Search: Query (1-200 chars), type enum, limit (1-50).',
]
for b in bullets:
    doc.add_paragraph(b, style='List Bullet')

doc.add_heading('6.2 DOMPurify Sanitization', level=3)
doc.add_paragraph(
    'After Zod validation, all user-generated content is sanitized server-side using '
    'isomorphic-dompurify to strip malicious HTML. Two modes are used: sanitizeInput() '
    'strips ALL HTML (for plain text fields), and sanitizeRichContent() allows only safe '
    'formatting tags (b, i, em, strong, p, br, ul, ol, li, code, pre) with zero attributes.'
)
doc.add_paragraph('Implementation: src/lib/validators.ts, src/lib/sanitize.ts')

# ============ SECTION 7: Session Management ============
doc.add_heading('7. Session Management', level=2)

t = doc.add_table(rows=8, cols=2)
t.style = 'Light List Accent 1'
t.alignment = WD_TABLE_ALIGNMENT.CENTER
cells = t.rows[0].cells; cells[0].text = 'Property'; cells[1].text = 'Details'
cells = t.rows[1].cells; cells[0].text = 'Token Generation'; cells[1].text = '256-bit CSPRNG (crypto.randomBytes)'
cells = t.rows[2].cells; cells[0].text = 'Token Storage (DB)'; cells[1].text = 'SHA-256 hash only — prevents token theft via DB breach'
cells = t.rows[3].cells; cells[0].text = 'Token Storage (Client)'; cells[1].text = 'HttpOnly + Secure + SameSite=Strict cookie'
cells = t.rows[4].cells; cells[0].text = 'Expiry'; cells[1].text = '30-minute sliding window (refreshed on valid requests)'
cells = t.rows[5].cells; cells[0].text = 'Moderator IP Pinning'; cells[1].text = 'Session invalidated on IP change for MODERATOR accounts'
cells = t.rows[6].cells; cells[0].text = 'Token Rotation'; cells[1].text = 'All sessions deleted on role change (forces re-auth)'
cells = t.rows[7].cells; cells[0].text = 'Logout'; cells[1].text = 'Session deleted from DB + cookie cleared'

doc.add_paragraph()
doc.add_paragraph('Implementation: src/lib/auth.ts')

# ============ SECTION 8: File Upload Security ============
doc.add_heading('8. Secure File Upload Pipeline', level=2)

doc.add_paragraph(
    'The resource upload system implements a 5-step validation pipeline to prevent '
    'malicious file uploads (CWE-434):'
)

t = doc.add_table(rows=7, cols=3)
t.style = 'Light List Accent 1'
t.alignment = WD_TABLE_ALIGNMENT.CENTER
cells = t.rows[0].cells; cells[0].text = 'Step'; cells[1].text = 'Check'; cells[2].text = 'CWE Mitigated'
cells = t.rows[1].cells; cells[0].text = '1'; cells[1].text = 'File size <= 20 MB'; cells[2].text = 'DoS (oversized uploads)'
cells = t.rows[2].cells; cells[0].text = '2'; cells[1].text = 'Non-empty file'; cells[2].text = 'Edge case handling'
cells = t.rows[3].cells; cells[0].text = '3'; cells[1].text = 'MIME whitelist (PDF, DOCX, PPTX only)'; cells[2].text = 'CWE-434'
cells = t.rows[4].cells; cells[0].text = '4'; cells[1].text = 'Magic-byte verification (%PDF, PK headers)'; cells[2].text = 'Extension spoofing'
cells = t.rows[5].cells; cells[0].text = '5'; cells[1].text = 'Extension matches declared MIME'; cells[2].text = 'MIME mismatch'
cells = t.rows[6].cells; cells[0].text = '6'; cells[1].text = 'OpenXML structure validation (DOCX/PPTX)'; cells[2].text = 'ZIP bombs'

doc.add_paragraph()
doc.add_paragraph(
    'Files are renamed to UUID-based paths (uploads/<UUID>.<ext>) before storage to prevent '
    'path traversal attacks. Original filenames are preserved only in the database for display.'
)
doc.add_paragraph('Implementation: src/lib/fileValidation.ts, src/app/api/resources/route.ts')

# ============ SECTION 9: Audit Logging ============
doc.add_heading('9. Immutable Audit Logging', level=2)

doc.add_paragraph(
    'The system maintains an append-only, immutable audit log. No UPDATE or DELETE operations '
    'are exposed anywhere in the codebase for the AuditLog table. All security-relevant events '
    'are captured including login attempts, file uploads, role changes, and moderation actions. '
    'Only MODERATOR accounts can view the audit log via the admin panel.'
)
doc.add_paragraph('Implementation: src/lib/auditLog.ts, src/app/api/audit/route.ts')

# ============ SAVE ============
output_path = '/home/axis/ssdproject/cyber-archive/23i2060_23i2045_23i2040_SecurityDocumentation_CYA.docx'
doc.save(output_path)
print(f'Document saved to: {output_path}')
