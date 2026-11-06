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
// Backend changed the catalog shape under us (confirmed from a live
// /preferences/all payload): entries are now just { preferenceName,
// imageUrl } — no preferenceId. Two things followed from that:
//   - imageUrl is now a literal emoji character ("💻"), not a URL — the old
//     <img src={p.imageUrl}> rendered a broken-image icon. Rendered as text
//     now, same as the design mock already does for its own hardcoded set.
//   - preferenceName is the only stable identifier left, so selection and
//     the add/remove request bodies are keyed on it instead of an id.
//     preferenceNames: string[] on the request body is inferred from that —
//     profile-service's swagger is 500ing right now so this isn't confirmed
//     against the actual UserPreferenceRequest schema. If add/remove starts
//     400ing, that's the first thing to check.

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

  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    const mine = extractPreferenceList(myData);
    setSelected(new Set(mine.map((p) => p.preferenceName)));
  }, [myData]);

  const credentialRequest = {
    email: userObject?.email,
    role: userObject?.role,
    usid: userObject?.usid,
  };

  const toggle = (preferenceName: string) => {
    const isSelected = selected.has(preferenceName);

    // Optimistic — flips immediately, reverted on failure rather than
    // waiting on a round trip for what's just a selection toggle.
    setSelected((prev) => {
      const next = new Set(prev);
      if (isSelected) next.delete(preferenceName);
      else next.add(preferenceName);
      return next;
    });

    const revert = () =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (isSelected) next.add(preferenceName);
        else next.delete(preferenceName);
        return next;
      });

    const onSettled = () =>
      queryClient.invalidateQueries({ queryKey: ["GetMyPreferences"] });

    if (isSelected) {
      removePreferences.mutate(
        { credentialRequest, preferenceNames: [preferenceName] },
        { onError: revert, onSettled },
      );
    } else {
      addPreferences.mutate(
        { credentialRequest, preferenceNames: [preferenceName] },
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
                const on = selected.has(p.preferenceName);
                return (
                  <button
                    key={p.preferenceName}
                    type="button"
                    className="col center gap6"
                    onClick={() => toggle(p.preferenceName)}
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
