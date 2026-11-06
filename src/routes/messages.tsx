// src/routes/messages.tsx
//
// Real-ified against MESSAGING_FRONTEND.md — hybrid REST + STOMP. Real
// endpoints: GET conversations (list), GET conversations/{id}/messages
// (cursor-paginated history), POST conversations/messages (send), POST
// conversations/{id}/read (mark read). Live delivery comes through STOMP
// /queue/chat, handled centrally in WebSocketContext.tsx, which updates the
// same react-query caches this page reads — no separate socket wiring here.
//
// Known gap, not fixable from here: ConversationDto only has emails
// (creatorEmail/memberEmail/otherEmail) — no username, displayName, or
// avatar, and there's no profile-by-email lookup anywhere in this app's
// confirmed API surface. So the thread renders the other person by their
// email (initials avatar), and Tip / Block / chat-info — all of which need
// a username or a fuller profile, not just an email — are dropped rather
// than faked. Same reasoning the rest of this app already applies to
// backend gaps: don't invent data a real field doesn't back.
//
// Also dropped: the old mock's "locked message, pay 200 coins to unlock"
// card. MessageDto has no paid/locked concept at all — that was always a
// hardcoded fake photo + caption, never real per-thread data.
//
// Starting a NEW conversation: GET conversations only ever returns
// conversations that already exist, so there's no "start chatting with a
// creator I've never messaged" entry point from this page alone — a fan
// arrives here via creator.tsx's "Message" button, which (unlike
// studio/fans.tsx's equivalent — CreatorUser's subscriber field there has
// no email) DOES have the creator's real email on creatorProfile, passed
// through router state as `newRecipient`. If no conversation with that
// email exists yet, `pendingRecipient` holds it and the thread renders
// with no history/no publicId — sending the first message is what actually
// creates the conversation server-side; the response's
// conversationPublicId becomes the real activeId from then on.

import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useFetchProfile } from "@/hooks/apiHooks";
import {
  markConversationRead,
  newClientMsgId,
  useChatMediaUpload,
  useConversationMessages,
  useConversations,
  useSendMessage,
  type ConversationDto,
} from "@/hooks/useMessaging";
import { useQueryClient } from "@tanstack/react-query";
import { Avatar, Icon } from "@/lib/ui";
import { InfiniteLoader } from "@/components/infinite-loader";

function emailLabel(email: string) {
  return email?.split("@")[0] || email;
}

