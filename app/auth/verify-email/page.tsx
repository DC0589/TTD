import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { resendVerificationEmail } from "@/app/actions";

export const instant = false;

export default function VerifyEmailPage(props: PageProps<"/auth/verify-email">) {
  return (
    <Suspense fallback={<VerifyLoading />}>
      <VerifyContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function VerifyContent({
  searchParams,
}: Pick<PageProps<"/auth/verify-email">, "searchParams">) {
  await connection();
  const params = await searchParams;
  const status = Array.isArray(params.status) ? params.status[0] : params.status;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;
  const verified = status === "verified";

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="verify-title">
        <div className="brand-mark" aria-hidden="true">ॐ</div>
        <p className="eyebrow">{verified ? "EMAIL VERIFIED" : "ONE MORE STEP"}</p>
        <h1 id="verify-title">{verified ? "You’re verified." : "Check your email."}</h1>
        <p className="auth-description">
          {verified
            ? "Your email is verified. Sign in to continue. An administrator must approve your account before you can access pilgrim profiles."
            : "Follow the verification link sent to your inbox. After verifying, sign in again. An administrator must approve your account before you can access pilgrim profiles."}
        </p>
        {status === "sent" ? (
          <p className="message" role="status">
            If your account can be verified, a link has been sent. Check your inbox and spam folder.
          </p>
        ) : null}
        {status === "requested" ? (
          <p className="message" role="status">
            If an unverified account exists for that address, we’ll send a verification link.
          </p>
        ) : null}
        {error === "invalid-token" ? (
          <p className="form-error" role="alert">That verification link is invalid or expired. Request a new one below.</p>
        ) : null}
        {error === "email-send-failed" ? (
          <p className="form-error" role="alert">We could not send the email. Please try again later.</p>
        ) : null}
        {status !== "verified" ? (
          <form action={resendVerificationEmail} className="form-stack">
            <label>
              Resend verification link
              <input autoComplete="email" name="email" required type="email" />
            </label>
            <button className="button button-secondary button-full" type="submit">
              Send verification link
            </button>
          </form>
        ) : null}
        <p className="auth-footnote">
          <Link href="/">Return to sign in</Link>
        </p>
      </section>
      <footer className="auth-footer">
        <span>Om Namo Venkatesaya</span>
        <span>Booking is completed on the official TTD website.</span>
      </footer>
    </main>
  );
}

function VerifyLoading() {
  return (
    <main className="auth-shell" aria-live="polite">
      <p>Checking verification status…</p>
    </main>
  );
}
