// src/hooks/useMessaging.ts
//
// Real DMs/broadcast, against MESSAGING_FRONTEND.md (the backend's own
// integration guide — hybrid REST + STOMP, same shape as live-streaming's
// mobile reference doc earlier). Replaces the fully-mocked S.dms/S.dmUnlocked/
// S.studioChats in app-store.ts, which never called an API at all.
//
// Known gap, not fixable from here: ConversationDto only carries
// { publicId, creatorEmail, memberEmail, otherEmail, lastMessageAt,
// creatorLastReadAt, memberLastReadAt, unreadCount, lastMessage } — no
// username, displayName, or avatar. There's no profile-by-email lookup
// anywhere in this app's confirmed API surface, so a conversation's "other
// person" renders as their email (initials avatar), not a resolved profile
// card. That also means Tip/Block/chat-info — all of which need a username,
// not an email — aren't wireable from the message thread; dropped rather
// than faked. Revisit if/when a profile-by-email endpoint exists.
//
// Doesn't use useInfiniteGetData — that helper assumes a Spring Page
// (page/size params, {content, totalPages, last} response). History here is
// cursor-paginated (?cursor=&limit=, response {messages, nextCursor,
// hasMore}), a different enough shape to warrant its own useInfiniteQuery.

import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/services/axios";
import { useCustomMutation, useGetData } from "@/hooks/api/use-api";
import { useFileUpload } from "@/hooks/api/use-file-upoad";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";

export interface MessageDto {
  publicId: string;
  conversationPublicId: string;
  senderEmail: string;
  kind: "DIRECT" | "BROADCAST";
  content: string | null;
  mediaUrls?: string[];
  broadcastId?: string;
  clientMsgId?: string;
  createdDate: string | null;
}

export interface ConversationDto {
  publicId: string;
  creatorEmail: string;
  memberEmail: string;
  otherEmail: string;
  lastMessageAt?: string;
  creatorLastReadAt?: string;
  memberLastReadAt?: string;
  unreadCount: number;
  lastMessage: MessageDto | null;
}

interface MessageHistory {
  messages: MessageDto[];
  nextCursor: string | number | null;
  hasMore: boolean;
}

export const newClientMsgId = () => crypto.randomUUID();

/** GET /conversations — the signed-in user's conversation list (both sides:
 *  a creator's with their subscribers, a fan's with creators they DM). */
export const useConversations = () =>
  useGetData<{ data?: ConversationDto[] }>({
    url: "conversations",
    queryKey: ["Conversations"],
  });

/** GET /conversations/{publicId}/messages?cursor=&limit= — cursor-paginated
 *  history, newest page first but newest MESSAGE last within a page (spec:
 *  "results arrive newest → oldest; reverse for rendering"), so each page is
 *  reversed here before being handed to the caller. */
export const useConversationMessages = (publicId: string | null | undefined) =>
  useInfiniteQuery<MessageHistory, AxiosError>({
    queryKey: ["ConversationMessages", publicId],
    enabled: !!publicId,
    initialPageParam: null as string | number | null,
    queryFn: async ({ pageParam }) => {
      const params = pageParam ? `?cursor=${pageParam}&limit=30` : `?limit=30`;
      const res = await api.get(`conversations/${publicId}/messages${params}`);
      return (res.data?.data ?? { messages: [], nextCursor: null, hasMore: false }) as MessageHistory;
    },
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? lastPage.nextCursor : undefined,
  });

/** POST /conversations/messages — direct send. Caller supplies clientMsgId
 *  (idempotency key — required, unique per sender) and mediaUrls (already
 *  uploaded, ≤4). On success, both the conversation list and that thread's
 *  cached history are updated directly rather than waiting on a refetch —
 *  the REST response already IS the real MessageDto, no need to re-ask. */
export const useSendMessage = () => {
  const queryClient = useQueryClient();
  return useCustomMutation<{ data?: MessageDto }, AxiosError, Record<string, unknown>>({
    endpoint: "conversations/messages",
    method: "post",
    onSuccessCallback: (data) => {
      const message = data?.data;
      if (!message) return;
      prependMessage(queryClient, message);
      queryClient.invalidateQueries({ queryKey: ["Conversations"] });
    },
  });
};

/** POST /conversations/broadcast — creators only. Response is
 *  { delivered, broadcastId, duplicate }, not a MessageDto — nothing to
 *  prepend into a thread cache (broadcast fan-out rows aren't a single
 *  conversation), so this only invalidates the list. */
