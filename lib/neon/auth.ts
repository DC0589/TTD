import "server-only";

import { createNeonAuth } from "@neon/auth/next/server";

export function isNeonAuthConfigured() {
  return Boolean(
    process.env.NEON_AUTH_BASE_URL &&
      process.env.NEON_AUTH_COOKIE_SECRET &&
      process.env.NEON_AUTH_COOKIE_SECRET.length >= 32,
  );
}

export function getNeonAuth() {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;

  if (!baseUrl || !secret || secret.length < 32) {
    throw new Error(
      "Set NEON_AUTH_BASE_URL and a 32-character NEON_AUTH_COOKIE_SECRET before using authentication.",
    );
  }

  return createNeonAuth({
    baseUrl,
    cookies: {
      secret,
      sessionDataTtl: 60,
    },
  });
}
