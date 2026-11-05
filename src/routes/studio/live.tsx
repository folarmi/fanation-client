// import { useEffect, useRef, useState } from "react";
// import { LIVE_LINES, LIVE_NAMES, useAppStore } from "@/lib/core";
// import { Icon } from "@/lib/ui";

// type ChatLine = [string, string, string]; // [name, text, type]
// interface Fly { id: string; txt: string; x: number }

// const FIRE_STYLE = `
// @keyframes fire-scroll {
//   0%   { background-position: 0% 50%; }
//   50%  { background-position: 100% 50%; }
//   100% { background-position: 0% 50%; }
// }
// @keyframes fire-pulse {
//   0%, 100% { opacity: 1; }
//   50%       { opacity: 0.85; }
// }
// `;

// function GiftLine({ name, text, color }: { name: string; text: string; color: string }) {
//   return (
//     <div style={{
//       position: "relative", borderRadius: 10, padding: 2, margin: "4px 0",
//       background: "linear-gradient(90deg,#ff2200,#ff6b00,#ffcc00,#ff4500,#ff2200)",
//       backgroundSize: "300% 100%",
//       animation: "fire-scroll 1.8s ease infinite, fire-pulse 2s ease infinite",
//       boxShadow: "0 0 12px rgba(255,100,0,.5), 0 0 24px rgba(255,60,0,.25)",
//     }}>
//       <div style={{ background: "var(--card2)", borderRadius: 8, padding: "8px 10px" }}>
//         <div className="row gap6" style={{ alignItems: "center", marginBottom: 2 }}>
//           <span style={{ fontSize: 16, lineHeight: 1 }}>🎁</span>
//           <b style={{ color, fontSize: 12 }}>{name}</b>
//         </div>
//         <div className="t13 b6" style={{ color: "#ffaa33" }}>{text}</div>
//       </div>
//     </div>
//   );
// }

// const NAME_COLORS = [
//   "#ff4d4f", "#ff7a45", "#ffa940", "#ffc53d", "#bae637", "#73d13d",
//   "#36cfc9", "#40a9ff", "#597ef7", "#9254de", "#f759ab", "#ff85c0",
// ];
// const nameColor = (n: string) => {
//   let h = 0; for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
//   return NAME_COLORS[h % NAME_COLORS.length];
// };
// const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// export default function GoLivePage() {
//   const S = useAppStore();

//   // ── setup form state ──────────────────────────────────────────────────────
//   const [live, setLive] = useState(false);
//   const [subsOnly, setSubsOnly] = useState(true);

//   // ── camera ────────────────────────────────────────────────────────────────
//   const videoRef = useRef<HTMLVideoElement>(null);
//   const streamRef = useRef<MediaStream | null>(null);
//   const [camError, setCamError] = useState(false);
//   useEffect(() => {
//     let mounted = true;
//     navigator.mediaDevices?.getUserMedia?.({ video: true, audio: false })
//       .then((s) => {
//         streamRef.current = s;
//         if (!mounted) { s.getTracks().forEach((t) => t.stop()); return; }
//         if (videoRef.current) videoRef.current.srcObject = s;
//       })
//       .catch(() => { if (mounted) setCamError(true); });
//     return () => {
//       mounted = false;
//       if (videoRef.current) videoRef.current.srcObject = null;
//       streamRef.current?.getTracks().forEach((t) => t.stop());
//       streamRef.current = null;
//     };
//   }, []);

//   // ── broadcast state ───────────────────────────────────────────────────────
//   const [sec, setSec] = useState(0);
//   const [viewers, setViewers] = useState(0);
//   const [gifts, setGifts] = useState(0);
//   const [chat, setChat] = useState<ChatLine[]>([]);
//   const [flies, setFlies] = useState<Fly[]>([]);
//   const [msg, setMsg] = useState("");
//   const [chatOpen, setChatOpen] = useState(true);
//   const [fullscreen, setFullscreen] = useState(false);
//   const [confirmEnd, setConfirmEnd] = useState(false);
//   const stageRef = useRef<HTMLDivElement>(null);
//   const boxRef = useRef<HTMLDivElement>(null);
//   const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
//   const chatRef = useRef<ReturnType<typeof setInterval> | null>(null);
//   const n = useRef(0);

//   useEffect(() => {
//     const h = () => setFullscreen(!!document.fullscreenElement);
//     document.addEventListener("fullscreenchange", h);
//     return () => document.removeEventListener("fullscreenchange", h);
//   }, []);

//   useEffect(() => {
//     if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
//   }, [chat]);

//   const startBroadcast = () => {
//     setLive(true);
//     setViewers(12);
//     setGifts(0);
//     setSec(0);
//     setChat([["@system", "You're live — fans are being notified 🎉", "info"]]);
//     S.toast("You're live!", "ok");

//     tickRef.current = setInterval(() => {
//       setSec((s) => s + 1);
//       setViewers((v) => Math.min(v + Math.floor(Math.random() * 8) + 1, 99999));
//     }, 1000);

