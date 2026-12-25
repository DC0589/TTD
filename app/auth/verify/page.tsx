import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { verifyEmail } from "@/app/actions";

export const instant = false;
export const metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function VerifyLinkPage(props: PageProps<"/auth/verify">) {
  return (
    <Suspense fallback={<VerifyLinkLoading />}>
      <VerifyLinkContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function VerifyLinkContent({
  searchParams,
}: Pick<PageProps<"/auth/verify">, "searchParams">) {
  await connection();
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token;

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="verify-link-title">
        <div className="brand-mark" aria-hidden="true">ॐ</div>
        <p className="eyebrow">EMAIL VERIFICATION</p>
        <h1 id="verify-link-title">Confirm your email.</h1>
        {token ? (
          <>
            <p className="auth-description">
              Continue to verify this email address. This link can only be used once.
            </p>
            <form action={verifyEmail}>
              <input name="token" type="hidden" value={token} />
              <button className="button button-primary button-full" type="submit">
                Verify email <span aria-hidden="true">→</span>
              </button>
            </form>
          </>
        ) : (
          <>
            <p className="auth-description">This verification link is incomplete.</p>
            <Link className="button button-secondary button-full" href="/auth/verify-email">
              Request another link
            </Link>
          </>
        )}
      </section>
    </main>
  );
}

function VerifyLinkLoading() {
  return (
    <main className="auth-shell" aria-live="polite">
      <p>Loading verification link…</p>
    </main>
  );
}
