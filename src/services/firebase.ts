import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type MessagePayload,
} from "firebase/messaging";
import api from "@/services/axios";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(firebaseApp);

const getMessagingInstance = async () => {
  const supported = await isSupported();

  if (!supported) {
    console.warn("Firebase Messaging is not supported in this browser.");

    return null;
  }

  return getMessaging(firebaseApp);
};

export const getFCMToken = async (): Promise<string | null> => {
  try {
    if (!("Notification" in window)) {
      return null;
    }

    if (Notification.permission !== "granted") {
      return null;
    }

    const messaging = await getMessagingInstance();

    if (!messaging) {
      return null;
    }

    const serviceWorkerRegistration = await navigator.serviceWorker.register(
      "/firebase-messaging-sw.js",
    );

    const currentToken = await getToken(messaging, {
      vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
      serviceWorkerRegistration,
    });

    if (!currentToken) {
      console.warn("No FCM registration token is available.");

      return null;
    }

    return currentToken;
  } catch (error) {
    console.error("Unable to retrieve FCM token:", error);

    return null;
  }
};

const DEVICE_ID_KEY = "fanation-device-id";

/** A stable id for this browser install — generated once, reused forever
 *  (until local storage is cleared). Confirmed by the backend team as the
 *  second field sync-fcm-token now wants: "any ID that stays the same for
 *  that install." */
function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    // Storage blocked (private window, etc.) — fall back to a per-session
    // id rather than failing outright; it just won't persist across reloads.
    return crypto.randomUUID();
  }
}

/** POST notifications/sync-fcm-token — confirmed to exist by the backend
 *  team as the way to register a push token outside of login (previously
 *  the token was only ever sent once, as part of the login request body —
 *  meaning a token that rotates mid-session, which FCM tokens do, never got
 *  re-registered until the next login). Body shape confirmed directly:
 *  { FCMToken, deviceId } (capitalized "FCMToken", unlike the camelCase
 *  "fcmToken" this originally guessed) — backend said the old body still
 *  works too, so this is additive, not a breaking rename. Best-effort:
 *  never throws, since a failed resync shouldn't break anything else. */
export async function syncFcmToken(token: string): Promise<void> {
  try {
    await api.post("notifications/sync-fcm-token", {
      FCMToken: token,
      deviceId: getDeviceId(),
    });
  } catch (error) {
    console.warn("[syncFcmToken] best-effort resync failed:", error);
  }
}

/** POST notifications/remove-fcm-token — new endpoint, confirmed by the
 *  backend team to be called "before logout" so this device stops
 *  receiving push once signed out. Best-effort, same reasoning as
 *  syncFcmToken: logout must still complete even if this fails. */
export async function removeFcmToken(): Promise<void> {
  try {
    const token = await getFCMToken();
    if (!token) return;
    await api.post("notifications/remove-fcm-token", { FCMToken: token });
  } catch (error) {
    console.warn("[removeFcmToken] best-effort removal failed:", error);
  }
}

/** A persistent foreground-message subscription — `onMessage` itself already
 *  fires on every incoming message, it's not a one-shot API. The previous
 *  `onMessageListener` (kept below for compatibility, unused now) wrapped it
 *  in a Promise that resolved on the first message and had to be re-armed by
 *  the caller afterward; each re-arm called `onMessage(...)` again without
 *  ever unsubscribing the prior one, so a long-lived session accumulated one
 *  extra permanent SDK listener per push notification received. Returns the
 *  real unsubscribe function — callers tear it down in their own effect
 *  cleanup instead of a manual isListening flag. Resolves to a no-op if
 *  messaging isn't supported in this browser, so callers can treat the
 *  return value uniformly either way. */
export const subscribeToMessages = async (
  onMessageReceived: (payload: MessagePayload) => void,
): Promise<() => void> => {
  const messaging = await getMessagingInstance();
  if (!messaging) return () => {};
  return onMessage(messaging, onMessageReceived);
};

export default firebaseApp;
