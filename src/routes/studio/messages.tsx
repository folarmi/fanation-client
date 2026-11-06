// src/routes/studio/messages.tsx
//
// Real-ified against MESSAGING_FRONTEND.md's POST conversations/broadcast —
// { content, mediaUrls, clientMsgId } in, { delivered, broadcastId,
// duplicate } out. Creators only; receivers are every paid subscriber, with
// no targeting/segment parameter in the request at all.
//
// Dropped rather than faked:
//   - The segment picker (All subscribers / VIP / Top spenders / Expiring)
//     and its per-segment subscriber counts (8,412 etc.) — none of that
//     exists on the real endpoint, and the counts were invented numbers to
//     begin with. A broadcast always goes to every paid subscriber; said so
//     directly instead of a now-meaningless picker.
//   - "Recent broadcasts" history with fake sent/unlocked/revenue stats —
//     no endpoint lists past broadcasts at all. What's below instead is a
//     session-local log of what was actually sent just now, using the
//     real `delivered` count the API itself returns — same "real data,
//     just not persisted past a refresh" tradeoff as studio/content.tsx's
//     drafts.
//
// Kept as a disabled placeholder (not dropped): "Lock (PPV)" — the real
// endpoint has no paid/locked-broadcast concept, so toggling it doesn't
// change what gets sent; it opens PaidMsgModal, which says so.

import { useRef, useState } from "react";
import { useAppStore } from "@/lib/core";
import { useChatMediaUpload, useSendBroadcast } from "@/hooks/useMessaging";
import { Icon } from "@/lib/ui";

const EMOJIS = ["😀", "😂", "😍", "🥰", "😎", "🔥", "🎉", "👏", "❤️", "💯", "😢", "😮", "🙏", "👍", "🎁", "💰", "⭐", "😅", "🤔", "😴", "🥳", "😇", "😭", "🤩", "🙌", "💪", "✨", "🎶", "📸", "🚀"];

interface SentBroadcast {
  text: string;
  delivered?: number;
  duplicate?: boolean;
}

export default function MassMessagingPage() {
  const S = useAppStore();
  const [txt, setTxt] = useState("");
  const [lock, setLock] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [sentLog, setSentLog] = useState<SentBroadcast[]>([]);

  const sendBroadcast = useSendBroadcast();
  const { uploadChatMedia, isUploading } = useChatMediaUpload();

  const pickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) setFile(f);
  };

  const canSend = (txt.trim().length > 0 || !!file) && !sendBroadcast.isPending && !isUploading;

  const send = async () => {
    if (!canSend) return;
    let mediaUrls: string[] = [];
    if (file) {
      try {
        mediaUrls = await uploadChatMedia([file]);
      } catch {
        return; // useFileUpload's own error toast already told the user
      }
    }
    const clientMsgId = crypto.randomUUID();
    sendBroadcast.mutate(
      { content: txt.trim() || null, mediaUrls, clientMsgId },
      {
        onSuccess: (data: any) => {
          const result = data?.data ?? {};
          setSentLog((log) => [
            { text: txt.trim() || "📷 Media", delivered: result.delivered, duplicate: result.duplicate },
            ...log,
          ]);
        },
      },
    );
    setTxt("");
    setLock(false);
    setFile(null);
    setShowEmoji(false);
  };

  return (
    <div className="content" style={{ maxWidth: 820 }}>
      <h1 className="display t32" style={{ marginBottom: 6 }}>Mass messaging</h1>
      <p className="muted" style={{ marginBottom: 20 }}>Broadcast to all your paid subscribers.</p>
      <div className="card" style={{ padding: 18, marginBottom: 16 }}>
        <div className="b7" style={{ marginBottom: 12 }}>New broadcast</div>
        <textarea className="input" rows={3} placeholder="Write your message…" value={txt}
          onChange={(e) => setTxt(e.target.value)} style={{ resize: "none", marginBottom: 12 }} />
        {file && (
          <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", marginBottom: 12, background: "var(--card2)" }}>
            {file.type.startsWith("video")
              ? <video src={URL.createObjectURL(file)} controls style={{ width: "100%", maxHeight: 220, display: "block" }} />
              : <img src={URL.createObjectURL(file)} alt="" style={{ width: "100%", maxHeight: 220, objectFit: "cover", display: "block" }} />}
            <button className="glass onart" style={{ position: "absolute", top: 8, right: 8, padding: 6 }} onClick={() => setFile(null)} aria-label="Remove media">
              <Icon n="x" s={14} />
            </button>
          </div>
        )}
        <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={pickFile} />
        <div className="row between wrap gap12">
          <div className="row gap16" style={{ position: "relative" }}>
            <button
              className={"row gap6 t13 " + (lock ? "amber" : "muted")}
              onClick={() => { setLock(false); S.openModal("paidmsg"); }}
            >
              <Icon n="lock" s={16} c="var(--muted)" />
              Lock (PPV)
            </button>
            <button className="muted" onClick={() => fileRef.current?.click()} aria-label="Add photo or video">
              <Icon n="camera" s={17} solid />
            </button>
            <button className="muted" onClick={() => setShowEmoji((v) => !v)} aria-label="Add emoji">
              <Icon n="happy" s={17} solid />
            </button>
            {showEmoji && (
              <div className="card" style={{
                position: "absolute", bottom: "calc(100% + 8px)", left: 0, zIndex: 10, padding: 10,
                width: "min(260px, calc(100vw - 32px))",
                display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 4, boxShadow: "0 12px 34px rgba(0,0,0,.45)",
                background: "var(--card2)",
              }}>
                {EMOJIS.map((e) => (
                  <button key={e} style={{ fontSize: 18, padding: 4, borderRadius: 8 }}
                    onClick={() => setTxt((t) => t + e)}>{e}</button>
                ))}
              </div>
            )}
          </div>
          <button className="btn btn-blue" disabled={!canSend} onClick={send}>
            {sendBroadcast.isPending || isUploading ? "Sending…" : "Send to all subscribers"}
          </button>
        </div>
      </div>
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div className="b7" style={{ padding: "14px 18px" }}>Sent this session</div>
        <hr className="divider" />
        {sentLog.length === 0 && (
          <div className="muted t13" style={{ padding: "13px 18px" }}>
            Nothing sent yet. There's no endpoint to list past broadcasts, so this only tracks what you send in this session.
          </div>
        )}
        {sentLog.map((b, i) => (
          <div key={i}>
            <div className="row between" style={{ padding: "13px 18px" }}>
              <div className="grow">
                <div className="b6 t14">{b.text}</div>
                <div className="muted t12">
                  {typeof b.delivered === "number" ? `Delivered to ${b.delivered.toLocaleString()}` : "Sent"}
                  {b.duplicate ? " · duplicate (already sent)" : ""}
                </div>
              </div>
            </div>
            {i < sentLog.length - 1 && <hr className="divider" />}
          </div>
        ))}
      </div>
    </div>
  );
}
