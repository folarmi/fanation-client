import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppStore, useT } from "@/lib/core";
import { LinkRow, SettingsNav, ToggleRow } from "@/components/settings-nav";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import {
  useFetchPrivacyAndSafetySettings,
  useUpdatePrivacySettings,
} from "@/hooks/apiHooks";

// Real-ified against the actual PrivacyRequest/PrivacyResponse schema —
// several of the old mock's toggle labels didn't correspond to any real
// field (e.g. there's no backend concept of a standalone "public following
// list" switch) and have been replaced with what the API actually tracks.
// `password` and `post.posts` have no description anywhere in the API
// spec — their labels below are a best-effort reading of the field name,
// not a confirmed meaning.
interface PrivacyState {
  profile: {
    activityStatus: boolean;
    fansCountOnProfile: boolean;
    mediaCountOnYourProfile: boolean;
    friendsList: boolean;
    password: boolean;
  };
  discoverability: { optOutOfSuggestion: boolean };
  post: {
    posts: boolean;
    allowCommentsFromSubscribers: boolean;
    postTipsSum: boolean;
  };
  watermark: { pictures: boolean; videos: boolean };
  // Not rendered as toggles — these are lists (blocked IPs/countries), not
  // booleans. Kept in state only so a save doesn't silently wipe them.
  safety: {
    blockedByGeneralIpAddresses: unknown[];
    blockedByCountry: unknown[];
  };
  drmVideoProtection: boolean;
}

const DEFAULT_STATE: PrivacyState = {
  profile: {
    activityStatus: true,
    fansCountOnProfile: true,
    mediaCountOnYourProfile: true,
    friendsList: false,
    password: false,
  },
  discoverability: { optOutOfSuggestion: false },
  post: { posts: true, allowCommentsFromSubscribers: false, postTipsSum: true },
  watermark: { pictures: false, videos: false },
  safety: { blockedByGeneralIpAddresses: [], blockedByCountry: [] },
  drmVideoProtection: false,
};

export default function SettingsPrivacyPage() {
  const S = useAppStore();
  const navigate = useNavigate();
  const t = useT();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data: privacySettings } = useFetchPrivacyAndSafetySettings(userObject);
  const updatePrivacy = useUpdatePrivacySettings();

  const [state, setState] = useState<PrivacyState>(DEFAULT_STATE);

  useEffect(() => {
    const d = (privacySettings as { data?: Partial<PrivacyState> } | undefined)?.data;
    if (!d) return;
    setState((prev) => ({
      profile: { ...prev.profile, ...d.profile },
      discoverability: { ...prev.discoverability, ...d.discoverability },
      post: { ...prev.post, ...d.post },
      watermark: { ...prev.watermark, ...d.watermark },
      safety: { ...prev.safety, ...d.safety },
      drmVideoProtection: d.drmVideoProtection ?? prev.drmVideoProtection,
    }));
  }, [privacySettings]);

  const flip = <G extends "profile" | "discoverability" | "post" | "watermark">(
    group: G,
    key: keyof PrivacyState[G],
  ) =>
    setState((s) => ({
      ...s,
      [group]: { ...s[group], [key]: !s[group][key] },
    }));

  const flipDrm = () =>
    setState((s) => ({ ...s, drmVideoProtection: !s.drmVideoProtection }));

  const save = () => {
    updatePrivacy.mutate({
      privacyRequest: state,
      credentialRequest: { email: userObject?.email, role: userObject?.role, usid: userObject?.usid },
    });
  };

  const blockedIpCount = state.safety.blockedByGeneralIpAddresses.length;
  const blockedCountryCount = state.safety.blockedByCountry.length;

  return (
    <div className="content" style={{ maxWidth: 980 }}>
      <div className="split" style={{ alignItems: "flex-start" }}>
        <SettingsNav />
        <div className="grow col gap16">
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>Profile</div>
            <hr className="divider" />
            <ToggleRow
              label="Show activity status"
              sub="Let others see when you were last active"
              on={state.profile.activityStatus}
              onChange={() => flip("profile", "activityStatus")}
            />
            <hr className="divider" />
            <ToggleRow
              label="Show subscriber count on profile"
              on={state.profile.fansCountOnProfile}
              onChange={() => flip("profile", "fansCountOnProfile")}
            />
            <hr className="divider" />
            <ToggleRow
              label="Show media count on profile"
              on={state.profile.mediaCountOnYourProfile}
              onChange={() => flip("profile", "mediaCountOnYourProfile")}
            />
            <hr className="divider" />
            <ToggleRow
              label="Show following list"
              sub="Allow others to see who you follow"
              on={state.profile.friendsList}
              onChange={() => flip("profile", "friendsList")}
            />
            <hr className="divider" />
            <ToggleRow
              label="Password-protect your profile"
              sub="Require a password for others to view your profile"
              on={state.profile.password}
              onChange={() => flip("profile", "password")}
            />
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>Discoverability</div>
            <hr className="divider" />
            <ToggleRow
              label="Opt out of suggestions"
              on={state.discoverability.optOutOfSuggestion}
              onChange={() => flip("discoverability", "optOutOfSuggestion")}
            />
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>Content</div>
            <hr className="divider" />
            <ToggleRow
              label="Show posts on profile"
              on={state.post.posts}
              onChange={() => flip("post", "posts")}
            />
            <hr className="divider" />
            <ToggleRow
              label="Allow comments only from paying subscribers"
              on={state.post.allowCommentsFromSubscribers}
              onChange={() => flip("post", "allowCommentsFromSubscribers")}
            />
            <hr className="divider" />
            <ToggleRow
              label="Show tips total on posts"
              on={state.post.postTipsSum}
              onChange={() => flip("post", "postTipsSum")}
            />
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>Watermark</div>
            <hr className="divider" />
            <ToggleRow
              label="Watermark photos"
              on={state.watermark.pictures}
              onChange={() => flip("watermark", "pictures")}
            />
            <hr className="divider" />
            <ToggleRow
              label="Watermark videos"
              on={state.watermark.videos}
              onChange={() => flip("watermark", "videos")}
            />
            <hr className="divider" />
            <ToggleRow
              label="DRM video protection"
              sub="Protect your videos from being downloaded or screen-recorded"
              on={state.drmVideoProtection}
              onChange={flipDrm}
            />
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>Safety</div>
            <hr className="divider" />
            <LinkRow
              label="Blocked accounts"
              onClick={() => navigate("/settings/blocked")}
            />
            <hr className="divider" />
            <LinkRow
              label={`Blocked IP addresses (${blockedIpCount})`}
              onClick={() => S.toast("Managing blocked IP addresses isn't available yet.")}
            />
            <hr className="divider" />
            <LinkRow
              label={`Blocked countries (${blockedCountryCount})`}
              onClick={() => S.toast("Managing blocked countries isn't available yet.")}
            />
          </div>

          <button
            className="btn btn-blue btn-sm"
            style={{ alignSelf: "flex-end" }}
            disabled={updatePrivacy.isPending}
            onClick={save}
          >
            {updatePrivacy.isPending ? "Saving…" : t("save_changes")}
          </button>
        </div>
      </div>
    </div>
  );
}
