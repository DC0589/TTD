# Darshan Desk

A private pilgrim profile manager and guided assistant for preparing TTD Special Entry Darshan bookings. It helps users keep their own traveler details together, then links to the official TTD portal. It does **not** automate TTD login, CAPTCHA/queues, booking submission, OTP, or payment.

## Features

- Neon Auth email/password sign-up and sign-in, with email verification and administrator approval before profile access.
- Per-user pilgrim profiles protected by Neon Data API row-level security.
- Date of birth, contact number, ID type, and government ID number encrypted with AES-256-GCM in the server before storage.
- Full government ID is hidden by default and can be revealed on demand by its owner.
- Traveler selection and a non-binding fee estimate help prepare the booking. Users complete all booking steps on the official TTD site.
- No TTD password, OTP, payment card number, or CVV is collected or stored.

## Requirements

- Node.js 20.9 or newer
- A Neon project with Neon Auth and the Data API enabled
- A Vercel project for hosted deployment

## Neon setup

1. Create a Neon project and enable **Neon Auth** and the **Data API** for the database used by this application. Configure email/password sign-in and require email verification. For production verification emails, configure a reliable SMTP provider in Neon Auth.

2. Apply [`neon/migrations/001_create_pilgrims_and_access.sql`](./neon/migrations/001_create_pilgrims_and_access.sql) in the Neon SQL Editor using a database owner/migration account. The migration creates:
   - `public.pilgrims`, exposed through the Data API with owner-based RLS.
   - `app_private.user_access`, which stores application approval state outside the Data API.

3. Create a restricted database role for the application server rather than using the database owner credentials in the running app. After applying the migration, grant it access to the approval table:

   ```sql
   create role darshan_app login password 'use-a-unique-strong-password';
   grant usage on schema app_private to darshan_app;
   grant select, insert, update on app_private.user_access to darshan_app;
   ```

   Use this role's connection string for `DATABASE_URL`. Keep it server-only; never prefix it with `NEXT_PUBLIC_`. Store the password in a secret manager and rotate it if exposed.

4. Copy `.env.example` to `.env.local`, then configure:
   - `NEON_AUTH_BASE_URL`: the auth URL shown in the Neon Auth settings.
   - `NEON_AUTH_COOKIE_SECRET`: a new random secret of at least 32 characters. Generate one with `openssl rand -base64 32`.
   - `NEON_DATA_API_URL`: the Neon Data API REST URL for the same database.
   - `DATABASE_URL`: the restricted server-role connection string from step 3.
   - `NEON_BOOTSTRAP_ADMIN_EMAIL`: the email address that will become the initial administrator after it signs up and verifies its email.
   - `PILGRIM_ID_ENCRYPTION_KEY`: generate a fresh key with `openssl rand -base64 32`.

5. Install and run locally:

   ```bash
   npm install
   npm run dev
   ```

6. Sign up using the configured bootstrap administrator email and verify the email address. Sign in again; the app will provision that verified account as the administrator. Once the administrator has approved any other verified sign-ups, they can access their own profiles. Keep `NEON_BOOTSTRAP_ADMIN_EMAIL` server-only and do not share the account.

## Deploy to Vercel

Import the repository into Vercel and add all six environment variables from `.env.example` under **Project Settings → Environment Variables** for each environment that should run the app. `NEON_AUTH_COOKIE_SECRET` and the encryption key must also be available during the build. Add the deployed application origin to Neon Auth's trusted/allowed origins and verification callback settings. Apply the SQL migration before inviting users to sign up.

Do not commit `.env.local`, database URLs, auth secrets, or the encryption key.

## Sensitive-data operations

- Losing `PILGRIM_ID_ENCRYPTION_KEY` makes existing encrypted profile details unrecoverable. Back it up securely; rotating it requires a planned decrypt/re-encrypt migration while the old key is still available.
- Only Neon Auth sessions and the per-user Data API token are used for profile operations. The app server's database connection string is used only for approval state and is never sent to the browser.
- RLS restricts profile reads, inserts, and deletes to the authenticated owner. Server actions also check approval before every profile operation.
- Ask pilgrims for permission before storing their personal details. Delete profiles when they are no longer needed, and limit Vercel/Neon project access to trusted administrators.
- Card details and OTPs must be entered only into the official TTD/payment flow. The app does not store or transmit them.

## Validation

```bash
npm run lint
npm run build
```