function formatMsgTime(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

interface NewRecipient {
  email: string;
  name?: string;
  avatar?: string;
}

export default function MessagesPage() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data: myProfile } = useFetchProfile(userObject);
  const myUsername = (myProfile as { data?: { username?: string } } | undefined)
    ?.data?.username;

  const [activeId, setActiveId] = useState<string | null>(null);
  const [pendingRecipient, setPendingRecipient] = useState<NewRecipient | null>(null);
  const [txt, setTxt] = useState("");
  const [pane, setPane] = useState<"list" | "chat">("list");
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const { data: conversationsData, isLoading: conversationsLoading } =
    useConversations();
  const conversations: ConversationDto[] = conversationsData?.data ?? [];

  // One coordinated effect, not two separate ones — a prior version split
  // "consume creator.tsx's router state" and "default to the first
  // conversation" into separate effects, and they raced: both read the
  // same pre-update `pendingRecipient`/`activeId` closure in the same
  // commit, so the moment the fan had ANY existing conversation, the
  // default-select effect fired right after the nav-state effect and
  // overwrote its brand-new pendingRecipient with the first existing
  // thread — the "Message" button looked like it did nothing. One effect,
  // one decision per run, no race.
  const consumedNavStateRef = useRef(false);
  useEffect(() => {
    if (conversationsLoading) return;

    const incoming = (location.state as { newRecipient?: NewRecipient } | null)
      ?.newRecipient;
    if (incoming && !consumedNavStateRef.current) {
      consumedNavStateRef.current = true;
      const existing = conversations.find((c) => c.otherEmail === incoming.email);
      if (existing) {
        setActiveId(existing.publicId);
        setPendingRecipient(null);
      } else {
        setPendingRecipient(incoming);
        setActiveId(null);
      }
      setPane("chat");
      navigate(location.pathname, { replace: true, state: null });
      return;
    }

    // No incoming nav state (or already consumed) — default to the first
    // conversation, same as before, but never while a pending new
    // recipient is still showing.
    if (!activeId && !pendingRecipient && conversations.length > 0) {
      setActiveId(conversations[0].publicId);
    }
  }, [
    location.state,
    location.pathname,
    conversationsLoading,
    conversations,
    pendingRecipient,
    activeId,
    navigate,
  ]);

  const active = conversations.find((c) => c.publicId === activeId) ?? null;
  const activeIdentity = active
    ? { email: active.otherEmail, name: emailLabel(active.otherEmail), avatar: undefined as string | undefined }
    : pendingRecipient
      ? { email: pendingRecipient.email, name: pendingRecipient.name || emailLabel(pendingRecipient.email), avatar: pendingRecipient.avatar }
      : null;

  const {
    data: historyData,
    isLoading: historyLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useConversationMessages(activeId);
  // Rendering top-to-bottom oldest→newest needs two reversals: the PAGES
  // array itself (page 0 is the newest batch, a later "load more" page is
  // an older batch — oldest batch has to come first) and, separately, each
  // page's own `messages` (the spec: "results arrive newest → oldest" —
  // that's true within a single page too, not just across pages).
  const messages = (historyData?.pages ?? [])
    .slice()
    .reverse()
    .flatMap((p) => p.messages.slice().reverse());

  const sendMessage = useSendMessage();
  const { uploadChatMedia, isUploading } = useChatMediaUpload();

  useEffect(() => {
    if (activeId && active && active.unreadCount > 0) {
      markConversationRead(activeId);
      queryClient.setQueryData(
        ["Conversations"],
        (old: { data?: ConversationDto[] } | undefined) =>
          old?.data
            ? {
                ...old,
                data: old.data.map((c) =>
                  c.publicId === activeId ? { ...c, unreadCount: 0 } : c,
                ),
              }
            : old,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  const busy = sendMessage.isPending || isUploading;
  const canSend = (txt.trim().length > 0 || !!pendingFile) && !!activeIdentity && !busy;

  const send = async () => {
    if (!canSend || !activeIdentity) return;
    let mediaUrls: string[] = [];
    if (pendingFile) {
      try {
        mediaUrls = await uploadChatMedia([pendingFile]);
      } catch {
        return; // useFileUpload's own error toast already told the user
      }
    }
    sendMessage.mutate(
      {
        recipientEmail: activeIdentity.email,
        content: txt.trim() || null,
        mediaUrls,
        clientMsgId: newClientMsgId(),
      },
      {
        // First message to a brand-new recipient: this response is what
        // actually creates the conversation — switch to its real id so the
        // thread continues as a normal, existing conversation from here.
        onSuccess: (data: any) => {
          const conversationPublicId = data?.data?.conversationPublicId;
          if (conversationPublicId && !active) {
            setActiveId(conversationPublicId);
            setPendingRecipient(null);
          }
        },
      },
    );
    setTxt("");
    setPendingFile(null);
  };

  return (
    <div className="content" style={{ maxWidth: "none", padding: 0 }}>
      <div className="dm" data-pane={pane}>
        <div className="dm-list col">
          <div className="row between" style={{ padding: "16px 18px" }}>
            <span className="b7 t18">Messages</span>
          </div>
          {conversationsLoading && (
            <div className="muted t13" style={{ padding: "0 18px" }}>
              Loading…
            </div>
          )}
          {!conversationsLoading && conversations.length === 0 && (
            <div className="muted t13" style={{ padding: "0 18px" }}>
              No conversations yet.
            </div>
          )}
          {conversations.map((c) => (
            <div
              key={c.publicId}
              className="row gap12"
              onClick={() => {
                setActiveId(c.publicId);
                setPane("chat");
              }}
              style={{
                padding: "12px 18px",
                background: c.publicId === activeId ? "rgba(37,153,246,.08)" : "",
                cursor: "pointer",
              }}
            >
              <Avatar name={emailLabel(c.otherEmail)} size={44} initialsOnly />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="b6 t14 row gap4 uname">{emailLabel(c.otherEmail)}</div>
                <div className="row gap6 muted t13" style={{ maxWidth: 190 }}>
                  <span
                    style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  >
                    {c.lastMessage?.senderEmail === userObject?.email ? "You: " : ""}
                    {c.lastMessage?.content || (c.lastMessage?.mediaUrls?.length ? "📷 Media" : "")}
                  </span>
                </div>
              </div>
              {c.unreadCount > 0 && (
                <span className="dot" style={{ background: "var(--blue)", flex: "none" }} />
              )}
            </div>
          ))}
        </div>
        <div className="dm-thread">
          {!activeIdentity ? (
            <div className="grow row center" style={{ padding: 40 }}>
              <span className="muted t13">
                {conversationsLoading ? "Loading…" : "Select a conversation"}
              </span>
            </div>
          ) : (
            <>
              <div
                className="row between"
                style={{ padding: "13px 18px", borderBottom: "1px solid var(--line)" }}
              >
                <div className="row gap12">
                  <button
                    className="only-mobile"
                    style={{ transform: "rotate(180deg)" }}
                    onClick={() => setPane("list")}
                    aria-label="Back to conversations"
                  >
                    <Icon n="arrow" s={19} c="var(--muted)" />
                  </button>
                  <div className="row gap12">
                    <Avatar name={activeIdentity.name} src={activeIdentity.avatar} size={38} initialsOnly />
                    <div className="col">
                      <span className="b6 t14 uname">{activeIdentity.name}</span>
                      <span className="muted t12">{activeIdentity.email}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div
                className="grow col gap12"
                style={{ padding: 20, justifyContent: "flex-end", overflowY: "auto" }}
              >
                <InfiniteLoader
                  onLoadMore={fetchNextPage}
                  hasMore={hasNextPage}
                  isLoading={isFetchingNextPage}
                />
                {historyLoading && (
                  <div className="muted t13" style={{ textAlign: "center" }}>
                    Loading…
                  </div>
                )}
                {!active && pendingRecipient && (
                  <div className="muted t13" style={{ textAlign: "center" }}>
                    Start the conversation with {activeIdentity.name}.
                  </div>
                )}
                {messages.map((m) => {
                  const mine = m.senderEmail === userObject?.email || m.senderEmail === myUsername;
                  // Broadcast fan-out rows render as their own announcement
                  // card, not a left/right chat bubble — same treatment
                  // regardless of sender, matching the mobile app's own
                  // "📢 BROADCAST" tag.
                  const isBroadcast = m.kind === "BROADCAST";
                  return (
                    <div
                      key={m.publicId}
                      className="col"
                      style={{
                        alignSelf: isBroadcast ? "flex-start" : mine ? "flex-end" : "flex-start",
                        maxWidth: isBroadcast ? "85%" : "70%",
                      }}
                    >
                      {isBroadcast ? (
                        <div className="broadcast-msg">
                          <span className="broadcast-badge" aria-hidden="false">
                            <span aria-hidden="true">📢</span> Broadcast
                          </span>
                          {m.mediaUrls?.map((url) => (
                            <img
                              key={url}
                              src={url}
                              alt=""
                              style={{ maxWidth: "100%", borderRadius: 10, marginTop: 8, display: "block" }}
                            />
                          ))}
                          {m.content && (
                            <div className="t14" style={{ marginTop: 8 }}>
                              {m.content}
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          {m.mediaUrls?.map((url) => (
                            <img
                              key={url}
                              src={url}
                              alt=""
                              style={{ maxWidth: 240, borderRadius: 12, marginBottom: m.content ? 6 : 0 }}
                            />
                          ))}
                          {m.content && (
                            <div
                              className="chatmsg"
                              style={{
                                padding: "11px 15px",
                                borderRadius: mine ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                                background: mine ? "var(--blue)" : "var(--glass, var(--fill))",
                                color: mine ? "#04122a" : undefined,
                                fontWeight: mine ? 600 : 400,
                              }}
                            >
                              {m.content}
                            </div>
                          )}
                        </>
                      )}
                      <span className="muted t11" style={{ marginTop: 3, alignSelf: isBroadcast ? "flex-start" : mine ? "flex-end" : "flex-start" }}>
                        {formatMsgTime(m.createdDate)}
                      </span>
                    </div>
                  );
                })}
              </div>
              {pendingFile && (
                <div className="row gap8" style={{ padding: "0 18px 10px" }}>
                  <span className="muted t12">{pendingFile.name}</span>
                  <button className="muted" onClick={() => setPendingFile(null)} aria-label="Remove attachment">
                    <Icon n="x" s={13} />
                  </button>
                </div>
              )}
              <div className="row gap10" style={{ padding: "14px 18px", borderTop: "1px solid var(--line)" }}>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*,video/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) setPendingFile(f);
                  }}
                />
                <button className="muted" onClick={() => fileRef.current?.click()} aria-label="Attach photo or video">
                  <Icon n="camera" s={20} />
                </button>
                <input
                  className="input"
                  placeholder="Message…"
                  aria-label="Message"
                  value={txt}
                  onChange={(e) => setTxt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") send();
                  }}
                />
                <button className="btn btn-blue btn-sm" disabled={!canSend} onClick={send}>
                  <Icon n="send" s={15} />
                  {busy ? "Sending…" : "Send"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
