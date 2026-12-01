import { useCallback, useRef, useState } from "react";
import { FirebaseError } from "firebase/app";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";

import { auth } from "@/services/firebase";
import { showErrorToast } from "@/utils/toastUtils";
import { useSignIn } from "./useSignIn";
import { getDeviceOS } from "@/utils/helper";

interface GoogleSignInMetadata {
  ip: string;
  location: string;
  platform: string;
  browser: string;
  endpoint?: string;
  /** Passed straight through to useSignIn — the backend team confirmed
   *  social login ("POST /login (and social login)") returns the same
   *  mfaToken/mfaMethod gate a password login does, so a Google-login
   *  account with MFA on needs the same second step. Without this, that
   *  account could never finish signing in via Google at all (finishLogin
   *  would reject the mfaToken response for having no accessToken). */
  onMfaRequired?: (info: {
    mfaToken: string;
    mfaMethod: "AUTHENTICATOR" | "EMAIL";
  }) => void;
}

const getFirebaseErrorMessage = (error: FirebaseError): string => {
  switch (error.code) {
    case "auth/popup-blocked":
      return "Your browser blocked the Google sign-in popup.";

    case "auth/account-exists-with-different-credential":
      return "An account already exists with this email using another sign-in method.";

    case "auth/network-request-failed":
      return "Unable to connect to Google. Check your internet connection.";

    case "auth/unauthorized-domain":
      return "This domain has not been authorised for Google sign-in.";

    default:
      return error.message || "Unable to sign in with Google.";
  }
};

export function useGoogleSignIn({
  ip,
  location,
  platform,
  browser,
  endpoint = "auth/login/oauth2",
  onMfaRequired,
}: GoogleSignInMetadata) {
  const [, setNotVerifiedError] = useState(false);

  const [isOpeningPopup, setIsOpeningPopup] = useState(false);
  // useState alone can't stop two rapid clicks both reading `isOpeningPopup`
  // as false before the first re-render lands — a ref updates immediately,
  // so this genuinely blocks a second call while one's in flight.
  const openingRef = useRef(false);

  const signInMutation = useSignIn({
    setNotVerifiedError,
    endpoint,
    onMfaRequired,
  });

  const signInWithGoogle = useCallback(async () => {
    console.log(
      "[GoogleSignIn] 1. called. openingRef:",
      openingRef.current,
      "isPending:",
      signInMutation.isPending,
    );

    if (openingRef.current || signInMutation.isPending) {
      console.log("[GoogleSignIn] blocked by guard — already in flight");
      return;
    }

    openingRef.current = true;
    setIsOpeningPopup(true);

    const provider = new GoogleAuthProvider();
    provider.addScope("https://www.googleapis.com/auth/userinfo.email");
    provider.addScope("https://www.googleapis.com/auth/userinfo.profile");
    provider.setCustomParameters({ prompt: "select_account" });

    try {
      console.log("[GoogleSignIn] 2. calling signInWithPopup...");
      const result = await signInWithPopup(auth, provider);
      console.log(
        "[GoogleSignIn] 3. signInWithPopup RESOLVED for:",
        result.user.email,
      );

      const idToken = await result.user.getIdToken();
      console.log("[GoogleSignIn] 4. got ID token, length:", idToken.length);

      const payload = {
        token: idToken,
        deviceMetaDto: {
          deviceOS: getDeviceOS(),
          deviceIP: ip,
          location,
          platform,
          browser,
        },
      };
      console.log(
        "[GoogleSignIn] 5. calling signInMutation.mutate with payload:",
        payload,
      );

      signInMutation.mutate(payload);
      console.log(
        "[GoogleSignIn] 6. mutate() called — check the Network tab for auth/login/oauth2 now",
      );
    } catch (error: unknown) {
      // This used to log nothing but a generic message — now it always
      // prints the real error object, including `.code`, so a silently
      // ignored case (popup-closed-by-user / cancelled-popup-request) is
      // visible in the console even though no toast shows for it.
      console.error("[GoogleSignIn] CAUGHT AN ERROR:", error);
      if (error instanceof FirebaseError) {
        console.error(
          "[GoogleSignIn] FirebaseError code:",
          error.code,
          "message:",
          error.message,
        );

        if (
          error.code === "auth/popup-closed-by-user" ||
          error.code === "auth/cancelled-popup-request"
        ) {
          console.warn(
            `[GoogleSignIn] Ignored as a user-cancel (code: ${error.code}) — ` +
              "no toast shown. If you did NOT close the popup yourself, " +
              "this is the actual bug: something is cancelling the request.",
          );
          return;
        }

        showErrorToast(getFirebaseErrorMessage(error));
        return;
      }

      console.error("[GoogleSignIn] Non-Firebase error:", error);
      showErrorToast(
        error instanceof Error
          ? error.message
          : "Unable to sign in with Google.",
      );
    } finally {
      openingRef.current = false;
      setIsOpeningPopup(false);
    }
  }, [browser, ip, location, platform, signInMutation]);

  return {
    signInWithGoogle,
    isGoogleSigningIn: isOpeningPopup || signInMutation.isPending,
  };
}
