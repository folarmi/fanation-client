// src/context/NotificationsContext.tsx
//
// Ported from the old project's NotificationsContext. Real functionality
// kept: fetching the user's notifications, listening for live Firebase push
// messages, and refetching when one arrives. Changed to fit this project:
//
//   - List fetch now goes through useInfiniteGetData (same hook FeedPage
//     uses), not a single GET with a hardcoded page=0&size=100 — so the
//     Notifications page can paginate with InfiniteLoader like every other
//     list in this project.
//   - `markAsRead` is dropped entirely, not just moved. The real response
//     ({ subject, to, from, message, createdAt, attachments, updatedAt })
//     has no id field at all — confirmed from an actual payload — so there's
//     nothing to PATCH `notifications/{id}/read` with. The old project's own
//     page used `key={createdAt}` for exactly this reason; it never had a
//     working mark-as-read either. If the backend adds a stable id later,
//     bring back a `useMarkNotificationRead(id)` hook the same way
//     useDeleteComment(commentId)/usePollVote(publicId, choiceId) take their
//     id — as an argument, called from inside the row that owns it.
//   - "Mark all as read": not implemented, same reason plus no bulk endpoint.
//   - `liveNotification`/`clearLiveNotification` state is dropped — the old
//     page's own JSX never rendered it, so it had no UI. An incoming push
//     now goes straight to this project's existing toast (`S.toast`, via
//     useAppStore) instead of a bespoke unused state field, plus the same
//     OS-level `Notification(...)` popup the old version showed.
//
// NEEDS CONFIRMATION before this compiles:
//   1. `onMessageListener` — imported from "@/services/firebase" below. The
//      old project had this in "@/oauth/firebaseConfig". If this project's
//      firebase.ts doesn't export it yet, it needs adding there (same shape:
//      returns a Promise that resolves once per incoming message).
//   2. Pagination: the endpoint returns a plain array per page, not a
//      Page<T>-style wrapper with totalPages/last — confirmed from a real
//      payload, which is why `notifications` below just flattens
//      `data.pages` directly. If useInfiniteGetData's own hasNextPage logic
//      expects that wrapper to decide whether more pages exist, confirm it
//      still works against a plain array (most likely it just compares
//      returned-length to pageSize, which is fine here).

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

/** Real shape, confirmed from an actual payload — note there is no id. */
export interface NotificationItem {
  subject: string;
  to: string;
  from: string | null;
  message: string;
  createdAt: string;
  attachments: unknown;
  updatedAt: string;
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

  // Each page IS the array of notifications — confirmed from a real
  // payload, no { data: { content: [...] } } wrapper like the contents
  // endpoint has.
  const notifications: NotificationItem[] = useMemo(
    () => data?.pages?.flatMap((page: any) => page ?? []) ?? [],
    [data],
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
        notifications,
        isLoading,
        hasNextPage: !!hasNextPage,
        isFetchingNextPage,
        fetchNextPage,
        refetchNotifications: refetch,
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
