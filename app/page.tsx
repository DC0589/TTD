import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { signIn, signUp } from "@/app/actions";
import { isEncryptionKeyConfigured } from "@/lib/pilgrim-encryption";
import { isDataApiConfigured } from "@/lib/neon/data-api";
import { isDatabaseConfigured } from "@/lib/neon/access";
import { getNeonAuth, isNeonAuthConfigured } from "@/lib/neon/auth";

export const instant = false;

const errorMessages: Record<string, string> = {
  "sign-in-failed": "We could not sign you in. Check your email and password, then try again.",
  "sign-up-failed": "We could not create your account. Check the details or try signing in.",
  "invalid-sign-up": "Enter your name and a valid email, and use a password with at least 12 characters.",
};

export default function Home(props: PageProps<"/">) {
  return (
    <Suspense fallback={<AuthLoading />}>
      <HomeContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function HomeContent({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  await connection();
  const configured =
    isNeonAuthConfigured() &&
    isDatabaseConfigured() &&
    isDataApiConfigured() &&
    isEncryptionKeyConfigured();

  if (configured) {
    const { data, error } = await getNeonAuth().getSession();
    if (error) {
      throw new Error(`Unable to verify the current session (${error.code}).`);
    }
    if (data?.user) redirect("/dashboard");
  }

  const params = await searchParams;
  const errorKey = Array.isArray(params.error) ? params.error[0] : params.error;
  const errorMessage = errorKey ? errorMessages[errorKey] : undefined;

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="welcome-title">
        <div className="brand-mark" aria-hidden="true">ॐ</div>
        <p className="eyebrow">TIRUMALA PILGRIM SERVICES</p>
        <h1 id="welcome-title">Plan your darshan,<br />with peace of mind.</h1>
        <p className="auth-description">
          Keep your pilgrim profiles together and prepare your booking details
          before continuing on the official TTD portal.
        </p>

        {configured ? (
          <>
            <form action={signIn} className="form-stack">
              <label>
                Email address
                <input
                  autoComplete="username"
                  name="email"
                  placeholder="you@example.com"
                  required
                  type="email"
                />
              </label>
              <label>
                Password
                <input
                  autoComplete="current-password"
                  name="password"
                  placeholder="Your password"
                  required
                  type="password"
                />
              </label>
              {errorMessage ? <p className="form-error" role="alert">{errorMessage}</p> : null}
              <button className="button button-primary button-full" type="submit">
                Sign in <span aria-hidden="true">→</span>
              </button>
            </form>
            <details className="auth-signup">
              <summary>Need an account? Create one</summary>
              <form action={signUp} className="form-stack">
                <label>
                  Your name
                  <input autoComplete="name" maxLength={100} name="name" required />
                </label>
                <label>
                  Email address
                  <input autoComplete="email" name="email" required type="email" />
                </label>
                <label>
                  Create a password
                  <input autoComplete="new-password" minLength={12} name="password" required type="password" />
                </label>
                <button className="button button-secondary button-full" type="submit">
                  Sign up <span aria-hidden="true">→</span>
                </button>
              </form>
            </details>
          </>
        ) : (
          <div className="setup-notice" role="status">
            <strong>Setup needed before sign-in</strong>
            <p>
              Configure Neon Auth, the Neon database and Data API, and the
              encryption key using the setup steps in the README.
            </p>
          </div>
        )}

        <p className="auth-footnote">
          New accounts must verify their email and be approved by an administrator.
        </p>
      </section>
      <footer className="auth-footer">
        <span>Om Namo Venkatesaya</span>
        <span>Booking is completed on the official TTD website.</span>
      </footer>
    </main>
  );
}

function AuthLoading() {
  return (
    <main className="auth-shell" aria-live="polite">
      <p>Loading secure sign-in…</p>
    </main>
  );
}
