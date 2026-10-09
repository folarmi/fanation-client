// src/hooks/useLiveStream.ts
//
// Ported as-is from the old project — this is the real core of live chat
// and reactions (topic subscriptions, self-echo filtering by
// clientMessageId, the sender-field fixes already baked in from real
// payload captures). Only two things changed:
//   - @/lib/hook -> @/services/hook (this project's convention)
//   - @/lib/types -> @/utils/types (where live-types.ts lives)
//   - showInlineToast -> useNotify().error(...), this project's actual
//     toast wrapper (see useContentInteractions.ts for the same pattern)

/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable react-hooks/exhaustive-deps */
import { useWebSocket } from "@/context/WebSocketContext";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import type { ReactionType } from "@/utils/types";
import { parseLiveEvent } from "@/utils/helper";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StompSubscription } from "@stomp/stompjs";
import { useNotify } from "@/hooks/useNotify";
import {
  LiveComment,
  LiveReaction,
  UseLiveStreamProps,
} from "@/utils/liveStreamingTypes";

interface UseLiveStreamPropsExtended extends UseLiveStreamProps {
  onCommentReceived?: (comment: LiveComment) => void;
  onReactionReceived?: (reaction: LiveReaction) => void;
}

export const useLiveStream = ({
  sessionId,
  creatorId,
  role,
  enabled = true,
  onCommentReceived,
  onReactionReceived,
}: UseLiveStreamPropsExtended) => {
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const notify = useNotify();

  const { client, isConnected, sendMessage } = useWebSocket();

  const [viewerCount, setViewerCount] = useState(0);
  const [hasJoined, setHasJoined] = useState(false);
  const [isStreamEnded, setIsStreamEnded] = useState(false);

  const joinSubRef = useRef<StompSubscription | null>(null);
  const leaveSubRef = useRef<StompSubscription | null>(null);
  const endSubRef = useRef<StompSubscription | null>(null);
  const commentSubRef = useRef<StompSubscription | null>(null);
  const reactionSubRef = useRef<StompSubscription | null>(null);

  const currentSessionIdRef = useRef<string | null>(null);

  // Cancels the auto-join retry loop below on unmount so it can't keep
  // firing setTimeout(joinLiveStream, 200) against a stale closure forever
  // if the socket never becomes ready while this component is gone.
  const joinRetryCancelledRef = useRef(false);

  const cleanupSubscriptions = useCallback(() => {
    joinSubRef.current?.unsubscribe();
    leaveSubRef.current?.unsubscribe();
    endSubRef.current?.unsubscribe();
    commentSubRef.current?.unsubscribe();
    reactionSubRef.current?.unsubscribe();

    joinSubRef.current = null;
    leaveSubRef.current = null;
    endSubRef.current = null;
    commentSubRef.current = null;
    reactionSubRef.current = null;
  }, []);

  const safeLeaveThenCleanup = useCallback(() => {
    if (!sessionId) return;

    if (hasJoined && isConnected && !isStreamEnded) {
      sendMessage("/app/live/leave", {
        session: sessionId,
        userId: userObject?.usid,
      });
    }

    cleanupSubscriptions();
  }, [
    sessionId,
    hasJoined,
    isConnected,
    isStreamEnded,
    sendMessage,
    userObject?.usid,
    cleanupSubscriptions,
  ]);

  useEffect(() => {
    // TEMP DIAGNOSTIC — remove once the creator->viewer delivery gap is
    // root-caused. Nothing logging on the follower's console at all for the
    // comment/reaction topics means this effect either never got past the
    // guard below, or threw before reaching the comment/reaction subscribe
    // calls (they're sequential in the same try block, after join/leave/end
    // — one throwing skips the rest). This pinpoints which.
    console.log("[useLiveStream] subscribe effect:", {
      enabled,
      isConnected,
      hasClient: !!client,
      clientConnected: client?.connected,
      sessionId,
      alreadySubscribed: !!joinSubRef.current,
    });

    if (
      !enabled ||
      !isConnected ||
      !client ||
      !client.connected ||
      !sessionId
    ) {
      return;
    }
    if (currentSessionIdRef.current !== sessionId) {
      cleanupSubscriptions();
      currentSessionIdRef.current = sessionId;
      setHasJoined(false);
      setIsStreamEnded(false);
      setViewerCount(0);
    }

    if (joinSubRef.current) return;

    try {
      const joinTopic = `/topic/live/${sessionId}/join`;
      const leaveTopic = `/topic/live/${sessionId}/leave`;
      const endTopic = `/topic/live/${sessionId}/end`;
      const commentTopic = `/topic/live/${sessionId}/comment`;
      const reactionTopic = `/topic/live/${sessionId}/reaction`;

      joinSubRef.current = client.subscribe(joinTopic, (message: any) => {
        try {
          const payload = parseLiveEvent(message.body);
          if (!payload) return;

          if (payload.event === "USER_JOIN_LIVE") {
            const me = userObject?.email || userObject?.usid;
            if (payload.user !== me) {
              setViewerCount((prev) => prev + 1);
            }
          }
        } catch (e) {
          console.error("Error parsing join", e);
        }
      });

      leaveSubRef.current = client.subscribe(leaveTopic, (message: any) => {
        try {
          const payload = parseLiveEvent(message.body);
          if (!payload) return;

          if (payload.event === "USER_LEFT_LIVE") {
            const me = userObject?.email || userObject?.usid;
            if (payload.user !== me) {
              setViewerCount((prev) => Math.max(0, prev - 1));
            }
          }
        } catch (e) {
          console.error("Error parsing leave", e);
        }
      });

      endSubRef.current = client.subscribe(endTopic, (message: any) => {
        // This topic is scoped to this one session and only ever carries an
        // end signal, so any message here is treated as authoritative
        // regardless of its payload shape.
        try {
          parseLiveEvent(message.body);
        } catch (e) {
          console.error(
            "Error parsing end payload (treating as end anyway)",
            e,
          );
        }
        setIsStreamEnded(true);
        setHasJoined(false);
      });

      commentSubRef.current = client.subscribe(commentTopic, (message: any) => {
        // TEMP DIAGNOSTIC — remove once the creator->viewer delivery gap is
        // root-caused. Fires for EVERY message delivered on this topic,
        // before any parsing/filtering — if this never logs when the
        // creator sends a chat message, the broadcast isn't reaching this
        // subscription at all (a backend/routing issue, not a frontend
        // parsing bug). If it DOES log, the bug is further down this
        // function.
        console.log(`[comment topic ${commentTopic}] raw message:`, message.body);
        try {
          const payload = parseLiveEvent(message.body);
          if (!payload) return;

          // Confirmed from a real payload capture: the backend identifies
          // the sender with `sender` (an email string) — not `user`,
          // `userId`, or `username` — and doesn't include `sessionID` or
          // echo back `clientMessageId`.
          const comment: LiveComment = {
            id: payload.id || payload.commentId || Date.now(),
            sessionID: payload.sessionID || sessionId,
            message: payload.message || payload.text || "",
            user:
              payload.sender || payload.user || payload.username || "Anonymous",
            userId: payload.userId || payload.usid,
            username:
              payload.username ||
              payload.displayName ||
              payload.sender ||
              payload.user,
            timestamp: payload.timestamp || Date.now(),
            sender: payload.sender,
            clientMessageId: payload.clientMessageId,
          };

          if (comment.message && onCommentReceived) {
            onCommentReceived(comment);
          }
        } catch (e) {
          console.error("Error parsing comment", e);
        }
      });

      reactionSubRef.current = client.subscribe(
        reactionTopic,
        (message: any) => {
          // TEMP DIAGNOSTIC — remove once the creator->viewer delivery gap
          // is root-caused. Same purpose as the comment topic's raw log
          // above: confirms whether the broadcast reaches this subscription
          // at all before any parsing happens.
          console.log(
            `[reaction topic ${reactionTopic}] raw message:`,
            message.body,
          );
          try {
            const payload = parseLiveEvent(message.body);
            if (!payload) return;

            // Confirmed from a real payload capture: sender identity is
            // `sender` (email), and `count` is present — almost certainly the
            // server's running total for this reaction type, not a delta.
            const reaction: LiveReaction = {
              id: payload.id || Date.now(),
              session: payload.session || sessionId,
              reactionType: payload.reactionType || payload.type,
              user: payload.sender || payload.user,
              userId: payload.userId,
              timestamp: payload.timestamp || Date.now(),
              sender: payload.sender,
              count: payload.count,
            };

            if (onReactionReceived) {
              onReactionReceived(reaction);
            }
          } catch (e) {
            console.error("Error parsing reaction", e);
          }
        },
      );

      // TEMP DIAGNOSTIC — remove once the creator->viewer delivery gap is
      // root-caused. The 5 subscribe() calls above are sequential in this
      // one try block — if an earlier one (join/leave/end) threw, comment
      // and reaction would silently never get subscribed, and the catch
      // below would fire instead of this. Reaching this line confirms all
      // 5 — including comment and reaction — were actually created.
      console.log("[useLiveStream] all 5 topic subscriptions created OK:", {
        joinTopic,
        leaveTopic,
        endTopic,
        commentTopic,
        reactionTopic,
      });
    } catch (err) {
      // TEMP DIAGNOSTIC — this log already existed, but it's the single
      // most important one right now: if comment/reaction raw messages
      // never log on the follower's side despite "enabled: true", THIS is
      // the next thing to check — it would mean one of the 5 subscribe()
      // calls above threw, and the comment/reaction subscriptions were
      // never actually created despite the effect getting this far.
      console.error("[useLiveStream] Error subscribing to live topics:", err);
    }

    return () => {
      cleanupSubscriptions();
      currentSessionIdRef.current = null;
    };
  }, [
    enabled,
    isConnected,
    client,
    sessionId,
    onCommentReceived,
    onReactionReceived,
  ]);

  const joinLiveStream = useCallback(() => {
    if (!enabled || !isConnected || !sessionId || hasJoined || role === "HOST")
      return;

    if (!joinSubRef.current) {
      if (joinRetryCancelledRef.current) return;
      setTimeout(joinLiveStream, 200);
      return;
    }

    sendMessage("/app/live/join", {
      session: sessionId,
      creatorId,
      role,
    });

    setHasJoined(true);
    setViewerCount((prev) => (prev === 0 ? 1 : prev));
  }, [
    enabled,
    isConnected,
    sessionId,
    hasJoined,
    role,
    creatorId,
    sendMessage,
  ]);

  useEffect(() => {
    joinRetryCancelledRef.current = false;
    const t = setTimeout(() => {
      joinLiveStream();
    }, 500);
    return () => {
      joinRetryCancelledRef.current = true;
      clearTimeout(t);
    };
  }, [joinLiveStream]);

  // Every outgoing comment gets a client-generated correlation id; the
  // caller tracks it locally and drops the echo when it comes back,
  // regardless of what identity fields the backend does or doesn't include
  // on the broadcast (this is what prevents the sender's own message from
  // doubling up / showing as "Anonymous").
  const sendComment = useCallback(
    (message: string): string | null => {
      if (!sessionId || !message.trim() || !isConnected) return null;

      const clientMessageId = `local-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      try {
        sendMessage("/app/live/comment", {
          session: sessionId,
          message: message.trim(),
          clientMessageId,
        });
        return clientMessageId;
      } catch (error) {
        console.error("Error sending comment:", error);
        notify.error("Failed to send comment");
        return null;
      }
    },
    [sessionId, isConnected, sendMessage],
  );

  const sendReaction = useCallback(
    (reactionType: ReactionType) => {
      if (!sessionId || !isConnected) return false;

      try {
        sendMessage("/app/live/reaction", {
          session: sessionId,
          reactionType,
        });
        return true;
      } catch (error) {
        console.error("Error sending reaction:", error);
        notify.error("Failed to send reaction");
        return false;
      }
    },
    [sessionId, isConnected, sendMessage],
  );

  const leaveLiveStream = useCallback(() => {
    safeLeaveThenCleanup();
    setHasJoined(false);
  }, [safeLeaveThenCleanup]);

  useEffect(() => {
    return () => {
      safeLeaveThenCleanup();
    };
  }, [safeLeaveThenCleanup]);

  return {
    viewerCount,
    hasJoined,
    isStreamEnded,
    joinLiveStream,
    leaveLiveStream,
    sendComment,
    sendReaction,
  };
};
