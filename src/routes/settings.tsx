import { useNavigate } from "react-router-dom";
import { useAppStore } from "@/lib/core";
import { LinkRow, SettingsNav } from "@/components/settings-nav";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useFetchLinkedAccounts } from "@/hooks/apiHooks";

// Backend enum values (TIKTOK/X_APP/FACEBOOK/GOOGLE) differ from this app's
// route slugs (tiktok/x/facebook/google) — mapped here rather than changing
// either convention.
//
// Design's merge added a second "Content preferences" card to this exact
// page, backed by a hardcoded PREF_CATS list and the mock S.preferences/
// S.setPreferences store (localStorage only, no API call) — a full
// duplicate of the real, already-working Interests page at
// /settings/preferences (settings-preferences.tsx), which drives the same
// concept off the real preferences catalog and persists through
// POST/DELETE profile/preferences. Keeping both would mean two different
// "set your interests" UIs with two different, disconnected data sources
// on the same settings area. Dropped here in favor of the one that's real.
const PROVIDERS = [
  ["tiktok", "TikTok", "TIKTOK"],
  ["x", "X App", "X_APP"],
  ["facebook", "Facebook", "FACEBOOK"],
  ["google", "Google", "GOOGLE"],
] as const;

export default function SettingsPage() {
  const S = useAppStore();
  const navigate = useNavigate();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data: linkedAccountsData } = useFetchLinkedAccounts(userObject);
  const linkedAccounts: string[] =
    (linkedAccountsData as { data?: { linkedAccounts?: string[] } } | undefined)
      ?.data?.linkedAccounts ?? [];

  return (
    <div className="content" style={{ maxWidth: 980 }}>
      <div className="split" style={{ alignItems: "flex-start" }}>
        <SettingsNav />
        <div className="grow col gap16">
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>
              Security
            </div>
            <hr className="divider" />
            <LinkRow
              label="Password"
              onClick={() => navigate("/settings/account/change-password")}
            />
            <hr className="divider" />
            <LinkRow
              label="Login sessions"
              onClick={() => navigate("/settings/account/login-sessions")}
            />
            <hr className="divider" />
            <LinkRow
              label="Two-factor authentication"
              onClick={() => navigate("/settings/account/two-factor")}
            />
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>
              Linked accounts
            </div>
            <hr className="divider" />
            {PROVIDERS.map(([slug, label, backendValue], i) => (
              <div key={slug}>
                <LinkRow
                  label={label}
                  trailing={
                    linkedAccounts.includes(backendValue) ? (
                      <span className="mint t12 b6">Connected</span>
                    ) : undefined
                  }
                  onClick={() => navigate(`/settings/account/link/${slug}`)}
                />
                {i < PROVIDERS.length - 1 && <hr className="divider" />}
              </div>
            ))}
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>
              Account management
            </div>
            <hr className="divider" />
            <LinkRow label="Log out" onClick={() => S.openModal("logout")} />
            <hr className="divider" />
            <LinkRow
              label="Delete account"
              danger
              onClick={() => navigate("/settings/account/delete-account")}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
