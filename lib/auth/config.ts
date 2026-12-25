import "server-only";

import { isValidEmail } from "@/lib/auth/accounts";
import { isEmailDeliveryConfigured } from "@/lib/auth/email";
import { isEncryptionKeyConfigured } from "@/lib/pilgrim-encryption";
import { isDatabaseConfigured } from "@/lib/neon/db";

export function isCustomAuthConfigured() {
  const baseUrl = process.env.APP_BASE_URL;
  const bootstrapAdminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  if (
    !baseUrl ||
    !bootstrapAdminEmail ||
    !isValidEmail(bootstrapAdminEmail) ||
    !isDatabaseConfigured() ||
    !isEmailDeliveryConfigured() ||
    !isEncryptionKeyConfigured()
  ) {
    return false;
  }

  try {
    const url = new URL(baseUrl);
    return (
      (url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost")) &&
      url.pathname === "/" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch (error) {
    if (error instanceof TypeError) return false;
    throw error;
  }
}