//     chatRef.current = setInterval(() => {
//       n.current++;
//       const k = n.current;
//       const name = LIVE_NAMES[(k * 7) % LIVE_NAMES.length];
//       // Creators see join events; regular viewers don't
//       const line = LIVE_LINES[(k * 3 + (k % 4)) % LIVE_LINES.length];
//       setChat((c) => [...c, [name, line[0], line[1]] as ChatLine].slice(-60));
//       if (line[1] === "gift") {
//         const g = [10, 25, 50][k % 3];
//         setGifts((x) => x + g * 100);
//         setFlies((f) => [...f, { id: `f${k}`, txt: `🎁 $${g}`, x: 12 + ((k * 29) % 64) }].slice(-5));
//       }
//     }, 1900);
//   };

//   const endBroadcast = () => {
//     if (tickRef.current) clearInterval(tickRef.current);
//     if (chatRef.current) clearInterval(chatRef.current);
//     S.toast(`Stream ended · ${viewers.toLocaleString()} viewers · ${gifts.toLocaleString()} coins in gifts · replay saved to Vault`, "ok");
//     setConfirmEnd(false);
//     setLive(false);
//     setChat([]);
//     setFlies([]);
//     setSec(0);
//     setViewers(0);
//     setGifts(0);
//   };

//   const sendChat = () => {
//     const v = msg.trim(); if (!v) return;
//     setChat((c) => [...c, ["@you (creator)", v, "me"] as ChatLine].slice(-60));
//     setMsg("");
//   };

//   // ── pre-live setup view ───────────────────────────────────────────────────
//   if (!live) return (
//     <div className="content">
//       <h2 className="display t32" style={{ marginBottom: 18 }}>Go Live</h2>
//       <div className="grid gmain-15 gap16">
//         <div className="card" style={{ padding: 0, height: 420, position: "relative", overflow: "hidden", background: "var(--card2)" }}>
//           {!camError ? (
//             <video ref={videoRef} autoPlay muted playsInline
//               style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }} />
//           ) : (
//             <div className="col center gap8" style={{ position: "absolute", inset: 0 }}>
//               <div className="feature-ic" style={{ width: 60, height: 60, background: "var(--fill)" }}><Icon n="camera" s={28} c="var(--muted)" /></div>
//               <div className="muted">Camera access needed for a preview</div>
//             </div>
//           )}
//           <div style={{ position: "absolute", bottom: 16, right: 16 }}>
//             <button className="btn btn-grad" onClick={startBroadcast}><Icon n="live" s={16} />Start streaming</button>
//           </div>
//         </div>
//         <div className="card" style={{ padding: 18 }}>
//           <div className="b7" style={{ marginBottom: 14 }}>Stream setup</div>
//           <label className="label">Title</label>
//           <input className="input" defaultValue="Friday night Q&A 🎥" style={{ marginBottom: 14 }} />
//           <label className="label">Category</label>
//           <input className="input" defaultValue="Lifestyle" style={{ marginBottom: 14 }} />
//           <div className="row between hair" style={{ padding: "12px 14px", borderRadius: 12, marginBottom: 10 }}>
//             <span className="t14 b6">Subscribers only</span>
//             <div className={"sw" + (subsOnly ? " on" : "")} onClick={() => setSubsOnly((x) => !x)} />
//           </div>
//           <div className="hair" style={{ padding: "12px 14px", borderRadius: 12 }}>
//             <div className="row between">
//               <span className="t14 b6">Entry gift goal</span>
//               <span className="amber b7">5,000 coins</span>
//             </div>
//             <div className="muted t12" style={{ marginTop: 4 }}>Fans see a live progress bar toward this total during your stream.</div>
//           </div>
//         </div>
//       </div>
//     </div>
//   );

//   // ── live broadcast view ───────────────────────────────────────────────────
//   return (
//     <div className="content" style={{ maxWidth: "none" }}>
//       <style>{FIRE_STYLE}</style>
//       <div className="split" style={{ alignItems: "stretch", gap: 16 }}>

//         {/* stage */}
//         <div className="grow col">
//           <div ref={stageRef} className="card" style={{
//             padding: 0, overflow: "hidden", position: "relative", background: "#000",
//             height: fullscreen ? "100vh" : "calc(100vh - var(--topbar-h) - 80px)", minHeight: 360,
//           }}>
//             {/* camera feed — mirrored so it reads natural, same as FaceTime */}
//             <video ref={videoRef} autoPlay muted playsInline style={{
//               position: "absolute", inset: 0, width: "100%", height: "100%",
//               objectFit: "cover", transform: "scaleX(-1)",
//               display: camError ? "none" : "block",
//             }} />
//             {camError && (
//               <div className="col center gap8" style={{ position: "absolute", inset: 0 }}>
//                 <Icon n="camera" s={36} c="var(--muted)" />
//                 <div className="muted t13">No camera feed</div>
//               </div>
//             )}

