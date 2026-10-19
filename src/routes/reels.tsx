import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAppStore } from "@/lib/core";
import { Avatar, Icon, Loop, Scrim, Verified } from "@/lib/ui";
import { FollowBtn, creatorForModal } from "@/components/post-card";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useFetchProfile } from "@/hooks/apiHooks";
import { useInfiniteGetData } from "@/hooks/api/use-api";
import { useContentInteractions } from "@/hooks/useContentInteractions";
import {
  mapContentToFeedPost,
  unwrapFeedItem,
  type RawContent,
} from "@/lib/adapters/content";

/**
 * Reels.
 *
 * Real-ified from the fully-mocked version (CREATORS array, fake
 * likes/comments/captions), now pointed at contents/feed (mediaType=VIDEO)
 * on request, same ranked/personalized endpoint feed.tsx's main timeline
 * uses — same wrapper shape ({source, score, content}), unwrapped here the
 * same way via unwrapFeedItem. This was deliberately NOT the case before:
 * the feed doc's Step 2 ("remove anything the user has already seen") is a
 * per-user, per-content record that applies to ANY contents/feed query
 * regardless of filter, not just the specific query that first showed it —
 * so a video already scrolled past once in the main feed (every PostCard
 * auto-records a view at 50% visible — see post-card.tsx's
 * IntersectionObserver) will now vanish from Reels too, same as it would
 * from a second scroll of the main feed. That's a known, accepted tradeoff
 * of switching to this endpoint, not an oversight. Reactions and comments
 * go through the same useContentInteractions hook PostCard uses, so a
 * like/comment here is the same real action as liking/commenting on the
 * post from the main feed — these aren't a separate "reel" entity.
 *
 * The layout is Instagram's desktop one, deliberately: a single 9:16 frame that
 * takes the height of the window, the caption in a column to its left, the
 * actions in a column to its right, and the arrows pinned to the right edge of
 * the viewport rather than to the video. The sizing lives in `.reelframe` in
 * styles.css — height first, width derived from it, so nothing here needs to
 * measure anything or listen for a resize.
 *
 * Three deliberate departures from a straight copy, all of them removals:
 * there is no "Reel 3/16" counter, no "scroll or ↑ ↓" hint and no up-next
 * thumbnail. None of the three exist in any version of Instagram and each one
 * reads as scaffolding. The up-next *prefetch* those visuals were doing is
 * dropped too — there's no cheap still-frame thumbnail for a real video the
 * way the mock's photo pool had one.
 */

const kfmt = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);

