import { useEffect, useMemo, useState } from "react";
import { useAppStore, useT } from "@/lib/core";
import { Avatar } from "@/lib/ui";
import { LinkRow, SettingsNav, ToggleRow } from "@/components/settings-nav";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useGetData } from "@/hooks/api/use-api";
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
//
// Trimmed down to just what the design shows: `password`, `post.posts`,
// `watermark`, `drmVideoProtection`, and the blocked-IP/country lists all
// stay in this state (seeded from the real fetch, included in every save)
// but have no toggle/row in the UI below — same "don't silently wipe real
// backend state the UI doesn't expose" call the blocked-IP/country lists
// already made before this trim.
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
  const t = useT();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data: privacySettings } = useFetchPrivacyAndSafetySettings(userObject);
  const updatePrivacy = useUpdatePrivacySettings();

  // Moved in from the old standalone /settings/blocked page — a nav tab
  // just to show one list didn't earn its own place next to Account/
  // Notifications/Display/Privacy/Interests, and it's safety-adjacent
  // content anyway. Same GET profile/block this page's own "Blocked
  // accounts" row already linked out to.
  const { data: blockedData, isLoading: blockedLoading } = useGetData({
    url: "profile/block",
    queryKey: ["GetBlockedUsers"],
    enabled: !!userObject?.email,
  });
  const blockedHandles = useMemo(() => {
    const payload = (blockedData as { data?: unknown } | undefined)?.data;
    const list: unknown[] = Array.isArray(payload)
      ? payload
      : ((payload as { content?: unknown[] } | undefined)?.content ?? []);
    return list
      .map((entry) =>
        typeof entry === "string"
          ? entry
          : (entry as { username?: string } | undefined)?.username,
      )
      .filter((h): h is string => !!h);
  }, [blockedData]);

  const [showBlocked, setShowBlocked] = useState(false);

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

  const save = () => {
    updatePrivacy.mutate({
      privacyRequest: state,
      credentialRequest: { email: userObject?.email, role: userObject?.role, usid: userObject?.usid },
    });
  };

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
              label="Public following list"
              sub="Allow others to see who you follow"
              on={state.profile.friendsList}
              onChange={() => flip("profile", "friendsList")}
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
            <div className="up muted" style={{ padding: "14px 18px" }}>Safety</div>
            <hr className="divider" />
            <LinkRow
              label="Blocked accounts"
              onClick={() => setShowBlocked((v) => !v)}
            />
            {showBlocked && (
              <>
                <hr className="divider" />
                {blockedLoading && (
                  <div className="muted t13" style={{ padding: "0 18px 14px" }}>
                    Loading…
                  </div>
                )}
                {!blockedLoading && blockedHandles.length === 0 && (
                  <div className="muted t13" style={{ padding: "0 18px 14px" }}>
                    Accounts you block from a profile or post will show up
                    here.
                  </div>
                )}
                {!blockedLoading &&
                  blockedHandles.map((handle) => (
                    <div
                      key={handle}
                      className="row between"
                      style={{ padding: "9px 18px", gap: 16 }}
                    >
                      <div className="row gap10">
                        <Avatar name={handle} size={28} />
                        <span className="t13 b6">@{handle}</span>
                      </div>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => S.unblock(handle)}
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
              </>
            )}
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
