import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import {
  addPilgrim,
  decideAccessRequest,
  deletePilgrim,
  revealPilgrimId,
  signOut,
} from "@/app/actions";
import {
  decryptPilgrimDetails,
  isEncryptionKeyConfigured,
  maskIdNumber,
} from "@/lib/pilgrim-encryption";
import { ensureUserAccess, isDatabaseConfigured, listPendingAccess } from "@/lib/neon/access";
import { getNeonAuth } from "@/lib/neon/auth";
import { createDataApiClient, isDataApiConfigured } from "@/lib/neon/data-api";
import { BookingPanel, type BookingProfile } from "./booking-panel";

export const instant = false;

const noticeMessages: Record<string, string> = {
  "profile-saved": "Pilgrim profile saved. Your ID details are encrypted.",
  "profile-deleted": "Pilgrim profile deleted.",
  "access-updated": "The account access request has been updated.",
};

const errorMessages: Record<string, string> = {
  "invalid-profile": "Check the profile fields and confirm you have permission to save this pilgrim’s details.",
  "save-failed": "The profile could not be saved. Please try again.",
  "delete-failed": "The profile could not be deleted. Please refresh and try again.",
  "sign-out-failed": "Sign out failed. Please try again.",
  "approval-failed": "The access request could not be updated. Refresh and try again.",
};

type StoredPilgrim = {
  id: string;
  full_name: string;
  details_ciphertext: string;
  created_at: string;
};