export const useSendBroadcast = () => {
  const queryClient = useQueryClient();
  return useCustomMutation<
    { data?: { delivered?: number; broadcastId?: string; duplicate?: boolean } },
    AxiosError,
    Record<string, unknown>
  >({
    endpoint: "conversations/broadcast",
    method: "post",
    onSuccessCallback: () => {
      queryClient.invalidateQueries({ queryKey: ["Conversations"] });
    },
  });
};

/** Pushes a just-sent or just-received MessageDto into that conversation's
 *  cached history (if it's currently mounted/cached) and bumps the
 *  conversations list. Shared by useSendMessage's own success path and by
 *  WebSocketContext's STOMP NEW_MESSAGE handler — same update, two sources. */
export function prependMessage(
  queryClient: ReturnType<typeof useQueryClient>,
  message: MessageDto,
) {
  queryClient.setQueryData<{ pages: MessageHistory[]; pageParams: unknown[] } | undefined>(
    ["ConversationMessages", message.conversationPublicId],
    (old) => {
      if (!old) return old;
      const firstPage = old.pages[0];
      if (!firstPage) return old;
      // Dedup by publicId (socket echo of a message this tab already
      // appended from the send response) and by clientMsgId (this tab's
      // own optimistic/just-sent message arriving back over the socket).
      const alreadyHave = firstPage.messages.some(
        (m) =>
          m.publicId === message.publicId ||
          (message.clientMsgId && m.clientMsgId === message.clientMsgId),
      );
      if (alreadyHave) return old;
      const updatedFirstPage: MessageHistory = {
        ...firstPage,
        // This cache holds the RAW API order (newest message first within
        // a page, per the spec) — callers reverse it themselves at render
        // time (see messages.tsx/chat-popups.tsx). A brand new arrival is
        // the newest message of all, so it's unshifted onto the front to
        // match that same raw convention, not appended.
        messages: [message, ...firstPage.messages],
      };
      return { ...old, pages: [updatedFirstPage, ...old.pages.slice(1)] };
    },
  );
}

/** POST /conversations/{publicId}/read. Fired from a mount effect (not a
 *  click), so there's no stale-closure risk from useCustomMutation's
 *  endpoint capture — called as a plain function instead, same pattern
 *  NotificationsContext.tsx uses for its own per-id mark-read calls. */
export async function markConversationRead(publicId: string) {
  try {
    await api.post(`conversations/${publicId}/read`);
  } catch {
    // Best-effort — an unread badge staying on one extra beat isn't worth
    // surfacing an error toast for.
  }
}

/** Uploads chat attachments to Cloudinary via POST files/upload (singular —
 *  per the spec, one file per call, response carries that file's public
 *  URL) and returns the plain URL array conversations/messages expects in
 *  mediaUrls. Deliberately not useUploadFiles (post-composer's wrapper) —
 *  that one targets files/upload-multiple and returns {mediaType,
 *  mediaLink} objects for the feed's own MediaItem shape; chat just wants
 *  flat URLs off the singular endpoint the spec actually documents.
 *
 *  files/upload requires `usid` as a form field — confirmed from a real
 *  400 ("Required parameter 'usid' is not present") the first version of
 *  this hook hit by only sending `file`. Resolved internally via Redux
 *  rather than threaded through every caller, same identity post-composer
 *  gets by being handed `usid` explicitly — just sourced here instead of
 *  passed in, since every caller already has it one level up anyway.
 *
 *  Response envelope confirmed from a real payload — NOT this app's usual
 *  {data, success, message, statusCode}: it's {body: {resource_type, url},
 *  isSuccess, message, timestamp}, singular `body` (an object, not an
 *  array — unlike files/upload-multiple's `body`, which useUploadFiles.ts
 *  treats as an array of results). Two guesses at this before landing on
 *  r.body.url: first tried data.url-style paths and got nothing (the
 *  message that exposed it: a media-only send landed with mediaUrls: []
 *  and the real backend then rejected it for having neither text nor
 *  media), then added a diagnostic log to pull the real shape rather than
 *  guess a third time. */
export const useChatMediaUpload = () => {
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { mutateAsync, isPending } = useFileUpload({ url: "files/upload" });

  const uploadChatMedia = async (files: File[]): Promise<string[]> => {
    if (files.length === 0) return [];
    const results = await Promise.all(
      files.map((file) =>
        mutateAsync({ file, extraData: { usid: userObject?.usid } }),
      ),
    );
    return results
      .map((r: any) => r?.body?.url)
      .filter((u: unknown): u is string => typeof u === "string");
  };

  return { uploadChatMedia, isUploading: isPending };
};
