// src/routes/settings-account-2fa.tsx
//
// Real-ified against auth-service's MFA endpoints — re-checked against the
// live spec after the backend team's 2FA update landed on dev. Both
// Authenticator app and Email are now real methods (Email was previously a
// disabled "coming soon" stub here because no backend support existed yet):
//   GET  auth/set-twofa/status           -> { mfaEnabled, mfaMethod }
//   PUT  auth/set-twofa/{email}          -> { mfaEnabled, secretImageUri, secret }  (authenticator QR, unchanged)
//   POST auth/set-twofa/email            (no body) -> sends an email code; used both to
//                                            start email enrollment and to get a code
//                                            before disabling email-method 2FA
//   POST auth/set-twofa/confirm          <- { code, method? } finishes turning MFA on
//                                            (method omitted for authenticator, "EMAIL" for email)
//   POST auth/set-twofa/disable          <- { code } turns it off, same body for either method
//
// GET set-twofa/status replaces the old workaround of writing mfaEnabled
// manually into Redux/localStorage after every enable/disable — there was no
// way to re-check status mid-session before this endpoint existed. Now this
// page just refetches status after a successful enable/disable instead.
//
// NOT wired here: auth/twofa-activate-deactivate/{email}/{userId} — it's
// been removed from the backend entirely per the same update, so there's
// nothing left to guess into.
//
// Login-time MFA (entering a code after password) lives in login.tsx /
// useSignIn.tsx / useVerifyTwoFactor.tsx, not here — those were updated in
// the same pass to use the new mfaToken-based verification flow.

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAppStore } from "@/lib/core";
import { SettingsBack, SettingsNav } from "@/components/settings-nav";
import { useCustomMutation, useGetData } from "@/hooks/api/use-api";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";

interface TwoFactorStatus {
  mfaEnabled: boolean;
  mfaMethod?: "AUTHENTICATOR" | "EMAIL";
}

interface TwoFactorSetup {
  mfaEnabled: boolean;
  secretImageUri?: string;
  secret?: string;
}

