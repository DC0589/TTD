import "server-only";

import { getDatabase } from "@/lib/neon/db";
import { hashPassword, verifyPassword } from "@/lib/auth/passwords";
import { createToken, hashRateLimitKey, hashToken } from "@/lib/auth/tokens";
import { getCurrentUser, type AppUser } from "@/lib/auth/session";

type AccountWithPassword = AppUser & {
  password_hash: string;
};

export type AccessRequest = {
  id: string;
  email: string;
  name: string;
};

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function accountFromRow(row: Record<string, unknown> | undefined): AccountWithPassword | null {
  if (!row) return null;
  const { id, name, email, password_hash, email_verified_at, status, role } = row;
  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof password_hash !== "string" ||
    (email_verified_at !== null &&
      typeof email_verified_at !== "string" &&
      !(email_verified_at instanceof Date)) ||
    (status !== "pending" && status !== "approved" && status !== "rejected") ||
    (role !== "user" && role !== "admin")
  ) {
    throw new Error("The account table returned an invalid user record.");
  }

  return { id, name, email, password_hash, email_verified_at, status, role };
}

export async function consumeRateLimit(scope: string, value: string, limit: number) {
  const db = getDatabase();
  await db`
    DELETE FROM app_private.auth_rate_limits
    WHERE window_started_at < now() - interval '1 day'
  `;
  const rows = await db`
    INSERT INTO app_private.auth_rate_limits (key_hash, window_started_at, attempts)
    VALUES (${hashRateLimitKey(scope, value)}, now(), 1)
    ON CONFLICT (key_hash) DO UPDATE
    SET
      attempts = CASE
        WHEN app_private.auth_rate_limits.window_started_at < now() - interval '15 minutes'
          THEN 1
        ELSE app_private.auth_rate_limits.attempts + 1
      END,
      window_started_at = CASE
        WHEN app_private.auth_rate_limits.window_started_at < now() - interval '15 minutes'
          THEN now()
        ELSE app_private.auth_rate_limits.window_started_at
      END
    RETURNING attempts
  `;
  const attempts: unknown = rows[0]?.attempts;
  if (typeof attempts !== "number") {
    throw new Error("Unable to update the authentication rate limit.");
  }
  return attempts <= limit;
}

export async function clearRateLimit(scope: string, value: string) {
  await getDatabase()`
    DELETE FROM app_private.auth_rate_limits
    WHERE key_hash = ${hashRateLimitKey(scope, value)}
  `;
}

export async function createUnverifiedAccount(
  name: string,
  emailInput: string,
  password: string,
) {
  const email = normalizeEmail(emailInput);
  if (!isValidEmail(email)) return null;

  const passwordHash = await hashPassword(password);
  const token = createToken();
  const rows = await getDatabase()`
    WITH new_user AS (
      INSERT INTO app_private.users (name, email, password_hash)
      VALUES (${name}, ${email}, ${passwordHash})
      ON CONFLICT (email) DO NOTHING
      RETURNING id
    )
    INSERT INTO app_private.email_verification_tokens (user_id, token_hash, expires_at)
    SELECT id, ${hashToken(token)}, now() + interval '24 hours'
    FROM new_user
    RETURNING user_id::text AS user_id
  `;

  return rows.length ? token : null;
}

export async function createVerificationToken(emailInput: string) {
  const email = normalizeEmail(emailInput);
  if (!isValidEmail(email)) return null;

  const token = createToken();
  const rows = await getDatabase()`
    INSERT INTO app_private.email_verification_tokens (user_id, token_hash, expires_at)
    SELECT id, ${hashToken(token)}, now() + interval '24 hours'
    FROM app_private.users
    WHERE email = ${email} AND email_verified_at IS NULL
    ON CONFLICT (user_id) DO UPDATE
    SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at
    RETURNING user_id
  `;

  return rows.length ? token : null;
}

