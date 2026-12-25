import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { signOut } from "@/app/actions";
import { ensureUserAccess } from "@/lib/neon/access";
import { getNeonAuth } from "@/lib/neon/auth";

export const instant = false;

export default function AccessPendingPage() {
  return (
    <Suspense fallback={<PendingLoading />}>
      <PendingContent />
    </Suspense>
  );
}

async function PendingContent() {
  await connection();
  const { data, error } = await getNeonAuth().getSession();
  if (error) throw new Error(`Unable to verify the current session (${error.code}).`);
  if (!data?.user) redirect("/");
  if (!data.user.emailVerified) redirect("/auth/verify-email");

  const access = await ensureUserAccess(data.user);
  if (!access || access.status === "approved") redirect("/dashboard");

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="access-title">
        <div className="brand-mark" aria-hidden="true">ॐ</div>
        <p className="eyebrow">ACCOUNT ACCESS</p>
        <h1 id="access-title">
          {access.status === "pending" ? "Approval is pending." : "Access was not approved."}
        </h1>
        <p className="auth-description">
          {access.status === "pending"
            ? `Your email is verified. An administrator must approve ${access.email} before you can access pilgrim profiles.`
            : "Your account does not currently have access to pilgrim profiles. Contact the app administrator if you think this is a mistake."}
        </p>
        <div className="form-stack">
          <Link className="button button-secondary button-full" href="/">
            Return to sign in
          </Link>
          <form action={signOut}>
            <button className="text-button" type="submit">Sign out</button>
          </form>
        </div>
      </section>
    </main>
  );
}

function PendingLoading() {
  return (
    <main className="auth-shell" aria-live="polite">
      <p>Checking account access…</p>
    </main>
  );
}
