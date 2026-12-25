import "server-only";

import { neon } from "@neondatabase/serverless";
import { getNeonAuth } from "@/lib/neon/auth";

type AuthenticatedUser = {
  id: string;
  email: string;
  emailVerified: boolean;
};

export type UserAccess = {
  user_id: string;
  email: string;
  status: "pending" | "approved" | "rejected";
  role: "user" | "admin";
};

function parseUserAccessRows(rows: Record<string, unknown>[]): UserAccess[] {
  return rows.map((row) => {
    const { user_id, email, status, role } = row;
    if (
      typeof user_id !== "string" ||
      typeof email !== "string" ||
      (status !== "pending" && status !== "approved" && status !== "rejected") ||
      (role !== "user" && role !== "admin")
    ) {
      throw new Error("The account access table returned an invalid record.");
    }

    return { user_id, email, status, role };
  });
}

function getSql() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Set DATABASE_URL before accessing account approvals.");
  }

  return neon(connectionString);
}

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

export async function ensureUserAccess(user: AuthenticatedUser): Promise<UserAccess | null> {
  if (!user.emailVerified) return null;
  const sql = getSql();
  const email = user.email.trim().toLowerCase();
  const bootstrapAdminEmail = process.env.NEON_BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();

  await sql`
    INSERT INTO app_private.user_access (user_id, email, status, role)
    VALUES (${user.id}, ${email}, 'pending', 'user')
    ON CONFLICT (user_id) DO NOTHING
  `;

  if (bootstrapAdminEmail && email === bootstrapAdminEmail) {
    await sql`
      UPDATE app_private.user_access
      SET email = ${email}, status = 'approved', role = 'admin'
      WHERE user_id = ${user.id}
    `;
  }

  const rows = await sql`
    SELECT user_id, email, status, role
    FROM app_private.user_access
    WHERE user_id = ${user.id}
    LIMIT 1
  `;
  return parseUserAccessRows(rows)[0] ?? null;
}

export async function listPendingAccess(): Promise<UserAccess[]> {
  const sql = getSql();
  const rows = await sql`
    SELECT user_id, email, status, role
    FROM app_private.user_access
    WHERE status = 'pending' AND role = 'user'
    ORDER BY created_at ASC
  `;
  return parseUserAccessRows(rows);
}

export async function setUserAccess(
  userId: string,
  status: "approved" | "rejected",
) {
  const sql = getSql();
  return sql`
    UPDATE app_private.user_access
    SET status = ${status}
    WHERE user_id = ${userId} AND role = 'user'
    RETURNING user_id
  `;
}

export async function requireApprovedUser() {
  const { data, error } = await getNeonAuth().getSession();
  if (error) {
    throw new Error(`Unable to verify the current session (${error.code}).`);
  }
  if (!data?.user) return null;

  const access = await ensureUserAccess(data.user);
  if (!access || access.status !== "approved") return null;

  return { user: data.user, access };
}

export async function requireAdmin() {
  const approved = await requireApprovedUser();
  if (approved?.access.role !== "admin") return null;
  return approved;
}
