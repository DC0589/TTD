import "server-only";

import { fetchWithToken, NeonPostgrestClient } from "@neon/postgrest-js";
import { getNeonAuth } from "@/lib/neon/auth";

export async function createDataApiClient() {
  const dataApiUrl = process.env.NEON_DATA_API_URL;
  if (!dataApiUrl) {
    throw new Error("Set NEON_DATA_API_URL before accessing pilgrim profiles.");
  }

  const auth = getNeonAuth();
  const { data, error } = await auth.token();
  if (error) {
    throw new Error(`Unable to retrieve a database access token (${error.code}).`);
  }
  if (!data?.token) {
    throw new Error("No authenticated database access token is available.");
  }

  return new NeonPostgrestClient({
    dataApiUrl,
    options: {
      db: { schema: "public" },
      global: {
        fetch: fetchWithToken(async () => data.token),
      },
    },
  });
}

export function isDataApiConfigured() {
  return Boolean(process.env.NEON_DATA_API_URL);
}