export async function verifyEmailToken(token: string) {
  const bootstrapEmail = normalizeEmail(process.env.BOOTSTRAP_ADMIN_EMAIL ?? "");
  const rows = await getDatabase()`
    WITH consumed AS (
      DELETE FROM app_private.email_verification_tokens
      WHERE token_hash = ${hashToken(token)} AND expires_at > now()
      RETURNING user_id
    )
    UPDATE app_private.users AS u
    SET
      email_verified_at = now(),
      status = CASE WHEN u.email = ${bootstrapEmail} THEN 'approved' ELSE 'pending' END,
      role = CASE WHEN u.email = ${bootstrapEmail} THEN 'admin' ELSE 'user' END,
      updated_at = now()
    FROM consumed
    WHERE u.id = consumed.user_id AND u.email_verified_at IS NULL
    RETURNING u.id::text AS id
  `;
  return rows.length > 0;
}

export async function authenticatePassword(emailInput: string, password: string) {
  const email = normalizeEmail(emailInput);
  const rows = isValidEmail(email)
    ? await getDatabase()`
        SELECT
          id::text AS id,
          name,
          email,
          password_hash,
          email_verified_at,
          status,
          role
        FROM app_private.users
        WHERE email = ${email}
        LIMIT 1
      `
    : [];
  const account = accountFromRow(rows[0]);
  if (!(await verifyPassword(password, account?.password_hash ?? null))) return null;

  return account;
}

export async function createPasswordResetToken(emailInput: string) {
  const email = normalizeEmail(emailInput);
  if (!isValidEmail(email)) return null;

  const token = createToken();
  const rows = await getDatabase()`
    INSERT INTO app_private.password_reset_tokens (user_id, token_hash, expires_at)
    SELECT id, ${hashToken(token)}, now() + interval '1 hour'
    FROM app_private.users
    WHERE email = ${email} AND email_verified_at IS NOT NULL
    ON CONFLICT (user_id) DO UPDATE
    SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at
    RETURNING user_id
  `;
  return rows.length ? token : null;
}

export async function resetPasswordWithToken(token: string, password: string) {
  const passwordHash = await hashPassword(password);
  const rows = await getDatabase()`
    WITH consumed AS (
      DELETE FROM app_private.password_reset_tokens
      WHERE token_hash = ${hashToken(token)} AND expires_at > now()
      RETURNING user_id
    ),
    updated AS (
      UPDATE app_private.users AS u
      SET password_hash = ${passwordHash}, updated_at = now()
      FROM consumed
      WHERE u.id = consumed.user_id AND u.email_verified_at IS NOT NULL
      RETURNING u.id
    ),
    revoked AS (
      DELETE FROM app_private.sessions AS s
      USING updated
      WHERE s.user_id = updated.id
      RETURNING s.user_id
    )
    SELECT id::text AS id FROM updated
  `;
  return rows.length > 0;
}

export async function getPendingAccessRequests(): Promise<AccessRequest[]> {
  const rows = await getDatabase()`
    SELECT id::text AS id, email, name
    FROM app_private.users
    WHERE email_verified_at IS NOT NULL
      AND status = 'pending'
      AND role = 'user'
    ORDER BY created_at ASC
  `;
  return rows.map((row) => {
    const { id, email, name } = row;
    if (typeof id !== "string" || typeof email !== "string" || typeof name !== "string") {
      throw new Error("The account table returned an invalid access request.");
    }
    return { id, email, name };
  });
}

export async function updateAccountAccess(
  userId: string,
  status: "approved" | "rejected",
) {
  return getDatabase()`
    UPDATE app_private.users
    SET status = ${status}, updated_at = now()
    WHERE id = ${userId} AND role = 'user' AND email_verified_at IS NOT NULL
    RETURNING id::text AS id
  `;
}

export async function requireApprovedUser() {
  const user = await getCurrentUser();
  if (!user || !user.email_verified_at || user.status !== "approved") return null;
  return user;
}

export async function requireAdmin() {
  const user = await requireApprovedUser();
  if (user?.role !== "admin") return null;
  return user;
}
