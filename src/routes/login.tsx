import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
// import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";

import { AuthHero, AuthLegal } from "@/components/auth";
import { SocialAuthButtons } from "@/components/auth/social-auth-buttons";
import CustomInput from "@/components/custom-input";
import { AuthThemeToggle } from "@/components/theme";
import { useCustomMutation } from "@/hooks/api/use-api";
// import { useAppStore } from "@/lib/core";
import { Logo } from "@/lib/ui";
// import { updateUserObject } from "@/services/features/auth/authSlice";
import {
  fetchDeviceIP,
  getBrowserInfo,
  getDeviceOS,
  getPlatformFromUAParser,
  getReadableLocation,
} from "@/utils/helper";
import { showErrorToast } from "@/utils/toastUtils";
import { useSignIn } from "@/hooks/auth/useSignIn";
import { useVerifyTwoFactor } from "@/hooks/auth/useVerifyTwoFactor";
import { useResendTwoFactorCode } from "@/hooks/auth/useResendTwoFactorCode";
import { useDeviceMetadata } from "@/hooks/auth/use-device-metadata";
import { getFCMToken } from "@/services/firebase";

type LoginFormValues = {
  email: string;
  password: string;
  rememberMe: boolean;
};

type ResendVerificationVariables = {
  params: {
    email: string;
  };
  body: Record<string, never>;
};

