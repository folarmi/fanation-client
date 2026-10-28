// src/routes/settings-account-2fa.tsx
//
// Real-ified against auth-service's real MFA endpoints (found directly in
// its swagger docs, not documented in any feed doc):
//   PUT  auth/set-twofa/{email}        -> { mfaEnabled, secretImageUri, secret }
//   POST auth/set-twofa/confirm        <- { code }   finishes setup
//   POST auth/set-twofa/disable        <- { code }   turns it off
// The old mock's method picker (SMS / Email / Face ID / Authenticator App)
// doesn't correspond to anything real — this backend only has ONE MFA
// method: a TOTP authenticator app, set up from a QR code / secret, same
// as the old mock's "paste this key into your 2FA app" copy already
// assumed. The SMS/Email/Face ID options are dropped rather than faked.
//
// NOT wired here: auth/twofa-activate-deactivate/{email}/{userId}. Its
// operationId ("enableOrDisableTfa") and lack of a `code` body make it look
// like a second, codeless way to flip MFA on/off — but confirm/disable
// above already cover setup and teardown with the code check a TOTP flow
// is supposed to require, and using the codeless one instead would mean
// disabling MFA without proving you still hold the authenticator. Left
// unused rather than guessed into something security-sensitive.
//
// NOT wired here either: what happens at LOGIN for an account with MFA
// enabled. LoginResponse carries mfaEnabled/secretImageUri fields, which
// suggests auth/login's response itself is supposed to signal "enter your
// code" rather than returning tokens directly — but useSignIn.tsx currently
// treats any accessToken-bearing response as a complete login and never
// looks at mfaEnabled. Getting that wrong would lock a real MFA user out of
// signing in at all, so it needs a real login response from an MFA-enabled
// test account before it's built, not a guess.

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { useAppStore } from "@/lib/core";
import { SettingsBack, SettingsNav } from "@/components/settings-nav";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useCustomMutation } from "@/hooks/api/use-api";
import { updateUserObject } from "@/services/features/auth/authSlice";

interface TwoFactorSetup {
  mfaEnabled: boolean;
  secretImageUri?: string;
  secret?: string;
}

export default function SettingsTwoFactorPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const S = useAppStore();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);

  // mfaEnabled on userObject reflects status as of last login. There's no
  // separate GET to re-check it mid-session, so confirm/disable below have
  // to persist the new value back into userObject themselves (both the
  // Redux slice and its localStorage mirror, same as useSignIn.tsx does at
  // login) — the previous version only updated this page's own local
  // `setup` state, which reset to null on every remount. Setting up 2FA,
  // navigating away, and coming back read userObject's stale pre-setup
  // value every time, showing "off" right after turning it on.
  const persistMfaEnabled = (enabled: boolean) => {
    if (!userObject) return;
    const next = { ...userObject, mfaEnabled: enabled };
    dispatch(updateUserObject(next));
    try {
      localStorage.setItem("userObject", JSON.stringify(next));
    } catch {
      /* storage blocked */
    }
  };

  const mfaEnabled = setup?.mfaEnabled ?? !!userObject?.mfaEnabled;

  const startSetup = useCustomMutation<{ data?: TwoFactorSetup }>({
    endpoint: `auth/set-twofa/${encodeURIComponent(userObject?.email ?? "")}`,
    method: "put",
    onSuccessCallback: (data) => setSetup(data?.data ?? null),
  });

  const confirmSetup = useCustomMutation({
    endpoint: "auth/set-twofa/confirm",
    successMessage: () => "Two-factor authentication enabled",
    onSuccessCallback: () => {
      setSetup((s) => (s ? { ...s, mfaEnabled: true } : s));
      persistMfaEnabled(true);
      setCode("");
      navigate("/settings");
    },
  });

  const disable2fa = useCustomMutation({
    endpoint: "auth/set-twofa/disable",
    successMessage: () => "Two-factor authentication disabled",
    onSuccessCallback: () => {
      setSetup({ mfaEnabled: false });
      persistMfaEnabled(false);
      setCode("");
    },
  });

  const copyKey = async () => {
    if (!setup?.secret) return;
    try {
      await navigator.clipboard.writeText(setup.secret);
      S.toast("2FA key copied", "ok");
    } catch {
      S.toast("Couldn't copy — select and copy the key manually", "err");
    }
  };

  return (
    <div className="content" style={{ maxWidth: 980 }}>
      <div className="split" style={{ alignItems: "flex-start" }}>
        <SettingsNav />
        <div className="col gap16" style={{ maxWidth: 520, width: "100%" }}>
          <SettingsBack />

          {mfaEnabled && !setup ? (
            <div className="col gap16">
              <div className="card" style={{ padding: 16 }}>
                <div className="b7 t14" style={{ marginBottom: 4 }}>
                  Two-factor authentication is on
                </div>
                <div className="muted t13">
                  Enter a code from your authenticator app to turn it off.
                </div>
              </div>
              <input
                className="input"
                placeholder="Input code"
                value={code}
                maxLength={6}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
              <button
                className="btn btn-red"
                disabled={code.trim().length < 6 || disable2fa.isPending}
                onClick={() => disable2fa.mutate({ code })}
              >
                {disable2fa.isPending ? "Disabling…" : "Disable 2FA"}
              </button>
            </div>
          ) : !setup ? (
            <div className="col gap16">
              <div className="card" style={{ padding: 16 }}>
                <div className="b7 t14" style={{ marginBottom: 4 }}>
                  Two-factor authentication is off
                </div>
                <div className="muted t13">
                  Protect your account with a code from an authenticator app
                  (Google Authenticator, Authy, 1Password, etc.) on top of
                  your password.
                </div>
              </div>
              <button
                className="btn btn-blue"
                disabled={startSetup.isPending}
                onClick={() => startSetup.mutate({})}
              >
                {startSetup.isPending ? "Starting…" : "Set up 2FA"}
              </button>
            </div>
          ) : (
            <div className="col gap16">
              {setup.secretImageUri && (
                <div className="card row center" style={{ padding: 16 }}>
                  <img
                    src={setup.secretImageUri}
                    alt="2FA QR code"
                    width={180}
                    height={180}
                  />
                </div>
              )}

              {setup.secret && (
                <button className="btn btn-blue btn-block" onClick={copyKey}>
                  2FA Key · {setup.secret}
                </button>
              )}

              <div className="card" style={{ padding: 16 }}>
                <div className="b7 t14" style={{ marginBottom: 8 }}>
                  Instructions
                </div>
                <ul
                  className="muted t13"
                  style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}
                >
                  <li>Scan the QR code, or copy the key, into your 2FA app.</li>
                  <li>
                    Enter the generated code from your 2FA app in the field
                    below.
                  </li>
                </ul>
              </div>

              <input
                className="input"
                placeholder="Input code"
                value={code}
                maxLength={6}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />

              <button
                className="btn btn-blue"
                disabled={code.trim().length < 6 || confirmSetup.isPending}
                onClick={() => confirmSetup.mutate({ code })}
              >
                {confirmSetup.isPending ? "Confirming…" : "Confirm 2FA"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
