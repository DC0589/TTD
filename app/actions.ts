"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { decryptPilgrimDetails, encryptPilgrimDetails } from "@/lib/pilgrim-encryption";
import {
  requireAdmin,
  requireApprovedUser,
  setUserAccess,
} from "@/lib/neon/access";
import { getNeonAuth } from "@/lib/neon/auth";
import { createDataApiClient } from "@/lib/neon/data-api";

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

export async function signIn(formData: FormData) {
  const email = readText(formData, "email").toLowerCase();
  const password = formData.get("password");
  if (!email || typeof password !== "string" || !password) {
    redirect("/?error=sign-in-failed");
  }

  const { error } = await getNeonAuth().signIn.email({ email, password });
  if (error) {
    redirect("/?error=sign-in-failed");
  }

  redirect("/dashboard");
}

export async function signUp(formData: FormData) {
  const name = readText(formData, "name");
  const email = readText(formData, "email").toLowerCase();
  const password = formData.get("password");
  if (
    name.length < 2 ||
    name.length > 100 ||
    !email ||
    typeof password !== "string" ||
    password.length < 12
  ) {
    redirect("/?error=invalid-sign-up");
  }

  const { error } = await getNeonAuth().signUp.email({
    name,
    email,
    password,
    callbackURL: "/dashboard",
  });
  if (error) {
    redirect("/?error=sign-up-failed");
  }

  redirect("/auth/verify-email");
}

export async function signOut() {
  const { error } = await getNeonAuth().signOut();
  if (error) {
    console.error("Sign-out failed.", error.status);
    redirect("/dashboard?error=sign-out-failed");
  }

  redirect("/");
}

export async function addPilgrim(formData: FormData) {
  const approved = await requireApprovedUser();
  if (!approved) redirect("/access-pending");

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

  const client = await createDataApiClient();
  const { error } = await client.from("pilgrims").insert({
    owner_id: approved.user.id,
    full_name: fullName,
    details_ciphertext: encryptPilgrimDetails({
      dateOfBirth,
      phone,
      idType,
      idNumber,
    }),
  });

  if (error) {
    console.error("Unable to save pilgrim profile.", error.code);
    redirect("/dashboard?error=save-failed");
  }

  revalidatePath("/dashboard");
  redirect("/dashboard?notice=profile-saved");
}

export async function deletePilgrim(formData: FormData) {
  const approved = await requireApprovedUser();
  if (!approved) redirect("/access-pending");

  const id = readText(formData, "id");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89a-f][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    redirect("/dashboard?error=delete-failed");
  }

  const client = await createDataApiClient();
  const { error } = await client
    .from("pilgrims")
    .delete()
    .eq("id", id)
    .eq("owner_id", approved.user.id);

  if (error) {
    console.error("Unable to delete pilgrim profile.", error.code);
    redirect("/dashboard?error=delete-failed");
  }

  revalidatePath("/dashboard");
  redirect("/dashboard?notice=profile-deleted");
}

export async function revealPilgrimId(
  formData: FormData,
): Promise<{ idNumber?: string; error?: string }> {
  const approved = await requireApprovedUser();
  if (!approved) {
    return { error: "Your account does not have access. Sign in again and retry." };
  }

  const id = readText(formData, "id");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89a-f][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return { error: "This profile could not be found." };
  }

  const client = await createDataApiClient();
  const { data, error } = await client
    .from("pilgrims")
    .select("details_ciphertext")
    .eq("id", id)
    .eq("owner_id", approved.user.id)
    .maybeSingle();

  if (error) {
    console.error("Unable to load a pilgrim ID.", error.code);
    return { error: "The ID could not be retrieved. Please try again." };
  }
  if (!data) {
    return { error: "This profile could not be found." };
  }

  return {
    idNumber: decryptPilgrimDetails(data.details_ciphertext).idNumber,
  };
}

export async function decideAccessRequest(formData: FormData) {
  const admin = await requireAdmin();
  if (!admin) redirect("/?error=sign-in-failed");

  const userId = readText(formData, "user_id");
  const decision = readText(formData, "decision");
  if (
    !/^[\w-]{1,255}$/.test(userId) ||
    (decision !== "approved" && decision !== "rejected")
  ) {
    redirect("/dashboard?error=approval-failed");
  }

  const updated = await setUserAccess(userId, decision);
  if (updated.length === 0) {
    redirect("/dashboard?error=approval-failed");
  }

  revalidatePath("/dashboard");
  redirect("/dashboard?notice=access-updated");
}
