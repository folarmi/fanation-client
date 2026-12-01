// src/components/post-card/PostComposer.tsx
//
// The new design's version of the old CommentBox in its top-level-post form
// (no `commentId`). Carried over from it:
//   - text with @mention autocomplete       (useMentions / MentionDropdown)
//   - attachments, with the 10MB / 50MB rules and PostUploader's file types
//   - drag-and-drop onto the composer       (PostUploader had it)
//   - voice notes                           (VoiceRecorderModal)
//   - polls                                 (the toolbar's poll button swaps in
//                                            PollComposer, as CommentBox swapped
//                                            in <Poll />)
//
// `initialFiles`: lets a caller open the composer already holding files the
// person picked BEFORE it existed — e.g. the feed's compact camera icon opens
// its own hidden file input directly (a real, synchronous click — guaranteed
// to open the OS dialog on the first try) and only mounts this composer once
// something's been picked, instead of opening an empty composer and hoping a
// second click on its OWN camera icon reaches a hidden input in time.
//   - scheduling: the calendar button switches the composer to "schedule for
//     later" — pick a date and time and the button becomes "Schedule post"
//   - the exact request:  POST contents
//       { message, mentions, scheduledFor, mediaFiles, mediaType }
//     where `scheduledFor` is null for a normal post, or the picked local time
//     as a UTC ISO string (combineDateAndTimeToISO, unchanged).
//
// Two improvements over CommentBox:
//   - your text and attachments are only cleared once the post actually
//     succeeds, so a failed request doesn't eat what you wrote
//   - a half-filled schedule is blocked. In CommentBox, switching to schedule
//     mode and leaving the date or time empty produced scheduledFor = null,
//     so the post was published IMMEDIATELY. Now both must be set, and the
//     moment must still be in the future.
//
// Self-contained (`onClose` / `onPosted`), so it can sit inline in the feed or
// be dropped inside a modal.

import { useEffect, useRef, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useAppStore } from "@/lib/core";
import {
  Avatar,
  CoinBadge,
  Icon,
  Loop,
  Photo,
  Scrim,
  SIZES,
  Verified,
} from "@/lib/ui";
import { FollowBtn, PostCard } from "@/components/post-card";
import { useGetData, useInfiniteGetData } from "@/hooks/api/use-api";
import { useWallet } from "@/hooks/useFinance";
import { formatMoney } from "@/utils/helper"; // confirm useInfiniteGetData exists here — it's the paginated counterpart to useGetData
import { useAppSelector } from "@/services/hook";
import { RootState } from "@/services/store";
import { useWebSocket } from "@/context/WebSocketContext";
import { CreatorUser, PostCreator, StoryPost } from "@/utils/types";
import { unwrapFeedItem, type RawContent } from "@/lib/adapters/content";
import { ACCEPT_ATTR } from "@/hooks/useFileQueue";
import { formatTimeAgo } from "@/utils/helper";
import { PostComposer } from "@/components/post-composer";
import { PollGlyph } from "@/components/toolbar-icons";
import { InfiniteLoader } from "@/components/infinite-loader";
import { useFetchProfile } from "@/hooks/apiHooks";

/** One creator's stories, grouped from the flat `contents/stories` list —
 *  Instagram-style: one avatar per creator with any active story, tapping it
 *  plays through all of that creator's stories (oldest first) as segments. */
interface StoryGroup {
  creator: PostCreator;
  stories: StoryPost[];
}