//             {/* top badges */}
//             <div className="badge-live" style={{ position: "absolute", top: 16, left: 16, animation: "pulseglow 2s infinite" }}>
//               <span className="dot" />LIVE · {mmss(sec)}
//             </div>
//             <div className="pill t12 onart" style={{ position: "absolute", top: 16, right: 16 }}>
//               <Icon n="eye" s={13} /> {viewers.toLocaleString()} watching
//             </div>

//             {/* gift flies */}
//             {flies.map((f) => <div key={f.id} className="giftfly" style={{ left: `${f.x}%`, bottom: 60 }}>{f.txt}</div>)}

//             {/* coins gifted counter */}
//             {gifts > 0 && (
//               <div className="glass onart row gap6" style={{ position: "absolute", right: 16, bottom: 60, padding: "7px 11px" }}>
//                 <span className="amber b7 t13">{gifts.toLocaleString()} coins gifted</span>
//               </div>
//             )}

//             {/* bottom bar */}
//             <div className="row between" style={{
//               position: "absolute", left: 0, right: 0, bottom: 0, padding: "12px 14px",
//               background: "linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.7))",
//             }}>
//               <div className="col gap2">
//                 <span className="b7 onart">Friday night Q&A 🎥</span>
//                 <span className="muted t12 onart">Lifestyle · Subscribers only</span>
//               </div>
//               <button className="btn btn-red" onClick={() => setConfirmEnd(true)}>
//                 <Icon n="x" s={15} />End stream
//               </button>
//             </div>
//           </div>

//           {/* fullscreen toggle sits below stage, outside the absolute-positioned card */}
//           <div className="row gap8" style={{ marginTop: 8, justifyContent: "flex-end" }}>
//             <button className="btn btn-ghost btn-sm" onClick={() => {
//               if (document.fullscreenElement) document.exitFullscreen();
//               else stageRef.current?.requestFullscreen();
//             }}>
//               <Icon n={fullscreen ? "contract" : "expand"} s={14} />{fullscreen ? "Exit fullscreen" : "Fullscreen"}
//             </button>
//           </div>
//         </div>

//         {/* live chat */}
//         <div className="card col rail" style={{
//           padding: 0, flex: "none", width: chatOpen ? 300 : 48,
//           transition: "width .15s ease", position: "sticky",
//           top: "var(--topbar-h)", height: "calc(100vh - var(--topbar-h))", overflow: "hidden",
//         }}>
//           {chatOpen ? (
//             <>
//               <div className="row between" style={{ padding: "14px 16px" }}>
//                 <span className="b7">Live chat</span>
//                 <button className="btn btn-ghost btn-sm" style={{ padding: 6 }} onClick={() => setChatOpen(false)}>
//                   <Icon n="chevronRight" s={15} />
//                 </button>
//               </div>
//               <hr className="divider" />
//               <div ref={boxRef} className="grow col" style={{ padding: "12px 16px", overflowY: "auto" }}>
//                 {chat.map((m, i) => {
//                   if (m[2] === "gift") return <GiftLine key={i} name={m[0]} text={m[1]} color={nameColor(m[0])} />;
//                   return (
//                     <div key={i} className="t13" style={{ lineHeight: 1.5, wordBreak: "break-word", marginBottom: 4 }}>
//                       {m[2] === "info"
//                         ? <span className="muted">{m[1]}</span>
//                         : <><b style={{ color: m[2] === "me" ? "var(--blue-ink)" : nameColor(m[0]) }}>{m[0]}</b><span className="muted">: </span><span>{m[1]}</span></>
//                       }
//                     </div>
//                   );
//                 })}
//               </div>
//               <div className="row gap8" style={{ padding: 12, borderTop: "1px solid var(--line)" }}>
//                 <input className="input" placeholder="Reply to chat…" value={msg}
//                   onChange={(e) => setMsg(e.target.value)}
//                   onKeyDown={(e) => { if (e.key === "Enter") sendChat(); }} />
//                 <button className="btn btn-blue btn-sm" disabled={!msg.trim()} onClick={sendChat}>
//                   <Icon n="send" s={15} />
//                 </button>
//               </div>
//             </>
//           ) : (
//             <button className="col center grow" style={{ width: "100%" }} onClick={() => setChatOpen(true)} aria-label="Expand chat">
//               <span className="row" style={{ transform: "rotate(180deg)" }}><Icon n="chevronRight" s={15} /></span>
//             </button>
//           )}
//         </div>
//       </div>

//       {/* end-stream confirmation */}
//       {confirmEnd && (
//         <div style={{
//           position: "fixed", inset: 0, zIndex: 200,
//           background: "rgba(0,0,0,.6)", backdropFilter: "blur(4px)",
//           display: "flex", alignItems: "center", justifyContent: "center",
//         }} onClick={() => setConfirmEnd(false)}>
//           <div className="card col gap16" style={{ padding: 28, maxWidth: 360, width: "90%", background: "var(--card2)" }}
//             onClick={(e) => e.stopPropagation()}>
//             <div className="col gap6">
//               <span className="b7 t18">End stream?</span>
//               <span className="muted t14">
//                 You have <b style={{ color: "var(--text)" }}>{viewers.toLocaleString()} viewers</b> watching right now.
//                 The replay will be saved to your Vault automatically.
//               </span>
//             </div>
//             <div className="row gap10" style={{ justifyContent: "flex-end" }}>
//               <button className="btn btn-ghost btn-sm" onClick={() => setConfirmEnd(false)}>Keep streaming</button>
//               <button className="btn btn-red btn-sm" onClick={endBroadcast}>End stream</button>
//             </div>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }

