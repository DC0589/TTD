"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { decryptPilgrimDetails, encryptPilgrimDetails } from "@/lib/pilgrim-encryption";
import {
  authenticatePassword,
  clearRateLimit,
  consumeRateLimit,
  createPasswordResetToken,
  createUnverifiedAccount,
  createVerificationToken,
  isValidEmail,
  requireAdmin,
  requireApprovedUser,
  resetPasswordWithToken,
  updateAccountAccess,
  verifyEmailToken,
} from "@/lib/auth/accounts";
import { sendPasswordResetEmail, sendVerificationEmail } from "@/lib/auth/email";
import { isValidPassword } from "@/lib/auth/passwords";
import { clearSession, createSession } from "@/lib/auth/session";
import {
  createPilgrimForUser,
  deletePilgrimForUser,
  getPilgrimIdForUser,
} from "@/lib/neon/pilgrims";

const acceptedIdTypes = new Set(["Aadhaar", "Passport", "Voter ID", "Other"]);

function readText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function isValidDateOfBirth(value: string) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    year >= 1900 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    value <= new Date().toISOString().slice(0, 10)
  );
}

function isValidOpaqueToken(token: string) {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}

function getEmailErrorDetails(error: unknown) {
  const details: {
    name: string;
    code?: string;
    command?: string;
    responseCode?: number;
  } = {
    name: error instanceof Error ? error.name : "Unknown error",
  };
  if (typeof error !== "object" || error === null) return details;

  if ("code" in error && typeof error.code === "string") details.code = error.code;
  if ("command" in error && typeof error.command === "string") details.command = error.command;
  if ("responseCode" in error && typeof error.responseCode === "number") {
    details.responseCode = error.responseCode;
  }
  return details;
}

export async function signIn(formData: FormData) {
  const email = readText(formData, "email").toLowerCase();
  const password = formData.get("password");
  if (!email || typeof password !== "string" || !password || password.length > 128) {
    redirect("/?error=sign-in-failed");
  }

  const allowed = await consumeRateLimit("sign-in", email, 10);
  if (!allowed) redirect("/?error=sign-in-failed");

  const account = await authenticatePassword(email, password);
  if (!account) redirect("/?error=sign-in-failed");

  await clearRateLimit("sign-in", email);
  if (!account.email_verified_at) redirect("/auth/verify-email?status=verify-first");

  await clearSession();
  await createSession(account.id);
  redirect("/dashboard");
}

export async function signUp(formData: FormData) {
  const name = readText(formData, "name");
  const email = readText(formData, "email").toLowerCase();
  const password = formData.get("password");
  if (
    name.length < 2 ||
    name.length > 100 ||
    !isValidEmail(email) ||
    typeof password !== "string" ||
    !isValidPassword(password)
  ) {
    redirect("/?error=invalid-sign-up");
  }

  if (!(await consumeRateLimit("sign-up", email, 5))) {
    redirect("/?error=sign-up-failed");
  }

  let token = await createUnverifiedAccount(name, email, password);
  if (!token && (await consumeRateLimit("verify-email", email, 3))) {
    token = await createVerificationToken(email);
  }

  if (token) {
    try {
      await sendVerificationEmail(email, token);
    } catch (error) {
      console.error("Verification email delivery failed.", getEmailErrorDetails(error));
      redirect("/auth/verify-email?error=email-send-failed");
    }
  }

  redirect("/auth/verify-email?status=requested");
}

export async function resendVerificationEmail(formData: FormData) {
  const email = readText(formData, "email").toLowerCase();
  if (!isValidEmail(email)) redirect("/auth/verify-email?status=requested");
  if (!(await consumeRateLimit("verify-email", email, 3))) {
    redirect("/auth/verify-email?status=requested");
  }

  const token = await createVerificationToken(email);
  if (token) {
    try {
      await sendVerificationEmail(email, token);
    } catch (error) {
      console.error("Verification email delivery failed.", getEmailErrorDetails(error));
      redirect("/auth/verify-email?error=email-send-failed");
    }
  }

  redirect("/auth/verify-email?status=requested");
}