function StoryViewer({
  groups,
  idx,
  close,
}: {
  groups: StoryGroup[];
  idx: number;
  close: () => void;
}) {
  const [ci, setCi] = useState(idx);
  const [si, setSi] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const c = groups[((ci % groups.length) + groups.length) % groups.length];
  const segCount = c.stories.length;
  const media = c.stories[si]?.mediaFiles?.[0];
  const isVideo = media?.mediaType === "VIDEO";
  const still = !isVideo ? media?.mediaLink : undefined;
  const loop = isVideo ? media?.mediaLink : undefined;

  const next = () => {
    if (si < segCount - 1) {
      setSi(si + 1);
      return;
    }
    setCi(ci + 1);
    setSi(0);
  };

  const prev = () => {
    if (si > 0) {
      setSi(si - 1);
      return;
    }
    const pi = (((ci - 1) % groups.length) + groups.length) % groups.length;
    setCi(ci - 1);
    setSi(groups[pi].stories.length - 1);
  };

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(next, 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ci, si, paused]);
  /* `close` is an inline arrow in the parent, so it is a new function on every
     render of the feed. Depending on it would re-register this listener each
     time, and a listener removed while a keydown is being dispatched never
     runs — which is how a store write elsewhere on the page can swallow the
     key. Register once, read the current `close` through a ref. */
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  /* The peeked neighbour only ever shows its still frame — Instagram doesn't
     autoplay the cards either side, and decoding two more videos for a strip
     the person cannot interact with yet would be pure waste. */
  const Peek = ({ at }: { at: number }) => {
    const n = groups[((at % groups.length) + groups.length) % groups.length];
    const nStill = n.stories[0]?.mediaFiles?.[0]?.mediaLink;
    return (
      <button
        className="story-peek"
        onClick={() => {
          setCi(at);
          setSi(0);
        }}
        aria-label={`View ${n.creator.username}'s story`}
        style={{
          height: "74vh",
          maxHeight: 680,
          borderRadius: 12,
          overflow: "hidden",
          position: "relative",
          opacity: 0.45,
          flex: "none",
          background: "var(--card2)",
        }}
      >
        {nStill && (
          <Photo
            sizes={SIZES.story}
            src={nStill}
            seed={n.creator.username}
            radius={12}
          />
        )}
      </button>
    );
  };

  return (
    <div
      className="overlay"
      style={{ background: "rgba(2,4,12,.9)" }}
      onClick={close}
    >
      <button
        onClick={close}
        style={{
          position: "absolute",
          top: 24,
          right: 28,
          color: "#fff",
          zIndex: 1,
        }}
      >
        <Icon n="x" s={26} />
      </button>
      <div
        className="row gap16"
        style={{ alignItems: "center" }}
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={prev} style={{ color: "#fff", flex: "none" }}>
          <span style={{ display: "flex", transform: "rotate(180deg)" }}>
            <Icon n="chevronRight" s={22} c="#fff" />
          </span>
        </button>
        {groups.length > 1 && <Peek at={ci - 2} />}
        {groups.length > 1 && <Peek at={ci - 1} />}

        <div className="col gap10" style={{ flex: "none" }}>
          <div
            className="story-main"
            style={{
              height: "85vh",
              maxHeight: 800,
              borderRadius: 12,
              overflow: "hidden",
              position: "relative",
              flex: "none",
            }}
          >
            {loop ? (
              <Loop
                key={`${c.creator.username}-${si}`}
                src={loop}
                radius={12}
                active={!paused}
                sound={!muted}
              />
            ) : still ? (
              <Photo
                sizes={SIZES.story}
                src={still}
                seed={`${c.creator.username}-${si}`}
                radius={12}
              />
            ) : null}
            <div
              className="row gap4"
              style={{ position: "absolute", top: 10, left: 12, right: 12 }}
            >
              {Array.from({ length: segCount }).map((_, seg) => (
                <div
                  key={seg}
                  style={{
                    flex: 1,
                    height: 3,
                    borderRadius: 9,
                    background: "rgba(255,255,255,.3)",
                    overflow: "hidden",
                  }}
                >
                  {seg < si && (
                    <div style={{ height: "100%", background: "#fff" }} />
                  )}
                  {seg === si && (
                    <div
                      key={`${ci}-${si}`}
                      style={{
                        height: "100%",
                        background: "#fff",
                        animation: "storyprog 4s linear forwards",
                        animationPlayState: paused ? "paused" : "running",
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
            <div
              className="row between"
              style={{ position: "absolute", top: 22, left: 12, right: 12 }}
            >
              <div className="row gap10">
                <Avatar
                  name={c.creator.name}
                  src={c.creator.profilePic}
                  size={30}
                  ring="#fff"
                  initialsOnly
                />
                <div className="col">
                  <span className="b7 t13" style={{ color: "#fff" }}>
                    {c.creator.name}
                  </span>
                  <span style={{ color: "rgba(255,255,255,.7)", fontSize: 11 }}>
                    {formatTimeAgo(c.stories[si]?.createdDate)}
                  </span>
                </div>
              </div>
              <div className="row gap6">
                <button
                  style={{ color: "#fff" }}
                  onClick={() => setMuted((m) => !m)}
                >
                  <Icon n={muted ? "volumeMute" : "volumeHigh"} s={17} />
                </button>
                <button
                  style={{ color: "#fff" }}
                  onClick={() => setPaused((p) => !p)}
                >
                  <Icon n={paused ? "play" : "pause"} s={17} />
                </button>
                <button style={{ color: "#fff" }}>
                  <Icon n="more" s={17} />
                </button>
              </div>
            </div>
            <button
              onClick={prev}
              aria-label="Previous segment"
              style={{
                position: "absolute",
                left: 0,
                top: 60,
                bottom: 60,
                width: "35%",
              }}
            />
            <button
              onClick={next}
              aria-label="Next segment"
              style={{
                position: "absolute",
                right: 0,
                top: 60,
                bottom: 60,
                width: "35%",
              }}
            />
          </div>
          <div className="row gap8" onClick={(e) => e.stopPropagation()}>
            <input
              className="input"
              placeholder={`Reply to ${c.creator.name.split(" ")[0]}…`}
              aria-label={`Reply to ${c.creator.name.split(" ")[0]}`}
              style={{
                background: "rgba(255,255,255,.06)",
                borderColor: "rgba(255,255,255,.16)",
                color: "#fff",
              }}
            />
            <button style={{ color: "#fff", flex: "none" }}>
              <Icon n="heart" s={20} />
            </button>
            <button style={{ color: "#fff", flex: "none" }}>
              <Icon n="send" s={20} />
            </button>
          </div>
        </div>

        {groups.length > 1 && <Peek at={ci + 1} />}
        {groups.length > 1 && <Peek at={ci + 2} />}
        <button onClick={next} style={{ color: "#fff", flex: "none" }}>
          <Icon n="chevronRight" s={22} c="#fff" />
        </button>
      </div>
    </div>
  );
}

export default function FeedPage() {
  const S = useAppStore();
  const navigate = useNavigate();
  const { data: walletData } = useWallet();
  const wallet = walletData?.data;
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  // Only creators can post — the same check your old Home used. Everyone else
  // sees the feed without the composer.
  const isCreator = userObject?.role === "CREATOR";
  const { data } = useFetchProfile(userObject);

  const [story, setStory] = useState<number | null>(null);
  // null = the compact card; otherwise the full composer is open — as a normal
  // post, a poll, or a post with "schedule for later" already switched on
  const [composer, setComposer] = useState<null | "post" | "poll" | "schedule">(
    null,
  );
  // Files picked from the compact card's camera/video icons, BEFORE the
  // composer exists — see the note in PostComposer.tsx for why this beats
  // opening an empty composer and hoping its own camera icon gets a second click.
  const [pickedFiles, setPickedFiles] = useState<File[]>([]);
  const quickFileInputRef = useRef<HTMLInputElement>(null);

  // Real feed data. This replaces the old `const feed = S.feed();` mock read —
  // `S` (useAppStore) is still used below for everything that's genuinely
  // local UI state (modals, toasts, coins, blocked/muted lists), just not
  // for the post list itself anymore.
  const {
    data: getTimelineContent,
    isLoading: feedLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteGetData({
    // GET contents (deprecated 11 Oct 2026, per the backend team's feed
    // doc) -> GET contents/feed: same pagination envelope, now
    // personalized/ranked server-side — but each item is wrapped as
    // { source, score, content: <post> } rather than being the post
    // directly (confirmed from a real payload). unwrapFeedItem below
    // undoes that; without it every post field reads as undefined, which
    // is why avatars/names briefly went blank after this endpoint switch.
    url: `contents/feed?sort=createdDate,desc&liveStream=false`,
    queryKey: ["GetContents"],
    pageSize: 20,
  });

  const rawFeed: RawContent[] = useMemo(
    () =>
      getTimelineContent?.pages?.flatMap((page: any) =>
        (page.data?.content ?? []).map(unwrapFeedItem),
      ) ?? [],
    [getTimelineContent],
  );

  // Blocked/muted previously worked implicitly because the mock store's
  // `S.feed()` already excluded those creators. With a real fetch that
  // filtering has to happen on this side.
  const feed = useMemo(
    () =>
      rawFeed.filter(
        (raw) =>
          !S.blocked[raw.creator?.username] &&
          !S.muted[raw.creator?.username] &&
          // "Not interested" -> S.hide(id). If your store keeps hidden ids
          // under a different name than `hidden`, this is the one line to change.
          !S.hidden?.[raw.publicId],
      ),
    [rawFeed, S.blocked, S.muted, S.hidden],
  );

  // Navigating away and back used to always land back at the top of the
  // feed, reading as "my posts disappeared" — the react-query cache for
  // ["GetContents"] was never actually cleared (2-minute staleTime, same
  // posts render instantly from cache on remount), the page itself just
  // fully unmounts on route change (no keep-alive wrapper), so scroll
  // position was lost along with it. Window scroll (not a scoped
  // container — .main has no overflow-y of its own) is saved per-pathname
  // in sessionStorage and restored once the cached posts have rendered.
  const restoredScrollRef = useRef(false);
  useEffect(() => {
    const saved = sessionStorage.getItem("feed-scroll-y");
    if (!saved || restoredScrollRef.current || feed.length === 0) return;
    restoredScrollRef.current = true;
    requestAnimationFrame(() => window.scrollTo(0, Number(saved) || 0));
  }, [feed.length]);
  useEffect(() => {
    const onScroll = () => {
      sessionStorage.setItem("feed-scroll-y", String(window.scrollY));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const {
    data: getAllCreators,
    isLoading: getAllCreatorsIsLoading,
    fetchNextPage: fetchNextCreators,
    hasNextPage: hasMoreCreators,
    isFetchingNextPage: isFetchingCreators,
  } = useInfiniteGetData({
    url: `profile/creators/suggested`,
    queryKey: ["GetCreators"],
    pageSize: 20,
  });

  const myUsername = (data as { data?: { username?: string } } | undefined)
    ?.data?.username;

  const suggested = useMemo(() => {
    // profile/creators/suggested wraps each entry as {profile, reason,
    // score} rather than returning CreatorUser directly, and — unlike the
    // old flat profile/creators directory — its payload carries no `email`
    // field at all, so the email-based self-exclusion this used to do can't
    // work here anymore. username is still present, so that's the
    // identifier used instead.
    const all =
      getAllCreators?.pages?.flatMap(
        (page: any) => page?.data?.content ?? [],
      ) ?? [];
    return all
      .map((item: { profile: CreatorUser }) => item.profile)
      .filter(
        (creator: CreatorUser) =>
          creator.username !== myUsername &&
          !S.blocked[creator.username] &&
          !S.muted[creator.username],
      );
  }, [getAllCreators, myUsername, S.blocked, S.muted]);

  // Real-ified from the mock CREATORS.filter((c) => c.live) list. The live
  // layer (useWebSocket().liveCreators) only carries {creatorId, sessionId,
  // streamStartTime} and creatorId is an email (see studio/live.tsx's
  // header) — so each entry is resolved to a real profile (name, avatar,
  // username, cover photo). A live creator who doesn't resolve this way is
  // dropped rather than linked with a raw email (navigating /live/:handle
  // with an email 401s and force-logs-out the viewer — see services/axios.tsx).
  //
  // Resolved from TWO sources merged together, not just `profile/creators`:
  // that directory may be paginated/scoped in ways that don't include every
  // creator, while `subscriptions` (the same source routes/live.tsx uses)
  // reliably has every creator this viewer actually follows — which is
  // exactly who's most likely to show up live on their home feed.
  const { liveCreators } = useWebSocket();
  const { data: subscriptionsData } = useGetData({
    url: `subscriptions?page=0&size=20&subscriberEmail=${userObject?.email}`,
    queryKey: ["GetSubscriptionsForViewer"],
    enabled: !!userObject?.email,
  });

  // Who you follow (free) — confirmed from a real payload to be a flat
  // array of EMAILS, not profile objects (see useFollowStatus.ts). Combined
  // with subscriptionsData above into one "people you're connected to" set,
  // used to scope the stories rail below (follow OR subscribe, same two
  // connection types the feed doc's own "chosen by you" pile uses).
  const { data: followingData } = useGetData({
    url: `subscriptions/following?username=${encodeURIComponent(myUsername ?? "")}`,
    queryKey: ["GetFollowing", myUsername],
    enabled: !!myUsername,
  });
  const connectedEmails = useMemo(() => {
    const following = Array.isArray(
      (followingData as { data?: unknown } | undefined)?.data,
    )
      ? ((followingData as { data?: string[] }).data as string[])
      : [];
    const subscribedCreators =
      (
        subscriptionsData as
          | { data?: { content?: { creator?: CreatorUser }[] } }
          | undefined
      )?.data?.content ?? [];
    const set = new Set(following.map((e) => e.toLowerCase()));
    for (const sub of subscribedCreators) {
      if (sub?.creator?.email) set.add(sub.creator.email.toLowerCase());
    }
    return set;
  }, [followingData, subscriptionsData]);

  const creatorByEmail = useMemo(() => {
    const allCreators =
      (getAllCreators as { data?: { content?: CreatorUser[] } } | undefined)
        ?.data?.content || [];
    const subscribedCreators =
      (
        subscriptionsData as
          | { data?: { content?: { creator?: CreatorUser }[] } }
          | undefined
      )?.data?.content ?? [];

    const map = new Map<string, CreatorUser>();
    for (const creator of allCreators) {
      if (creator?.email) map.set(creator.email.toLowerCase(), creator);
    }
    for (const sub of subscribedCreators) {
      if (sub?.creator?.email) {
        map.set(sub.creator.email.toLowerCase(), sub.creator);
      }
    }
    return map;
  }, [getAllCreators, subscriptionsData]);

  const liveNow = useMemo(
    () =>
      Array.from(liveCreators.values())
        .map((entry) => ({
          entry,
          creator: creatorByEmail.get(entry.creatorId.toLowerCase()),
        }))
        .filter(
          (x): x is { entry: typeof x.entry; creator: CreatorUser } =>
            !!x.creator && !S.blocked[x.creator.username],
        ),
    [liveCreators, creatorByEmail, S.blocked],
  );

  // Real-ified from the mock CREATORS-derived story reels. Same `contents/`
  // resource family as the main feed (StoryPost — see lib/adapters/content.ts),
  // just the dedicated `contents/stories` listing instead of the general
  // timeline. Grouped by creator (Instagram-style: one avatar per creator
  // with any active story) and sorted oldest-first within each group so
  // segment playback goes in the order they were posted.
  const { data: storiesData } = useGetData({
    url: `contents/stories?published=true&size=50&sort=createdDate,desc`,
    queryKey: ["GetStories"],
  });

  // Split into "my own" (shown separately as the "Your story" bubble, which
  // needs to be able to PLAY that story back, not just open the composer —
  // that was the bug: clicking it always opened the composer, with no way
  // to ever see a story you'd just posted) and everyone else's, ordered with
  // your own first so the single `allGroups` array both pages correctly
  // (prev/next) and backs both bubbles with one consistent index space.
  //
  // Confirmed from a real payload capture: GET contents/stories' `creator`
  // object has NO `email` field (only name/profilePic/username) — grouping
  // by creator.email silently dropped every single story regardless of
  // owner, since it was always undefined. `createdBy` IS the creator's
  // email though (same convention lib/adapters/content.ts already relies on
  // for authorEmail), so that's the real identity field here — used both as
  // the group key and to synthesize creator.email for display/React keys.
  //
  // Scoped to creators you follow or subscribe to (connectedEmails, above)
  // — contents/stories itself has no such filter param, so this is done
  // client-side, same as Instagram: you only see stories from people
  // you're actually connected to, not every published story platform-wide.
  const { myGroup, otherGroups } = useMemo(() => {
    const content =
      (storiesData as { data?: { content?: StoryPost[] } } | undefined)?.data
        ?.content ?? [];

    const byCreator = new Map<string, StoryGroup>();
    for (const story of content) {
      const email = story?.createdBy;
      const username = story?.creator?.username;
      if (!email || !username) continue;
      const isMine = email === userObject?.email;
      if (!isMine && !connectedEmails.has(email.toLowerCase())) continue;
      if (!isMine && (S.blocked[username] || S.muted[username])) continue;

      const existing = byCreator.get(email);
      if (existing) {
        existing.stories.push(story);
      } else {
        byCreator.set(email, {
          creator: { ...story.creator, email },
          stories: [story],
        });
      }
    }

    for (const group of byCreator.values()) {
      group.stories.sort(
        (a, b) => Date.parse(a.createdDate) - Date.parse(b.createdDate),
      );
    }

    const mine = userObject?.email
      ? (byCreator.get(userObject.email) ?? null)
      : null;
    if (userObject?.email) byCreator.delete(userObject.email);

    return { myGroup: mine, otherGroups: Array.from(byCreator.values()) };
  }, [storiesData, userObject?.email, connectedEmails, S.blocked, S.muted]);

  const allGroups = myGroup ? [myGroup, ...otherGroups] : otherGroups;

  return (
    <div className="content">
      <h1 className="sr-only">Home feed</h1>
      <div className="split">
        <div className="grow col gap16 feedcol">
          <div
            className="card no-scrollbar"
            style={{ padding: 14, position: "relative", overflowX: "auto" }}
          >
            <div className="row gap16" style={{ minWidth: "max-content" }}>
              <div
                className="col center gap6"
                style={{ width: 66, cursor: "pointer" }}
                onClick={() =>
                  myGroup ? setStory(0) : S.openModal("storyCompose")
                }
                aria-label={myGroup ? "View your story" : "Add to your story"}
              >
                <div
                  style={{
                    padding: 3,
                    borderRadius: "50%",
                    background: myGroup ? "var(--pink)" : "var(--line2)",
                    position: "relative",
                  }}
                >
                  <div
                    style={{
                      padding: 3,
                      borderRadius: "50%",
                      background: "var(--bg)",
                    }}
                  >
                    <Avatar
                      src={data?.data?.profileImageUrl}
                      name="You"
                      size={56}
                      initialsOnly
                    />
                  </div>
                  {/* Always reachable even when you already have a story —
                      the ring above plays it back, this adds another. */}
                  <button
                    type="button"
                    className="row center"
                    aria-label="Add to your story"
                    onClick={(e) => {
                      e.stopPropagation();
                      S.openModal("storyCompose");
                    }}
                    style={{
                      position: "absolute",
                      right: -2,
                      bottom: -2,
                      width: 22,
                      height: 22,
                      borderRadius: "50%",
                      background: "var(--blue-ink)",
                      border: "2px solid var(--bg)",
                      color: "#fff",
                    }}
                  >
                    <Icon n="plus" s={12} c="#fff" />
                  </button>
                </div>
                <span className="t12 muted">Your story</span>
              </div>
              {otherGroups.map((g, i) => (
                <button
                  key={g.creator.email}
                  className="col center gap6"
                  style={{ width: 66 }}
                  onClick={() => setStory(i + (myGroup ? 1 : 0))}
                  aria-label={`${g.creator.name}'s story`}
                >
                  <div
                    style={{
                      padding: 3,
                      borderRadius: "50%",
                      background: "var(--pink)",
                    }}
                  >
                    <div
                      style={{
                        padding: 3,
                        borderRadius: "50%",
                        background: "var(--bg)",
                      }}
                    >
                      <Avatar
                        name={g.creator.name}
                        src={g.creator.profilePic}
                        size={56}
                        initialsOnly
                      />
                    </div>
                  </div>
                  <span
                    className="t12 muted"
                    aria-hidden
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      maxWidth: 64,
                    }}
                  >
                    {g.creator.name.split(" ")[0]}
                  </span>
                </button>
              ))}
            </div>
            {/* Scroll affordance, not a control — the row itself is what scrolls.
                Sits over the last visible avatar the way the reference shows it,
                centered on the avatar row rather than the card (which also carries
                the caption line below). */}
            <div
              aria-hidden
              style={{
                position: "absolute",
                right: 8,
                top: 14 + 28,
                transform: "translateY(-50%)",
                width: 28,
                height: 28,
                borderRadius: "50%",
                background: "var(--gray-12)",
                border: "1px solid var(--line2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                pointerEvents: "none",
                boxShadow: "0 2px 8px rgba(0,0,0,0.35)",
              }}
            >
              <Icon n="chevronRight" s={13} c="var(--gray-1)" />
            </div>
          </div>
          {story != null && allGroups.length > 0 && (
            <StoryViewer
              key={story}
              groups={allGroups}
              idx={story}
              close={() => setStory(null)}
            />
          )}
          {isCreator &&
            (composer ? (
              <PostComposer
                initialMode={composer === "poll" ? "poll" : "post"}
                initialScheduling={composer === "schedule"}
                initialFiles={pickedFiles}
                onClose={() => {
                  setComposer(null);
                  setPickedFiles([]);
                }}
              />
            ) : (
              <div className="card" style={{ padding: 16 }}>
                <div className="row gap12">
                  <Avatar
                    src={data?.data?.profileImageUrl}
                    name="You"
                    size={40}
                    initialsOnly
                  />
                  <button
                    className="input"
                    style={{ textAlign: "left", color: "var(--gray-11)" }}
                    onClick={() => setComposer("post")}
                  >
                    Share something with your fans…
                  </button>
                </div>
                <div className="row between" style={{ marginTop: 12 }}>
                  <div className="row gap16 muted">
                    {/* Hidden and shared by both camera and video — one file input
                      already accepts both (see PostToolbar), so there's no reason
                      for two dialogs. A REAL, synchronous click — this is what
                      guarantees the OS dialog opens on the first try. */}
                    <input
                      ref={quickFileInputRef}
                      type="file"
                      multiple
                      accept={ACCEPT_ATTR}
                      style={{ display: "none" }}
                      onChange={(e) => {
                        const chosen = Array.from(e.target.files ?? []);
                        if (chosen.length) {
                          setPickedFiles(chosen);
                          setComposer("post");
                        }
                        e.target.value = ""; // allow picking the same file again later
                      }}
                    />
                    {(
                      [
                        ["camera", "Add photo"],
                        ["play", "Add video"],
                        ["gift", "Add gift"],
                        ["cal", "Schedule"],
                      ] as const
                    ).map(([i, label]) => (
                      <button
                        key={i}
                        className="muted"
                        aria-label={label}
                        // camera/video open the OS file picker directly — the
                        // composer only opens once something's actually chosen.
                        // cal opens the (empty) composer with scheduling on. gift
                        // (paid posts) isn't built yet, so it keeps opening the
                        // existing compose modal exactly as before.
                        onClick={() => {
                          if (i === "camera" || i === "play")
                            quickFileInputRef.current?.click();
                          else if (i === "gift") S.openModal("compose");
                          else setComposer("schedule"); // cal
                        }}
                      >
                        <Icon n={i} s={19} solid />
                      </button>
                    ))}
                    <button
                      className="muted"
                      aria-label="Add poll"
                      onClick={() => setComposer("poll")}
                    >
                      <PollGlyph s={19} />
                    </button>
                  </div>
                  <div className="row gap10">
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => navigate("/studio/live")}
                    >
                      <Icon n="live" s={15} c="var(--coral-ink)" solid />
                      Go Live
                    </button>
                  </div>
                </div>
              </div>
            ))}

          {feedLoading && (
            <div className="card row center" style={{ padding: 48 }}>
              <span
                aria-label="Loading feed"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  background: "var(--muted)",
                  display: "block",
                  animation: "blink 1.4s ease-in-out infinite",
                }}
              />
            </div>
          )}

          {!feedLoading && feed.length === 0 && (
            <div
              className="card col center gap10"
              style={{ padding: 48, textAlign: "center" }}
            >
              <div className="feature-ic" style={{ background: "var(--fill)" }}>
                <Icon n="eye" c="var(--muted)" />
              </div>
              <div className="b7">You&apos;re all caught up</div>
              <div className="muted t13">
                You&apos;ve hidden or muted everything here. Undo from the
                toasts, or find creators in Explore.
              </div>
              <button
                className="btn btn-blue btn-sm"
                onClick={() => navigate("/explore")}
              >
                Open Explore
              </button>
            </div>
          )}

          {feed.map((raw) => (
            <PostCard key={raw.publicId} raw={raw} />
          ))}

          <InfiniteLoader
            onLoadMore={fetchNextPage}
            hasMore={hasNextPage}
            isLoading={isFetchingNextPage}
          />
        </div>
        <div className="col gap16 rail">
          <div className="card" style={{ padding: 16 }}>
            <div className="row between" style={{ marginBottom: 12 }}>
              <span className="up muted">Your wallet</span>
              <CoinBadge v={(wallet?.coinBalance ?? 0).toLocaleString()} />
            </div>
            <div className="statnum mint" style={{ fontSize: 30 }}>
              {formatMoney(wallet?.availableBalance, wallet?.currency)}
            </div>
            <div className="muted t13" style={{ margin: "4px 0 12px" }}>
              Balance this month
            </div>
            <button
              className="btn btn-coin btn-block btn-sm"
              onClick={() => S.openModal("coins")}
            >
              <Icon n="plus" s={15} />
              Buy coins
            </button>
          </div>

          <div className="card" style={{ padding: 16 }}>
            <div className="up muted" style={{ marginBottom: 12 }}>
              Suggested creators
            </div>

            {getAllCreatorsIsLoading ? (
              <div className="row center" style={{ height: 120 }}>
                <span
                  aria-label="Loading creators"
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    background: "var(--muted)",
                    display: "block",
                    animation: "blink 1.4s ease-in-out infinite",
                  }}
                />
              </div>
            ) : suggested.length === 0 ? (
              <div
                className="muted t13"
                style={{ padding: "12px 0", textAlign: "center" }}
              >
                No creators available right now
              </div>
            ) : (
              <div
                className="no-scrollbar"
                style={{ maxHeight: 280, overflowY: "auto" }}
              >
                {suggested.map((creator) => (
                  <div
                    key={creator.publicId}
                    className="row between"
                    style={{ padding: "8px 0" }}
                  >
                    <div
                      className="row gap10"
                      style={{ cursor: "pointer" }}
                      onClick={() => navigate(`/creator/${creator.username}`)}
                    >
                      <Avatar
                        src={creator.profileImageUrl}
                        name={creator.fullName}
                        size={38}
                        initialsOnly
                      />
                      <div className="col">
                        <div className="row gap4 t14 b6 uname">
                          {creator.fullName?.split(" ")[0]}{" "}
                          {creator.creatorProfile?.verified && (
                            <Verified s={13} />
                          )}
                        </div>
                        <div className="muted t12">@{creator.username}</div>
                      </div>
                    </div>
                    <FollowBtn username={creator.username} />
                  </div>
                ))}
                <InfiniteLoader
                  onLoadMore={fetchNextCreators}
                  hasMore={hasMoreCreators}
                  isLoading={isFetchingCreators}
                />
              </div>
            )}
          </div>

          {liveNow.length > 0 && (
            <div className="card" style={{ padding: 16 }}>
              <div className="up muted" style={{ marginBottom: 12 }}>
                Live feed
              </div>
              <div className="col gap16">
                {liveNow.map(({ creator }) => (
                  <div
                    key={creator.username}
                    style={{
                      height: 140,
                      borderRadius: 12,
                      position: "relative",
                      overflow: "hidden",
                      cursor: "pointer",
                      background: "var(--card2)",
                    }}
                    onClick={() => navigate(`/live/${creator.username}`)}
                  >
                    {creator.coverImageUrl && (
                      <>
                        <Photo
                          sizes={SIZES.rail}
                          src={creator.coverImageUrl}
                          seed={creator.username}
                        />
                        <Scrim from={0.5} height="46%" top />
                        <Scrim from={0.75} height="68%" />
                      </>
                    )}
                    <div
                      className="badge-live"
                      style={{ position: "absolute", top: 10, left: 10 }}
                    >
                      <span className="dot" />
                      LIVE
                    </div>
                    <div
                      className="row gap8"
                      style={{
                        position: "absolute",
                        left: 10,
                        right: 10,
                        bottom: 10,
                      }}
                    >
                      <Avatar
                        name={creator.fullName || creator.username}
                        src={creator.profileImageUrl}
                        size={32}
                        ring="var(--coral)"
                        initialsOnly
                      />
                      <div className="col" style={{ minWidth: 0 }}>
                        <div
                          className="t14 b6 uname"
                          style={{
                            color: creator.coverImageUrl ? "#fff" : undefined,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {creator.fullName || creator.username} is live
                        </div>
                        <div
                          className="row gap4 t12"
                          style={{
                            color: creator.coverImageUrl
                              ? "rgba(255,255,255,.72)"
                              : undefined,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          @{creator.username}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
