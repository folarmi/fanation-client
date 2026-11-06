// src/components/chat-popups.tsx
//
// Real-ified against MESSAGING_FRONTEND.md. The old version's fake incoming
// fan message (setInterval, a hardcoded FAN_LINES array) is gone — the real
// equivalent of "a fan messages in unprompted" is a conversation's
// unreadCount actually going up, watched below and used to auto-pop that
// thread's window, same UX as before with real data driving it instead of
// a timer.
//
// studio/fans.tsx's "Message" button opens a popup for a fan who may have
// no existing conversation yet, keyed by the pending:<email> sentinel
// (SubscriptionResponse's subscriber IS a real email — see app-store.ts's
// chatPopups comment). ChatPopups below resolves that sentinel against the
// real conversations list every render, so the moment one already exists
// (or the first message creates it) the popup is showing the real thing,
// not a stale pending placeholder.

import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAppStore } from "@/lib/core";
import { Avatar, Icon } from "@/lib/ui";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import {
  markConversationRead,
  newClientMsgId,
  useConversationMessages,
  useConversations,
  useSendMessage,
  type ConversationDto,
} from "@/hooks/useMessaging";

function emailLabel(email: string) {
  return email?.split("@")[0] || email;
}

const PENDING_PREFIX = "pending:";

/** One floating window — Messenger's own popup shape: avatar + name, a couple
    of decorative action icons, minimize, close, and a plain thread below.
    `popupKey` is what's in S.chatPopups (a real publicId, or a pending:
    sentinel); `conversation`/`pendingEmail` is whichever ChatPopups above
    resolved it to this render. */
function ChatPopup({
  popupKey,
  conversation,
  pendingEmail,
}: {
  popupKey: string;
  conversation?: ConversationDto;
  pendingEmail?: string;
}) {
  const S = useAppStore();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const popup = S.chatPopups.find((p) => p.publicId === popupKey);
  const name = conversation
    ? emailLabel(conversation.otherEmail)
    : pendingEmail
      ? emailLabel(pendingEmail)
      : "Conversation";
  const [msg, setMsg] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const minimized = !!popup?.minimized;

  const { data: historyData } = useConversationMessages(conversation?.publicId ?? null);
  // See messages.tsx's comment on this same double-reversal — pages AND
  // each page's own messages both arrive newest-first.
  const thread = (historyData?.pages ?? [])
    .slice()
    .reverse()
    .flatMap((p) => p.messages.slice().reverse());
  const sendMessage = useSendMessage();

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [thread.length, minimized]);

  useEffect(() => {
    if (conversation && conversation.unreadCount > 0) markConversationRead(conversation.publicId);
  }, [conversation]);

  if (!popup) return null;

  const recipientEmail = conversation?.otherEmail ?? pendingEmail;

  const send = () => {
    const v = msg.trim();
    if (!v || !recipientEmail) return;
    sendMessage.mutate(
      {
        recipientEmail,
        content: v,
        mediaUrls: [],
        clientMsgId: newClientMsgId(),
      },
      {
        // First message to a pending (not-yet-real) recipient: swap this
        // popup's sentinel key for the real conversation the send just
        // created, same upgrade messages.tsx does for a brand-new thread.
        onSuccess: (data: any) => {
          const conversationPublicId = data?.data?.conversationPublicId;
          if (conversationPublicId && !conversation) {
            S.closeChatPopup(popupKey);
            S.openChatPopup(conversationPublicId);
          }
        },
      },
    );
    setMsg("");
  };

  return (
    <div className="card chat-popup" style={{
      display: "flex", flexDirection: "column", overflow: "hidden",
      boxShadow: "0 12px 34px rgba(0,0,0,.45)", height: minimized ? "auto" : 380,
      background: "var(--card2)",
    }}>
      <div className="row between" style={{ padding: "10px 12px", borderBottom: minimized ? "none" : "1px solid var(--line)" }}>
        <div className="row gap8" style={{ minWidth: 0 }}>
          <Avatar name={name} size={28} initialsOnly />
          <span className="b6 t14 uname" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
        </div>
        <div className="row gap4">
          <button className="muted" style={{ padding: 4 }} onClick={() => S.toast("Voice calls aren't available in this preview")} aria-label="Call">
            <Icon n="call" s={15} solid />
          </button>
          <button className="muted" style={{ padding: 4 }} onClick={() => S.toast("Video calls aren't available in this preview")} aria-label="Video call">
            <Icon n="live" s={15} solid />
          </button>
          <button className="muted" style={{ padding: 4 }} onClick={() => S.toggleMinimizeChatPopup(popupKey)} aria-label={minimized ? "Expand" : "Minimize"}>
            <span className="row" style={{ transform: minimized ? "rotate(180deg)" : "rotate(-90deg)" }}><Icon n="chevronRight" s={15} /></span>
          </button>
          <button className="muted" style={{ padding: 4 }} onClick={() => S.closeChatPopup(popupKey)} aria-label="Close">
            <Icon n="x" s={16} />
          </button>
        </div>
      </div>
      {!minimized && (
        <>
          <div ref={boxRef} className="grow col gap8" style={{ padding: 12, overflowY: "auto" }}>
            {!recipientEmail && (
              <div className="muted t12" style={{ textAlign: "center", marginTop: 20 }}>
                Conversation not found.
              </div>
            )}
            {recipientEmail && thread.length === 0 && (
              <div className="muted t12" style={{ textAlign: "center", marginTop: 20 }}>
                Start the conversation with {name}.
              </div>
            )}
            {thread.map((m) => {
              const mine = m.senderEmail === userObject?.email;
              // Same announcement-card treatment messages.tsx gives a
              // broadcast fan-out row — see its comment for why it ignores
              // mine/not-mine alignment.
              if (m.kind === "BROADCAST") {
                return (
                  <div key={m.publicId} className="broadcast-msg" style={{ alignSelf: "flex-start", maxWidth: "90%" }}>
                    <span className="broadcast-badge"><span aria-hidden="true">📢</span> Broadcast</span>
                    <div className="t13" style={{ marginTop: 6 }}>{m.content}</div>
                  </div>
                );
              }
              return (
                <div key={m.publicId} className="chatmsg t13" style={{
                  alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "80%", padding: "8px 12px", borderRadius: 14,
                  background: mine ? "var(--blue)" : "var(--fill)", color: mine ? "#04122a" : "var(--text)", fontWeight: mine ? 600 : 400,
                }}>
                  {m.content}
                </div>
              );
            })}
          </div>
          <div className="row gap6" style={{ padding: 10, borderTop: "1px solid var(--line)" }}>
            <input className="input" placeholder="Aa" value={msg} disabled={!recipientEmail}
              onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") send(); }} />
            <button className="btn btn-blue btn-sm" disabled={!msg.trim() || !recipientEmail} onClick={send} aria-label="Send"><Icon n="send" s={14} /></button>
          </div>
        </>
      )}
    </div>
  );
}

