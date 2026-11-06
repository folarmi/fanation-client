// src/routes/settings-preferences.tsx
//
// New page — the preferences-controller had no existing UI anywhere in this
// app (the "Interest" field on profile-edit.tsx is an unrelated free-text
// field, not this structured catalog). User-facing surface only: browse the
// full catalog (GET .../all) and toggle your own selections (POST add /
// DELETE remove) against GET .../my. The catalog-management endpoints on
// this same controller (update/{id}, upload, delete — all of which take a
// `file`/`files` image upload and are named "Admin...") are catalog CRUD
// for whoever curates the preference list itself, not something a regular
// user/creator account should be able to do from their own settings — left
// out of this page.
//
// imageUrl changed under us (confirmed from a live /preferences/all
// payload): it's now a literal emoji character ("💻"), not a URL — the old
// <img src={p.imageUrl}> rendered a broken-image icon. Rendered as text
// now, same as the design mock already does for its own hardcoded set.
//
// preferenceId went through a brief, genuinely confusing back-and-forth:
// one payload showed { imageUrl, preferenceName } with no id at all, which
// read as a real backend gap (and briefly got this page's save/toggle
// disabled over it, since POST .../add's swagger requires preferenceIds).
// A follow-up full payload confirmed the id is back — { imageUrl,
// preferenceId, preferenceName } — so real add/remove is wired again here,
// keyed on preferenceId same as POST .../add's own schema.

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SettingsNav } from "@/components/settings-nav";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import {
  useAddPreferences,
  useFetchAllPreferences,
  useFetchMyPreferences,
  useRemovePreferences,
} from "@/hooks/apiHooks";

interface Preference {
  preferenceId: number;
  preferenceName: string;
  imageUrl?: string;
}

/** `/all` and `/my` wrap the list differently depending on backend mood —
 *  seen both a flat array under `data` and `data.preferenceResponses` in
 *  this app's history. Tries the shapes that have actually shown up rather
 *  than assuming one. */
function extractPreferenceList(raw: unknown): Preference[] {
  const data = (raw as { data?: unknown } | undefined)?.data;
  if (Array.isArray(data)) return data as Preference[];
  const nested = (data as { preferenceResponses?: unknown; content?: unknown } | undefined);
  if (Array.isArray(nested?.preferenceResponses)) {
    return nested.preferenceResponses as Preference[];
  }
  if (Array.isArray(nested?.content)) return nested.content as Preference[];
  return [];
}

export default function SettingsPreferencesPage() {
  const queryClient = useQueryClient();
  const { userObject } = useAppSelector((state: RootState) => state.auth);

  const { data: allData, isLoading } = useFetchAllPreferences(userObject);
  const { data: myData } = useFetchMyPreferences(userObject);
  const addPreferences = useAddPreferences();
  const removePreferences = useRemovePreferences();

  const all: Preference[] = extractPreferenceList(allData);

  const [selected, setSelected] = useState<Set<number>>(new Set());

  useEffect(() => {
    const mine = extractPreferenceList(myData);
    setSelected(new Set(mine.map((p) => p.preferenceId)));
  }, [myData]);

  const credentialRequest = {
    email: userObject?.email,
    role: userObject?.role,
    usid: userObject?.usid,
  };

  const toggle = (preferenceId: number) => {
    const isSelected = selected.has(preferenceId);

    // Optimistic — flips immediately, reverted on failure rather than
    // waiting on a round trip for what's just a selection toggle.
    setSelected((prev) => {
      const next = new Set(prev);
      if (isSelected) next.delete(preferenceId);
      else next.add(preferenceId);
      return next;
    });

    const revert = () =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (isSelected) next.add(preferenceId);
        else next.delete(preferenceId);
        return next;
      });

    const onSettled = () =>
      queryClient.invalidateQueries({ queryKey: ["GetMyPreferences"] });

    if (isSelected) {
      removePreferences.mutate(
        { credentialRequest, preferenceIds: [preferenceId] },
        { onError: revert, onSettled },
      );
    } else {
      addPreferences.mutate(
        { credentialRequest, preferenceIds: [preferenceId] },
        { onError: revert, onSettled },
      );
    }
  };

  return (
    <div className="content" style={{ maxWidth: 980 }}>
      <div className="split" style={{ alignItems: "flex-start" }}>
        <SettingsNav />
        <div className="grow col gap16">
          <div className="card" style={{ padding: 18 }}>
            <div className="b7 t16" style={{ marginBottom: 2 }}>
              Interests
            </div>
            <div className="muted t13" style={{ marginBottom: 16 }}>
              Pick what you're into — this shapes what gets suggested to you.
            </div>

            {isLoading && <div className="muted t13">Loading…</div>}

            {!isLoading && all.length === 0 && (
              <div className="muted t13">No preferences available yet.</div>
            )}

            <div
              className="grid gap10"
              style={{ gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))" }}
            >
              {all.map((p) => {
                const on = selected.has(p.preferenceId);
                return (
                  <button
                    key={p.preferenceId}
                    type="button"
                    className="col center gap6"
                    onClick={() => toggle(p.preferenceId)}
                    style={{
                      padding: "14px 8px",
                      borderRadius: 12,
                      border: on ? "1px solid transparent" : "1px solid var(--line2)",
                      background: on ? "var(--grad-solid)" : "var(--fill)",
                      color: on ? "#fff" : undefined,
                      cursor: "pointer",
                    }}
                  >
                    {p.imageUrl ? (
                      <span
                        aria-hidden="true"
                        style={{ fontSize: 28, lineHeight: 1 }}
                      >
                        {p.imageUrl}
                      </span>
                    ) : (
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: "50%",
                          background: "var(--line2)",
                        }}
                      />
                    )}
                    <span
                      className="t12 b6"
                      style={{
                        textAlign: "center",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        maxWidth: "100%",
                      }}
                    >
                      {p.preferenceName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