// src/pages/GoLivePage.tsx
//
// Real-ified from the fully-simulated version (fake setInterval viewer/gift
// ticks, camera preview only, no actual broadcast). Ported from the old
// project's LiveStreaming.tsx host flow: Agora publish via custom tracks
// (reusing the getUserMedia stream already granted for the preview, instead
// of a second getUserMedia call — that double-call is what caused the
// intermittent "camera in use" errors), STOMP go-live/end-live/comment/
// reaction over useWebSocket()/useLiveStream(), and the heartbeat keep-alive.
//
// RESOLVED — was the biggest unconfirmed assumption in this file: the old
// project's code was internally inconsistent about what identity string
// /app/live/go's creatorId should be (it decoded URL creatorIds as email,
// but sent `profileData?.data?.username` on go-live specifically, and used
// `userObject?.usid` for useLiveStream's host-side creatorId). This file
// used to standardize everything on email, since that was confirmed for
// comment/reaction senders and nothing else was confirmed either way.
//
// The mobile app's own StompService — the other confirmed-working client
// against this exact backend — settles it: /app/live/go sends the HOST'S
// USERNAME (`me?.username`), not email. Every other live message
// (join/leave/end/comment/reaction) uses email, matching what this file
// already had. HOST_CREATOR_ID (email, used for live/hosts map lookups —
// removeCreatorFromLive, useLiveStream's host-side creatorId — and for
// /app/live/end, where mobile also sends email) is unchanged; only the
// go-live send itself now uses HOST_USERNAME.
//
// Also: mobile's reaction types are LIKE/LOVE/DISLIKE/LAUGH, not LOL —
// useLiveStream.ts now translates at the socket boundary, so nothing here
// needed to change for that part.

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/lib/core";
import { Icon } from "@/lib/ui";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useGetData } from "@/hooks/api/use-api";
import { useFetchProfile } from "@/hooks/apiHooks";
import { useWebSocket } from "@/context/WebSocketContext";
import { useLiveStream } from "@/hooks/useLiveStream";
import { useNotify } from "@/hooks/useNotify";
import { ReactionCounter } from "@/components/reaction-counter";
import {
  MicGlyph,
  MicOffGlyph,
  VideoGlyph,
  VideoOffGlyph,
} from "@/components/toolbar-icons";
import AgoraRTC, {
  type IAgoraRTCClient,
  type ICameraVideoTrack,
  type IMicrophoneAudioTrack,
} from "agora-rtc-sdk-ng";
import { v4 as uuidv4 } from "uuid";
import type { ReactionCount, ReactionType } from "@/utils/types";
import { LiveComment, LiveReaction } from "@/utils/liveStreamingTypes";

type ChatLine = [string, string, string]; // [name, text, type: "msg" | "info" | "me"]

