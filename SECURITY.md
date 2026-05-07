# CYBER ARCHIVE — Security Implementation Documentation

**Secure Software Design — Spring 2026**
**Assignment 3: Secure Implementation & Code Submission**

**Team:** M. Omar Malik (23i-2060), Hammad Ahmed (23i-2045), Shaheer Shaban (23i-2040)

This document maps the security constraints defined in the SSD-02 UMLsec design to their concrete implementation in the CYBER ARCHIVE codebase.

---

## 1. Authentication & Session Management (NFR1, NFR2)

**Implementation:** `src/lib/auth.ts`, `src/app/api/auth/*/route.ts`

### Password Security
- **Hashing Algorithm:** bcrypt with a configurable work factor (minimum cost = 12, set via `BCRYPT_ROUNDS` env var).
- **Salting:** bcrypt generates a unique random salt per password automatically — no shared salts.
- **No Plaintext Storage:** The raw password is never stored; only the bcrypt hash (`$2b$12$...`) is persisted in the `passwordHash` column.
- **Verification:** Uses `bcrypt.compare()` which is timing-safe (constant-time comparison prevents timing attacks).

### Session Management
- **Token Generation:** 256-bit (32-byte) tokens generated using `crypto.randomBytes()` (CSPRNG). Exceeds the OWASP minimum of 128 bits.
- **Token Storage:** Only the SHA-256 hash of the token is stored in the database. A database breach does not leak session tokens.
- **Cookie Flags:**
  - `HttpOnly` — JavaScript cannot access the cookie (prevents XSS-based session theft).
  - `Secure` — Cookie only sent over HTTPS in production.
  - `SameSite=Strict` — Cookie not sent on cross-site requests (CSRF mitigation).
- **Session Expiry:** 30-minute sliding window. Each valid request refreshes the expiry timer. Expired sessions are deleted from the database immediately.
- **IP Pinning (Moderators):** Moderator sessions are bound to the originating IP address. An IP change invalidates the session immediately to prevent session hijacking.

### Brute-Force Protection
- **Account Lockout:** After 5 consecutive failed login attempts, the account is locked for 15 minutes (`lockedUntil` timestamp in the User table).
- **Rate Limiting:** Authentication endpoints are additionally rate-limited to 5 requests per 15 minutes per IP address (`src/lib/rateLimiter.ts`).
- **User Enumeration Prevention:** All login errors return the generic message "Invalid email or password" regardless of whether the email exists.

---

## 2. Role-Based Access Control — RBAC (NFR3)

**Implementation:** `src/lib/rbac.ts`

### Role Hierarchy
```
MODERATOR (3) > ELDER (2) > ALUMNI (1) > MEMBER (0)
```

### Enforcement
- **Middleware:** The `requireRole()` function is called at the top of every protected API route handler. It validates the session and checks the user's role against an explicit allow-list.
- **Exact Role Matching:** Uses an exact allow-list (not hierarchy-based) to prevent unintended privilege access.
- **Ownership Checks:** The `checkOwnership()` helper ensures users can only modify their own resources unless they are a MODERATOR.

### Chain-of-Authority (NFR10)
- **Re-authentication:** The role promotion API (`POST /api/roles/promote`) requires the promoter to confirm their password before execution.
- **Promotion Validation:**
  - Target role must be strictly higher than the user's current role.
  - MODERATOR role cannot be granted via the API (requires direct database action).
  - Only MODERATORs have authority to promote other users.
- **Session Invalidation:** After a role change, all existing sessions for the promoted user are deleted, forcing re-authentication to obtain a token reflecting the new role.

---

## 3. Input Validation & XSS Prevention (NFR4)

**Implementation:** `src/lib/validators.ts`, `src/lib/sanitize.ts`, `src/middleware.ts`

