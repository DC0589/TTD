import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

const connectionString = process.env.NEON_MIGRATION_DATABASE_URL;
if (!connectionString) {
  throw new Error("NEON_MIGRATION_DATABASE_URL is required to run migrations.");
}

const migrationDirectory = fileURLToPath(new URL("../neon/migrations/", import.meta.url));
const migrationFiles = (await readdir(migrationDirectory))
  .filter((file) => /^\d{3,}_[a-z0-9_-]+\.sql$/.test(file))
  .sort();

if (migrationFiles.length === 0) {
  throw new Error("No SQL migration files were found.");
}

const client = new Client({ connectionString });
await client.connect();

try {
  await client.query("CREATE SCHEMA IF NOT EXISTS app_private");
  await client.query(`
    CREATE TABLE IF NOT EXISTS app_private.schema_migrations (
      version text PRIMARY KEY,
      checksum char(64) NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  await client.query("REVOKE ALL ON app_private.schema_migrations FROM PUBLIC");

  for (const file of migrationFiles) {
    const migration = await readFile(new URL(`../neon/migrations/${file}`, import.meta.url), "utf8");
    const checksum = createHash("sha256").update(migration).digest("hex");

    await client.query("BEGIN");
    try {
      await client.query("SELECT pg_advisory_xact_lock(713452680125)");
      const result = await client.query(
        "SELECT checksum FROM app_private.schema_migrations WHERE version = $1",
        [file],
      );
      const appliedChecksum = result.rows[0]?.checksum;

      if (appliedChecksum) {
        if (appliedChecksum !== checksum) {
          throw new Error(
            `Migration ${file} has changed since it was applied. Add a new migration instead.`,
          );
        }
        await client.query("COMMIT");
        console.log(`Already applied: ${file}`);
        continue;
      }

      await client.query(migration);
      await client.query(
        "INSERT INTO app_private.schema_migrations (version, checksum) VALUES ($1, $2)",
        [file, checksum],
      );
      await client.query("COMMIT");
      console.log(`Applied: ${file}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }
} finally {
  await client.end();
}
