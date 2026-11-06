import { UserObject } from "@/utils/types";
import { useFetchSettings } from "../useFetchSettings";
import { useCustomMutation, useGetData } from "@/hooks/api/use-api";

export const useFetchProfile = (userObject: UserObject, enabled?: boolean) => {
  return useFetchSettings({
    endpoint: "/profile/view",
    queryKeyPrefix: "viewProfile",
    userObject,
    enabled,
  });
};

export const useFetchDisplaySettings = (userObject: UserObject) => {
  return useFetchSettings({
    endpoint: "/profile/settings/display/view",
    queryKeyPrefix: "displaySettings",
    userObject,
  });
};

/** GET /profile/analytics — confirmed GET, not the POST-as-a-"view"
 *  convention profile/view and the settings endpoints use (that was the
 *  wrong guess, corrected here). Follows the other real GET endpoints on
 *  this same service that need identity instead — profile/preferences/all
 *  and /my — with email/role/usid as query params rather than a body.
 *  Response shape still isn't confirmed by swagger (profile-service's docs
 *  endpoint has been 500ing all session); see studio/analytics.tsx's
 *  header comment for how that's handled defensively. */
export const useFetchProfileAnalytics = (userObject?: UserObject) =>
  useGetData({
    url: `profile/analytics?email=${encodeURIComponent(userObject?.email ?? "")}&role=${encodeURIComponent(userObject?.role ?? "")}&usid=${encodeURIComponent(userObject?.usid ?? "")}`,
    queryKey: ["ProfileAnalytics", userObject?.email],
    enabled: !!userObject?.email,
  });

/** PUT /profile/settings/display/update?theme=&language= — enum query params
 *  (theme: LIGHT|DARK|SYSTEM, language: ENGLISH|FRENCH|SPANISH) alongside a
 *  CredentialRequest body. Call as
 *  mutate({ params: { theme, language }, body: { email, role, usid } }). */
export const useUpdateDisplaySettings = () =>
  useCustomMutation({
    endpoint: "/profile/settings/display/update",
    method: "put",
    useQueryParams: true,
  });

export const useFetchNotificationSettings = (userObject: UserObject) => {
  return useFetchSettings({
    endpoint: "/profile/settings/notification/view",
    queryKeyPrefix: "notificationSettings",
    userObject,
  });
};

/** PUT /profile/settings/notification/update?inAppNotification=&email=&mentioned=
 *  — same query-params-plus-body shape as display settings above. */
export const useUpdateNotificationSettings = () =>
  useCustomMutation({
    endpoint: "/profile/settings/notification/update",
    method: "put",
    useQueryParams: true,
    successMessage: "Notification settings saved",
  });

export const useFetchPrivacyAndSafetySettings = (userObject: UserObject) => {
  return useFetchSettings({
    endpoint: "/profile/settings/privacy-safety/view",
    queryKeyPrefix: "privacyAndSafetySettings",
    userObject,
  });
};

/** POST /profile/settings/privacy-safety/update — body-only, no query params
 *  (UpdatePrivacySettingsRequest: { privacyRequest, credentialRequest }). */
export const useUpdatePrivacySettings = () =>
  useCustomMutation({
    endpoint: "/profile/settings/privacy-safety/update",
    successMessage: "Privacy settings saved",
  });

/** POST /profile/settings/account/view — which of TikTok/X/Facebook/Google
 *  are currently linked. No update endpoint exists in this API for linking
 *  itself (that's presumably a separate OAuth flow), so this is read-only. */
export const useFetchLinkedAccounts = (userObject: UserObject) => {
  return useFetchSettings({
    endpoint: "/profile/settings/account/view",
    queryKeyPrefix: "linkedAccounts",
    userObject,
  });
};

/** GET /profile/preferences/all — the full catalog of selectable interests,
 *  flat query params rather than a body. Entries are { preferenceName,
 *  imageUrl } only (confirmed from a full live payload, 16/16 entries) —
 *  imageUrl is a literal emoji character, not a URL, render as text not
 *  <img src>. NO id field anywhere, despite POST .../add's swagger
 *  requiring preferenceIds: number[] and this controller having a GET
 *  .../{preferenceId} — a real backend data-contract gap (the id exists in
 *  the model, this response DTO just doesn't surface it), not something
 *  fixable from here. See settings-preferences.tsx's header comment. */
export const useFetchAllPreferences = (userObject?: UserObject) =>
  useGetData({
    url: `profile/preferences/all?email=${encodeURIComponent(userObject?.email ?? "")}&role=${encodeURIComponent(userObject?.role ?? "")}&usid=${encodeURIComponent(userObject?.usid ?? "")}`,
    queryKey: ["GetAllPreferences", userObject?.email],
    enabled: !!userObject?.email,
  });

/** GET /profile/preferences/my — the subset of the catalog this user has
 *  already selected. Same missing-id gap as /all, above. */
export const useFetchMyPreferences = (userObject?: UserObject) =>
  useGetData({
    url: `profile/preferences/my?email=${encodeURIComponent(userObject?.email ?? "")}&role=${encodeURIComponent(userObject?.role ?? "")}&usid=${encodeURIComponent(userObject?.usid ?? "")}`,
    queryKey: ["GetMyPreferences", userObject?.email],
    enabled: !!userObject?.email,
  });

/** POST /profile/preferences/add — body: UserPreferenceRequest
 *  { credentialRequest, preferenceIds: number[] } per its own swagger —
 *  but nothing in this app can currently supply a real preferenceId (see
 *  useFetchAllPreferences above), so no caller should wire this up to a
 *  live toggle until the backend gap is resolved. Kept for when it is. */
export const useAddPreferences = () =>
  useCustomMutation({
    endpoint: "/profile/preferences/add",
  });

/** DELETE /profile/preferences/remove — same body shape as add, above. */
export const useRemovePreferences = () =>
  useCustomMutation({
    endpoint: "/profile/preferences/remove",
    method: "delete",
  });

export const useFetchAgoraRTCToken = (uid: string, channelName: string) => {
  return useFetchSettings({
    endpoint: `/agora/rtc-token?channel=${channelName}&uid=${uid}`,
    queryKeyPrefix: "fetchAgoraRTCToken",
  });
};