### Server-Side Validation
- **Zod Schemas:** Every API endpoint validates its input against a strict Zod schema before any processing occurs. Schemas enforce:
  - Type constraints (string, number, enum)
  - Length limits (e.g., password 8–128 chars, title 5–200 chars)
  - Format patterns (e.g., student ID must match `^[a-zA-Z0-9-]+$`)
  - Password complexity (uppercase, lowercase, digit, special character)
- **Malformed JSON Handling:** The `parseJsonBody()` helper catches JSON parse errors gracefully with a 400 response.

### Sanitization (CWE-79)
- **Plain Text Fields:** `sanitizeInput()` strips ALL HTML tags and attributes using DOMPurify (`isomorphic-dompurify`). Used for student IDs, names, course codes.
- **Rich Content Fields:** `sanitizeRichContent()` allows only safe formatting tags (`<b>`, `<i>`, `<em>`, `<strong>`, `<p>`, `<br>`, `<ul>`, `<ol>`, `<li>`, `<code>`, `<pre>`) with zero attributes. Used for thread/notice bodies.
- **All attributes stripped:** `onclick`, `style`, `href`, and all other attributes are removed to block attribute-based XSS.

### Security Headers (via Edge Middleware)
The `src/middleware.ts` file injects the following headers on every response:

| Header | Value | Purpose |
|--------|-------|---------|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; ...` | Restricts script/style/font/connect sources |
| `X-Frame-Options` | `DENY` | Prevents clickjacking (CWE-1021) |
| `X-Content-Type-Options` | `nosniff` | Prevents MIME-type sniffing |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Limits referrer leakage |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | Enforces HTTPS for 1 year |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Disables unnecessary APIs |
| `X-DNS-Prefetch-Control` | `off` | Privacy protection |

---

## 4. Cryptographic Notice Signing (NFR6)

**Implementation:** `src/lib/crypto.ts`, `src/app/api/notices/route.ts`

### Key Management
- **Key Generation:** RSA-2048 keypairs generated via `crypto.generateKeyPairSync()` during user registration.
- **Private Key Vault:** Private keys are encrypted using AES-256-GCM before database storage:
  - Encryption key derived from `KEY_VAULT_SECRET` using `crypto.scryptSync` (CPU-hard KDF).
  - Each encryption uses a random 128-bit IV.
  - A 128-bit GCM authentication tag is stored alongside the ciphertext.
  - Format: `iv:authTag:ciphertext` (all hex-encoded).
- **Public Key Storage:** PEM-encoded SPKI public keys are stored in plaintext in the `publicKey` column.

### Signing & Verification Flow
1. **Signing (POST /api/notices):** Server decrypts the author's private key → signs `title:body:category` with RSA-SHA256 → stores Base64 signature.
2. **Verification (GET /api/notices):** Server verifies the stored signature against the author's public key → returns `isCryptographicallyVerified: true/false`.
3. **Non-Repudiation:** A valid signature proves the notice was created by the holder of the private key and has not been tampered with.

---

## 5. Secure File Upload Pipeline (NFR7, NFR8, NFR9)

**Implementation:** `src/lib/fileValidation.ts`, `src/app/api/resources/route.ts`

### 5-Step Validation Pipeline

| Step | Check | CWE Mitigated |
|------|-------|---------------|
| 1 | **File size** — Hard cap of 20 MB | DoS via oversized uploads |
| 2 | **Empty file** — Rejects 0-byte uploads | Edge case handling |
| 3 | **MIME whitelist** — Only PDF, DOCX, PPTX accepted | CWE-434 (Unrestricted Upload) |
| 4 | **Magic-byte verification** — Reads raw file header bytes (`%PDF` = `0x25504446`, `PK` = `0x504B0304`) | Extension spoofing detection |
| 5 | **Extension match** — Ensures file extension matches declared MIME | MIME mismatch detection |
| 6 | **OpenXML structure** — For DOCX/PPTX: unzips and verifies required XML entries (`word/document.xml`, `ppt/presentation.xml`) | ZIP bomb / malicious archive detection |

### Storage Security
- **Path Traversal Prevention:** Files are renamed to `uploads/<UUID>.<ext>` before storage. Original filenames are kept in the database only for display.
- **Signed URLs:** File downloads generate Supabase signed URLs with 60-second expiry. Raw storage paths are never exposed to clients.
- **Trust-Based Moderation:** Users with trust score ≥ 5 get auto-approved uploads. All others require MODERATOR review (PENDING status).

---

## 6. Immutable Audit Logging (NFR12)

**Implementation:** `src/lib/auditLog.ts`, `src/app/api/audit/route.ts`

### Design Principles
- **Append-Only:** The codebase exposes only a `create` operation on the `AuditLog` table. No `UPDATE` or `DELETE` operations exist anywhere in the codebase.
- **Timestamped:** Every entry receives an automatic `createdAt` timestamp from the database.

### Events Logged

| Action | Trigger |
|--------|---------|
| `LOGIN_SUCCESS` | Successful authentication |
| `LOGIN_FAILED` | Failed login (with attempt count) |
| `LOGOUT` | User-initiated logout |
| `REGISTER` | New account creation |
| `FILE_UPLOAD` | Resource upload |
| `FILE_REVIEW` | Moderator approves/rejects a file |
| `FILE_QUARANTINED` | Moderator quarantines a malicious file |
| `ROLE_PROMOTE` | Role promotion with Chain-of-Authority |
| `ROLE_TRANSITION` | Automated Elder→Alumni transition |
| `NOTICE_CREATE` | New digitally signed notice |
| `THREAD_CREATE` | New discussion thread |
| `ANSWER_CREATE` | New thread answer |
| `ANSWER_VERIFY` | Moderator verifies an answer |
| `THREAD_CLOSED` / `THREAD_REOPENED` | Thread moderation |
| `THREAD_DELETE` | Thread deletion |
| `SESSION_ANOMALY` | IP change detected for Moderator |

### Access Control
- Only MODERATOR accounts can view the audit log via `GET /api/audit`.

---

## 7. Database Security (CWE-89)

**Implementation:** Entire codebase via Prisma ORM

- **Parameterised Queries:** By using Prisma ORM exclusively for all database interactions, every query uses parameterised statements by default. There are zero raw SQL queries in the codebase, completely eliminating the risk of SQL injection.
- **Connection Pooling:** A singleton Prisma client (`src/lib/prisma.ts`) prevents connection pool exhaustion during development hot reloads.
- **Credential Management:** The database connection string is loaded from the `DATABASE_URL` environment variable — no hardcoded credentials exist in the source code.

---

## 8. Rate Limiting (NFR2)

**Implementation:** `src/lib/rateLimiter.ts`

| Endpoint Category | Limit | Window |
|-------------------|-------|--------|
| Authentication (login/register) | 5 requests | 15 minutes |
| Search | 30 requests | 1 minute |
| General API | 30 requests | 1 minute |

- Uses an in-memory fixed-window counter strategy.
- Expired entries are garbage-collected every 5 minutes.

---

## 9. Open Redirect Prevention (CWE-601)

**Implementation:** `src/lib/redirects.ts`

- The `getSafeRedirectPath()` function validates all user-supplied redirect targets.
- Blocks absolute URLs and `//evil.com` patterns.
- Blocks redirects back to auth routes (prevents login loops).
- Falls back to the dashboard path if validation fails.

---

## 10. Cloud Security (Supabase)

- **Environment Variables:** All secrets stored in `.env.local` (gitignored). Template provided in `.env.example`.
- **Service Role Key:** The Supabase admin client uses the Service Role Key (server-side only). `autoRefreshToken` and `persistSession` are disabled.
- **Signed URLs:** File downloads use time-limited signed URLs (60-second expiry) generated server-side. Clients never receive raw storage paths.
- **HTTPS:** Enforced via HSTS header (`Strict-Transport-Security: max-age=31536000`).
