import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export type PilgrimDetails = {
  dateOfBirth: string;
  phone: string;
  idType: string;
  idNumber: string;
};

export function isEncryptionKeyConfigured() {
  const encodedKey = process.env.PILGRIM_ID_ENCRYPTION_KEY;
  return Boolean(encodedKey && Buffer.from(encodedKey, "base64").length === 32);
}

function encryptionKey() {
  const encodedKey = process.env.PILGRIM_ID_ENCRYPTION_KEY;
  if (!encodedKey) {
    throw new Error("PILGRIM_ID_ENCRYPTION_KEY is not configured.");
  }

  const key = Buffer.from(encodedKey, "base64");
  if (key.length !== 32) {
    throw new Error("PILGRIM_ID_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }

  return key;
}

export function encryptPilgrimDetails(details: PilgrimDetails) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(details), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptPilgrimDetails(encrypted: string): PilgrimDetails {
  const [version, encodedIv, encodedTag, encodedCiphertext, extra] = encrypted.split(".");
  if (version !== "v1" || !encodedIv || !encodedTag || !encodedCiphertext || extra) {
    throw new Error("Stored pilgrim details have an unsupported encryption format.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(encodedIv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));

  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(encodedCiphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
  const parsed: unknown = JSON.parse(plaintext);

  if (
    !parsed ||
    typeof parsed !== "object" ||
    !("dateOfBirth" in parsed) ||
    !("phone" in parsed) ||
    !("idType" in parsed) ||
    !("idNumber" in parsed) ||
    typeof parsed.dateOfBirth !== "string" ||
    typeof parsed.phone !== "string" ||
    typeof parsed.idType !== "string" ||
    typeof parsed.idNumber !== "string"
  ) {
    throw new Error("Stored pilgrim details could not be validated.");
  }

  return {
    dateOfBirth: parsed.dateOfBirth,
    phone: parsed.phone,
    idType: parsed.idType,
    idNumber: parsed.idNumber,
  };
}

export function maskIdNumber(idNumber: string) {
  const normalized = idNumber.replace(/[\s-]/g, "");
  return normalized.slice(-4).padStart(4, "*");
}
