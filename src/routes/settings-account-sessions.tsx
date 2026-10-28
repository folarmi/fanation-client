// src/routes/settings-account-sessions.tsx
//
// Real-ified against GET auth/sessions, found directly in auth-service's
// swagger docs (not documented in any feed doc). Each row is confirmed
// SessionResponse-shaped — {id, deviceOS, browser, platform, deviceIP,
// location, lastActive} — a flat array under `data`, not the Page wrapper
// most other list endpoints in this app use.
//
// The multi-select "close sessions" UI is back, but auth-service still has
// no per-session revoke endpoint (no DELETE auth/sessions/{id} or
// equivalent) — a backend request for one is pending. Rather than silently
// drop a selected row from the list and imply it was actually closed
// remotely, the action toasts the same "isn't available yet" placeholder
// the rest of this app already uses for real-but-unbuilt features
// (settings-account-link.tsx, settings-privacy.tsx). "Log out of this
// device" (useLogout, now real — see use-logout.ts) stays as the one
// session-ending action that's genuinely possible today.
//
// Nothing in SessionResponse marks which row IS the current device, so all
// rows render the same way rather than guessing one into an "Active now"
// badge the old mock fabricated.

import { useState } from "react";
import { useAppStore } from "@/lib/core";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useGetData } from "@/hooks/api/use-api";
import { SettingsBack, SettingsNav } from "@/components/settings-nav";
import { useLogout } from "@/hooks/auth/use-logout";

interface SessionResponse {
  id: number;
  deviceOS?: string;
  browser?: string;
  platform?: string;
  deviceIP?: string;
  location?: string;
  lastActive?: string;
}

export default function SettingsSessionsPage() {
  const S = useAppStore();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const logout = useLogout();
  const [selected, setSelected] = useState<Record<number, boolean>>({});

  const { data, isLoading } = useGetData({
    url: "auth/sessions",
    queryKey: ["GetSessions"],
    enabled: !!userObject?.email,
  });

  const sessions: SessionResponse[] =
    (data as { data?: SessionResponse[] } | undefined)?.data ?? [];

  const selectedCount = Object.values(selected).filter(Boolean).length;
  const toggle = (id: number) =>
    setSelected((s) => ({ ...s, [id]: !s[id] }));

  const closeSelected = () => {
    S.toast(
      "Closing sessions remotely isn't available yet — only this device can log out for now.",
    );
  };

  return (
    <div className="content" style={{ maxWidth: 980 }}>
      <div className="split" style={{ alignItems: "flex-start" }}>
        <SettingsNav />
        <div className="grow col gap16">
          <div className="row between">
            <SettingsBack />
            <div className="row gap8">
              <button
                className="btn btn-blue btn-sm"
                disabled={selectedCount === 0}
                onClick={closeSelected}
              >
                Close session{selectedCount > 1 ? "s" : ""}
              </button>
              <button className="btn btn-ghost btn-sm" onClick={logout}>
                Log out of this device
              </button>
            </div>
          </div>
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            {isLoading && (
              <div className="muted t13" style={{ padding: 18 }}>
                Loading…
              </div>
            )}
            {!isLoading &&
              sessions.map((s, i) => (
                <div key={s.id}>
                  <div
                    className="row between"
                    style={{ padding: "14px 18px", gap: 16 }}
                  >
                    <label className="row gap12" style={{ cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={!!selected[s.id]}
                        onChange={() => toggle(s.id)}
                      />
                      <div className="col">
                        <span className="t14 b6">
                          {[s.browser, s.deviceOS].filter(Boolean).join(", ") ||
                            s.platform ||
                            "Unknown device"}
                        </span>
                        <span className="muted t12">
                          {[s.deviceIP, s.location].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                    </label>
                    {s.lastActive && (
                      <span className="muted t12">
                        {new Date(s.lastActive).toLocaleString()}
                      </span>
                    )}
                  </div>
                  {i < sessions.length - 1 && <hr className="divider" />}
                </div>
              ))}
            {!isLoading && sessions.length === 0 && (
              <div className="muted t13" style={{ padding: 18 }}>
                No sessions found.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
