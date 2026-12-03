// src/lib/adapters/content.ts
//
// This file is the ONLY place that should know what the backend's JSON
// actually looks like. Components only ever see `FeedPost` / `FeedComment`.
// When the backend adds a feature, you extend this file and the components
// keep working unmodified.
//
// The raw types (StoryPost, MediaFile, PostComment, ...) come from your real
// `@/utils/types`, so this file can't drift out of sync with them.

import type { StoryPost, MediaFile, PostComment } from "@/utils/types";

/** Alias kept so existing imports of `RawContent` keep working. */
export type RawContent = StoryPost;

/** GET contents/feed's actual item shape, confirmed from a real payload —
 *  NOT the flat post the deprecated GET contents returned. Each entry is
 *  `{ source, score, content: <the actual post> }`: `score` is backend
 *  tuning only (never shown), `source` is the "why you're seeing this"
 *  pile ("trending" confirmed; "subscription"/"recommendation" per the
 *  feed doc but not yet seen on a real payload). */
export interface FeedItem {
  source?: string;
  score?: number;
  content: RawContent;
}

/** Unwraps one GET contents/feed entry to the real post, carrying `source`
 *  along as `__feedSource` so mapContentToFeedPost can still surface it.
 *  Also works unchanged on a plain RawContent (no `.content` wrapper) —
 *  every other endpoint (contents/stories, contents/saves, contents/{id})
 *  returns posts unwrapped already, so call sites that might see either
 *  shape don't need their own branching.
 *
 *  Checks for `.content.publicId` specifically, not just `.content` — a
 *  plain RawContent (StoryPost) has its own vestigial, always-empty-in-
 *  practice `content?: any` field, which would otherwise be mistaken for
 *  the feed wrapper on an already-unwrapped post. */
export function unwrapFeedItem(
  item: unknown,
): RawContent & { __feedSource?: string } {
  const wrapper = item as { source?: string; content?: Record<string, unknown> };
  if (wrapper?.content && typeof wrapper.content === "object" && "publicId" in wrapper.content) {
    return { ...(wrapper.content as unknown as RawContent), __feedSource: wrapper.source };
  }
  return item as RawContent;
}

export type FeedMediaKind = "PHOTO" | "VIDEO" | "AUDIO" | "DOCUMENT";

export interface FeedMedia {
  url: string;
  kind: FeedMediaKind;
  isVideo: boolean;
  /** Photos and videos are drawn as tiles; audio and documents can't be —
   *  they get a player / a link instead (see MediaExtras.tsx). */
  isVisual: boolean;
  duration?: string; // not in MediaFile today; stays optional for when it is
}

export interface FeedComment {
  id: string;
  authorEmail: string;
  mine: boolean;
  who: string;
  handle: string;
  avatar?: string;
  createdAt?: string;
  text: string;
  media: FeedMedia[];
  myReaction: string | null;
  reactionCount: number;
  byReactionType: Record<string, number>;
  replies: FeedComment[];
}

export interface FeedPollOption {
  id: string; // PollChoice.publicId — what a vote request needs
  label: string;
  votes: number;
  pct: number;
}

export interface FeedPost {
  id: string;
  authorEmail: string;
  who: string;
  handle: string;
  avatar?: string;
  verified: boolean;
  live: boolean;
  createdAt: string;
  text?: string;

  media: FeedMedia[];

  poll: FeedPollOption[] | null;
  pollVotedIndex: number | null;
  pollTotalVotes: number;
  pollExpiresAt: string | null; // ISO, null when the post has no poll/duration
  pollClosed: boolean;
  pollDuration?: { days: number; hours: number; minutes: number };

  locked: boolean;
  price?: number;
  /** "subscription" | "recommendation" | "trending" per the feed doc — only
   *  cosmetic (a "why you're seeing this" badge), never confirmed from a
   *  real payload yet. Optional; nothing renders it today. */
  source?: string;

  counts: {
    reactions: number;
    comments: number;
    byReactionType: Record<string, number>;
  };
  myReaction: string | null;
  isBookmarked: boolean;

  comments: FeedComment[];

  /** Escape hatch — the untouched raw object, for anything not promoted above. */
  raw: RawContent;
}

const REACTION_TYPES = ["LIKE", "DISLIKE", "LOVE", "LOL"] as const;

export function mapMedia(file: MediaFile): FeedMedia {
  // Anything without a recognisable type is treated as a photo, as before.
  const kind = (file.mediaType ?? "PHOTO") as FeedMediaKind;
  return {
    url: file.mediaLink,
    kind,
    isVideo: kind === "VIDEO",
    isVisual: kind === "PHOTO" || kind === "VIDEO",
    // MediaFile has no duration field yet — reading it defensively means
    // the moment the backend adds one, this line just starts working.
    duration: (file as { duration?: string }).duration,
  };
}

type CommentAuthor = {
  name?: string;
  username?: string;
  profilePic?: string;
  email?: string;
};

/**
 * Comments (and their replies) -> FeedComment, recursively.
 *
 * What the API really sends on a comment (per the old CommentThread), beyond
 * what `PostComment` types:
 *   - `userInfo`  { name, username, profilePic, email }  — the author
 *   - `mediaFiles`                                       — attachments
 * Replies can also arrive shaped like a StoryPost, i.e. with `creator`
 * instead of `userInfo`, and their own replies under `comments` — both are
 * handled, exactly as the old thread did.
 */
