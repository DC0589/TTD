import "server-only";

import { getDatabase } from "@/lib/neon/db";

export type StoredPilgrim = {
  id: string;
  full_name: string;
  details_ciphertext: string;
  created_at: string | Date;
};

function parsePilgrims(rows: Record<string, unknown>[]): StoredPilgrim[] {
  return rows.map((row) => {
    const { id, full_name, details_ciphertext, created_at } = row;
    if (
      typeof id !== "string" ||
      typeof full_name !== "string" ||
      typeof details_ciphertext !== "string" ||
      (typeof created_at !== "string" && !(created_at instanceof Date))
    ) {
      throw new Error("The pilgrim table returned an invalid record.");
    }
    return { id, full_name, details_ciphertext, created_at };
  });
}

export async function listPilgrimsForUser(userId: string) {
  const db = getDatabase();
  const [, rows] = await db.transaction([
    db`SELECT set_config('app.user_id', ${userId}, true)`,
    db`
      SELECT id::text AS id, full_name, details_ciphertext, created_at
      FROM public.pilgrims
      ORDER BY created_at DESC
    `,
  ]);
  return parsePilgrims(rows);
}

export async function createPilgrimForUser(
  userId: string,
  fullName: string,
  detailsCiphertext: string,
) {
  const db = getDatabase();
  const [, rows] = await db.transaction([
    db`SELECT set_config('app.user_id', ${userId}, true)`,
    db`
      INSERT INTO public.pilgrims (owner_id, full_name, details_ciphertext)
      VALUES (${userId}, ${fullName}, ${detailsCiphertext})
      RETURNING id
    `,
  ]);
  return rows.length > 0;
}

export async function deletePilgrimForUser(userId: string, pilgrimId: string) {
  const db = getDatabase();
  const [, rows] = await db.transaction([
    db`SELECT set_config('app.user_id', ${userId}, true)`,
    db`
      DELETE FROM public.pilgrims
      WHERE id = ${pilgrimId} AND owner_id = ${userId}
      RETURNING id
    `,
  ]);
  return rows.length > 0;
}

export async function getPilgrimIdForUser(userId: string, pilgrimId: string) {
  const db = getDatabase();
  const [, rows] = await db.transaction([
    db`SELECT set_config('app.user_id', ${userId}, true)`,
    db`
      SELECT details_ciphertext
      FROM public.pilgrims
      WHERE id = ${pilgrimId} AND owner_id = ${userId}
      LIMIT 1
    `,
  ]);
  const ciphertext: unknown = rows[0]?.details_ciphertext;
  if (typeof ciphertext !== "string") return null;
  return ciphertext;
}
