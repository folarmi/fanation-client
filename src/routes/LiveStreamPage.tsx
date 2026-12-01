// src/pages/LiveStreamPage.tsx
//
// Real-ified from the fully-simulated viewer page (fake chat/viewer-count
// intervals against a looping mock video asset). Ported from the old
// project's LiveStreaming.tsx viewer flow: Agora subscribe to the host's
// published tracks, real chat/reactions over useLiveStream(), and the
// stream-ended handling that rides /user/queue/live-notify rather than a
// dedicated end broadcast.
//
// ⚠️ Same identity assumption as GoLivePage.tsx (see its file header): the
// creator is resolved by email (VIEWER_CREATOR_ID below), matched against
// WebSocketContext's liveCreators map. If your backend keys that map by
// username or usid instead, change VIEWER_CREATOR_ID — nothing else needs
// touching, it's read from that one spot.
//
// Two real gaps carried over from the port, both flagged rather than
// silently guessed at:
//   1. The route only carries :handle (not the old :creatorId/:sessionId),
//      so this page resolves handle -> email via the same `profile/${handle}`
//      lookup CreatorProfilePage.tsx already uses, then looks up that
//      email's live session (sessionId, for the Agora channel) from
//      useWebSocket()'s liveCreators map.
//   2. The "who else is live" sidebar only has {creatorId, sessionId,
//      streamStartTime} to work with — no display name/avatar — because
//      that's genuinely all liveCreators carries. It's labeled by creatorId
//      (an email) instead of inventing a name. Fetching a profile per
//      sidebar row would be an N-profile-fetches-per-render problem; wire
//      up a batched "creators by id" endpoint here if one exists.

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Avatar, Icon } from "@/lib/ui";
import { byHandle, useAppStore } from "@/lib/core";
import { FollowBtn } from "@/components/post-card";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useGetData } from "@/hooks/api/use-api";
import { useWebSocket } from "@/context/WebSocketContext";
import { useLiveStream } from "@/hooks/useLiveStream";
import { useNotify } from "@/hooks/useNotify";
import { useSubscriptionStatus } from "@/hooks/useSubscriptionStatus";
import { useCoinBalance, useCoinTransfer } from "@/hooks/useFinance";
import { ReactionCounter } from "@/components/reaction-counter";
import AgoraRTC, {
  type IAgoraRTCClient,
  type IAgoraRTCRemoteUser,
} from "agora-rtc-sdk-ng";
import type { ReactionCount, ReactionType } from "@/utils/types";
import { LiveComment, LiveReaction } from "@/utils/liveStreamingTypes";

type ChatLine = [string, string, string];