export function mapComment(c: PostComment, viewerEmail?: string): FeedComment {
  const loose = c as PostComment & {
    userInfo?: CommentAuthor;
    creator?: CommentAuthor;
    mediaFiles?: MediaFile[];
    comments?: PostComment[];
  };
  const author = loose.userInfo ?? loose.creator;
  const authorEmail = loose.createdBy ?? author?.email ?? "";
  const local = authorEmail.split("@")[0] ?? "";
  const reactions = loose.reactions ?? [];
  const byReactionType = Object.fromEntries(
    REACTION_TYPES.map((t) => [
      t,
      reactions.filter((r) => r.type === t).length,
    ]),
  ) as Record<string, number>;
  const replies = loose.replies ?? loose.comments ?? [];

  return {
    id: loose.publicId,
    authorEmail,
    mine: !!viewerEmail && authorEmail === viewerEmail,
    who: author?.name || local || "Unknown",
    handle: author?.username || local,
    avatar: author?.profilePic,
    createdAt: loose.createdDate,
    text: loose.message,
    media: (loose.mediaFiles ?? []).map(mapMedia),
    myReaction:
      reactions.find((r) => r.createdBy === viewerEmail)?.type ?? null,
    reactionCount: reactions.length,
    byReactionType,
    replies: replies.map((r) => mapComment(r, viewerEmail)),
  };
}

/** createdDate + duration. NOTE: the server's timestamps have no timezone
 *  suffix, so `new Date()` reads them as local time. If your API sends UTC,
 *  a poll's close time can be off by your UTC offset — append "Z" here if so. */
function pollExpiry(
  createdDate: string,
  d?: { days: number; hours: number; minutes: number },
): string | null {
  if (!d) return null;
  const start = new Date(createdDate).getTime();
  if (Number.isNaN(start)) return null;
  const ms = ((d.days * 24 + d.hours) * 60 + d.minutes) * 60_000;
  return new Date(start + ms).toISOString();
}

export function mapContentToFeedPost(
  raw: RawContent,
  viewerEmail?: string,
): FeedPost {
  const reactions = raw?.reactions ?? [];

  const byReactionType = Object.fromEntries(
    REACTION_TYPES.map((t) => [
      t,
      reactions.filter((r) => r.type === t).length,
    ]),
  ) as Record<string, number>;

  const myReaction =
    reactions.find((r) => r.createdBy === viewerEmail)?.type ?? null;

  // PollChoice: label is `choice`, votes is an array of voter identifiers.
  const pollChoices = raw?.pollChoices ?? [];
  const voteCounts = pollChoices.map((c) => c.votes?.length ?? 0);
  const totalVotes = voteCounts.reduce((sum, n) => sum + n, 0);
  const votedIndex = pollChoices.findIndex((c) =>
    c.votes?.includes(viewerEmail ?? ""),
  );
  const pollExpiresAt = pollChoices.length
    ? pollExpiry(raw?.createdDate, raw?.pollDuration)
    : null;

  const comments = (raw?.comments ?? []).map((c) => mapComment(c, viewerEmail));

  // GET contents/feed (replacing the deprecated GET contents) puts each post
  // behind an `accessType` field — confirmed from a real payload as
  // "FREE" for an unlocked post. Treated as locked whenever it's present
  // and NOT "FREE" (covers whatever the paid value turns out to be —
  // "PAID"/"SUBSCRIBERS_ONLY"/etc. — without needing every one confirmed);
  // absent entirely (every other endpoint — stories, saves, a single post
  // by id) defaults to unlocked, same as before this existed.
  // `__feedSource` is unwrapFeedItem's doing — the wrapper's `source` field
  // ("trending" confirmed; "subscription"/"recommendation" per the feed doc
  // but not yet seen on a real payload), carried through since the raw post
  // itself never had it.
  //
  // `coinPrice` — confirmed from content-mgt's swagger (CreateContent has a
  // `coinPrice: number` field alongside `accessType`, for PPV unlock
  // pricing — same create-post endpoint, just accessType: "PAID" + a
  // coinPrice) and the backend team confirmed the read side uses the same
  // field name. Still read defensively (typeof-checked below) since the
  // field is only present on a paid post, not every one.
  const feedMeta = raw as unknown as {
    accessType?: string;
    __feedSource?: string;
    coinPrice?: number;
  };
  const locked = !!feedMeta.accessType && feedMeta.accessType !== "FREE";
  const source = feedMeta.__feedSource;

  return {
    id: raw?.publicId,
    authorEmail: raw?.createdBy,
    who: raw?.creator?.name || "Unknown User",
    handle: raw?.creator?.username || "",
    avatar: raw?.creator?.profilePic,
    // PostCreator has no `verified`/`live` fields today — defaulting to
    // false rather than guessing keeps this file honest about what the
    // backend actually sends.
    verified: false,
    live: false,
    createdAt: raw?.createdDate,
    text: raw?.message,

    media: (raw?.mediaFiles ?? []).map(mapMedia),

    poll: pollChoices.length
      ? pollChoices.map((c, i) => ({
          id: c.publicId,
          label: c.choice,
          votes: voteCounts[i],
          pct: totalVotes ? Math.round((voteCounts[i] / totalVotes) * 100) : 0,
        }))
      : null,
    pollVotedIndex: votedIndex === -1 ? null : votedIndex,
    pollTotalVotes: totalVotes,
    pollExpiresAt,
    pollClosed: pollExpiresAt ? Date.now() > Date.parse(pollExpiresAt) : false,
    pollDuration: raw?.pollDuration,

    locked,
    price: typeof feedMeta.coinPrice === "number" ? feedMeta.coinPrice : undefined,
    source,

    counts: {
      reactions: raw?.meta?.reactionCount ?? reactions.length,
      comments: raw?.meta?.commentCount ?? comments.length,
      byReactionType,
    },
    myReaction,
    isBookmarked:
      raw?.bookmarkers?.some((b) => b.email === viewerEmail) ?? false,

    comments,

    raw,
  };
}
