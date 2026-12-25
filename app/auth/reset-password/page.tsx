import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { resetPassword } from "@/app/actions";

export const instant = false;
export const metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage(props: PageProps<"/auth/reset-password">) {
  return (
    <Suspense fallback={<ResetPasswordLoading />}>
      <ResetPasswordContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function ResetPasswordContent({
  searchParams,
}: Pick<PageProps<"/auth/reset-password">, "searchParams">) {
  await connection();
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="reset-title">
        <div className="brand-mark" aria-hidden="true">ॐ</div>
        <p className="eyebrow">ACCOUNT RECOVERY</p>
        <h1 id="reset-title">Choose a new password.</h1>
        {token ? (
          <form action={resetPassword} className="form-stack">
            <input name="token" type="hidden" value={token} />
            <label>
              New password
              <input
                autoComplete="new-password"
                maxLength={128}
                minLength={12}
                name="password"
                required
                type="password"
              />
            </label>
            <label>
              Confirm password
              <input
                autoComplete="new-password"
                maxLength={128}
                minLength={12}
                name="confirm_password"
                required
                type="password"
              />
            </label>
            {error === "invalid-password" ? (
              <p className="form-error" role="alert">Use 12–128 characters and make sure both fields match.</p>
            ) : null}
            <button className="button button-primary button-full" type="submit">
              Update password <span aria-hidden="true">→</span>
            </button>
          </form>
        ) : (
          <>
            <p className="auth-description">
              {error === "invalid-token"
                ? "This reset link is invalid or expired. Request a new link."
                : "This reset link is incomplete. Request a new one."}
            </p>
            <Link className="button button-secondary button-full" href="/auth/forgot-password">
              Request a reset link
            </Link>
          </>
        )}
        <p className="auth-footnote">Use a unique password of 12–128 characters.</p>
      </section>
    </main>
  );
}

function ResetPasswordLoading() {
  return (
    <main className="auth-shell" aria-live="polite">
      <p>Preparing password reset…</p>
    </main>
  );
}
