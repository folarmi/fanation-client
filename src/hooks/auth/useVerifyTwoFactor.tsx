/* eslint-disable @typescript-eslint/no-explicit-any */

import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";

import { useCustomMutation } from "@/hooks/api/use-api";
import { useAppStore } from "@/lib/core";
import { finishLogin } from "@/hooks/auth/useSignIn";

/**
 * POST auth/set-twofa/verification — the second step of login for an
 * mfaEnabled account. Confirmed from auth-service's swagger: unlike
 * auth/set-twofa/confirm (which just finishes turning MFA ON and returns a
 * plain string), this one returns a full LoginResponse — the same shape a
 * normal auth/login success does — so it's completed with the same
 * finishLogin() helper useSignIn uses.
 *
 * Body switched from the old { email, code, deviceMeta } to
 * { mfaToken, code, deviceMeta } — confirmed from the live spec, which
 * keeps `email` on TwoFAVerificationRequest only for backward compatibility
 * during the migration; mfaToken is what this now sends. 400 means a wrong
 * code (try again); 401 means the sign-in itself expired or got blocked
 * (5 wrong codes blocks it for 5 hours) — distinguished here so the UI can
 * tell "try again" apart from "start over."
 */
export const useVerifyTwoFactor = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const setAuthed = useAppStore((state) => state.setAuthed);

  return useCustomMutation<any, any, any>({
    endpoint: "auth/set-twofa/verification",
    method: "post",
    successMessage: () => "Login successful",
    errorMessage: (error: any) => {
      const status = error?.response?.status;
      const backendMessage =
        error?.response?.data?.data?.message ||
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message;
      if (status === 401) {
        return (
          backendMessage ||
          "This sign-in has expired or been blocked after too many wrong codes — try signing in again"
        );
      }
      return backendMessage || "Invalid or expired code";
    },
    onSuccessCallback: (data) => {
      const responseData = data?.data?.data ?? data?.data ?? data;
      const ok = finishLogin(responseData, { dispatch, navigate, setAuthed });
      if (!ok) return;
      navigate("/feed", { replace: true });
    },
  });
};
