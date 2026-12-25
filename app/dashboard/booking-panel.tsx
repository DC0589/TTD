"use client";

import { useState } from "react";

export type BookingProfile = {
  id: string;
  fullName: string;
  dateOfBirth: string;
  idType: string;
  maskedId: string;
};

type BookingPanelProps = {
  profiles: BookingProfile[];
  deleteAction: (formData: FormData) => void | Promise<void>;
  revealAction: (
    formData: FormData,
  ) => Promise<{ idNumber?: string; error?: string }>;
};

export function BookingPanel({
  profiles,
  deleteAction,
  revealAction,
}: BookingPanelProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [revealedIds, setRevealedIds] = useState<Record<string, string>>({});
  const [revealErrors, setRevealErrors] = useState<Record<string, string>>({});
  const [pendingId, setPendingId] = useState<string | null>(null);
  const selectedCount = selected.length;

  function toggleProfile(profileId: string) {
    setSelected((current) =>
      current.includes(profileId)
        ? current.filter((id) => id !== profileId)
        : [...current, profileId],
    );
  }

  async function toggleId(profileId: string) {
    if (revealedIds[profileId] !== undefined) {
      setRevealedIds((current) => {
        const next = { ...current };
        delete next[profileId];
        return next;
      });
      setRevealErrors((current) => ({ ...current, [profileId]: "" }));
      return;
    }

    setPendingId(profileId);
    setRevealErrors((current) => ({ ...current, [profileId]: "" }));
    const formData = new FormData();
    formData.set("id", profileId);
    const result = await revealAction(formData);
    setPendingId(null);

    if (result.error) {
      setRevealErrors((current) => ({ ...current, [profileId]: result.error ?? "" }));
      return;
    }
    if (result.idNumber !== undefined) {
      setRevealedIds((current) => ({ ...current, [profileId]: result.idNumber ?? "" }));
    }
  }

  return (
    <>
      <div className="traveler-list">
        {profiles.map((profile) => {
          const checkboxId = `traveler-${profile.id}`;
          return (
            <div className="traveler-card" key={profile.id}>
              <input
                checked={selected.includes(profile.id)}
                id={checkboxId}
                onChange={() => toggleProfile(profile.id)}
                type="checkbox"
              />
              <label className="traveler-info" htmlFor={checkboxId}>
                <span className="traveler-name">{profile.fullName}</span>
                <span className="traveler-meta">
                  {profile.dateOfBirth ? <span>DOB {profile.dateOfBirth}</span> : null}
                  <span>{profile.idType} ending {profile.maskedId}</span>
                </span>
              </label>
              <button
                aria-expanded={revealedIds[profile.id] !== undefined}
                className="remove-button"
                disabled={pendingId === profile.id}
                onClick={() => void toggleId(profile.id)}
                type="button"
              >
                {pendingId === profile.id
                  ? "Loading…"
                  : revealedIds[profile.id] !== undefined
                    ? "Hide ID"
                    : "View ID"}
              </button>
              <form action={deleteAction} className="remove-form">
                <input name="id" type="hidden" value={profile.id} />
                <button
                  aria-label={`Delete ${profile.fullName}`}
                  className="remove-button"
                  onClick={(event) => {
                    if (!window.confirm(`Remove ${profile.fullName}'s saved profile?`)) {
                      event.preventDefault();
                    }
                  }}
                  type="submit"
                >
                  Remove
                </button>
              </form>
              {revealedIds[profile.id] !== undefined || revealErrors[profile.id] ? (
                <div className="id-reveal" aria-live="polite">
                  {revealedIds[profile.id] !== undefined ? (
                    <code>{revealedIds[profile.id]}</code>
                  ) : (
                    <span className="form-error">{revealErrors[profile.id]}</span>
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="total-row">
        <span>{selectedCount} selected · estimate at ₹300 each*</span>
        <strong>₹{selectedCount * 300}</strong>
      </div>
      <p className="field-hint">
        *Estimate only. Confirm the current ticket fee on TTD before payment.
      </p>
    </>
  );
}
