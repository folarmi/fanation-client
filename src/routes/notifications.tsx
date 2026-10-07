// import { NOTIF_SEED, useAppStore } from "@/lib/core";
// import { Avatar, Icon, Menu } from "@/lib/ui";

// export default function NotificationsPage() {
//   const S = useAppStore();
//   return (
//     <div className="content" style={{ maxWidth: 680 }}>
//       <div className="row between" style={{ marginBottom: 18 }}>
//         <h2 className="display t32">Notifications</h2>
//         <button className="btn btn-ghost btn-sm" disabled={S.notifsRead} onClick={S.markNotifsRead}>
//           {S.notifsRead ? "All read ✓" : "Mark all as read"}
//         </button>
//       </div>
//       <div className="card" style={{ padding: 0, overflow: "hidden" }}>
//         {NOTIF_SEED.map((n, i) => {
//           const unread = !S.notifsRead && i < 4;
//           return (
//             <div key={i}>
//               <div className="row gap8" style={{ padding: "15px 18px", background: unread ? "rgba(37,153,246,.05)" : "" }}>
//                 {/* A social row leads with the person, with the reason as a
//                     badge on their shoulder — the face is what makes the list
//                     scannable. A platform notice has no person, so it keeps the
//                     plain icon disc and reads as visibly different. */}
//                 {n.actor ? (
//                   <div style={{ position: "relative", flexShrink: 0 }}>
//                     <Avatar name={n.actor} size={42} />
//                     <span className="feature-ic"
//                       style={{ position: "absolute", right: -2, bottom: -2, width: 20, height: 20, borderRadius: "50%", background: n.color, border: "2px solid var(--bg)" }}>
//                       <span style={{ color: "var(--bg)", display: "flex" }}><Icon n={n.icon} s={11} solid /></span>
//                     </span>
//                   </div>
//                 ) : (
//                   <div className="feature-ic" style={{ width: 42, height: 42, background: "var(--fill)", flexShrink: 0 }}>
//                     <span style={{ color: n.color }}><Icon n={n.icon} s={18} solid /></span>
//                   </div>
//                 )}
//                 <div className="grow">
//                   <div className="t14 b6">{n.text}</div>
//                   <div className="muted t12">{n.time}</div>
//                 </div>
//                 {unread && <span className="dot" style={{ background: "var(--blue)" }} />}
//                 <Menu items={[
//                   { ic: "check", t: "Mark as read", fn: () => S.toast("Marked as read") },
//                   { ic: "bell", t: "Turn off this type", fn: () => S.toast("You'll get fewer notifications like this") },
//                 ]} />
//               </div>
//               {i < NOTIF_SEED.length - 1 && <hr className="divider" />}
//             </div>
//           );
//         })}
//       </div>
//     </div>
//   );
// }

import { Avatar, Icon } from "@/lib/ui";
import {
  useNotifications,
  type NotificationItem,
} from "@/context/NotificationsContext";
import { InfiniteLoader } from "@/components/infinite-loader";

/** A single notification row. No read/unread state and no "Mark as read"
 *  menu — the real payload has no id to call a per-item endpoint with (see
 *  NotificationsContext.tsx), and the old project's own page never had
 *  working read-tracking either. `from` is frequently null (e.g. system
 *  notices like "creator made a new post" have no actor), so the avatar
 *  falls back to the subject. */
function NotificationRow({
  n,
  isLast,
}: {
  n: NotificationItem;
  isLast: boolean;
}) {
  const label = n.from || n.subject || "Notification";

  return (
    <div>
      <div className="row gap8" style={{ padding: "15px 18px" }}>
        <div style={{ position: "relative", flexShrink: 0 }}>
          <Avatar name={label} size={42} />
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
              <Icon n="bell" s={11} solid />
            </span>
          </span>
        </div>
        <div className="grow">
          <div className="t14 b6">{label}</div>
          <div className="muted t12">{n.message}</div>
        </div>
      </div>
      {!isLast && <hr className="divider" />}
    </div>
  );
}

/** Notifications — the real list, nothing else on this page. Matches the
 *  old project's page one-for-one: header, list (or empty state), loading
 *  state. No tabs, no inline settings, no mark-as-read (no id to mark with).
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
  } = useNotifications();

  return (
    <div className="content" style={{ maxWidth: 680 }}>
      <div className="row between" style={{ marginBottom: 18 }}>
        <h2 className="display t32">Notifications</h2>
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
              // No id in the payload — createdAt is what the old project's
              // own page used as a key for the same reason.
              <NotificationRow
                key={n?.createdAt + i}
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