export default function Login() {
  const navigate = useNavigate();
  const deviceMetadata = useDeviceMetadata();
  const platform = getPlatformFromUAParser();
  const browser = getBrowserInfo();

  const [ip, setIp] = useState<string>("");
  const [notVerifiedError, setNotVerifiedError] = useState(false);
  const [location, setLocation] = useState<string>("");
  const [, setError] = useState<string | null>(null);

  // Set when auth/login comes back with an mfaToken — gates the app behind
  // a second "enter your code" step. Holds the token the code modal is open
  // for (also doubles as its open/closed flag); `null` means closed.
  // mfaMethod decides whether the modal shows authenticator-app copy or
  // email copy (and the resend button).
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaMethod, setMfaMethod] = useState<"AUTHENTICATOR" | "EMAIL">("AUTHENTICATOR");
  const [mfaCode, setMfaCode] = useState("");
  // The exact deviceMeta sent with the login attempt that triggered the MFA
  // gate — reused for the verification call, since TwoFAVerificationRequest
  // requires one too and it should describe the same device/session.
  const lastDeviceMetaRef = useRef<Record<string, unknown> | null>(null);

  // Client-side mirror of the backend's "wait 60s, 4 codes max per sign-in"
  // rule (confirmed from the backend team) — the backend is still the real
  // enforcer, this just disables the Resend button instead of letting every
  // click round-trip into a rejection the user can't see coming.
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendCount, setResendCount] = useState(0);
  const MAX_RESENDS = 4;

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  const { control, handleSubmit, getValues, register } =
    useForm<LoginFormValues>({
      mode: "onBlur",
      defaultValues: {
        email: "",
        password: "",
        rememberMe: true,
      },
    });

  // Shared by both the email/password form and Google sign-in — both hit
  // the same mfaToken/mfaMethod gate per the backend team.
  const handleMfaRequired = ({
    mfaToken: token,
    mfaMethod: method,
  }: {
    mfaToken: string;
    mfaMethod: "AUTHENTICATOR" | "EMAIL";
  }) => {
    setMfaToken(token);
    setMfaMethod(method);
    setMfaCode("");
    setResendCooldown(0);
    setResendCount(0);
  };

  const signInMutation = useSignIn({
    setNotVerifiedError,
    endpoint: "auth/login",
    onMfaRequired: handleMfaRequired,
  });

  const verifyTwoFactor = useVerifyTwoFactor();
  const resendTwoFactorCode = useResendTwoFactorCode();

  // const dispatch = useDispatch();
  // const setAuthed = useAppStore((state) => state.setAuthed);

  useEffect(() => {
    const fetchIP = async () => {
      const deviceIP = await fetchDeviceIP();
      setIp(deviceIP);
    };

    fetchIP();
  }, []);

  useEffect(() => {
    getReadableLocation()
      .then((result) => {
        if (result.success && result.location) {
          setLocation(result.location);
        } else {
          setError(result.error || "Failed to get location");
        }
      })
      .catch((err) => setError(err.message || "An unexpected error occurred"));
  }, []);

  const resendVerificationMutation = useCustomMutation<
    unknown,
    unknown,
    ResendVerificationVariables
  >({
    endpoint: "auth/resend-verification-link",
    method: "post",
    useQueryParams: true,
    successMessage: (data: any) => data?.message || "Verification email sent",
  });

  const onSubmit = async (data: LoginFormValues) => {
    let fcmToken = null;

    try {
      // Check current permission

      // If permission is blocked, inform user
      if (Notification.permission === "denied") {
        console.warn(
          "⚠️ Notification permission is blocked. User needs to enable it in browser settings.",
        );

        showErrorToast({
          type: "warning",
          title:
            "Please enable notifications in your browser settings to receive updates",
        });
      } else if (Notification.permission === "default") {
        // Request permission if not yet asked
        const permission = await Notification.requestPermission();
        console.log("Permission request result:", permission);

        if (permission === "granted") {
          fcmToken = await getFCMToken();
        }
      } else if (Notification.permission === "granted") {
        // Permission already granted
        fcmToken = await getFCMToken();
      }
    } catch (error) {
      console.error("Error getting FCM token:", error);
      // Don't block login if FCM token fails
    }

    const deviceMeta = {
      deviceOS: getDeviceOS(),
      deviceIP: ip,
      location: location,
      platform: platform,
      browser: browser,
      firebaseClientToken: fcmToken,
    };
    lastDeviceMetaRef.current = deviceMeta;

    const formValues = {
      email: data.email,
      password: data.password,
      deviceMeta,
    };

    signInMutation?.mutate(formValues);
  };

  const submitMfaCode = () => {
    if (!mfaToken || mfaCode.trim().length < 6 || verifyTwoFactor.isPending) {
      return;
    }
    verifyTwoFactor.mutate({
      code: mfaCode,
      mfaToken,
      deviceMeta: lastDeviceMetaRef.current,
    });
  };

  const resendMfaCode = () => {
    if (!mfaToken || resendCooldown > 0 || resendCount >= MAX_RESENDS || resendTwoFactorCode.isPending) {
      return;
    }
    resendTwoFactorCode.mutate(
      { mfaToken },
      {
        onSuccess: () => {
          setResendCooldown(60);
          setResendCount((n) => n + 1);
        },
      },
    );
  };

  const resendVerificationEmail = () => {
    const email = getValues("email");

    if (!email) {
      showErrorToast("Enter your email address first.");
      return;
    }

    resendVerificationMutation.mutate({
      params: {
        email,
      },
      body: {},
    });
  };

  return (
    <div className="authwrap">
      <AuthThemeToggle />

      <div className="authform">
        <div className="authinner">
          <div className="authbrand">
            <Logo />
          </div>

          <div
            className="display"
            style={{
              fontSize: 30,
              marginBottom: 6,
            }}
          >
            Welcome back
          </div>

          <div
            className="muted t14"
            style={{
              marginBottom: 22,
            }}
          >
            Sign in to pick up where you left off.
          </div>

          <form
            className="card"
            style={{ padding: 26 }}
            onSubmit={handleSubmit(onSubmit)}
            noValidate
          >
            <SocialAuthButtons
              {...deviceMetadata}
              endpoint="auth/login/oauth2"
              onMfaRequired={handleMfaRequired}
            />

            <div className="authdiv">or with email</div>

            <CustomInput<LoginFormValues>
              name="email"
              id="login-email"
              control={control}
              type="email"
              label="Email"
              placeholder="you@example.com"
              autoComplete="email"
              rules={{
                required: "Email is required",
                pattern: {
                  value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                  message: "Enter a valid email address",
                },
              }}
            />

            <div className="row between" style={{ marginBottom: 7 }}>
              <label
                className="label"
                htmlFor="login-password"
                style={{ marginBottom: 0 }}
              >
                Password
              </label>

              <button
                type="button"
                className="blue t12 b6"
                onClick={() => navigate("/forgot-password")}
              >
                Forgot password?
              </button>
            </div>

            <CustomInput<LoginFormValues>
              name="password"
              id="login-password"
              control={control}
              type="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              className="auth-input-last"
              rules={{
                required: "Password is required",
              }}
            />

            {notVerifiedError && (
              <button
                type="button"
                className="blue t12 b6"
                style={{
                  display: "block",
                  marginLeft: "auto",
                  marginTop: 8,
                }}
                disabled={resendVerificationMutation.isPending}
                onClick={resendVerificationEmail}
              >
                {resendVerificationMutation.isPending
                  ? "Sending..."
                  : "Resend verification email"}
              </button>
            )}

            <label
              className="row gap8 muted t13"
              style={{
                margin: "14px 0 16px",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                {...register("rememberMe")}
                style={{
                  width: 15,
                  height: 15,
                  accentColor: "var(--blue)",
                }}
              />

              <span>Keep me signed in for 30 days</span>
            </label>

            <button
              type="submit"
              className="btn btn-blue btn-block"
              disabled={signInMutation.isPending}
            >
              {signInMutation.isPending ? "Signing in..." : "Sign in"}
            </button>

            <div
              className="row center muted t14"
              style={{
                marginTop: 16,
                gap: 5,
              }}
            >
              <span>Don&apos;t have an account?</span>

              <button
                type="button"
                className="blue b6"
                onClick={() => navigate("/signup")}
              >
                Create one
              </button>
            </div>
          </form>

          <AuthLegal verb="continuing" />
        </div>
      </div>

      <AuthHero
        title="Your audience. Your terms."
        sub="Subscriptions, pay-per-view drops, live gifting and coins — one account, one payout, same day. Creators on Fanation keep the relationship and the revenue."
      />

      {mfaToken && (
        <div
          className="overlay"
          onClick={() => {
            setMfaToken(null);
            setMfaCode("");
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Two-factor authentication"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="col gap16">
              <div>
                <div className="display" style={{ fontSize: 22, marginBottom: 6 }}>
                  Enter your 2FA code
                </div>
                <div className="muted t13" style={{ lineHeight: 1.5 }}>
                  {mfaMethod === "EMAIL"
                    ? "We sent a 6-digit code to your email — enter it below to finish signing in."
                    : "Enter the 6-digit code from your authenticator app to finish signing in."}
                </div>
              </div>

              <input
                className="input"
                placeholder="Input code"
                value={mfaCode}
                maxLength={6}
                autoFocus
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitMfaCode();
                }}
              />

              {(verifyTwoFactor.error as any)?.response?.status === 401 && (
                <div className="t13" style={{ color: "var(--coral-ink)" }}>
                  This sign-in has expired or been blocked after too many wrong
                  codes — close this and sign in again.
                </div>
              )}

              <button
                type="button"
                className="btn btn-blue btn-block"
                disabled={mfaCode.trim().length < 6 || verifyTwoFactor.isPending}
                onClick={submitMfaCode}
              >
                {verifyTwoFactor.isPending ? "Verifying…" : "Verify"}
              </button>

              {mfaMethod === "EMAIL" && (
                <button
                  type="button"
                  className="btn btn-ghost btn-block btn-sm"
                  disabled={resendCooldown > 0 || resendCount >= MAX_RESENDS || resendTwoFactorCode.isPending}
                  onClick={resendMfaCode}
                >
                  {resendTwoFactorCode.isPending
                    ? "Sending…"
                    : resendCount >= MAX_RESENDS
                      ? "No more codes available — sign in again"
                      : resendCooldown > 0
                        ? `Resend code (${resendCooldown}s)`
                        : "Resend code"}
                </button>
              )}

              <button
                type="button"
                className="btn btn-ghost btn-block"
                onClick={() => {
                  setMfaToken(null);
                  setMfaCode("");
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// import { useEffect, useState } from "react";
// import { useForm } from "react-hook-form";
// // import { useDispatch } from "react-redux";
// import { useNavigate } from "react-router-dom";
// import { getRedirectResult } from "firebase/auth";

// import { AuthHero, AuthLegal } from "@/components/auth";
// import { SocialAuthButtons } from "@/components/auth/social-auth-buttons";
// import CustomInput from "@/components/custom-input";
// import { AuthThemeToggle } from "@/components/theme";
// import { useCustomMutation } from "@/hooks/api/use-api";
// // import { useAppStore } from "@/lib/core";
// import { Logo } from "@/lib/ui";
// // import { updateUserObject } from "@/services/features/auth/authSlice";
// import {
//   fetchDeviceIP,
//   getBrowserInfo,
//   getDeviceOS,
//   getPlatformFromUAParser,
//   getReadableLocation,
// } from "@/utils/helper";
// import { showErrorToast } from "@/utils/toastUtils";
// import { useSignIn } from "@/hooks/auth/useSignIn";
// import { useDeviceMetadata } from "@/hooks/auth/use-device-metadata";
// import { getFCMToken, auth } from "@/services/firebase";
// import { GOOGLE_DEVICE_META_KEY } from "@/hooks/auth/use-google-sign-in";

// type LoginFormValues = {
//   email: string;
//   password: string;
//   rememberMe: boolean;
// };

// type ResendVerificationVariables = {
//   params: {
//     email: string;
//   };
//   body: Record<string, never>;
// };

// export default function Login() {
//   const navigate = useNavigate();
//   const deviceMetadata = useDeviceMetadata();
//   const platform = getPlatformFromUAParser();
//   const browser = getBrowserInfo();

//   const [ip, setIp] = useState<string>("");
//   const [notVerifiedError, setNotVerifiedError] = useState(false);
//   const [location, setLocation] = useState<string>("");
//   const [, setError] = useState<string | null>(null);

//   // Separate not-verified flag for the Google flow so it doesn't
//   // collide with the email/password form's state.
//   const [notVerifiedErrorGoogle, setNotVerifiedErrorGoogle] = useState(false);
//   const [, setIsProcessingRedirect] = useState(false);

//   const { control, handleSubmit, getValues, register } =
//     useForm<LoginFormValues>({
//       mode: "onBlur",
//       defaultValues: {
//         email: "",
//         password: "",
//         rememberMe: true,
//       },
//     });

//   const signInMutation = useSignIn({
//     setNotVerifiedError,
//     endpoint: "auth/login",
//   });

//   const googleSignInMutation = useSignIn({
//     setNotVerifiedError: setNotVerifiedErrorGoogle,
//     endpoint: "auth/login/oauth2",
//   });

//   // const dispatch = useDispatch();
//   // const setAuthed = useAppStore((state) => state.setAuthed);

//   useEffect(() => {
//     const fetchIP = async () => {
//       const deviceIP = await fetchDeviceIP();
//       setIp(deviceIP);
//     };

//     fetchIP();
//   }, []);

//   useEffect(() => {
//     getReadableLocation()
//       .then((result) => {
//         if (result.success && result.location) {
//           setLocation(result.location);
//         } else {
//           setError(result.error || "Failed to get location");
//         }
//       })
//       .catch((err) => setError(err.message || "An unexpected error occurred"));
//   }, []);

//   // Handles the return trip from Google's redirect flow. Runs once on
//   // mount; if the user didn't just come back from Google, `result`
//   // is null and this is a no-op.
//   useEffect(() => {
//     let isMounted = true;

//     const processRedirect = async () => {
//       setIsProcessingRedirect(true);

//       try {
//         const result = await getRedirectResult(auth);
//         console.log("[Login] getRedirectResult ->", result);
//         console.log("[Login] auth.currentUser ->", auth.currentUser);

//         if (!result) {
//           if (auth.currentUser) {
//             console.warn(
//               "[Login] Firebase DID authenticate the user, but the redirect result was lost.",
//             );
//           }
//           return;
//         }

//         const idToken = await result.user.getIdToken();

//         const storedMeta = sessionStorage.getItem(GOOGLE_DEVICE_META_KEY);

//         const deviceMetaDto = storedMeta
//           ? JSON.parse(storedMeta)
//           : {
//               deviceOS: getDeviceOS(),
//               deviceIP: ip,
//               location,
//               platform,
//               browser,
//             };

//         sessionStorage.removeItem(GOOGLE_DEVICE_META_KEY);

//         googleSignInMutation.mutate({
//           token: idToken,
//           deviceMetaDto,
//         });
//       } catch (err: any) {
//         console.error("❌ [Login] Google redirect sign-in failed:", err);
//         showErrorToast(
//           err?.message || "Google sign-in failed. Please try again.",
//         );
//       } finally {
//         if (isMounted) {
//           setIsProcessingRedirect(false);
//         }
//       }
//     };

//     processRedirect();

//     return () => {
//       isMounted = false;
//     };
//     // Intentionally run once on mount only.
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, []);

//   const resendVerificationMutation = useCustomMutation<
//     unknown,
//     unknown,
//     ResendVerificationVariables
//   >({
//     endpoint: "auth/resend-verification-link",
//     method: "post",
//     useQueryParams: true,
//     successMessage: (data: any) => data?.message || "Verification email sent",
//   });

//   const onSubmit = async (data: LoginFormValues) => {
//     let fcmToken = null;

//     try {
//       // Check current permission

//       // If permission is blocked, inform user
//       if (Notification.permission === "denied") {
//         console.warn(
//           "⚠️ Notification permission is blocked. User needs to enable it in browser settings.",
//         );

//         showErrorToast({
//           type: "warning",
//           title:
//             "Please enable notifications in your browser settings to receive updates",
//         });
//       } else if (Notification.permission === "default") {
//         // Request permission if not yet asked
//         const permission = await Notification.requestPermission();
//         console.log("Permission request result:", permission);

//         if (permission === "granted") {
//           fcmToken = await getFCMToken();
//         }
//       } else if (Notification.permission === "granted") {
//         // Permission already granted
//         fcmToken = await getFCMToken();
//       }
//     } catch (error) {
//       console.error("Error getting FCM token:", error);
//       // Don't block login if FCM token fails
//     }

//     const formValues = {
//       email: data.email,
//       password: data.password,
//       deviceMeta: {
//         deviceOS: getDeviceOS(),
//         deviceIP: ip,
//         location: location,
//         platform: platform,
//         browser: browser,
//         firebaseClientToken: fcmToken,
//       },
//     };

//     signInMutation?.mutate(formValues);
//   };

//   const resendVerificationEmail = () => {
//     const email = getValues("email");

//     if (!email) {
//       showErrorToast("Enter your email address first.");
//       return;
//     }

//     resendVerificationMutation.mutate({
//       params: {
//         email,
//       },
//       body: {},
//     });
//   };

//   return (
//     <div className="authwrap">
//       <AuthThemeToggle />

//       <div className="authform">
//         <div className="authinner">
//           <div className="authbrand">
//             <Logo />
//           </div>

//           <div
//             className="display"
//             style={{
//               fontSize: 30,
//               marginBottom: 6,
//             }}
//           >
//             Welcome back
//           </div>

//           <div
//             className="muted t14"
//             style={{
//               marginBottom: 22,
//             }}
//           >
//             Sign in to pick up where you left off.
//           </div>

//           <form
//             className="card"
//             style={{ padding: 26 }}
//             onSubmit={handleSubmit(onSubmit)}
//             noValidate
//           >
//             <SocialAuthButtons
//               {...deviceMetadata}
//               endpoint="auth/login/oauth2"
//               // disabled={isProcessingRedirect}
//             />

//             <div className="authdiv">or with email</div>

//             <CustomInput<LoginFormValues>
//               name="email"
//               id="login-email"
//               control={control}
//               type="email"
//               label="Email"
//               placeholder="you@example.com"
//               autoComplete="email"
//               rules={{
//                 required: "Email is required",
//                 pattern: {
//                   value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
//                   message: "Enter a valid email address",
//                 },
//               }}
//             />

//             <div className="row between" style={{ marginBottom: 7 }}>
//               <label
//                 className="label"
//                 htmlFor="login-password"
//                 style={{ marginBottom: 0 }}
//               >
//                 Password
//               </label>

//               <button
//                 type="button"
//                 className="blue t12 b6"
//                 onClick={() => navigate("/forgot-password")}
//               >
//                 Forgot password?
//               </button>
//             </div>

//             <CustomInput<LoginFormValues>
//               name="password"
//               id="login-password"
//               control={control}
//               type="password"
//               placeholder="Enter your password"
//               autoComplete="current-password"
//               className="auth-input-last"
//               rules={{
//                 required: "Password is required",
//               }}
//             />

//             {(notVerifiedError || notVerifiedErrorGoogle) && (
//               <button
//                 type="button"
//                 className="blue t12 b6"
//                 style={{
//                   display: "block",
//                   marginLeft: "auto",
//                   marginTop: 8,
//                 }}
//                 disabled={resendVerificationMutation.isPending}
//                 onClick={resendVerificationEmail}
//               >
//                 {resendVerificationMutation.isPending
//                   ? "Sending..."
//                   : "Resend verification email"}
//               </button>
//             )}

//             <label
//               className="row gap8 muted t13"
//               style={{
//                 margin: "14px 0 16px",
//                 cursor: "pointer",
//               }}
//             >
//               <input
//                 type="checkbox"
//                 {...register("rememberMe")}
//                 style={{
//                   width: 15,
//                   height: 15,
//                   accentColor: "var(--blue)",
//                 }}
//               />

//               <span>Keep me signed in for 30 days</span>
//             </label>

//             <button
//               type="submit"
//               className="btn btn-blue btn-block"
//               disabled={signInMutation.isPending}
//             >
//               {signInMutation.isPending ? "Signing in..." : "Sign in"}
//             </button>

//             <div
//               className="row center muted t14"
//               style={{
//                 marginTop: 16,
//                 gap: 5,
//               }}
//             >
//               <span>Don&apos;t have an account?</span>

//               <button
//                 type="button"
//                 className="blue b6"
//                 onClick={() => navigate("/signup")}
//               >
//                 Create one
//               </button>
//             </div>
//           </form>

//           <AuthLegal verb="continuing" />
//         </div>
//       </div>

//       <AuthHero
//         title="Your audience. Your terms."
//         sub="Subscriptions, pay-per-view drops, live gifting and coins — one account, one payout, same day. Creators on Fanation keep the relationship and the revenue."
//       />
//     </div>
//   );
// }
