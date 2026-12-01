/* eslint-disable @typescript-eslint/no-explicit-any */

import { useCustomMutation } from "@/hooks/api/use-api";

/**
 * POST auth/set-twofa/resend — email-method only (confirmed from the
 * backend team: "Email only, wait 60 seconds between codes, 4 codes max per
 * sign-in"). Body is just { mfaToken }, the same token the login response's
 * mfaToken field returned. The 60s cooldown and 4-code cap are enforced
 * server-side; login.tsx just tracks a client-side cooldown timer so the
 * button disables itself instead of relying purely on the backend's own
 * rejection to explain why a click did nothing.
 */
export const useResendTwoFactorCode = () =>
  useCustomMutation<any, any, { mfaToken: string }>({
    endpoint: "auth/set-twofa/resend",
    method: "post",
    successMessage: () => "Code sent",
    errorMessage: (error: any) =>
      error?.response?.data?.data?.message ||
      error?.response?.data?.message ||
      error?.response?.data?.error ||
      error?.message ||
      "Couldn't resend the code — try again shortly",
  });
