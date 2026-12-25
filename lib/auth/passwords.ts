import "server-only";

import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = {
  N: 16_384,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024,
};
const DUMMY_SALT = Buffer.from("darshan-desk-dummy-auth-salt");

function deriveKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, SCRYPT_OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export function isValidPassword(password: string) {
  return password.length >= 12 && password.length <= 128;
}

export async function hashPassword(password: string) {
  if (!isValidPassword(password)) {
    throw new Error("Passwords must be between 12 and 128 characters.");
  }

  const salt = randomBytes(16);
  const derived = await deriveKey(password, salt);
  return [
    "scrypt",
    SCRYPT_OPTIONS.N,
    SCRYPT_OPTIONS.r,
    SCRYPT_OPTIONS.p,
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join("$");
}

export async function verifyPassword(password: string, encoded: string | null) {
  if (!encoded) {
    await deriveKey(password, DUMMY_SALT);
    return false;
  }

  const parts = encoded.split("$");
  if (
    parts.length !== 6 ||
    parts[0] !== "scrypt" ||
    parts[1] !== String(SCRYPT_OPTIONS.N) ||
    parts[2] !== String(SCRYPT_OPTIONS.r) ||
    parts[3] !== String(SCRYPT_OPTIONS.p)
  ) {
    await deriveKey(password, DUMMY_SALT);
    return false;
  }

  const salt = Buffer.from(parts[4], "base64url");
  const expected = Buffer.from(parts[5], "base64url");
  if (salt.length !== 16 || expected.length !== KEY_LENGTH) {
    await deriveKey(password, DUMMY_SALT);
    return false;
  }

  const actual = await deriveKey(password, salt);
  return timingSafeEqual(actual, expected);
}