/** Studio-only — a fan can't message themselves, so this stays off the fan
    side of the app entirely rather than gating each popup individually. */
export function ChatPopups() {
  const S = useAppStore();
  const { pathname } = useLocation();
  const studio = pathname.startsWith("/studio");
  const [pickerOpen, setPickerOpen] = useState(false);

  const { data: conversationsData } = useConversations();
  const conversations: ConversationDto[] = conversationsData?.data ?? [];
  const byId = new Map(conversations.map((c) => [c.publicId, c]));

  // Real equivalent of the old fake "fan messages in" simulation: a
  // conversation's unreadCount going up (not just being present) means a
  // new incoming message actually arrived, so pop its window open the same
  // way an unprompted real message would.
  const prevUnreadRef = useRef<Map<string, number>>(new Map());
  useEffect(() => {
    if (!studio) return;
    for (const c of conversations) {
      const prev = prevUnreadRef.current.get(c.publicId) ?? 0;
      if (c.unreadCount > prev) S.openChatPopup(c.publicId);
      prevUnreadRef.current.set(c.publicId, c.unreadCount);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studio, conversations]);

  if (!studio) return null;

  return (
    <div className="chat-popup-tray">
      {pickerOpen && (
        <div className="card col chat-popup-picker" style={{ maxHeight: 320, overflowY: "auto", padding: 6, background: "var(--card2)", boxShadow: "0 12px 34px rgba(0,0,0,.45)" }}>
          <div className="b6 t12 muted" style={{ padding: "6px 8px" }}>Conversations</div>
          {conversations.length === 0 && (
            <div className="muted t12" style={{ padding: "6px 8px" }}>None yet.</div>
          )}
          {conversations.map((c) => (
            <button
              key={c.publicId}
              className="row gap8"
              style={{ padding: "7px 8px", borderRadius: 8, width: "100%", textAlign: "left" }}
              onClick={() => { S.openChatPopup(c.publicId); setPickerOpen(false); }}
            >
              <Avatar name={emailLabel(c.otherEmail)} size={22} initialsOnly />
              <span className="t13" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {emailLabel(c.otherEmail)}
              </span>
              {c.unreadCount > 0 && <span className="dot" style={{ background: "var(--blue)", flex: "none" }} />}
            </button>
          ))}
        </div>
      )}
      {S.chatPopups.map((p) => {
        const isPending = p.publicId.startsWith(PENDING_PREFIX);
        const pendingEmail = isPending ? p.publicId.slice(PENDING_PREFIX.length) : undefined;
        // A pending sentinel resolves to a real conversation the moment one
        // exists for that email — found by scanning otherEmail, the only
        // link between the two, same as messages.tsx does for its own
        // router-state-driven pending recipient.
        const conversation = isPending
          ? conversations.find((c) => c.otherEmail === pendingEmail)
          : byId.get(p.publicId);
        return (
          <ChatPopup
            key={p.publicId}
            popupKey={p.publicId}
            conversation={conversation}
            pendingEmail={conversation ? undefined : pendingEmail}
          />
        );
      })}
      <button
        className="card row center"
        aria-label="Open a conversation"
        style={{ width: 44, height: 44, borderRadius: "50%", flex: "none", background: "var(--card2)", boxShadow: "0 12px 34px rgba(0,0,0,.45)" }}
        onClick={() => setPickerOpen((v) => !v)}
      >
        <Icon n={pickerOpen ? "x" : "msg"} s={18} />
      </button>
    </div>
  );
}
