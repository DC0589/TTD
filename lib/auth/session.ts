import "server-only";

import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { getDatabase } from "@/lib/neon/db";
import { hashToken } from "@/lib/auth/tokens";

const SESSION_COOKIE =
  process.env.NODE_ENV === "production" ? "__Host-darshan_session" : "darshan_session";
const SESSION_SECONDS = 60 * 60 * 24 * 7;

export type AppUser = {
  id: string;
  name: string;
  email: string;
  email_verified_at: string | Date | null;
  status: "pending" | "approved" | "rejected";
  role: "user" | "admin";
};

function parseUser(row: Record<string, unknown> | undefined): AppUser | null {
  if (!row) return null;
  const { id, name, email, email_verified_at, status, role } = row;
  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    typeof email !== "string" ||
    (email_verified_at !== null &&
      typeof email_verified_at !== "string" &&
      !(email_verified_at instanceof Date)) ||
    (status !== "pending" && status !== "approved" && status !== "rejected") ||
    (role !== "user" && role !== "admin")
  ) {
    throw new Error("The account table returned an invalid user record.");
  }

  return { id, name, email, email_verified_at, status, role };
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;

  const tokenHash = hashToken(token);
  const rows = await getDatabase()`
    SELECT
      u.id::text AS id,
      u.name,
      u.email,
      u.email_verified_at,
      u.status,
      u.role
    FROM app_private.sessions AS s
    JOIN app_private.users AS u ON u.id = s.user_id
    WHERE s.token_hash = ${tokenHash}
      AND s.expires_at > now()
    LIMIT 1
  `;
  const user = parseUser(rows[0]);
  if (!user) {
    await getDatabase()`
      DELETE FROM app_private.sessions
      WHERE token_hash = ${tokenHash} AND expires_at <= now()
    `;
  }
  return user;
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000);
  const tokenHash = hashToken(token);
  const db = getDatabase();
  await db`
    DELETE FROM app_private.sessions
    WHERE expires_at <= now()
  `;
  await db`
    INSERT INTO app_private.sessions (user_id, token_hash, expires_at)
    VALUES (${userId}, ${tokenHash}, ${expiresAt.toISOString()})
  `;

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
    expires: expiresAt,
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    await getDatabase()`
      DELETE FROM app_private.sessions
      WHERE token_hash = ${hashToken(token)}
    `;
  }
  cookieStore.delete(SESSION_COOKIE);
}
