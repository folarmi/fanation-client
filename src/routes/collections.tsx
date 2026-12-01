// src/routes/collections.tsx
//
// Real-ified from the fully-mocked version (S.myPosts/S.saved,
// CREATORS.filter(S.subs), CREATORS.filter(S.follows)) — none of those
// three mock mechanisms reflect real data anywhere in this app.
//
//   - Bookmarks: same query bookmarks.tsx already had built (but never
//     routed) — GET contents/saves?saveType=BOOKMARK. Rendered via the
//     real PostCard, same as the main feed, rather than the old custom
//     thumbnail grid — PostCard already handles locked/reaction/comment
//     state correctly and this avoids re-wiring that a second time.
//   - Subscriptions: GET subscriptions?subscriberEmail=. Confirmed fields
//     (from isActivelySubscribed, already used elsewhere) are just
//     `creator` and `endDate` — no confirmed tier/fee/status field, so
//     nothing beyond those two is shown (the old mock's "Renews Aug 17"
//     was fabricated; this shows the real endDate or nothing).
//   - Following: GET subscriptions/following?username=. Confirmed from a
//     real payload to return a flat array of EMAILS, not profile objects
//     — cross-referenced against profile/creators (same bulk-fetch +
//     email-match pattern feed.tsx already uses for live creators) to get
//     a displayable name/avatar/username.
//   - History: GET contents/history/watches and contents/history/likes —
//     found directly in content-mgt's swagger docs (not documented in any
//     feed doc). Each wraps the actual post as `content`, confirmed from a
//     real contents/history/watches payload — same shape bookmarks already
//     unwraps, so the same PostCard rendering applies. likes' wrapper shape
//     is ASSUMED identical (same service, same pattern) but not separately
//     confirmed from a real payload — if it renders empty despite the
//     endpoint returning 200, check that assumption first.

import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Avatar, Icon } from "@/lib/ui";
import { FollowBtn, PostCard } from "@/components/post-card";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useGetData, useInfiniteGetData } from "@/hooks/api/use-api";
import { useFetchProfile } from "@/hooks/apiHooks";
import { isActivelySubscribed } from "@/utils/helper";
import type { CreatorUser } from "@/utils/types";
import type { RawContent } from "@/lib/adapters/content";
import { InfiniteLoader } from "@/components/infinite-loader";

interface SubscriptionRecord {
  creator: CreatorUser;
  endDate: string;
}

const TABS = ["Bookmarks", "Subscriptions", "Following", "History"] as const;