export default function ReelsPage() {
  const S = useAppStore();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data: myProfile } = useFetchProfile(userObject);
  const myProfileImageUrl = (myProfile as { data?: { profileImageUrl?: string } } | undefined)
    ?.data?.profileImageUrl;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [ctext, setCtext] = useState("");

  const {
    data: reelsData,
    isLoading: reelsLoading,
    fetchNextPage,
    hasNextPage,
  } = useInfiniteGetData({
    url: `contents/feed?mediaType=VIDEO&liveStream=false&sort=createdDate,desc`,
    queryKey: ["GetReels"],
    pageSize: 10,
  });

  const rawReels: RawContent[] = useMemo(
    () =>
      (reelsData?.pages?.flatMap((page: any) => page.data?.content) ?? [])
        .filter(Boolean)
        .map(unwrapFeedItem),
    [reelsData],
  );
  const reels = useMemo(
    () => rawReels.map((r) => mapContentToFeedPost(r, userObject?.email)),
    [rawReels, userObject?.email],
  );

  const ix = reels.length
    ? ((i % reels.length) + reels.length) % reels.length
    : 0;
  const post = reels[ix];

  // Load the next page once there are only a couple of reels left to swipe
  // through, so scrolling never outruns what's been fetched.
  useEffect(() => {
    if (hasNextPage && reels.length - ix <= 2) fetchNextPage();
  }, [ix, reels.length, hasNextPage, fetchNextPage]);

  const { react, removeReaction, addComment } = useContentInteractions(
    post?.id ?? "",
    userObject?.email,
  );

  // A reel's own comments belong to it alone — swiping to the next one closes the panel.
  useEffect(() => {
    setShowComments(false);
  }, [ix]);

  const sendComment = () => {
    const v = ctext.trim();
    if (!v) return;
    addComment({ message: v });
    setCtext("");
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") setI((v) => v + 1);
      if (e.key === "ArrowUp") setI((v) => v - 1);
      if (e.key === " ") {
        e.preventDefault();
        setPaused((v) => !v);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  /* The seek line reads the real <video>. `Loop` is vendored and shared with the
     admin build, and it exposes no ref — so rather than add a prop to a file that
     has to stay byte-identical in two places, the element is found underneath the
     card. `key` on the Loop remounts it per reel, so this re-runs and re-binds. */
  const cardRef = useRef<HTMLDivElement>(null);
  const [prog, setProg] = useState(0);
  useEffect(() => {
    setProg(0);
    const v = cardRef.current?.querySelector("video");
    if (!v) return;
    const on = () => {
      if (v.duration) setProg(v.currentTime / v.duration);
    };
    v.addEventListener("timeupdate", on);
    return () => v.removeEventListener("timeupdate", on);
  }, [ix, post?.media]);

  /* A snap feed answers the wheel — that is the desktop gesture, and a trackpad
     is what most people will use. The cooldown is what stops one flick of an
     inertial scroll from firing through six reels. */
  const cool = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaY) < 12) return;
    const now = Date.now();
    if (now - cool.current < 420) return;
    cool.current = now;
    setI((v) => v + (e.deltaY > 0 ? 1 : -1));
  };

  /* …and the touch equivalent, which the page did not have at all: on a phone
     there was previously no gesture that moved between reels, only arrows. A
     drag past 45px inside 700ms is a swipe; anything shorter or slower is a tap
     and falls through to the pause handler. `swiped` is reset on touchstart so
     the tap that ends a swipe never also toggles playback. */
  const touch = useRef<{ y: number; t: number } | null>(null);
  const swiped = useRef(false);
  const onTouchStart = (e: React.TouchEvent) => {
    swiped.current = false;
    touch.current = { y: e.touches[0].clientY, t: Date.now() };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s) return;
    const dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dy) < 45 || Date.now() - s.t > 700) return;
    swiped.current = true;
    setI((v) => v + (dy < 0 ? 1 : -1));
  };
  const onCardClick = () => {
    if (!swiped.current) setPaused((v) => !v);
  };

  const act = (
    n: string,
    label: string,
    on: () => void,
    extra?: { c?: string; fill?: string },
  ) => (
    <button className="reelact" onClick={on} aria-label={label}>
      <div className="reelic">
        <Icon n={n} s={20} {...(extra || {})} />
      </div>
      <span className="reelnum" aria-hidden>
        {label}
      </span>
    </button>
  );

  if (reelsLoading && reels.length === 0) {
    return (
      <div className="reelroot row center">
        <span className="muted t14">Loading reels…</span>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="reelroot col center gap8">
        <Icon n="live" s={32} c="var(--muted)" />
        <span className="muted t14">No video posts yet</span>
      </div>
    );
  }

  const isLiked = post.myReaction === "LIKE";
  const videoUrl = post.media[0]?.url;

  return (
    <div
      className="reelroot"
      onWheel={onWheel}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className={"reelframe" + (showComments ? " comments-open" : "")}>
        <div className="reelcard" ref={cardRef} onClick={onCardClick}>
          {/* `key` forces a fresh <video> per reel: without it React reuses the
              element and the old frame hangs for a beat over the new source. */}
          {videoUrl && (
            <Loop key={post.id} src={videoUrl} active={!paused} priority />
          )}

          {/* The frames are real video and plenty are bright, so the top wash
              is unconditional — same treatment the bottom wash gets when the
              caption sits over the video (below 1360px; `.reelscrim` is
              display:none above that). */}
          <Scrim from={0.42} height="20%" top />
          <div className="reelscrim">
            <Scrim from={0.85} height="46%" />
          </div>

          {paused && (
            <div
              className="row center"
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                zIndex: 3,
              }}
            >
              <div
                className="feature-ic"
                style={{ width: 62, height: 62, background: "rgba(0,0,0,.42)" }}
              >
                <Icon n="play" s={26} c="#fff" fill="#fff" />
              </div>
            </div>
          )}

          <div className="reelseek" aria-hidden>
            <i style={{ width: `${Math.round(prog * 100)}%` }} />
          </div>
        </div>

        {/* Sibling of the card, not a child: a click here cannot bubble into the
            pause handler, so none of this needs stopPropagation. */}
        <div className="reelmeta">
          <div className="row gap8" style={{ marginBottom: 9 }}>
            <Link to={`/creator/${post.handle}`} aria-label={post.who}>
              <Avatar name={post.who} src={post.avatar} size={38} initialsOnly />
            </Link>
            <Link
              to={`/creator/${post.handle}`}
              className="row gap6 b7 t14 reelname uname"
            >
              {post.who.split(" ")[0]} {post.verified && <Verified s={13} />}
            </Link>
            {post.authorEmail !== userObject?.email && (
              <FollowBtn username={post.handle} />
            )}
          </div>
          {post.text && <div className="t14 reelcap">{post.text}</div>}
        </div>

        <div className="reelacts">
          <button
            className="reelact"
            onClick={() => (isLiked ? removeReaction() : react("LIKE"))}
            aria-label={`${isLiked ? "Unlike" : "Like"}, ${kfmt(post.counts.reactions)} likes`}
          >
            <div className="reelic">
              <Icon
                n="heart"
                s={20}
                {...(isLiked
                  ? { c: "var(--coral)", fill: "var(--coral)" }
                  : {})}
              />
            </div>
            <span className="reelnum" aria-hidden>
              {kfmt(post.counts.reactions)}
            </span>
          </button>
          {act(
            "comment",
            kfmt(post.counts.comments),
            () => setShowComments((v) => !v),
            showComments ? { c: "var(--blueL-ink)" } : undefined,
          )}
          {act("gift", "Gift", () =>
            S.openModal("gift", creatorForModal(post)),
          )}
          {act("repost", "Share", () =>
            S.toast(`Link copied — fanation.app/feed/${post.id}`),
          )}
          {act("more", "More", () => S.openModal("report", post))}
        </div>

        {/* A side panel next to the video on desktop — not an overlay on top of
            it — so the reel keeps playing fully in view while it's open. Below
            900px there's no room beside the video, so `.reelcomments` becomes
            a bottom sheet instead; see the `@media` override in styles.css.

            `.reelroot`'s wheel/touch handlers change reels on any gesture
            inside it, comments list included, since a bubbled event can't
            tell a scroll-the-list wheel from a next-reel one. Stopping
            propagation here is what leaves scrolling the list to the browser
            instead of the reel-switcher. */}
        {showComments && (
          <div
            className="reelcomments"
            onWheel={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            <div className="reelcomments-head">
              <button
                className="muted"
                onClick={() => setShowComments(false)}
                aria-label="Close comments"
              >
                <Icon n="x" s={18} />
              </button>
              <span className="b7 t14">Comments</span>
            </div>
            <div className="reelcomments-list">
              {post.comments.length === 0 && (
                <div className="muted t13" style={{ padding: "12px 0" }}>
                  No comments yet. Say hello 👋
                </div>
              )}
              {post.comments.map((c) => (
                <div
                  key={c.id}
                  className="row gap10"
                  style={{ padding: "8px 0", alignItems: "flex-start" }}
                >
                  <Avatar name={c.who} src={c.avatar} size={32} initialsOnly />
                  <div className="col">
                    <span className="t13">
                      <b className="uname">{c.who}</b>{" "}
                      <span className="muted2">@{c.handle}</span>
                    </span>
                    <span className="t14">{c.text}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="reelcomments-input">
              <Avatar name="You" src={myProfileImageUrl} size={30} initialsOnly />
              <input
                className="input"
                placeholder="Add a comment…"
                value={ctext}
                onChange={(e) => setCtext(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendComment();
                }}
              />
              <button
                className="btn btn-blue btn-sm"
                disabled={!ctext.trim()}
                onClick={sendComment}
              >
                <Icon n="send" s={15} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pinned to the right edge of the window, not to the video — the same
          place Instagram puts them. Hidden on a phone, where the swipe is the
          gesture and a floating control would sit over the action rail. */}
      <div className="reelnav">
        <button aria-label="Previous reel" onClick={() => setI(i - 1)}>
          <span style={{ transform: "rotate(-90deg)", display: "flex" }}>
            <Icon n="arrow" s={18} />
          </span>
        </button>
        <button aria-label="Next reel" onClick={() => setI(i + 1)}>
          <span style={{ transform: "rotate(90deg)", display: "flex" }}>
            <Icon n="arrow" s={18} />
          </span>
        </button>
      </div>
    </div>
  );
}
