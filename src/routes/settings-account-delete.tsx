// src/routes/settings-account-delete.tsx
//
// Real-ified against DELETE profile/account, found directly in
// profile-service's swagger docs (account-controller, operationId
// "deleteAccount") — not documented in any feed doc. Takes no body and no
// query params; scoped to whoever the auth token belongs to, same as
// profile/block and auth/sessions.
//
// The password field stays, but it's a CLIENT-SIDE confirmation gate only
// — the real endpoint doesn't take a password (or anything else) in its
// body, so nothing here is sent to the server. It's kept because deleting
// an account is irreversible and the old mock's friction (type your
// password before the button even enables) is worth keeping regardless of
// what the backend itself requires. A second, explicit confirm dialog sits
// between the button and the actual DELETE call for the same reason.

import { useState } from "react";
import { PasswordField } from "@/components/auth";
import { SettingsBack, SettingsNav } from "@/components/settings-nav";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useCustomMutation } from "@/hooks/api/use-api";
import { useLogout } from "@/hooks/auth/use-logout";

export default function SettingsDeleteAccountPage() {
  const logout = useLogout();
  const [password, setPassword] = useState("");
  const [confirming, setConfirming] = useState(false);

  const deleteAccount = useCustomMutation({
    endpoint: "profile/account",
    method: "delete",
    successMessage: () => "Account deleted",
    onSuccessCallback: () => logout(),
    onError: () => setConfirming(false),
  });

  return (
    <div className="content" style={{ maxWidth: 980 }}>
      <div className="split" style={{ alignItems: "flex-start" }}>
        <SettingsNav />
        <div className="col gap16" style={{ maxWidth: 460, width: "100%" }}>
          <SettingsBack />
          <div className="t14" style={{ lineHeight: 1.6 }}>
            Deleting your account will permanently erase all data associated with it, including your
            email address, wallet balance, and uploaded content.
          </div>
          <div className="t14 b6">To continue, enter your account password.</div>
          <PasswordField value={password} onChange={setPassword} placeholder="Password" autoComplete="current-password" />
          <button
            className="btn btn-red"
            disabled={!password}
            onClick={() => setConfirming(true)}
          >
            Continue
          </button>
        </div>
      </div>

      {confirming && (
        <ConfirmDialog
          title="Delete your account?"
          message="This permanently erases your account, wallet balance, and uploaded content. This can't be undone."
          confirmLabel={deleteAccount.isPending ? "Deleting…" : "Delete account"}
          isPending={deleteAccount.isPending}
          onConfirm={() => deleteAccount.mutate({})}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