export default function Dashboard(props: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function DashboardContent({
  searchParams,
}: Pick<PageProps<"/dashboard">, "searchParams">) {
  await connection();
  if (
    !isDatabaseConfigured() ||
    !isDataApiConfigured() ||
    !isEncryptionKeyConfigured()
  ) redirect("/");

  const { data, error: userError } = await getNeonAuth().getSession();
  if (userError) {
    throw new Error(`Unable to verify the current session (${userError.code}).`);
  }
  if (!data?.user) redirect("/");
  const user = data.user;
  if (!user.emailVerified) redirect("/auth/verify-email");

  const access = await ensureUserAccess(user);
  if (!access || access.status !== "approved") redirect("/access-pending");

  const client = await createDataApiClient();
  const { data: profileData, error } = await client
    .from("pilgrims")
    .select("id, full_name, details_ciphertext, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Unable to load pilgrim profiles.", error.code);
    throw new Error(`Unable to load pilgrim profiles (${error.code}).`);
  }

  const profiles: BookingProfile[] = ((profileData ?? []) as StoredPilgrim[]).map((row) => {
    const details = decryptPilgrimDetails(row.details_ciphertext);
    return {
      id: row.id,
      fullName: row.full_name,
      dateOfBirth: details.dateOfBirth,
      idType: details.idType,
      maskedId: maskIdNumber(details.idNumber),
    };
  });
  const pendingApprovals = access.role === "admin" ? await listPendingAccess() : [];
  const params = await searchParams;
  const noticeKey = Array.isArray(params.notice) ? params.notice[0] : params.notice;
  const errorKey = Array.isArray(params.error) ? params.error[0] : params.error;
  const notice = noticeKey ? noticeMessages[noticeKey] : undefined;
  const errorMessage = errorKey ? errorMessages[errorKey] : undefined;

  return (
    <main className="page-shell">
      <header className="topbar">
        <Link className="brand" href="/dashboard" aria-label="Darshan Desk home">
          <span className="brand-mark" aria-hidden="true">ॐ</span>
          <span>
            <span className="brand-title">Darshan Desk</span>
            <span className="brand-subtitle">PILGRIM BOOKING ASSISTANT</span>
          </span>
        </Link>
        <div className="account-area">
          <span className="account-email">{user.email}</span>
          <form action={signOut}>
            <button className="text-button" type="submit">Sign out</button>
          </form>
        </div>
      </header>

      <section className="dashboard">
        <div className="welcome-row">
          <div>
            <p className="welcome-kicker">OM NAMO VENKATESAYA</p>
            <h1>Your pilgrimage, thoughtfully prepared.</h1>
            <p>Select the pilgrims travelling with you, or add a profile below.</p>
          </div>
          <span className="count-pill">{profiles.length} saved {profiles.length === 1 ? "profile" : "profiles"}</span>
        </div>

        {notice ? <div className="message notice" role="status">{notice}</div> : null}
        {errorMessage ? <div className="message notice" role="alert">{errorMessage}</div> : null}

        {access.role === "admin" ? (
          <section className="panel panel-body approval-panel" aria-labelledby="approvals-title">
            <div className="panel-heading">
              <div>
                <h2 id="approvals-title">Account access requests</h2>
                <p>Approve only people who should be able to manage their own pilgrim profiles.</p>
              </div>
              <span className="count-pill">{pendingApprovals.length} pending</span>
            </div>
            {pendingApprovals.length ? (
              <ul className="approval-list">
                {pendingApprovals.map((request) => (
                  <li className="approval-row" key={request.user_id}>
                    <span>{request.email}</span>
                    <div className="approval-actions">
                      <form action={decideAccessRequest}>
                        <input name="user_id" type="hidden" value={request.user_id} />
                        <input name="decision" type="hidden" value="approved" />
                        <button className="button button-primary" type="submit">Approve</button>
                      </form>
                      <form action={decideAccessRequest}>
                        <input name="user_id" type="hidden" value={request.user_id} />
                        <input name="decision" type="hidden" value="rejected" />
                        <button className="button button-secondary" type="submit">Reject</button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="approval-empty">There are no pending account requests.</p>
            )}
          </section>
        ) : null}

        <div className="overview">
          <section className="panel panel-body" aria-labelledby="traveler-title">
            <div className="panel-heading">
              <div>
                <h2 id="traveler-title">Your pilgrims</h2>
                <p>Select the people you plan to book for.</p>
              </div>
              <span className="count-pill">{profiles.length}</span>
            </div>
            {profiles.length ? (
              <BookingPanel
                profiles={profiles}
                deleteAction={deletePilgrim}
                revealAction={revealPilgrimId}
              />
            ) : (
              <div className="empty-state">
                <span className="empty-icon" aria-hidden="true">＋</span>
                <strong>No pilgrim profiles yet</strong>
                <p>Add the people travelling with you to prepare for a booking.</p>
              </div>
            )}
          </section>

          <section className="panel panel-body" aria-labelledby="add-profile-title">
            <div className="panel-heading">
              <div>
                <h2 id="add-profile-title">Add a pilgrim</h2>
                <p>Only your account can view and manage its profiles.</p>
              </div>
            </div>
            <form action={addPilgrim} className="add-form">
              <p className="security-note">
                <strong>Private by design.</strong> Birth date, contact, and ID number
                are encrypted before storage. The full ID number is never shown after saving.
              </p>
              <div className="field">
                <label htmlFor="full_name">Full name as on the ID</label>
                <input
                  autoComplete="name"
                  id="full_name"
                  maxLength={100}
                  name="full_name"
                  placeholder="Pilgrim’s full name"
                  required
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="date_of_birth">Date of birth</label>
                  <input autoComplete="bday" id="date_of_birth" name="date_of_birth" type="date" />
                </div>
                <div className="field">
                  <label htmlFor="phone">Contact number <span className="field-hint">(optional)</span></label>
                  <input autoComplete="tel" id="phone" maxLength={32} name="phone" type="tel" />
                </div>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="id_type">Government ID type</label>
                  <select defaultValue="" id="id_type" name="id_type" required>
                    <option disabled value="">Select ID type</option>
                    <option value="Aadhaar">Aadhaar</option>
                    <option value="Passport">Passport</option>
                    <option value="Voter ID">Voter ID</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="id_number">Government ID number</label>
                  <input
                    autoComplete="off"
                    id="id_number"
                    maxLength={100}
                    name="id_number"
                    placeholder="Enter carefully"
                    required
                    type="password"
                  />
                  <span className="field-hint">Hidden while typing; encrypted in storage.</span>
                </div>
              </div>
              <label className="consent-row">
                <input name="consent" required type="checkbox" />
                <span>I have permission to store this pilgrim’s details and will use them only for booking.</span>
              </label>
              <button className="button button-primary" type="submit">
                Save pilgrim <span aria-hidden="true">→</span>
              </button>
            </form>
          </section>
        </div>

        <section className="panel booking-section booking-panel" aria-labelledby="booking-title">
          <div>
            <h2 id="booking-title">Continue on the official TTD portal</h2>
            <p>
              Your selection is only a preparation checklist. The app does not log in
              to TTD, submit a booking, reserve quota, or handle payment/OTP. Complete
              every booking step yourself on the official portal.
            </p>
          </div>
          <a
            className="button button-primary"
            href="https://ttdevasthanams.ap.gov.in/home/dashboard"
            rel="noopener noreferrer"
            target="_blank"
          >
            Open TTD portal <span aria-hidden="true">↗</span>
          </a>
        </section>

        <p className="dashboard-footer">
          Do not store TTD passwords, OTPs, or payment card details here. Quota, dates,
          availability, and fees are controlled by TTD and can change.
        </p>
      </section>
    </main>
  );
}

function DashboardLoading() {
  return (
    <main className="page-shell">
      <section className="dashboard" aria-live="polite">
        <p className="welcome-kicker">OM NAMO VENKATESAYA</p>
        <h1>Preparing your private dashboard…</h1>
      </section>
    </main>
  );
}
