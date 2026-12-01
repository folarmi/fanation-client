/* eslint-disable @typescript-eslint/no-explicit-any */

import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";

import { useCustomMutation } from "@/hooks/api/use-api";
import { useAppStore } from "@/lib/core";
import { updateUserObject } from "@/services/features/auth/authSlice";
import { showErrorToast } from "@/utils/toastUtils";

interface UseSignInProps {
  setNotVerifiedError: (value: boolean) => void;
  setErrorMessage?: (value: string | null) => void;
  endpoint: string;
  /** Opt-in: called instead of erroring out when the login response carries
   *  an `mfaToken` with no access token yet — this account needs a second
   *  step (a code, authenticator or email depending on `mfaMethod`) before
   *  login actually completes. Only login.tsx wires this; other callers of
   *  this hook (verify-email, signup) keep their old behavior untouched
   *  since a brand-new account can't already have MFA turned on. */
  onMfaRequired?: (info: {
    mfaToken: string;
    mfaMethod: "AUTHENTICATOR" | "EMAIL";
  }) => void;
}

interface AuthUserObject {
  email?: string;
  role?: string;
  usid?: string;
  [key: string]: unknown;
}

function getAuthErrorMessage(error: any): string {
  return (
    error?.response?.data?.data?.message ||
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    "Something went wrong. Please try again."
  );
}

/** Shared by a normal login success and by the post-2FA-code verification
 *  success (`auth/set-twofa/verification` returns the same LoginResponse
 *  shape) — both land the person in the app the same way. */
export function finishLogin(
  responseData: any,
  helpers: {
    dispatch: ReturnType<typeof useDispatch>;
    navigate: ReturnType<typeof useNavigate>;
    setAuthed: (v: boolean) => void;
  },
): boolean {
  const accessToken =
    responseData?.accessToken ??
    responseData?.access_token ??
    responseData?.token;

  if (!accessToken) {
    console.error("❌ [finishLogin] Access token missing:", responseData);
    showErrorToast(
      "Login completed, but the server did not return an access token.",
    );
    return false;
  }

  const refreshToken =
    responseData?.refreshToken ?? responseData?.refresh_token;

  const returnedUser =
    responseData?.user ?? responseData?.userObject ?? responseData;

  const userObject: AuthUserObject = {
    ...returnedUser,
    email: returnedUser?.email ?? responseData?.email,
    role: returnedUser?.role ?? responseData?.role,
    usid:
      returnedUser?.usid ??
      returnedUser?.userId ??
      returnedUser?.fanfam ??
      responseData?.usid ??
      responseData?.userId ??
      responseData?.fanfam,
  };

  localStorage.setItem("token", accessToken);
  if (refreshToken) {
    localStorage.setItem("refreshToken", refreshToken);
  }
  localStorage.setItem("userObject", JSON.stringify(userObject));

  helpers.dispatch(updateUserObject(userObject));
  helpers.setAuthed(true);
  window.dispatchEvent(new Event("auth-complete"));
  return true;
}

export const useSignIn = ({
  setNotVerifiedError,
  setErrorMessage,
  endpoint,
  onMfaRequired,
}: UseSignInProps) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  /*
   * Temporary bridge:
   * AppLayout still uses Zustand's `authed` value.
   * Remove this after AppLayout is converted to Redux authentication.
   */
  const setAuthed = useAppStore((state) => state.setAuthed);

  const signInMutation = useCustomMutation<any, any, any>({
    endpoint,
    method: "post",

    successMessage: (data) => {
      // Skip the toast when this response is actually the MFA gate, not a
      // completed login — "Login successful" would be misleading right
      // before the code prompt shows up.
      const responseData = data?.data?.data ?? data?.data ?? data;
      if (responseData?.mfaToken && onMfaRequired) return null;
      return data?.message || data?.data?.message || "Login successful";
    },

    errorMessage: (error) => getAuthErrorMessage(error),

    onSuccessCallback: (data) => {
      setNotVerifiedError(false);
      setErrorMessage?.(null);

      /*
       * Supports responses shaped like:
       *
       * { accessToken, refreshToken }
       * { data: { accessToken, refreshToken } }
       * { data: { data: { accessToken, refreshToken } } }
       */
      const responseData = data?.data?.data ?? data?.data ?? data;

      // An mfaToken means this account doesn't get a usable session from
      // /login alone — checked before the accessToken check (not after) so
      // a backend quirk that happens to also return a token can't skip the
      // code prompt. mfaMethod decides which code prompt (authenticator vs
      // email) login.tsx shows.
      if (responseData?.mfaToken && onMfaRequired) {
        onMfaRequired({
          mfaToken: responseData.mfaToken,
          mfaMethod: responseData?.mfaMethod === "EMAIL" ? "EMAIL" : "AUTHENTICATOR",
        });
        return;
      }

      const ok = finishLogin(responseData, { dispatch, navigate, setAuthed });
      if (!ok) return;

      // Your router has /feed, not /dashboard.
      navigate("/feed", {
        replace: true,
      });
    },

    onError: (error: any) => {
      const message = getAuthErrorMessage(error);

      const isNotVerified =
        message.toLowerCase() === "account has not been verified";

      setNotVerifiedError(isNotVerified);
      setErrorMessage?.(message);

      console.error("❌ [useSignIn] Login failed:", error);

      /*
       * Do not call showErrorToast here.
       * useCustomMutation already shows the message returned
       * by errorMessage, otherwise you will get two toasts.
       */
    },
  });

  return signInMutation;
};
