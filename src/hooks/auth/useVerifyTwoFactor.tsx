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
 */
export const useVerifyTwoFactor = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const setAuthed = useAppStore((state) => state.setAuthed);

  return useCustomMutation<any, any, any>({
    endpoint: "auth/set-twofa/verification",
    method: "post",
    successMessage: () => "Login successful",
    errorMessage: (error: any) =>
      error?.response?.data?.data?.message ||
      error?.response?.data?.message ||
      error?.response?.data?.error ||
      error?.message ||
      "Invalid or expired code",
    onSuccessCallback: (data) => {
      const responseData = data?.data?.data ?? data?.data ?? data;
      const ok = finishLogin(responseData, { dispatch, navigate, setAuthed });
      if (!ok) return;
      navigate("/feed", { replace: true });
    },
  });
};
