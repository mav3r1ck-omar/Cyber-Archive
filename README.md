# CYBER ARCHIVE

**Secure Software Design — Spring 2026**
**Assignment 3: Secure Implementation & Code Submission**

**Team:** M. Omar Malik (23i-2060), Hammad Ahmed (23i-2045), Shaheer Shaban (23i-2040)

CYBER ARCHIVE is a secure university knowledge-sharing platform built for the FAST-NUCES Computer Science department. It allows students to post discussion threads, share past papers and resources, and view cryptographically signed notices — all within a security-first architecture.

---

## Security Features Overview

This application implements the security constraints from the UMLsec design (Assignment 2 / SSD-02):

| Feature | Implementation |
|---------|---------------|
| Password Hashing | bcrypt (cost factor 12, auto-salted) |
| Session Tokens | 256-bit CSPRNG, SHA-256 hashed in DB |
| Cookie Security | HttpOnly, Secure, SameSite=Strict |
| Brute-Force Protection | 5 failed attempts → 15-minute lockout |
| RBAC | 4-tier hierarchy (MODERATOR > ELDER > ALUMNI > MEMBER) |
| SQL Injection | Prisma ORM (100% parameterised queries) |
| XSS Prevention | DOMPurify server-side sanitization |
| CSRF Protection | SameSite=Strict cookies |
| File Upload Security | Magic-byte validation, MIME whitelist, ZIP structure inspection |
| Cryptographic Signing | RSA-2048 notice signatures, AES-256-GCM key vault |
| Audit Logging | Immutable append-only log (no UPDATE/DELETE) |
| Security Headers | CSP, HSTS, X-Frame-Options, X-Content-Type-Options via middleware |
| Rate Limiting | General (30/min) + Auth-specific (5/15min) |

See `SECURITY.md` for a comprehensive breakdown of each feature.

---

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript (strict mode) |
| Database | PostgreSQL (Supabase) |
| ORM | Prisma |
| Auth | Custom (bcrypt + CSPRNG session cookies) |
| Storage | Supabase Storage (signed URLs) |
| Sanitization | isomorphic-dompurify |
| Validation | Zod |
| Crypto | Node.js `crypto` (RSA-2048, AES-256-GCM) |

---

## How to Run Locally

### 1. Prerequisites
- Node.js (v18+)
- npm or pnpm
- A PostgreSQL instance (local or [Supabase](https://supabase.com) free tier)

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Variables
Copy the example environment file and fill in your values:
```bash
cp .env.example .env.local
```

Required variables (see `.env.example` for full documentation):
- `DATABASE_URL` — PostgreSQL connection string
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service role key
- `KEY_VAULT_SECRET` — 256-bit hex secret for AES-256-GCM key encryption
- `CRON_KEY` — Secret for automated Elder→Alumni transition endpoint

Generate secure secrets with:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Database Setup
Push the Prisma schema to your database:
```bash
npx prisma db push
```

Seed the default Moderator account:
```bash
npm run seed
```

Default Moderator credentials:
- Email: `admin@cyberarchive.edu`
- Password: `AdminP@ssw0rd2026!`

### 5. Start Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 6. Production Build
```bash
npm run build
npm start
```

---

## Folder Structure

```
cyber-archive/
├── prisma/
│   ├── schema.prisma         # Database schema (Users, Sessions, Threads, etc.)
│   └── seed.ts               # Default Moderator seeding script
├── src/
│   ├── app/
│   │   ├── api/              # 15 secure API route handlers
│   │   │   ├── auth/         # Login, Register, Logout, Session
│   │   │   ├── threads/      # CRUD + answers
│   │   │   ├── notices/      # Digitally signed notices
│   │   │   ├── resources/    # Upload, download, review pipeline
│   │   │   ├── roles/        # Role promotion with re-auth
│   │   │   ├── users/        # User management + trust scores
│   │   │   ├── audit/        # Immutable audit log viewer
│   │   │   ├── search/       # Global search with rate limiting
│   │   │   ├── cron/         # Automated Elder→Alumni transitions
│   │   │   └── answers/      # Answer verification
│   │   ├── (main)/           # Authenticated pages
│   │   │   ├── page.tsx      # Dashboard
│   │   │   ├── threads/      # Thread listing & detail
│   │   │   ├── notices/      # Notice board
│   │   │   ├── resources/    # Resource repository
│   │   │   └── admin/        # Moderator admin panel
│   │   ├── login/            # Login page
│   │   └── register/         # Registration page
│   ├── components/           # Reusable UI (Sidebar)
│   ├── lib/                  # Core security modules
│   │   ├── auth.ts           # Session management, bcrypt, lockout
│   │   ├── rbac.ts           # Role-based access control
│   │   ├── crypto.ts         # RSA-2048 + AES-256-GCM key vault
│   │   ├── sanitize.ts       # DOMPurify XSS prevention
│   │   ├── fileValidation.ts # Magic-byte MIME inspection
│   │   ├── validators.ts     # Zod input schemas
│   │   ├── auditLog.ts       # Immutable append-only logging
│   │   ├── rateLimiter.ts    # Sliding window rate limiter
│   │   ├── apiValidation.ts  # JSON/query param parsing
│   │   ├── redirects.ts      # Open-redirect prevention
│   │   ├── prisma.ts         # DB client singleton
│   │   └── supabase.ts       # Storage client
│   └── middleware.ts         # Security headers (CSP, HSTS, etc.)
├── .env.example              # Environment variable template
├── README.md                 # This file
└── SECURITY.md               # Security features documentation
```

---

## Deliverables Checklist (Assignment 3)

- [x] Implementation based on UMLsec design (Assignment 2)
- [x] Secure coding principles (validation, hashing, encryption, error handling)
- [x] API security (session auth, RBAC, rate limiting, input validation, secure headers)
- [x] Cloud security (env vars, no hardcoded secrets, IAM, secure storage)
- [x] Clean folder structure
- [x] Code quality (indentation, meaningful names, modular design, no hardcoded creds)
- [x] File-level and function-level commenting (JSDoc with security annotations)
- [x] README.md (this file)
- [x] Security documentation (SECURITY.md)
- [x] .env.example