export default function CollectionsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Lets profile.tsx's "X subscriptions" / "Y following" counts link
  // straight to the matching tab (?tab=Following) instead of always opening
  // on Bookmarks — those counts were previously inert text with nothing to
  // navigate to.
  const initialTab = TABS.includes(searchParams.get("tab") as any)
    ? (searchParams.get("tab") as (typeof TABS)[number])
    : "Bookmarks";
  const [tab, setTab] = useState<string>(initialTab);
  const [historyMode, setHistoryMode] = useState<"Watched" | "Liked">(
    "Watched",
  );
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data: myProfile } = useFetchProfile(userObject);
  const myUsername = (myProfile as { data?: { username?: string } } | undefined)
    ?.data?.username;

  // ── Bookmarks ───────────────────────────────────────────────────────
  const {
    data: bookmarksData,
    isLoading: bookmarksLoading,
    fetchNextPage: fetchNextBookmarks,
    hasNextPage: hasMoreBookmarks,
    isFetchingNextPage: isFetchingBookmarks,
  } = useInfiniteGetData({
    url: `contents/saves?saveType=BOOKMARK&userEmail=${userObject?.email}&page=0&size=20&sort=desc`,
    queryKey: ["GetUserBookmarks", userObject?.email ?? ""],
    enabled: !!userObject?.email && tab === "Bookmarks",
    pageSize: 20,
  });
  const savedPosts: RawContent[] = useMemo(
    () =>
      (bookmarksData?.pages?.flatMap((page: any) => page?.data?.content ?? []) ?? [])
        .map((save: any) => save?.content as RawContent | undefined)
        .filter((post: RawContent | undefined): post is RawContent => !!post?.publicId),
    [bookmarksData],
  );

  // ── Subscriptions ───────────────────────────────────────────────────
  const { data: subsData, isLoading: subsLoading } = useGetData({
    url: `subscriptions?page=0&size=20&subscriberEmail=${userObject?.email}`,
    queryKey: ["GetSubscriptionsForViewer"],
    enabled: !!userObject?.email && tab === "Subscriptions",
  });
  const subscriptions: SubscriptionRecord[] =
    (subsData as { data?: { content?: SubscriptionRecord[] } } | undefined)
      ?.data?.content ?? [];

  // ── Following ───────────────────────────────────────────────────────
  const { data: followingData, isLoading: followingLoading } = useGetData({
    url: `subscriptions/following?username=${encodeURIComponent(myUsername ?? "")}`,
    queryKey: ["GetFollowing", myUsername],
    enabled: !!myUsername && tab === "Following",
  });
  const followingEmails: string[] = Array.isArray(
    (followingData as { data?: unknown } | undefined)?.data,
  )
    ? ((followingData as { data?: string[] }).data as string[])
    : [];

  // profile/creators (CREATOR-role only) was the wrong resolution source —
  // "following" can target any account, not just creators, and both test
  // accounts here are plain users, so every lookup against it silently
  // failed and the whole tab rendered empty despite real data coming back.
  // profile/users has no role filter, so it's the right directory to
  // cross-reference against. Still, a lookup can fail (pagination cap,
  // account since deleted, etc.) — those are now shown by raw email rather
  // than silently dropped, same "don't invent data, don't hide real data
  // either" call routes/live.tsx already made for an equivalent gap.
  const { data: allUsersData } = useGetData({
    url: `profile/users?size=200`,
    queryKey: ["GetUsersForFollowingList"],
    enabled: followingEmails.length > 0,
  });
  const allUsers: CreatorUser[] =
    (allUsersData as { data?: { content?: CreatorUser[] } } | undefined)
      ?.data?.content ?? [];
  // Keeps the email alongside whatever profile resolved (or didn't) rather
  // than fabricating a `username` from the email — navigating to
  // /creator/:handle or calling FollowBtn with an email where a real
  // username is expected 401s and force-logs-out the viewer (see
  // services/axios.tsx), the exact hazard studio/live.tsx's and
  // LiveStreamPage.tsx's identity notes already flag.
  const followingCreators = useMemo(() => {
    const byEmail = new Map(allUsers.map((u) => [u.email, u]));
    return followingEmails.map((email) => ({
      email,
      user: byEmail.get(email) ?? null,
    }));
  }, [followingEmails, allUsers]);

  // ── History (watched / liked) ────────────────────────────────────────
  const {
    data: watchHistoryData,
    isLoading: watchHistoryLoading,
    fetchNextPage: fetchNextWatched,
    hasNextPage: hasMoreWatched,
    isFetchingNextPage: isFetchingWatched,
  } = useInfiniteGetData({
    url: `contents/history/watches?userEmail=${userObject?.email}&sort=createdDate,desc`,
    queryKey: ["GetWatchHistory", userObject?.email ?? ""],
    enabled:
      !!userObject?.email && tab === "History" && historyMode === "Watched",
    pageSize: 20,
  });
  const watchedPosts: RawContent[] = useMemo(
    () =>
      (
        watchHistoryData?.pages?.flatMap(
          (page: any) => page?.data?.content ?? [],
        ) ?? []
      )
        .map((entry: any) => entry?.content as RawContent | undefined)
        .filter(
          (post: RawContent | undefined): post is RawContent =>
            !!post?.publicId,
        ),
    [watchHistoryData],
  );

  const {
    data: likeHistoryData,
    isLoading: likeHistoryLoading,
    fetchNextPage: fetchNextLiked,
    hasNextPage: hasMoreLiked,
    isFetchingNextPage: isFetchingLiked,
  } = useInfiniteGetData({
    url: `contents/history/likes?userEmail=${userObject?.email}&sort=createdDate,desc`,
    queryKey: ["GetLikeHistory", userObject?.email ?? ""],
    enabled:
      !!userObject?.email && tab === "History" && historyMode === "Liked",
    pageSize: 20,
  });
  const likedPosts: RawContent[] = useMemo(
    () =>
      (
        likeHistoryData?.pages?.flatMap(
          (page: any) => page?.data?.content ?? [],
        ) ?? []
      )
        .map((entry: any) => entry?.content as RawContent | undefined)
        .filter(
          (post: RawContent | undefined): post is RawContent =>
            !!post?.publicId,
        ),
    [likeHistoryData],
  );

  const historyLoading =
    historyMode === "Watched" ? watchHistoryLoading : likeHistoryLoading;
  const historyPosts = historyMode === "Watched" ? watchedPosts : likedPosts;
  const fetchNextHistory =
    historyMode === "Watched" ? fetchNextWatched : fetchNextLiked;
  const hasMoreHistory =
    historyMode === "Watched" ? hasMoreWatched : hasMoreLiked;
  const isFetchingHistory =
    historyMode === "Watched" ? isFetchingWatched : isFetchingLiked;

  return (
    <div className="content">
      <h2 className="display t32" style={{ marginBottom: 16 }}>
        Collections
      </h2>
      <div
        className="row gap24"
        style={{ borderBottom: "1px solid var(--line)", marginBottom: 20 }}
      >
        {TABS.map((t) => (
          <div
            key={t}
            onClick={() => setTab(t)}
            style={{
              padding: "10px 2px",
              cursor: "pointer",
              fontWeight: 600,
              color: tab === t ? "var(--text)" : "var(--muted)",
              borderBottom:
                tab === t
                  ? "2px solid var(--blue-ink)"
                  : "2px solid transparent",
            }}
          >
            {t}
            {t === "Bookmarks" && savedPosts.length > 0 && (
              <span
                className="tag"
                style={{ marginLeft: 8, padding: "1px 8px", fontSize: 11 }}
              >
                {savedPosts.length}
              </span>
            )}
          </div>
        ))}
      </div>

      {tab === "Bookmarks" && (
        <div className="col gap16" style={{ maxWidth: 640, margin: "0 auto" }}>
          {bookmarksLoading && (
            <div className="card row center" style={{ padding: 48 }}>
              <span className="muted t13">Loading…</span>
            </div>
          )}
          {!bookmarksLoading && savedPosts.length === 0 && (
            <div
              className="card col center gap10"
              style={{ padding: 52, textAlign: "center" }}
            >
              <div className="feature-ic" style={{ background: "var(--fill)" }}>
                <Icon n="bookmark" c="var(--muted)" />
              </div>
              <div className="b7">Nothing saved yet</div>
              <div className="muted t13">
                Tap &ldquo;Save to collection&rdquo; on any post&apos;s ⋯ menu
                and it lands here.
              </div>
            </div>
          )}
          {savedPosts.map((post) => (
            <PostCard key={post.publicId} raw={post} isAlreadyBookmarked />
          ))}
          <InfiniteLoader
            onLoadMore={fetchNextBookmarks}
            hasMore={hasMoreBookmarks}
            isLoading={isFetchingBookmarks}
          />
        </div>
      )}

      {tab === "Subscriptions" && (
        <div className="grid g3 gap16">
          {subsLoading && (
            <div
              className="card row center"
              style={{ padding: 40, gridColumn: "1/-1" }}
            >
              <span className="muted t13">Loading…</span>
            </div>
          )}
          {!subsLoading &&
            subscriptions.map((sub) => {
              const isActive = isActivelySubscribed(
                [sub],
                sub.creator?.username,
              ).isActive;
              return (
                <div
                  key={sub.creator?.publicId}
                  className="card"
                  style={{ padding: 16, cursor: "pointer" }}
                  onClick={() => navigate(`/creator/${sub.creator?.username}`)}
                >
                  <div className="row gap12">
                    <Avatar
                      name={sub.creator?.fullName}
                      src={sub.creator?.profileImageUrl}
                      size={46}
                      initialsOnly
                    />
                    <div className="col">
                      <div className="b7 t14 uname">{sub.creator?.fullName}</div>
                      <div className="muted t12">@{sub.creator?.username}</div>
                    </div>
                  </div>
                  <div className="row between" style={{ marginTop: 14 }}>
                    <span className={isActive ? "chip-mint" : "tag"}>
                      {isActive ? "Active" : "Expired"}
                    </span>
                    {sub.endDate && (
                      <span className="muted t12">
                        {isActive ? "Renews" : "Ended"}{" "}
                        {new Date(sub.endDate).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          {!subsLoading && subscriptions.length === 0 && (
            <div
              className="card col center gap8"
              style={{ padding: 40, gridColumn: "1/-1" }}
            >
              <div className="b7">No active subscriptions</div>
              <div className="muted t13">
                Subscribe to a creator and they&apos;ll appear here.
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "Following" && (
        <>
          {!followingLoading && followingCreators.length === 0 ? (
            <div
              className="card col center gap10"
              style={{ padding: 52, textAlign: "center" }}
            >
              <div className="feature-ic" style={{ background: "var(--fill)" }}>
                <Icon n="users" c="var(--muted)" />
              </div>
              <div className="b7">You&apos;re not following anyone yet</div>
              <div className="muted t13">
                Hit Follow on any creator — free, no subscription needed.
              </div>
            </div>
          ) : (
            <div className="grid g3 gap16">
              {followingLoading && (
                <div
                  className="card row center"
                  style={{ padding: 40, gridColumn: "1/-1" }}
                >
                  <span className="muted t13">Loading…</span>
                </div>
              )}
              {followingCreators.map(({ email, user }) => (
                <div
                  key={email}
                  className="card row between"
                  style={{ padding: 16 }}
                >
                  <div
                    className="row gap12"
                    style={{ cursor: user ? "pointer" : "default" }}
                    onClick={() => user && navigate(`/creator/${user.username}`)}
                  >
                    <Avatar
                      name={user?.fullName ?? email}
                      src={user?.profileImageUrl}
                      size={44}
                      initialsOnly
                    />
                    <div className="col">
                      <div className="b7 t14 uname">{user?.fullName ?? email}</div>
                      <div className="muted t12">
                        {user ? `@${user.username}` : "Profile unavailable"}
                      </div>
                    </div>
                  </div>
                  {user && <FollowBtn username={user.username} />}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "History" && (
        <div className="col gap16" style={{ maxWidth: 640, margin: "0 auto" }}>
          <div className="row gap8" style={{ marginBottom: 4 }}>
            {(["Watched", "Liked"] as const).map((m) => (
              <button
                key={m}
                className={"tag" + (historyMode === m ? " on" : "")}
                style={{ cursor: "pointer", border: "none" }}
                onClick={() => setHistoryMode(m)}
              >
                {m}
              </button>
            ))}
          </div>
          {historyLoading && (
            <div className="card row center" style={{ padding: 48 }}>
              <span className="muted t13">Loading…</span>
            </div>
          )}
          {!historyLoading && historyPosts.length === 0 && (
            <div
              className="card col center gap10"
              style={{ padding: 52, textAlign: "center" }}
            >
              <div className="feature-ic" style={{ background: "var(--fill)" }}>
                <Icon n={historyMode === "Watched" ? "eye" : "heart"} c="var(--muted)" />
              </div>
              <div className="b7">
                {historyMode === "Watched"
                  ? "Nothing watched yet"
                  : "Nothing liked yet"}
              </div>
              <div className="muted t13">
                {historyMode === "Watched"
                  ? "Posts you've viewed will show up here."
                  : "Posts you've reacted to will show up here."}
              </div>
            </div>
          )}
          {historyPosts.map((post) => (
            <PostCard key={post.publicId} raw={post} />
          ))}
          <InfiniteLoader
            onLoadMore={fetchNextHistory}
            hasMore={hasMoreHistory}
            isLoading={isFetchingHistory}
          />
        </div>
      )}
    </div>
  );
}