const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function GoLivePage() {
  const S = useAppStore();
  const notify = useNotify();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const APP_ID = import.meta.env.VITE_AGORA_APP_ID;

  // See the file-header note — change this one line if your backend keys
  // creators by username/usid instead of email.
  const HOST_CREATOR_ID = userObject?.email;
  // Only /app/live/go needs this — see file header.
  const { data: myProfile } = useFetchProfile(userObject);
  const HOST_USERNAME = (myProfile as { data?: { username?: string } } | undefined)
    ?.data?.username;

  const { isConnected, sendMessage, removeCreatorFromLive, refetchLiveHosts } =
    useWebSocket();

  // ── setup form state (cosmetic — no confirmed backend field for any of
  // these beyond the go-live call itself, so they're kept as display-only
  // the same way the mock had them) ─────────────────────────────────────
  const [title, setTitle] = useState("Friday night Q&A 🎥");
  const [category, setCategory] = useState("Lifestyle");
  const [subsOnly, setSubsOnly] = useState(true);

  // ── channel id ───────────────────────────────────────────────────────
  // Regenerated after every stream ends (see handleStopLive) so a second
  // "Go Live" never reuses a channel+uid Agora hasn't fully released yet.
  const [channelName, setChannelName] = useState(() => uuidv4());

  // ── camera/mic preview + real media error categorization ────────────
  const videoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState<
    "denied" | "in-use" | "not-found" | "unknown" | null
  >(null);
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(true);

  const requestCameraAccess = useCallback(async () => {
    setMediaError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", aspectRatio: 16 / 9 },
        audio: true,
      });
      localStreamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (err: any) {
      let kind: typeof mediaError = "unknown";
      if (
        err?.name === "NotAllowedError" ||
        err?.name === "PermissionDeniedError"
      ) {
        kind = "denied";
      } else if (
        err?.name === "NotReadableError" ||
        err?.name === "TrackStartError"
      ) {
        kind = "in-use";
      } else if (
        err?.name === "NotFoundError" ||
        err?.name === "DevicesNotFoundError"
      ) {
        kind = "not-found";
      }
      setMediaError(kind);

      const messages: Record<NonNullable<typeof mediaError>, string> = {
        denied:
          "Camera/microphone access was denied. Enable it in your browser's site settings, then retry.",
        "in-use":
          "Your camera or microphone is being used by another app or tab. Close it, then retry.",
        "not-found": "No camera or microphone was found on this device.",
        unknown: "Please allow camera and microphone access, then retry.",
      };
      notify.error(messages[kind]);
    }
  }, []);

  useEffect(() => {
    requestCameraAccess();
    return () => {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      if (agoraClientRef.current) agoraClientRef.current.leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Agora + stream lifecycle ─────────────────────────────────────────
  const agoraClientRef = useRef<IAgoraRTCClient | null>(null);
  const localAudioTrackRef = useRef<IMicrophoneAudioTrack | null>(null);
  const localVideoTrackRef = useRef<ICameraVideoTrack | null>(null);
  const heartbeatRef = useRef<number | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);

  // The pre-live and live views below are two separate `return` branches,
  // each with their own <video> element — switching branches mounts a BRAND
  // NEW <video> DOM node, so the srcObject assigned once in
  // requestCameraAccess() (against the old node) is lost and the new one
  // renders blank even though the track is still live and publishing.
  // Re-attach it every time the branch switch actually happens.
  useEffect(() => {
    if (videoRef.current && localStreamRef.current) {
      videoRef.current.srcObject = localStreamRef.current;
    }
  }, [isStreaming]);

  const [isStartingLive, setIsStartingLive] = useState(false);
  const [sec, setSec] = useState(0);
  const [streamStartTime, setStreamStartTime] = useState<number | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const { refetch: fetchToken, isLoading: isLoadingToken } = useGetData({
    url: `agora/rtc-token?channel=${channelName}&uid=${userObject?.usid}`,
    queryKey: ["GetAgoraRTCToken", channelName, userObject?.usid],
    enabled: false,
  });

  useEffect(() => {
    const h = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  useEffect(() => {
    if (!isStreaming || !streamStartTime) return;
    const id = setInterval(
      () => setSec(Math.floor((Date.now() - streamStartTime) / 1000)),
      1000,
    );
    return () => clearInterval(id);
  }, [isStreaming, streamStartTime]);

  // ── chat + reactions (real) ──────────────────────────────────────────
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [msg, setMsg] = useState("");
  const [chatOpen, setChatOpen] = useState(true);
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
      // Confirmed from real payload captures: `count` isn't a reliable
      // shared running total, so increment locally rather than trusting it.
      setReactionCounts((prev) => ({
        ...prev,
        [reaction.reactionType]: (prev[reaction.reactionType] ?? 0) + 1,
      }));
    },
    [userObject?.email],
  );

  const { sendComment, sendReaction } = useLiveStream({
    sessionId: channelName,
    creatorId: HOST_CREATOR_ID,
    role: "HOST",
    enabled: isStreaming,
    onCommentReceived: handleCommentReceived,
    onReactionReceived: handleReactionReceived,
  });

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [chat]);

  const startHeartbeat = useCallback(() => {
    if (heartbeatRef.current) return;
    heartbeatRef.current = window.setInterval(() => {
      sendMessage("/app/live/streaming", { isStreaming: true });
    }, 25000);
  }, [sendMessage]);

  const stopHeartbeat = useCallback(() => {
    if (heartbeatRef.current) {
      window.clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isStreaming && isConnected) startHeartbeat();
    return () => stopHeartbeat();
  }, [isStreaming, isConnected, startHeartbeat, stopHeartbeat]);

  const handleStartLive = async () => {
    if (isStartingLive) return;
    if (!isConnected) {
      notify.error(
        "Not connected to the server yet — please wait and try again",
      );
      return;
    }
    setIsStartingLive(true);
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
      if (!localStreamRef.current) {
        notify.error("Camera/microphone isn't ready yet — please retry");
        return;
      }
      const rawVideoTrack = localStreamRef.current.getVideoTracks()[0];
      const rawAudioTrack = localStreamRef.current.getAudioTracks()[0];
      if (!rawVideoTrack || !rawAudioTrack) {
        notify.error("Camera or microphone track is missing — please retry");
        return;
      }

      const client = AgoraRTC.createClient({ mode: "live", codec: "vp8" });
      agoraClientRef.current = client;
      await client.setClientRole("host");
      await client.join(APP_ID, channelName, token, userObject?.usid);

      try {
        // Reuses the already-granted getUserMedia tracks via Agora's custom
        // track APIs instead of a second getUserMedia call — avoids the
        // "camera in use" race some browsers hit when a track is stopped and
        // immediately re-requested.
        const audioTrack = AgoraRTC.createCustomAudioTrack({
          mediaStreamTrack: rawAudioTrack,
        }) as unknown as IMicrophoneAudioTrack;
        const videoTrack = AgoraRTC.createCustomVideoTrack({
          mediaStreamTrack: rawVideoTrack,
        }) as unknown as ICameraVideoTrack;
        localAudioTrackRef.current = audioTrack;
        localVideoTrackRef.current = videoTrack;

        await client.publish([audioTrack, videoTrack]);
        if (!isMicOn) await audioTrack.setEnabled(false);
        if (!isCameraOn) await videoTrack.setEnabled(false);
      } catch (mediaErr) {
        await client.leave().catch(() => {});
        if (agoraClientRef.current === client) agoraClientRef.current = null;
        throw mediaErr;
      }

      setIsStreaming(true);
      setStreamStartTime(Date.now());
      setSec(0);
      setChat([
        ["@system", "You're live — fans are being notified 🎉", "info"],
      ]);
      setReactionCounts({ LIKE: 0, LOVE: 0, DISLIKE: 0, LOL: 0 });

      await new Promise((resolve) => setTimeout(resolve, 100));
      if (!isConnected) {
        notify.error("Lost connection while starting — please retry");
        await client.leave().catch(() => {});
        if (agoraClientRef.current === client) agoraClientRef.current = null;
        setIsStreaming(false);
        return;
      }

      // TEMP DIAGNOSTIC — remove once the creator->viewer delivery gap is
      // root-caused. This is the exact session id this stream's Agora
      // channel AND every /app/live/* STOMP message use. Compare against
      // "[live-notify] raw payload" logged in WebSocketContext.tsx on the
      // viewer's side — if the viewer resolves a different session id than
      // this one, that's the whole bug.
      console.log("[go-live] publishing on session:", channelName);

      sendMessage("/app/live/go", {
        creatorId: HOST_USERNAME,
        session: channelName,
      });
      S.toast("You're live!", "ok");
    } catch (error) {
      notify.error("Failed to start live stream. Check console for details.");
      console.error("Error starting live stream:", error);
    } finally {
      setIsStartingLive(false);
    }
  };

  const handleStopLive = async () => {
    stopHeartbeat();

    try {
      sendMessage("/app/live/end", {
        session: channelName,
        sessionId: channelName,
        creatorId: HOST_CREATOR_ID,
        creatorID: HOST_CREATOR_ID,
      });
    } catch (e) {
      console.error("Error sending end signal", e);
    }
    if (HOST_CREATOR_ID) removeCreatorFromLive(HOST_CREATOR_ID);
    setTimeout(() => refetchLiveHosts(), 500);

    try {
      localAudioTrackRef.current?.close();
    } catch (e) {
      console.error("Error closing audio track", e);
    }
    try {
      localVideoTrackRef.current?.close();
    } catch (e) {
      console.error("Error closing video track", e);
    }
    localAudioTrackRef.current = null;
    localVideoTrackRef.current = null;

    // Custom tracks wrap a MediaStreamTrack we supplied — stop the raw
    // tracks explicitly too, since close() on a custom track isn't
    // guaranteed to release the underlying hardware the way it does for a
    // track Agora acquired itself.
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;

    try {
      await agoraClientRef.current?.leave();
    } catch (e) {
      console.error("Error leaving Agora channel", e);
    }
    agoraClientRef.current = null;

    if (videoRef.current) videoRef.current.srcObject = null;

    S.toast(`Stream ended · replay saved to Vault`, "ok");
    setConfirmEnd(false);
    setIsStreaming(false);
    setChat([]);
    setSec(0);
    setStreamStartTime(null);

    // Fresh channel for the *next* stream — generated now, well before the
    // host can click "Go Live" again, so a full render separates "new id
    // assigned" from "id actually used" (the token fetch URL above reads
    // channelName reactively).
    setChannelName(uuidv4());
    await requestCameraAccess();
  };

  const toggleMic = async () => {
    if (isStreaming && localAudioTrackRef.current) {
      await localAudioTrackRef.current.setEnabled(!isMicOn);
    }
    setIsMicOn((v) => !v);
  };

  const toggleCamera = async () => {
    if (isStreaming && localVideoTrackRef.current) {
      await localVideoTrackRef.current.setEnabled(!isCameraOn);
    }
    setIsCameraOn((v) => !v);
  };

  const sendChat = () => {
    const v = msg.trim();
    if (!v || !sendComment) return;
    const clientMessageId = sendComment(v);
    if (clientMessageId) {
      setChat((c) =>
        [...c, ["@you (creator)", v, "me"] as ChatLine].slice(-60),
      );
      setMsg("");
    } else {
      notify.error("Failed to send message");
    }
  };

  const handleReaction = (type: ReactionType) => {
    if (!isConnected || !sendReaction) return;
    const ok = sendReaction(type);
    if (ok) {
      setReactionCounts((prev) => ({ ...prev, [type]: prev[type] + 1 }));
    }
  };

  // ── pre-live setup view ───────────────────────────────────────────────
  if (!isStreaming)
    return (
      <div className="content">
        <h2 className="display t32" style={{ marginBottom: 18 }}>
          Go Live
        </h2>
        <div className="grid gmain-15 gap16">
          <div
            className="card"
            style={{
              padding: 0,
              height: 420,
              position: "relative",
              overflow: "hidden",
              background: "var(--card2)",
            }}
          >
            {!mediaError ? (
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: "scaleX(-1)",
                  display: isCameraOn ? "block" : "none",
                }}
              />
            ) : null}
            {(mediaError || !isCameraOn) && (
              <div
                className="col center gap8"
                style={{ position: "absolute", inset: 0 }}
              >
                <div
                  className="feature-ic"
                  style={{ width: 60, height: 60, background: "var(--fill)" }}
                >
                  <Icon n="camera" s={28} c="var(--muted)" />
                </div>
                <div
                  className="muted t13"
                  style={{ padding: "0 24px", textAlign: "center" }}
                >
                  {mediaError === "denied" &&
                    "Camera/microphone access was denied. Enable it in your browser's site settings, then retry."}
                  {mediaError === "in-use" &&
                    "Your camera or microphone is being used by another app or tab. Close it, then retry."}
                  {mediaError === "not-found" &&
                    "No camera or microphone was found on this device."}
                  {mediaError === "unknown" &&
                    "Please allow camera and microphone access, then retry."}
                  {!mediaError && !isCameraOn && "Camera is off"}
                </div>
                {mediaError && (
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={requestCameraAccess}
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            <div
              className="row gap8"
              style={{ position: "absolute", bottom: 16, left: 16 }}
            >
              <button
                className={"glass onart" + (isMicOn ? "" : " btn-red")}
                style={{ padding: 10, display: "flex", borderRadius: 999 }}
                onClick={toggleMic}
                aria-label={isMicOn ? "Mute mic" : "Unmute mic"}
              >
                {isMicOn ? <MicGlyph s={18} /> : <MicOffGlyph s={18} />}
              </button>
              <button
                className={"glass onart" + (isCameraOn ? "" : " btn-red")}
                style={{ padding: 10, display: "flex", borderRadius: 999 }}
                onClick={toggleCamera}
                aria-label={isCameraOn ? "Turn off camera" : "Turn on camera"}
              >
                {isCameraOn ? <VideoGlyph s={18} /> : <VideoOffGlyph s={18} />}
              </button>
            </div>

            <div style={{ position: "absolute", bottom: 16, right: 16 }}>
              <button
                className="btn btn-grad"
                onClick={handleStartLive}
                disabled={isLoadingToken || isStartingLive || !!mediaError}
                title={!isConnected ? "Connecting to server…" : undefined}
              >
                <Icon n="live" s={16} />
                {!isConnected
                  ? "Connecting…"
                  : isStartingLive
                    ? "Starting…"
                    : "Start streaming"}
              </button>
            </div>
          </div>
          <div className="card" style={{ padding: 18 }}>
            <div className="row between" style={{ marginBottom: 14 }}>
              <span className="b7">Stream setup</span>
              {isConnected ? (
                <span className="row gap6 mint t12">
                  <span
                    className="dot"
                    style={{ background: "var(--mint-ink)" }}
                  />
                  Connected
                </span>
              ) : (
                <span className="row gap6 amber t12">
                  <span
                    className="dot"
                    style={{ background: "var(--amber-ink)" }}
                  />
                  Connecting…
                </span>
              )}
            </div>
            <label className="label">Title</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{ marginBottom: 14 }}
            />
            <label className="label">Category</label>
            <input
              className="input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              style={{ marginBottom: 14 }}
            />
            <div
              className="row between hair"
              style={{
                padding: "12px 14px",
                borderRadius: 12,
                marginBottom: 10,
              }}
            >
              <span className="t14 b6">Subscribers only</span>
              <div
                className={"sw" + (subsOnly ? " on" : "")}
                onClick={() => setSubsOnly((x) => !x)}
              />
            </div>
          </div>
        </div>
      </div>
    );

  // ── live broadcast view ───────────────────────────────────────────────
  return (
    <div className="content" style={{ maxWidth: "none" }}>
      <div className="split" style={{ alignItems: "stretch", gap: 16 }}>
        {/* stage */}
        <div className="grow col">
          <div
            ref={stageRef}
            className="card"
            style={{
              padding: 0,
              overflow: "hidden",
              position: "relative",
              background: "#000",
              height: fullscreen
                ? "100vh"
                : "calc(100vh - var(--topbar-h) - 80px)",
              minHeight: 360,
            }}
          >
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: "scaleX(-1)",
                display: isCameraOn ? "block" : "none",
              }}
            />
            {!isCameraOn && (
              <div
                className="col center gap8"
                style={{ position: "absolute", inset: 0 }}
              >
                <Icon n="camera" s={36} c="var(--muted)" />
                <div className="muted t13">Camera is off</div>
              </div>
            )}

            <div
              className="row between"
              style={{ position: "absolute", top: 16, left: 16, right: 16 }}
            >
              <div className="row gap8">
                <span
                  className="badge-live"
                  style={{ animation: "pulseglow 2s infinite" }}
                >
                  <span className="dot" />
                  LIVE · {mmss(sec)}
                </span>
                {!isConnected && (
                  <span
                    className="pill t11 onart"
                    style={{ background: "var(--amber)" }}
                  >
                    Reconnecting…
                  </span>
                )}
              </div>
              <ReactionCounter counts={reactionCounts} />
            </div>

            <div
              className="row between"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                padding: "12px 14px",
                background: "linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.7))",
              }}
            >
              <div className="col gap2">
                <span className="b7 onart">{title}</span>
                <span className="muted t12 onart">
                  {category} · {subsOnly ? "Subscribers only" : "Everyone"}
                </span>
              </div>
              <div className="row gap8">
                <button
                  className="glass onart"
                  style={{ padding: 8, display: "flex" }}
                  onClick={toggleMic}
                  aria-label={isMicOn ? "Mute mic" : "Unmute mic"}
                >
                  {isMicOn ? <MicGlyph s={16} /> : <MicOffGlyph s={16} />}
                </button>
                <button
                  className="glass onart"
                  style={{ padding: 8, display: "flex" }}
                  onClick={toggleCamera}
                  aria-label={isCameraOn ? "Turn off camera" : "Turn on camera"}
                >
                  {isCameraOn ? (
                    <VideoGlyph s={16} />
                  ) : (
                    <VideoOffGlyph s={16} />
                  )}
                </button>
                <button
                  className="btn btn-red"
                  onClick={() => setConfirmEnd(true)}
                >
                  <Icon n="x" s={15} />
                  End stream
                </button>
              </div>
            </div>
          </div>

          <div
            className="row gap8"
            style={{ marginTop: 8, justifyContent: "flex-end" }}
          >
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                if (document.fullscreenElement) document.exitFullscreen();
                else stageRef.current?.requestFullscreen();
              }}
            >
              <Icon n={fullscreen ? "contract" : "expand"} s={14} />
              {fullscreen ? "Exit fullscreen" : "Fullscreen"}
            </button>
          </div>
        </div>

        {/* live chat */}
        <div
          className="card col rail"
          style={{
            padding: 0,
            flex: "none",
            width: chatOpen ? 300 : 48,
            transition: "width .15s ease",
            position: "sticky",
            top: "var(--topbar-h)",
            height: "calc(100vh - var(--topbar-h))",
            overflow: "hidden",
          }}
        >
          {chatOpen ? (
            <>
              <div className="row between" style={{ padding: "14px 16px" }}>
                <span className="b7">Live chat</span>
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ padding: 6 }}
                  onClick={() => setChatOpen(false)}
                >
                  <Icon n="chevronRight" s={15} />
                </button>
              </div>
              <hr className="divider" />
              <div
                ref={boxRef}
                className="grow col"
                style={{ padding: "12px 16px", overflowY: "auto" }}
              >
                {chat.map((m, i) => (
                  <div
                    key={i}
                    className="t13"
                    style={{
                      lineHeight: 1.5,
                      wordBreak: "break-word",
                      marginBottom: 4,
                    }}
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
              </div>
              <div
                className="row gap6"
                style={{ padding: "10px 12px 4px", flexWrap: "wrap" }}
              >
                {(["LIKE", "LOVE", "LOL", "DISLIKE"] as ReactionType[]).map(
                  (t) => (
                    <button
                      key={t}
                      className="pill t12"
                      style={{ cursor: "pointer" }}
                      onClick={() => handleReaction(t)}
                    >
                      {t === "LIKE"
                        ? "👍"
                        : t === "LOVE"
                          ? "❤️"
                          : t === "LOL"
                            ? "😂"
                            : "👎"}
                    </button>
                  ),
                )}
              </div>
              <div
                className="row gap8"
                style={{ padding: 12, borderTop: "1px solid var(--line)" }}
              >
                <input
                  className="input"
                  placeholder="Reply to chat…"
                  aria-label="Reply to chat"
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

      {/* end-stream confirmation */}
      {confirmEnd && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 200,
            background: "rgba(0,0,0,.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          onClick={() => setConfirmEnd(false)}
        >
          <div
            className="card col gap16"
            style={{
              padding: 28,
              maxWidth: 360,
              width: "90%",
              background: "var(--card2)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="col gap6">
              <span className="b7 t18">End stream?</span>
              <span className="muted t14">
                The replay will be saved to your Vault automatically.
              </span>
            </div>
            <div className="row gap10" style={{ justifyContent: "flex-end" }}>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirmEnd(false)}
              >
                Keep streaming
              </button>
              <button className="btn btn-red btn-sm" onClick={handleStopLive}>
                End stream
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
