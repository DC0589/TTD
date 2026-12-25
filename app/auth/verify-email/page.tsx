import Link from "next/link";

export default function VerifyEmailPage() {
  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="verify-title">
        <div className="brand-mark" aria-hidden="true">ॐ</div>
        <p className="eyebrow">ONE MORE STEP</p>
        <h1 id="verify-title">Verify your email.</h1>
        <p className="auth-description">
          Follow the verification link sent to your inbox. Once verified, sign
          in again; an administrator must approve your account before you can
          access pilgrim profiles.
        </p>
        <Link className="button button-primary button-full" href="/">
          Return to sign in <span aria-hidden="true">→</span>
        </Link>
      </section>
      <footer className="auth-footer">
        <span>Om Namo Venkatesaya</span>
        <span>Booking is completed on the official TTD website.</span>
      </footer>
    </main>
  );
}