const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function LiveStreamPage() {
  const { handle = "" } = useParams<{ handle: string }>();
  const navigate = useNavigate();
  const S = useAppStore();
  const notify = useNotify();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const APP_ID = import.meta.env.VITE_AGORA_APP_ID;

  const {
    isConnected,
    liveCreators,
    getLiveSession,
    isCreatorLive,
    lastEndedCreator,
  } = useWebSocket();

  // Resolve :handle -> the creator's profile (for display + the email this
  // whole feature keys creators by — see file header).
  const { data: profileData, isLoading: profileLoading } = useGetData({
    url: `profile/${handle}`,
    queryKey: ["GetProfileByUserName", handle],
    enabled: !!handle,
  });
  const creatorProfile = (profileData as any)?.data;
  const VIEWER_CREATOR_ID: string | undefined = creatorProfile?.email;

  // tag has no real equivalent yet (same gap CreatorProfilePage.tsx already
  // has) — borrowed from the mock directory the same way, purely so the
  // Gift modal gets the fields it expects.
  const mock = byHandle(handle);
  // S.subs was a local-only mock map (see creator.tsx's identical fix) —
  // same real query subscriptions.tsx itself reads.
  const { isSubscribed: isSub } = useSubscriptionStatus(
    creatorProfile?.username ?? handle,
  );
  const monthlyFee = creatorProfile?.creatorProfile?.monthlyFee;

  const live = VIEWER_CREATOR_ID ? isCreatorLive(VIEWER_CREATOR_ID) : false;
  const liveSession = VIEWER_CREATOR_ID
    ? getLiveSession(VIEWER_CREATOR_ID)
    : undefined;
  const sessionId = liveSession?.sessionId;

  const [isStreaming, setIsStreaming] = useState(false);
  useEffect(() => {
    setIsStreaming(!!(live && sessionId));
    // TEMP DIAGNOSTIC — remove once the creator->viewer delivery gap is
    // root-caused. This is the session id this page actually uses for the
    // Agora channel join AND every /topic/live/{sessionId}/* subscription.
    // Compare against "[go-live] publishing on session" logged in
    // studio/live.tsx on the creator's side.
    console.log("[viewer] resolved session:", { live, sessionId, liveSession });
  }, [live, sessionId, liveSession]);

  // ── Agora subscribe ───────────────────────────────────────────────────
  // A <div> container, NOT a <video> element — Agora's track.play(element)
  // creates its OWN internal <video> element as a CHILD of whatever you pass
  // it (see the SDK's own type docs on ILocalVideoTrack.play: "The SDK will
  // create a <video> element under the specified DOM element"). Passing an
  // actual <video> tag here means Agora silently nests a <video> inside a
  // <video>, which never renders anything — no error anywhere, just a
  // permanently blank stage. This was the real reason remote video never
  // showed, independent of the stale-sessionId and listener-ordering fixes.
  const videoRef = useRef<HTMLDivElement>(null);
  const agoraClientRef = useRef<IAgoraRTCClient | null>(null);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  const { refetch: fetchToken } = useGetData({
    url: `agora/rtc-token?channel=${sessionId}&uid=${userObject?.usid}`,
    queryKey: ["GetAgoraRTCToken", sessionId, userObject?.usid],
    enabled: false,
  });

  const joinExistingStream = useCallback(
    async (channel: string) => {
      try {
        if (!APP_ID) {
          notify.error("App ID is missing");
          return;
        }
        const res = await fetchToken();
        const token =
          (res as any)?.data?.data?.token ?? (res as any)?.data?.token;
        if (!token) {
          notify.error("Failed to obtain streaming token");
          return;
        }

        const client = AgoraRTC.createClient({ mode: "live", codec: "vp8" });
        agoraClientRef.current = client;

        // Registered BEFORE join(): a viewer only finds out a creator is
        // live via the separate live-notify websocket event, which arrives
        // well after the host has already joined and published on Agora.
        // "user-published" for that already-active track can fire as part
        // of join() itself — attaching the listener afterward (the previous
        // order) missed that first event, leaving the viewer joined to the
        // channel but never subscribed to anything, hence an endless
        // "Connecting to stream…".
        const subscribeToUser = async (
          user: IAgoraRTCRemoteUser,
          mediaType: "video" | "audio",
        ) => {
          await client.subscribe(user, mediaType);
          if (mediaType === "video") {
            user.videoTrack?.play(videoRef.current!, { fit: "contain" });
            setHasRemoteVideo(true);
          }
          if (mediaType === "audio") {
            user.audioTrack?.play();
          }
        };

        client.on("user-published", (user, mediaType) => {
          if (mediaType === "video" || mediaType === "audio") {
            subscribeToUser(user, mediaType);
          }
        });
        client.on("user-unpublished", (_user, mediaType) => {
          if (mediaType === "video") setHasRemoteVideo(false);
        });

        await client.setClientRole("audience");
        await client.join(APP_ID, channel, token, userObject?.usid);

        // Defensive: the host may already have been publishing for a while
        // by the time join() resolves — subscribe to anyone already marked
        // published instead of relying solely on the event above firing.
        for (const user of client.remoteUsers) {
          if (user.hasVideo) await subscribeToUser(user, "video");
          if (user.hasAudio) await subscribeToUser(user, "audio");
        }
      } catch (error) {
        console.error("Error joining stream:", error);
        notify.error("Failed to join live stream");
      }
    },
    [APP_ID, fetchToken, userObject?.usid],
  );

  const leftRef = useRef(false);
  useEffect(() => {
    if (isStreaming && sessionId && !leftRef.current) {
      leftRef.current = true;
      joinExistingStream(sessionId);
    }
    return () => {
      if (!isStreaming) {
        agoraClientRef.current?.leave().catch(() => {});
        agoraClientRef.current = null;
        leftRef.current = false;
        setHasRemoteVideo(false);
      }
    };
  }, [isStreaming, sessionId, joinExistingStream]);

  useEffect(() => {
    return () => {
      agoraClientRef.current?.leave().catch(() => {});
      agoraClientRef.current = null;
    };
  }, []);

  // ── chat + reactions (real) ──────────────────────────────────────────
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [msg, setMsg] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const [reactionCounts, setReactionCounts] = useState<ReactionCount>({
    LIKE: 0,
    LOVE: 0,
    DISLIKE: 0,
    LOL: 0,
  });

  // clientMessageId-based echo detection never actually fires — useLiveStream
  // itself documents that the backend "doesn't echo back clientMessageId" on
  // the comment broadcast, so that field is always undefined on what comes
  // back here. The real, confirmed-from-payload identity field is `sender`
  // (an email) — matching it against our own email is what actually drops
  // the echo of our own message/reaction instead of doubling it up on top of
  // the optimistic line sendChat/handleReaction already appended.
  const handleCommentReceived = useCallback(
    (comment: LiveComment) => {
      if (comment.sender === userObject?.email) return;
      setChat((c) =>
        [...c, [comment.user, comment.message, "msg"] as ChatLine].slice(-60),
      );
    },
    [userObject?.email],
  );

  const handleReactionReceived = useCallback(
    (reaction: LiveReaction) => {
      if (reaction.sender === userObject?.email) return;
      setReactionCounts((prev) => ({
        ...prev,
        [reaction.reactionType]: (prev[reaction.reactionType] ?? 0) + 1,
      }));
    },
    [userObject?.email],
  );

  const {
    viewerCount,
    isStreamEnded,
    sendComment,
    sendReaction,
    leaveLiveStream,
  } = useLiveStream({
    sessionId: sessionId || "",
    creatorId: VIEWER_CREATOR_ID,
    role: "VIEWER",
    enabled: isStreaming && !!sessionId,
    onCommentReceived: handleCommentReceived,
    onReactionReceived: handleReactionReceived,
  });

  // There was no page-specific way to leave a stream — only the global
  // topbar's generic back button, which isn't discoverable as a "leave"
  // action and doesn't explicitly tear down the STOMP /app/live/leave
  // signal (leaveLiveStream below does both that and cleans up Agora).
  const handleLeaveStream = useCallback(() => {
    leaveLiveStream();
    agoraClientRef.current?.leave().catch(() => {});
    agoraClientRef.current = null;
    navigate(-1);
  }, [leaveLiveStream, navigate]);

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [chat]);

  // Stream-ended handling — confirmed with backend: the real "ended" signal
  // rides /user/queue/live-notify (event: CREATOR_ENDED_LIVE), the SAME
  // destination as "went live," not a dedicated end broadcast. Matching on
  // sessionId (not just creatorId) so a stale end-flag from this creator's
  // PREVIOUS stream can't wrongly match a brand-new one. Also checking the
  // /topic/live/{sessionId}/end-derived isStreamEnded from useLiveStream,
  // since that topic is subscribed to regardless.
  useEffect(() => {
    const remoteEndedForThisCreator =
      lastEndedCreator && sessionId && lastEndedCreator.sessionId === sessionId;

    if (isStreamEnded || remoteEndedForThisCreator) {
      notify.info("The stream has ended");
      setTimeout(() => {
        agoraClientRef.current?.leave().catch(() => {});
        agoraClientRef.current = null;
        navigate(-1);
      }, 2000);
    }
  }, [isStreamEnded, lastEndedCreator, sessionId, navigate]);

  const sendChat = () => {
    const v = msg.trim();
    if (!v || !sendComment) return;
    const clientMessageId = sendComment(v);
    if (clientMessageId) {
      setChat((c) => [...c, ["@you", v, "me"] as ChatLine].slice(-60));
      setMsg("");
    } else {
      notify.error("Failed to send message");
    }
  };

  const handleReaction = (type: ReactionType) => {
    if (!isConnected || !sendReaction) return;
    const ok = sendReaction(type);
    if (ok) setReactionCounts((prev) => ({ ...prev, [type]: prev[type] + 1 }));
  };

  // Gift-to-creator is a real POST finances/coins/transfers now (see
  // useFinance.ts) — unrelated to the live-chat socket's gift-less reaction
  // set, so this stays a client-side chat line, unlike the fake coins/gifts
  // counter dropped from GoLivePage.
  const [heart, setHeart] = useState(false);
  const [likes, setLikes] = useState(0);
  const firstName = (creatorProfile?.fullName ?? handle).split(" ")[0];
  const { data: coinBalanceData } = useCoinBalance();
  const coinBalance = coinBalanceData?.data?.coinBalance ?? 0;
  const coinTransfer = useCoinTransfer();
  const sendGift = (emoji: string, cost: number) => {
    const recipientUsername = creatorProfile?.username ?? handle;
    if (coinBalance < cost) {
      S.openModal("coins");
      return;
    }
    coinTransfer.mutate(
      { recipientUsername, amount: cost },
      {
        onSuccess: () => {
          setChat((c) =>
            [
              ...c,
              ["@you", `sent ${emoji} · ${cost} coins`, "gift"] as ChatLine,
            ].slice(-60),
          );
          S.toast(`Gift ${emoji} sent to ${firstName}`, "ok");
        },
      },
    );
  };

  const [channelsOpen, setChannelsOpen] = useState(true);
  const [chatOpen, setChatOpen] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else stageRef.current?.requestFullscreen();
  };
  useEffect(() => {
    const h = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!isStreaming || !liveSession?.streamStartTime) return;
    const update = () =>
      setSec(Math.floor((Date.now() - liveSession.streamStartTime!) / 1000));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [isStreaming, liveSession?.streamStartTime]);

  // Every other live creator — all we know about each is {creatorId,
  // sessionId, streamStartTime}. See file header re: no display name here.
  const otherLive = Array.from(liveCreators.values()).filter(
    (x) => x.creatorId !== VIEWER_CREATOR_ID,
  );

  if (profileLoading) {
    return (
      <div
        className="content"
        style={{ padding: "60px 0", textAlign: "center" }}
      >
        <span className="muted t14">Loading…</span>
      </div>
    );
  }

  if (!live || !sessionId) {
    return (
      <div className="content" style={{ maxWidth: 560 }}>
        <div
          className="card col center gap10"
          style={{ padding: 48, textAlign: "center" }}
        >
          <Avatar
            name={creatorProfile?.displayName ?? handle}
            src={creatorProfile?.profileImageUrl}
            size={64}
            initialsOnly
          />
          <div className="b7 t18">
            {creatorProfile?.fullName ?? handle} isn't live right now
          </div>
          <div className="muted t13">
            Check back later, or browse who's live now.
          </div>
          <button
            className="btn btn-blue btn-sm"
            onClick={() => navigate("/live")}
          >
            See who's live
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="content" style={{ maxWidth: "none" }}>
      <div className="split" style={{ alignItems: "stretch", gap: 20 }}>
        {/* who else is live */}
        <div
          className="hide-sm col"
          style={{
            flex: "none",
            width: channelsOpen ? 240 : 64,
            transition: "width .15s ease",
            position: "sticky",
            top: "var(--topbar-h)",
            maxHeight: "calc(100vh - var(--topbar-h))",
            overflowY: "auto",
          }}
        >
          <div
            className={"row" + (channelsOpen ? " between" : " center")}
            style={{ padding: "2px 4px 14px" }}
          >
            {channelsOpen && <span className="b7 t14">Live channels</span>}
            <button
              className="btn btn-ghost btn-sm"
              style={{ padding: 6 }}
              onClick={() => setChannelsOpen((v) => !v)}
              aria-label={channelsOpen ? "Collapse" : "Expand"}
            >
              <span
                className="row"
                style={{
                  transform: channelsOpen ? "rotate(180deg)" : undefined,
                }}
              >
                <Icon n="chevronRight" s={15} />
              </span>
            </button>
          </div>
          <div className="col gap4">
            {otherLive.map((x) => (
              <div
                key={x.creatorId}
                className={"row gap10" + (channelsOpen ? "" : " center")}
                style={{
                  padding: channelsOpen ? "6px 4px" : "6px 0",
                  borderRadius: 10,
                  cursor: "pointer",
                }}
                onClick={() =>
                  navigate(`/live/${encodeURIComponent(x.creatorId)}`)
                }
              >
                <Avatar name={x.creatorId} size={36} ring="var(--coral)" />
                {channelsOpen && (
                  <div className="col" style={{ minWidth: 0 }}>
                    <div
                      className="t13 b6"
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {x.creatorId}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {otherLive.length === 0 && channelsOpen && (
              <div className="muted t12" style={{ padding: "6px 4px" }}>
                No one else is live right now
              </div>
            )}
          </div>
        </div>

        <div className="grow stage">
          <div
            ref={stageRef}
            className="card"
            style={{
              padding: 0,
              overflow: "hidden",
              position: "relative",
              height: fullscreen
                ? "100vh"
                : "calc(100vh - var(--topbar-h) - 120px)",
              minHeight: 360,
              background: "#000",
            }}
          >
            <div
              ref={videoRef}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                display: hasRemoteVideo ? "block" : "none",
              }}
            />
            {!hasRemoteVideo && (
              <div
                className="col center gap8"
                style={{ position: "absolute", inset: 0 }}
              >
                <Icon n="camera" s={36} c="var(--muted)" />
                <div className="muted t13">Connecting to stream…</div>
              </div>
            )}

            <div
              className="row between"
              style={{ position: "absolute", top: 16, left: 16, right: 16 }}
            >
              <span
                className="badge-live"
                style={{ animation: "pulseglow 2s infinite" }}
              >
                <span className="dot" />
                LIVE · {mmss(sec)}
              </span>
              <div className="row gap8">
                <span className="pill t12 onart">
                  <Icon n="eye" s={13} /> {viewerCount.toLocaleString()}{" "}
                  watching
                </span>
                {likes > 0 && (
                  <span
                    className="glass onart row gap6"
                    style={{ padding: "7px 11px" }}
                  >
                    <Icon
                      n="heart"
                      s={14}
                      c="var(--coral)"
                      fill="var(--coral)"
                    />
                    <span className="b7 t13">{likes.toLocaleString()}</span>
                  </span>
                )}
                <ReactionCounter counts={reactionCounts} />
                <button
                  className="glass onart"
                  style={{ padding: 8, display: "flex" }}
                  onClick={handleLeaveStream}
                  aria-label="Leave stream"
                >
                  <Icon n="x" s={15} />
                </button>
              </div>
            </div>

            <div
              className="row between"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                padding: "10px 14px",
                background: "linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.65))",
              }}
            >
              <div className="row gap6">
                {(["LIKE", "LOVE", "LOL", "DISLIKE"] as ReactionType[]).map(
                  (t) => (
                    <button
                      key={t}
                      className="glass onart"
                      style={{ padding: 8, display: "flex" }}
                      onClick={() => handleReaction(t)}
                      aria-label={t}
                    >
                      <span style={{ fontSize: 15 }}>
                        {t === "LIKE"
                          ? "👍"
                          : t === "LOVE"
                            ? "❤️"
                            : t === "LOL"
                              ? "😂"
                              : "👎"}
                      </span>
                    </button>
                  ),
                )}
              </div>
              <button
                className="glass onart"
                style={{ padding: 8, display: "flex" }}
                onClick={toggleFullscreen}
                aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
              >
                <Icon n={fullscreen ? "contract" : "expand"} s={15} />
              </button>
            </div>
          </div>

          <div
            className="row between"
            style={{ marginTop: 14, flexWrap: "wrap", gap: 10 }}
          >
            <div className="row gap12">
              <Avatar
                name={creatorProfile?.displayName}
                src={creatorProfile?.profileImageUrl}
                size={44}
                ring="var(--coral)"
                initialsOnly
              />
              <div className="col">
                <div className="row gap6 b7 uname">
                  {creatorProfile?.fullName}
                </div>
                <div className="muted t13">@{creatorProfile?.username}</div>
              </div>
            </div>
            <div className="row gap10">
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setHeart(!heart);
                  setLikes((l) => l + (heart ? -1 : 1));
                }}
                style={
                  heart
                    ? {
                        color: "var(--coral-ink)",
                        borderColor: "rgba(243,106,70,.4)",
                      }
                    : {}
                }
              >
                <Icon
                  n="heart"
                  s={15}
                  fill={heart ? "var(--coral-ink)" : undefined}
                />
                {heart ? "Liked" : "Like"}
              </button>
              <FollowBtn username={creatorProfile?.username ?? handle} />
              {isSub ? (
                <button
                  className="btn btn-ghost btn-sm"
                  style={{
                    color: "var(--mint-ink)",
                    borderColor: "var(--mint-edge)",
                  }}
                  onClick={() => navigate("/subscriptions")}
                >
                  <Icon n="check" s={15} />
                  Subscribed
                </button>
              ) : (
                <button
                  className="btn btn-blue btn-sm"
                  onClick={() =>
                    S.openModal("subscribe", {
                      username: creatorProfile?.username ?? handle,
                      name: creatorProfile?.displayName || creatorProfile?.fullName || mock.name,
                      avatar: creatorProfile?.profileImageUrl,
                      monthlyFee,
                    })
                  }
                >
                  {monthlyFee != null ? `Subscribe · $${monthlyFee}/mo` : "Subscribe"}
                </button>
              )}
              <button
                className="btn btn-grad btn-sm"
                onClick={() => sendGift("🎁", 200)}
              >
                <Icon n="gift" s={15} />
                Send gift
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  S.toast(`Link copied — fanation.app/live/${handle}`)
                }
                aria-label="Copy stream link"
              >
                <Icon n="repost" s={15} />
              </button>
            </div>
          </div>
        </div>

        {/* live chat */}
        <div
          className="card col rail live-chat-rail"
          data-open={chatOpen}
          style={{ padding: 0, overflow: "hidden" }}
        >
          {chatOpen ? (
            <>
              <div className="row between" style={{ padding: "14px 16px" }}>
                <span className="b7">Live chat</span>
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ padding: 6 }}
                  onClick={() => setChatOpen(false)}
                  aria-label="Collapse chat"
                >
                  <Icon n="chevronRight" s={15} />
                </button>
              </div>
              <hr className="divider" />
              <div
                ref={boxRef}
                className="grow col gap4"
                style={{ padding: "12px 16px", overflowY: "auto" }}
              >
                {chat.map((m, i) => (
                  <div
                    key={i}
                    className="t13"
                    style={{ lineHeight: 1.5, wordBreak: "break-word" }}
                  >
                    {m[2] === "info" ? (
                      <span className="muted">{m[1]}</span>
                    ) : (
                      <>
                        <b
                          style={{
                            color:
                              m[2] === "me" ? "var(--blue-ink)" : undefined,
                          }}
                        >
                          {m[0]}
                        </b>
                        <span className="muted">: </span>
                        <span>{m[1]}</span>
                      </>
                    )}
                  </div>
                ))}
                {chat.length === 0 && (
                  <div className="muted t13">No messages yet. Say hello 👋</div>
                )}
              </div>
              <div
                className="row gap6"
                style={{ padding: "10px 12px 4px", flexWrap: "wrap" }}
              >
                {(
                  [
                    ["🌹", 50],
                    ["🎁", 200],
                    ["💎", 500],
                    ["🚀", 1000],
                  ] as Array<[string, number]>
                ).map((g) => (
                  <button
                    key={g[0]}
                    className="pill t12"
                    style={{ cursor: "pointer" }}
                    onClick={() => sendGift(g[0], g[1])}
                  >
                    {g[0]} {g[1]}
                  </button>
                ))}
              </div>
              <div
                className="row gap8"
                style={{ padding: 12, borderTop: "1px solid var(--line)" }}
              >
                <input
                  className="input"
                  placeholder="Say something…"
                  value={msg}
                  onChange={(e) => setMsg(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") sendChat();
                  }}
                />
                <button
                  className="btn btn-blue btn-sm"
                  disabled={!msg.trim()}
                  onClick={sendChat}
                >
                  <Icon n="send" s={15} />
                </button>
              </div>
            </>
          ) : (
            <button
              className="col center grow"
              style={{ width: "100%" }}
              onClick={() => setChatOpen(true)}
              aria-label="Expand chat"
            >
              <span className="row" style={{ transform: "rotate(180deg)" }}>
                <Icon n="chevronRight" s={15} />
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
