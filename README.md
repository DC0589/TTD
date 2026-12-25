# Darshan Desk

A private pilgrim profile manager and guided assistant for preparing TTD Special Entry Darshan bookings. It helps users keep their own traveler details together, then links to the official TTD portal. It does **not** automate TTD login, CAPTCHA/queues, booking submission, OTP, or payment.

## Features

- App-managed email/password accounts with verified email and administrator approval before profile access.
- Passwords are salted and hashed with Node.js scrypt; raw passwords are never stored.
- Opaque, random session tokens are stored as SHA-256 hashes and issued in HTTP-only, secure, same-site cookies.
- Email verification and password reset use single-use, expiring tokens stored only as hashes.
- Sign-in and email-token requests have database-backed rate limits.
- Pilgrim profile details are isolated by PostgreSQL row-level security and encrypted with AES-256-GCM before storage.
- The app never collects TTD passwords, OTPs, payment card numbers, or CVVs.

## Requirements

- Node.js 20.9 or newer
- A Neon PostgreSQL project
- An SMTP account for verification and password-reset email
- A Vercel project for hosted deployment

## Neon database setup

1. In Neon, open **SQL Editor** for the correct project/database and run [`neon/migrations/001_create_pilgrims_and_access.sql`](./neon/migrations/001_create_pilgrims_and_access.sql). This creates:
   - `app_private.users`, storing account email, name, scrypt password hash, verification status, approval status, and role.
   - Private sessions, verification-token, password-reset-token, and rate-limit tables.
   - `public.pilgrims`, protected with row-level security.

   The migration is safe to rerun. If you previously ran the older migration, its unused `app_private.user_access` table is left in place; it is not used by this version.

2. Create a restricted database role named `darshan_app` in Neon’s **Roles** page. Give it a strong, unique password. Do not use the database owner role as the application connection.

3. In the SQL Editor, grant that role only the application permissions:

   ```sql
   grant usage on schema app_private to darshan_app;
   grant select, insert, update, delete on
     app_private.users,
     app_private.sessions,
     app_private.email_verification_tokens,
     app_private.password_reset_tokens,
     app_private.auth_rate_limits
     to darshan_app;
   grant usage on schema public to darshan_app;
   grant select, insert, delete on public.pilgrims to darshan_app;
   ```

   The pilgrim RLS policies use a transaction-local user ID set by server-only code. Do not expose the `darshan_app` connection string to the browser or grant it to other users.

## Environment setup

Copy `.env.example` to `.env.local` for local development. Configure these values:

- `APP_BASE_URL`: `http://localhost:3000` locally; use your HTTPS Vercel domain in production.
- `DATABASE_URL`: in Neon, click **Connect**, select the correct branch, database, and `darshan_app` role, then copy its connection string.
- `BOOTSTRAP_ADMIN_EMAIL`: the email address for the first administrator. Keep this set until that account has verified its email.
- `PILGRIM_ID_ENCRYPTION_KEY`: generate with `openssl rand -base64 32`. Back it up securely; losing it makes encrypted profile details unrecoverable.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`: use the SMTP settings from your email provider. Port `587` uses STARTTLS; port `465` uses implicit TLS.

Generate the encryption key locally in Terminal. Never put secrets in source code, prefix them with `NEXT_PUBLIC_`, or send them in chat.

Install and run locally:

```bash
npm install
npm run dev
```

Sign up using the bootstrap administrator email and verify it through the email link. On verification, that account becomes the initial administrator. Other verified sign-ups remain pending until an admin approves them. Users sign in with their email address and password.

## Deploy to Vercel

In **Project Settings → Environment Variables**, add all nine values from `.env.example` for Production (and Preview if needed). Use the production HTTPS domain for `APP_BASE_URL`. Redeploy after changing environment variables.

Do not commit `.env.local`, database URLs, SMTP credentials, or the encryption key. `.gitignore` ignores `.env*` files except `.env.example`.

## Sensitive-data operations

- `DATABASE_URL` and SMTP credentials are server-only. Profile SQL always uses the authenticated user ID and the database enforces ownership through RLS.
- Password-reset requests respond generically whether or not an account exists. Passwords are never logged or returned to the browser.
- Ask pilgrims for permission before storing personal details. Delete profiles when no longer needed and limit Neon/Vercel access to trusted administrators.
- Card details and OTPs belong only in the official TTD/payment flow; this app does not store or transmit them.

## Validation

```bash
npm run lint
npm run build
```
