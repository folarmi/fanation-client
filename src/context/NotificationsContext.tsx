// src/context/NotificationsContext.tsx
//
// Ported from the old project's NotificationsContext. Real functionality
// kept: fetching the user's notifications, listening for live Firebase push
// messages, and refetching when one arrives. Changed to fit this project —
// see prior history for the @/lib/hook -> @/services/hook etc. renames.
//
// Real-ified again for the NEW notification shape (confirmed from a real
// payload, replacing the old email-style {subject,to,from,message} one that
// had no id):
//   { id, type, category, icon, actorUsername, actorName, actorAvatarUrl,
//     body, entityType, entityId, amount, currency, read, createdAt }
// This one HAS an id and a `read` flag, which the old shape never did — see
// the markAsRead note below for what that does and doesn't unlock yet.
//
// NEEDS CONFIRMATION before trusting this fully:
//   1. No mark-as-read ENDPOINT has been confirmed — only the new `read`
//      field on each item. markAsRead below is local/optimistic only (same
//      pattern this app already uses for mute/block before a real backend
//      existed): it updates this session's view immediately, but a refetch
//      will revert it to whatever the server still has, since nothing is
//      actually persisted. Wire a real PATCH/PUT call in here the moment
//      one exists — this is the one place to change it.
//   2. The list endpoint URL itself (`notifications?email=...`) is
//      unconfirmed to have changed alongside the response shape — kept
//      as-is since nothing said otherwise. Page envelope handled
//      defensively (flat array per page, or a {content:[...]} wrapper)
//      since which one this new system uses isn't confirmed either.
//   3. `onMessageListener` — imported from "@/services/firebase" below. The
//      old project had this in "@/oauth/firebaseConfig". If this project's
//      firebase.ts doesn't export it yet, it needs adding there (same shape:
//      returns a Promise that resolves once per incoming message).

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useInfiniteGetData } from "@/hooks/api/use-api";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useAppStore } from "@/lib/core";
import { onMessageListener } from "@/services/firebase";

/** Real shape, confirmed from an actual payload. Only "MONETIZATION" and
 *  "NEW_SUBSCRIBER" are confirmed values for category/type — both are kept
 *  as open string types rather than narrow unions since more almost
 *  certainly exist. */
export interface NotificationItem {
  id: number;
  type: string;
  category: string;
  icon: string;
  actorUsername: string | null;
  actorName: string | null;
  actorAvatarUrl: string | null;
  body: string;
  entityType: string | null;
  entityId: string | null;
  amount: number | null;
  currency: string | null;
  read: boolean;
  createdAt: string;
}

interface FCMPayload {
  title?: string;
  body?: string;
  icon?: string;
  image?: string;
}

interface NotificationsContextType {
  notifications: NotificationItem[];
  isLoading: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  refetchNotifications: () => void;
  /** Local/optimistic only — see the file header's note #1. */
  markAsRead: (id: number) => void;
}

const NotificationsContext = createContext<
  NotificationsContextType | undefined
>(undefined);

export const NotificationsProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const { userObject } = useAppSelector((s: RootState) => s.auth);
  const toast = useAppStore((s) => s.toast);

  const {
    data,
    isLoading,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteGetData({
    url: `notifications?email=${userObject?.email}&sort=createdAt,desc`,
    queryKey: ["GetNotificationsByEmail", userObject?.email],
    pageSize: 20,
    enabled: !!userObject?.email,
  });

  const notifications: NotificationItem[] = useMemo(
    () =>
      data?.pages?.flatMap(
        (page: any) => (Array.isArray(page) ? page : (page?.content ?? [])) ?? [],
      ) ?? [],
    [data],
  );

  // Local/optimistic read-tracking — see file header note #1. Ids marked
  // here render as read immediately; a refetch (e.g. a new push arriving)
  // drops anything the server doesn't also say is read, since there's
  // nothing real persisted yet.
  const [locallyRead, setLocallyRead] = useState<Set<number>>(new Set());
  const markAsRead = useCallback((id: number) => {
    setLocallyRead((prev) => new Set(prev).add(id));
  }, []);

  const notificationsWithLocalRead = useMemo(
    () =>
      notifications.map((n) =>
        locallyRead.has(n.id) && !n.read ? { ...n, read: true } : n,
      ),
    [notifications, locallyRead],
  );

  const handleIncomingMessage = useCallback(
    (payload: { notification?: FCMPayload; data?: FCMPayload }) => {
      const notification = payload.notification || payload.data;
      if (!notification) return;

      toast(notification.body || "You have a new notification", "ok");

      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        new Notification(notification.title || "New notification", {
          body: notification.body,
          icon: notification.icon || notification.image || "/logo.png",
        });
      }

      refetch();
    },
    [toast, refetch],
  );

  // Recursive listener, carried over as-is from the old project: each call
  // to onMessageListener() resolves once, so the next one is queued
  // immediately after, and again after an error (with a short backoff).
  useEffect(() => {
    let isListening = true;

    const setupListener = () => {
      if (!isListening) return;
      onMessageListener()
        .then((payload: any) => {
          handleIncomingMessage(payload);
          setupListener();
        })
        .catch((err: unknown) => {
          console.error("Error receiving FCM notification:", err);
          if (isListening) setTimeout(setupListener, 1000);
        });
    };

    setupListener();
    return () => {
      isListening = false;
    };
  }, [handleIncomingMessage]);

  useEffect(() => {
    if (
      typeof Notification !== "undefined" &&
      Notification.permission === "default"
    ) {
      Notification.requestPermission();
    }
  }, []);

  return (
    <NotificationsContext.Provider
      value={{
        notifications: notificationsWithLocalRead,
        isLoading,
        hasNextPage: !!hasNextPage,
        isFetchingNextPage,
        fetchNextPage,
        refetchNotifications: refetch,
        markAsRead,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error(
      "useNotifications must be used within NotificationsProvider",
    );
  }
  return context;
};
