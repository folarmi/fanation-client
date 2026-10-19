// src/routes/explore.tsx
//
// Real-ified from the fully-mocked version (CREATORS, LIVE_TITLES, fhash,
// mediaFor/poolFor cover photos, fake "Live now" rail, fake subscribe
// price). Minimal swap, not a full rework: the creator grid now comes from
// the same profile/creators/suggested endpoint feed.tsx's "Suggested
// creators" rail already uses — same {profile, reason, score} wrapper, same
// username-based self-exclusion (no `email` field on this payload, see
// feed.tsx's note).
//
// Dropped along with the mock data, since nothing real backs them:
//   - Category tags (CATS) — CreatorUser has no confirmed category field.
//   - The "Live now" rail and per-card LIVE badge — no live status exists
//     on this endpoint's payload, and cross-referencing the WebSocket live
//     layer here was explicitly out of scope for this pass.
//   - Per-creator cover photos — no cover photo exists on this payload
//     (creatorProfile has no cover field, just profileImageUrl).
// Search still filters client-side, now against the real fullName/username
// instead of the old name+handle+tag string.

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Icon, Verified } from "@/lib/ui";
import { FollowBtn } from "@/components/post-card";
import { InfiniteLoader } from "@/components/infinite-loader";
import { useAppStore } from "@/lib/core";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useFetchProfile } from "@/hooks/apiHooks";
import { useInfiniteGetData } from "@/hooks/api/use-api";
import type { CreatorUser } from "@/utils/types";

export default function ExplorePage() {
  const S = useAppStore();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data: myProfile } = useFetchProfile(userObject);
  const myUsername = (myProfile as { data?: { username?: string } } | undefined)
    ?.data?.username;

  const {
    data: suggestedData,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteGetData({
    url: `profile/creators/suggested`,
    queryKey: ["GetCreators"],
    pageSize: 20,
  });

  const list = useMemo(() => {
    const all =
      suggestedData?.pages?.flatMap(
        (page: any) => page?.data?.content ?? [],
      ) ?? [];
    const query = q.trim().toLowerCase();
    return all
      .map((item: { profile: CreatorUser }) => item.profile)
      .filter(
        (c: CreatorUser) =>
          c.username !== myUsername &&
          !S.blocked[c.username] &&
          (!query ||
            `${c.fullName}${c.username}`.toLowerCase().includes(query)),
      );
  }, [suggestedData, myUsername, S.blocked, q]);

  return (
    <div className="content">
      <div
        className="search"
        style={{ maxWidth: "none", marginBottom: 20, border: "none" }}
      >
        <Icon n="search" s={18} />
        <input
          placeholder="Search creators…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {q && (
          <button className="muted" onClick={() => setQ("")}>
            <Icon n="x" s={15} />
          </button>
        )}
      </div>

      <div className="up" style={{ marginBottom: 12, color: "var(--gray-11)" }}>
        Suggested creators
      </div>

      {isLoading && (
        <div className="card row center" style={{ padding: 52 }}>
          <span className="muted t13">Loading…</span>
        </div>
      )}

      {!isLoading && list.length === 0 && (
        <div
          className="card col center gap10"
          style={{ padding: 52, textAlign: "center" }}
        >
          <div className="feature-ic" style={{ background: "var(--fill)" }}>
            <Icon n="search" c="var(--muted)" />
          </div>
          <div className="b7">No creators match</div>
          <div className="muted t13">
            Try a different search, or clear it.
          </div>
          {q && (
            <button className="btn btn-ghost btn-sm" onClick={() => setQ("")}>
              Clear search
            </button>
          )}
        </div>
      )}

      {!isLoading && list.length > 0 && (
        <>
          <div className="grid g3 gap20">
            {list.map((c: CreatorUser) => (
              <div
                key={c.publicId}
                className="card"
                style={{ padding: 16, cursor: "pointer" }}
                onClick={() => navigate(`/creator/${c.username}`)}
              >
                <div className="row gap12" style={{ marginBottom: 14 }}>
                  <Avatar
                    name={c.fullName}
                    src={c.profileImageUrl}
                    size={48}
                    initialsOnly
                  />
                  <div className="col grow" style={{ minWidth: 0 }}>
                    <div className="row gap6 b7 uname">
                      {c.fullName}{" "}
                      {c.creatorProfile?.verified && <Verified s={13} />}
                    </div>
                    <div className="muted t13">@{c.username}</div>
                  </div>
                </div>
                <div
                  className="row between"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="muted t13">
                    {c.creatorProfile?.monthlyFee
                      ? `$${c.creatorProfile.monthlyFee}/mo`
                      : "Free"}
                  </span>
                  <FollowBtn username={c.username} />
                </div>
              </div>
            ))}
          </div>
          <InfiniteLoader
            onLoadMore={fetchNextPage}
            hasMore={hasNextPage}
            isLoading={isFetchingNextPage}
          />
        </>
      )}
    </div>
  );
}