export async function verifyEmail(formData: FormData) {
  const token = readText(formData, "token");
  if (!isValidOpaqueToken(token) || !(await verifyEmailToken(token))) {
    redirect("/auth/verify-email?error=invalid-token");
  }

  redirect("/auth/verify-email?status=verified");
}

export async function requestPasswordReset(formData: FormData) {
  const email = readText(formData, "email").toLowerCase();
  if (!isValidEmail(email)) redirect("/auth/forgot-password?status=requested");
  if (!(await consumeRateLimit("password-reset", email, 3))) {
    redirect("/auth/forgot-password?status=requested");
  }

  const token = await createPasswordResetToken(email);
  if (token) {
    try {
      await sendPasswordResetEmail(email, token);
    } catch (error) {
      console.error("Password reset email delivery failed.", getEmailErrorDetails(error));
      redirect("/auth/forgot-password?error=email-send-failed");
    }
  }

  redirect("/auth/forgot-password?status=requested");
}

export async function resetPassword(formData: FormData) {
  const token = readText(formData, "token");
  const password = formData.get("password");
  const confirmation = formData.get("confirm_password");
  if (
    !isValidOpaqueToken(token) ||
    typeof password !== "string" ||
    typeof confirmation !== "string" ||
    !isValidPassword(password) ||
    password !== confirmation
  ) {
    redirect(`/auth/reset-password?token=${encodeURIComponent(token)}&error=invalid-password`);
  }

  if (!(await resetPasswordWithToken(token, password))) {
    redirect("/auth/reset-password?error=invalid-token");
  }

  await clearSession();
  redirect("/?notice=password-reset");
}

export async function signOut() {
  await clearSession();
  redirect("/");
}

export async function addPilgrim(formData: FormData) {
  const user = await requireApprovedUser();
  if (!user) redirect("/access-pending");

  const fullName = readText(formData, "full_name");
  const dateOfBirth = readText(formData, "date_of_birth");
  const phone = readText(formData, "phone");
  const idType = readText(formData, "id_type");
  const idNumber = readText(formData, "id_number");
  const hasConsent = formData.get("consent") === "on";
  if (
    fullName.length < 2 ||
    fullName.length > 100 ||
    !isValidDateOfBirth(dateOfBirth) ||
    phone.length > 32 ||
    !acceptedIdTypes.has(idType) ||
    idNumber.length < 4 ||
    idNumber.length > 100 ||
    !hasConsent
  ) {
    redirect("/dashboard?error=invalid-profile");
  }

  await createPilgrimForUser(
    user.id,
    fullName,
    encryptPilgrimDetails({ dateOfBirth, phone, idType, idNumber }),
  );

  revalidatePath("/dashboard");
  redirect("/dashboard?notice=profile-saved");
}

export async function deletePilgrim(formData: FormData) {
  const user = await requireApprovedUser();
  if (!user) redirect("/access-pending");

  const id = readText(formData, "id");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89a-f][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    redirect("/dashboard?error=delete-failed");
  }

  await deletePilgrimForUser(user.id, id);
  revalidatePath("/dashboard");
  redirect("/dashboard?notice=profile-deleted");
}

export async function revealPilgrimId(
  formData: FormData,
): Promise<{ idNumber?: string; error?: string }> {
  const user = await requireApprovedUser();
  if (!user) {
    return { error: "Your account does not have access. Sign in again and retry." };
  }

  const id = readText(formData, "id");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89a-f][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return { error: "This profile could not be found." };
  }

  const ciphertext = await getPilgrimIdForUser(user.id, id);
  if (!ciphertext) return { error: "This profile could not be found." };

  return { idNumber: decryptPilgrimDetails(ciphertext).idNumber };
}

export async function decideAccessRequest(formData: FormData) {
  const admin = await requireAdmin();
  if (!admin) redirect("/?error=sign-in-failed");

  const userId = readText(formData, "user_id");
  const decision = readText(formData, "decision");
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89a-f][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) ||
    (decision !== "approved" && decision !== "rejected")
  ) {
    redirect("/dashboard?error=approval-failed");
  }

  const updated = await updateAccountAccess(userId, decision);
  if (updated.length === 0) redirect("/dashboard?error=approval-failed");

  revalidatePath("/dashboard");
  redirect("/dashboard?notice=access-updated");
}
