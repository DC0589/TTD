import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { requestPasswordReset } from "@/app/actions";

export const instant = false;

export default function ForgotPasswordPage(props: PageProps<"/auth/forgot-password">) {
  return (
    <Suspense fallback={<ForgotPasswordLoading />}>
      <ForgotPasswordContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function ForgotPasswordContent({
  searchParams,
}: Pick<PageProps<"/auth/forgot-password">, "searchParams">) {
  await connection();
  const params = await searchParams;
  const status = Array.isArray(params.status) ? params.status[0] : params.status;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="forgot-title">
        <div className="brand-mark" aria-hidden="true">ॐ</div>
        <p className="eyebrow">ACCOUNT RECOVERY</p>
        <h1 id="forgot-title">Reset your password.</h1>
        <p className="auth-description">
          Enter your account email. If it belongs to a verified account, we’ll send a one-time reset link.
        </p>
        {status === "requested" ? (
          <p className="message" role="status">
            If a verified account exists for that email, a reset link will arrive shortly.
          </p>
        ) : null}
        {error === "email-send-failed" ? (
          <p className="form-error" role="alert">We could not send the email. Please try again later.</p>
        ) : null}
        <form action={requestPasswordReset} className="form-stack">
          <label>
            Email address
            <input autoComplete="email" name="email" required type="email" />
          </label>
          <button className="button button-primary button-full" type="submit">
            Request reset link <span aria-hidden="true">→</span>
          </button>
        </form>
        <p className="auth-footnote">
          <Link href="/">Return to sign in</Link>
        </p>
      </section>
    </main>
  );
}

function ForgotPasswordLoading() {
  return (
    <main className="auth-shell" aria-live="polite">
      <p>Preparing account recovery…</p>
    </main>
  );
}
