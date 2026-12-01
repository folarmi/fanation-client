import { useNavigate } from "react-router-dom";
import { Avatar, Icon } from "@/lib/ui";
import {
  useNotifications,
  type NotificationItem,
} from "@/context/NotificationsContext";
import { InfiniteLoader } from "@/components/infinite-loader";
import { postPath } from "@/components/post-card";
import { formatTimeAgo } from "@/utils/helper";

// entityType -> where tapping a notification should go. Backend confirmed
// entityId is the referenced thing's id and entityType says what kind
// ("content", "payment", "subscription" were the given examples) — matched
// lowercase since that's how the backend wrote them, not the uppercase
// "SUBSCRIPTION" this used to check for (which the real payload would never
// match, silently making every notification unclickable). Anything else
// still just marks read without navigating rather than guessing a route for
// an entityType that hasn't actually been confirmed.
function entityHref(n: NotificationItem): string | null {
  const type = n.entityType?.toLowerCase();
  switch (type) {
    case "subscription":
      return "/subscriptions";
    case "content":
      return n.entityId ? postPath(n.entityId) : null;
    case "payment":
      return "/wallet";
    // New PROFILE_VIEWED type ("@user viewed your profile") — entityId is
    // the viewer's username, so tapping it opens their profile.
    case "profile":
      return n.entityId ? `/creator/${n.entityId}` : null;
    default:
      return null;
  }
}

function NotificationRow({
  n,
  isLast,
}: {
  n: NotificationItem;
  isLast: boolean;
}) {
  const navigate = useNavigate();
  const { markAsRead } = useNotifications();
  const label = n.actorName || n.actorUsername;
  const href = entityHref(n);

  const open = () => {
    if (!n.read) markAsRead(n.id);
    if (href) navigate(href);
  };

  return (
    <div>
      <div
        className="row gap8"
        style={{
          padding: "15px 18px",
          cursor: href ? "pointer" : "default",
          background: n.read ? "" : "rgba(37,153,246,.05)",
        }}
        onClick={open}
      >
        {label ? (
          <div style={{ position: "relative", flexShrink: 0 }}>
            <Avatar name={label} src={n.actorAvatarUrl ?? undefined} size={42} initialsOnly />
            <span
              className="feature-ic"
              style={{
                position: "absolute",
                right: -2,
                bottom: -2,
                width: 20,
                height: 20,
                borderRadius: "50%",
                background: "var(--blue-ink)",
                border: "2px solid var(--bg)",
              }}
            >
              <span style={{ color: "var(--bg)", display: "flex" }}>
                <Icon n={n.icon || "bell"} s={11} solid />
              </span>
            </span>
          </div>
        ) : (
          <div
            className="feature-ic"
            style={{ width: 42, height: 42, background: "var(--fill)", flexShrink: 0 }}
          >
            <Icon n={n.icon || "bell"} s={18} solid />
          </div>
        )}
        <div className="grow">
          <div className="t14 b6">{n.body}</div>
          <div className="muted t12">{formatTimeAgo(n.createdAt)}</div>
        </div>
        {n.amount != null && (
          <span className="amber b7 t13" style={{ flexShrink: 0 }}>
            {n.currency ?? ""}
            {n.amount}
          </span>
        )}
        {!n.read && (
          <span
            className="dot"
            style={{ background: "var(--blue)", flexShrink: 0 }}
          />
        )}
      </div>
      {!isLast && <hr className="divider" />}
    </div>
  );
}

/** Notifications — the real list. Real-ified again for the new, richer
 *  notification shape (id + read flag, where the old one had neither — see
 *  NotificationsContext.tsx's file header for what that does and doesn't
 *  unlock, specifically around mark-as-read not having a confirmed
 *  endpoint yet).
 *
 * Needs NotificationsProvider mounted once near the app root — see
 * NotificationsContext.tsx. */
export default function NotificationsPage() {
  const {
    notifications,
    isLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    markAllAsRead,
    isMarkingAllAsRead,
  } = useNotifications();

  const allRead = notifications.length > 0 && notifications.every((n) => n.read);

  return (
    <div className="content" style={{ maxWidth: 680 }}>
      <div className="row between" style={{ marginBottom: 18 }}>
        <h2 className="display t32">Notifications</h2>
        {notifications.length > 0 && (
          <button
            className="btn btn-ghost btn-sm"
            disabled={allRead || isMarkingAllAsRead}
            onClick={markAllAsRead}
          >
            {isMarkingAllAsRead
              ? "Marking…"
              : allRead
                ? "All read ✓"
                : "Mark all as read"}
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="muted t13" style={{ padding: "20px 18px" }}>
          Loading…
        </div>
      ) : notifications?.length === 0 ? (
        <div
          className="muted t14"
          style={{ padding: "48px 0", textAlign: "center" }}
        >
          No notifications yet
        </div>
      ) : (
        <>
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            {notifications?.map((n, i) => (
              <NotificationRow
                key={n.id}
                n={n}
                isLast={i === notifications.length - 1}
              />
            ))}
          </div>
          <InfiniteLoader
            onLoadMore={fetchNextPage}
            hasMore={hasNextPage}
            isLoading={isFetchingNextPage}
          />
        </>
      )}
    </div>
  );
}