export default function SettingsTwoFactorPage() {
  const S = useAppStore();
  const queryClient = useQueryClient();
  const { userObject } = useAppSelector((state: RootState) => state.auth);

  const { data: statusData, isLoading: statusLoading } = useGetData<{
    data?: TwoFactorStatus;
  }>({
    url: "auth/set-twofa/status",
    queryKey: ["TwoFaStatus"],
  });
  const status = statusData?.data;
  const invalidateStatus = () =>
    queryClient.invalidateQueries({ queryKey: ["TwoFaStatus"] });

  const [code, setCode] = useState("");
  // Which method is highlighted in the OFF-state picker — purely local UI
  // state until "Set up 2FA" is pressed.
  const [method, setMethod] = useState<"AUTHENTICATOR" | "EMAIL">("AUTHENTICATOR");
  // Authenticator enrollment in progress (QR/secret from PUT set-twofa/{email}).
  const [authSetup, setAuthSetup] = useState<TwoFactorSetup | null>(null);
  // Email enrollment in progress — true once POST set-twofa/email has sent a
  // code for *turning on* email 2FA.
  const [emailSetupStarted, setEmailSetupStarted] = useState(false);
  // True once POST set-twofa/email has sent a code for *disabling* an
  // already-on email 2FA — separate flag from emailSetupStarted so the two
  // flows (enabling vs disabling) never cross-render into each other.
  const [emailDisableCodeSent, setEmailDisableCodeSent] = useState(false);

  const startAuthSetup = useCustomMutation<{ data?: TwoFactorSetup }>({
    endpoint: `auth/set-twofa/${encodeURIComponent(userObject?.email ?? "")}`,
    method: "put",
    onSuccessCallback: (data) => setAuthSetup(data?.data ?? null),
  });

  const sendEmailCode = useCustomMutation({
    endpoint: "auth/set-twofa/email",
    method: "post",
    successMessage: () => "Code sent — check your email",
  });

  const confirmSetup = useCustomMutation<unknown, unknown, { code: string; method?: "EMAIL" }>({
    endpoint: "auth/set-twofa/confirm",
    successMessage: () => "Two-factor authentication enabled",
    onSuccessCallback: () => {
      invalidateStatus();
      setAuthSetup(null);
      setEmailSetupStarted(false);
      setCode("");
    },
  });

  const disable2fa = useCustomMutation({
    endpoint: "auth/set-twofa/disable",
    successMessage: () => "Two-factor authentication disabled",
    onSuccessCallback: () => {
      invalidateStatus();
      setEmailDisableCodeSent(false);
      setCode("");
    },
  });

  const copyKey = async () => {
    if (!authSetup?.secret) return;
    try {
      await navigator.clipboard.writeText(authSetup.secret);
      S.toast("2FA key copied", "ok");
    } catch {
      S.toast("Couldn't copy — select and copy the key manually", "err");
    }
  };

  const startSetup = () => {
    if (method === "AUTHENTICATOR") {
      startAuthSetup.mutate({});
    } else {
      sendEmailCode.mutate(
        {},
        { onSuccess: () => setEmailSetupStarted(true) },
      );
    }
  };

  const requestDisableCode = () => {
    sendEmailCode.mutate(
      {},
      { onSuccess: () => setEmailDisableCodeSent(true) },
    );
  };

  if (statusLoading) {
    return (
      <div className="content" style={{ maxWidth: 980 }}>
        <div className="split" style={{ alignItems: "flex-start" }}>
          <SettingsNav />
          <div className="col gap16" style={{ maxWidth: 520, width: "100%" }}>
            <SettingsBack />
            <div className="card" style={{ padding: 16 }}>
              <span className="muted t13">Loading…</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const mfaEnabled = !!status?.mfaEnabled;

  return (
    <div className="content" style={{ maxWidth: 980 }}>
      <div className="split" style={{ alignItems: "flex-start" }}>
        <SettingsNav />
        <div className="col gap16" style={{ maxWidth: 520, width: "100%" }}>
          <SettingsBack />

          {mfaEnabled && status?.mfaMethod === "EMAIL" ? (
            emailDisableCodeSent ? (
              <div className="col gap16">
                <div className="card" style={{ padding: 16 }}>
                  <div className="b7 t14" style={{ marginBottom: 4 }}>
                    Two-factor authentication is on (Email)
                  </div>
                  <div className="muted t13">
                    Enter the code we just emailed you to turn it off.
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
            ) : (
              <div className="col gap16">
                <div className="card" style={{ padding: 16 }}>
                  <div className="b7 t14" style={{ marginBottom: 4 }}>
                    Two-factor authentication is on (Email)
                  </div>
                  <div className="muted t13">
                    We'll email you a code to confirm turning it off.
                  </div>
                </div>
                <button
                  className="btn btn-red"
                  disabled={sendEmailCode.isPending}
                  onClick={requestDisableCode}
                >
                  {sendEmailCode.isPending ? "Sending…" : "Send code to disable"}
                </button>
              </div>
            )
          ) : mfaEnabled ? (
            <div className="col gap16">
              <div className="card" style={{ padding: 16 }}>
                <div className="b7 t14" style={{ marginBottom: 4 }}>
                  Two-factor authentication is on (Authenticator app)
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
          ) : authSetup ? (
            <div className="col gap16">
              {authSetup.secretImageUri && (
                <div className="card row center" style={{ padding: 16 }}>
                  <img
                    src={authSetup.secretImageUri}
                    alt="2FA QR code"
                    width={180}
                    height={180}
                  />
                </div>
              )}

              {authSetup.secret && (
                <button className="btn btn-blue btn-block" onClick={copyKey}>
                  2FA Key · {authSetup.secret}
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
          ) : emailSetupStarted ? (
            <div className="col gap16">
              <div className="card" style={{ padding: 16 }}>
                <div className="b7 t14" style={{ marginBottom: 4 }}>
                  Check your email
                </div>
                <div className="muted t13">
                  Enter the 6-digit code we just sent you to finish turning on
                  email 2FA.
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
                className="btn btn-blue"
                disabled={code.trim().length < 6 || confirmSetup.isPending}
                onClick={() => confirmSetup.mutate({ code, method: "EMAIL" })}
              >
                {confirmSetup.isPending ? "Confirming…" : "Confirm 2FA"}
              </button>

              <button
                className="btn btn-ghost btn-block btn-sm"
                disabled={sendEmailCode.isPending}
                onClick={() => sendEmailCode.mutate({})}
              >
                {sendEmailCode.isPending ? "Sending…" : "Resend code"}
              </button>
            </div>
          ) : (
            <div className="col gap16">
              <div className="card" style={{ padding: 16 }}>
                <div className="b7 t14" style={{ marginBottom: 4 }}>
                  Two-factor authentication is off
                </div>
                <div className="muted t13">
                  Protect your account with a one-time code on top of your
                  password.
                </div>
              </div>

              <div className="muted t11 up">Verification method</div>
              <div className="col gap8">
                <button
                  type="button"
                  className="card row between"
                  aria-pressed={method === "AUTHENTICATOR"}
                  onClick={() => setMethod("AUTHENTICATOR")}
                  style={{
                    padding: "14px 16px",
                    borderColor:
                      method === "AUTHENTICATOR" ? "var(--blue-ink)" : "var(--line)",
                    background:
                      method === "AUTHENTICATOR" ? "rgba(37,153,246,.06)" : "",
                  }}
                >
                  <div className="col gap2" style={{ textAlign: "left" }}>
                    <span className="b6 t14">Authenticator app</span>
                    <span className="muted t12">
                      Google Authenticator, Authy, 1Password, etc.
                    </span>
                  </div>
                  {method === "AUTHENTICATOR" && (
                    <span className="chip-mint">Selected</span>
                  )}
                </button>

                <button
                  type="button"
                  className="card row between"
                  aria-pressed={method === "EMAIL"}
                  onClick={() => setMethod("EMAIL")}
                  style={{
                    padding: "14px 16px",
                    borderColor: method === "EMAIL" ? "var(--blue-ink)" : "var(--line)",
                    background: method === "EMAIL" ? "rgba(37,153,246,.06)" : "",
                  }}
                >
                  <div className="col gap2" style={{ textAlign: "left" }}>
                    <span className="b6 t14">Email</span>
                    <span className="muted t12">Get a code sent to your email</span>
                  </div>
                  {method === "EMAIL" && <span className="chip-mint">Selected</span>}
                </button>
              </div>

              <button
                className="btn btn-blue"
                disabled={startAuthSetup.isPending || sendEmailCode.isPending}
                onClick={startSetup}
              >
                {startAuthSetup.isPending || sendEmailCode.isPending
                  ? "Starting…"
                  : "Set up 2FA"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
