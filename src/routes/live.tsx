// src/routes/live.tsx
//
// Real-ified from the fully-mocked directory (static CREATORS list, fake
// per-card viewer counts, category chips derived from mock tags). Now reads
// the real liveCreators map from WebSocketContext (populated by
// /user/queue/live-notify + the live/hosts poll), the same source
// LiveStreamPage.tsx's "who else is live" sidebar already uses.
//
// liveCreators only carries {creatorId, sessionId, streamStartTime} and
// creatorId is an email (see studio/live.tsx's header for why) — but
// /live/:handle (LiveStreamPage.tsx) needs a USERNAME, since it resolves
// the creator via `profile/${handle}`. Hitting that endpoint with an email
// 401s, and the axios interceptor's forced-logout-on-repeated-401 then logs
// the viewer out entirely (see services/axios.tsx) — so navigating with the
// raw creatorId is not just wrong, it's actively destructive.
//
// Resolved the same way useSubscriptionStatus.ts already does: the
// viewer's own `subscriptions` list returns each followed creator's
// CreatorUser, which carries BOTH email and username. Build an email ->
// username map from that and only link a card once its creatorId resolves
// to a real username. A live creator the viewer doesn't follow can't be
// resolved this way (same size=20 cap useSubscriptionStatus.ts notes) — its
// card still renders, just unclickable, rather than guessing a URL that's
// known to break the session.

import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Icon } from "@/lib/ui";
import { useWebSocket } from "@/context/WebSocketContext";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useGetData } from "@/hooks/api/use-api";
import type { CreatorUser } from "@/utils/types";

export default function LivePage() {
  const navigate = useNavigate();
  const { liveCreators } = useWebSocket();
  const { userObject } = useAppSelector((state: RootState) => state.auth);

  const { data: subscriptionsData } = useGetData({
    url: `subscriptions?page=0&size=20&subscriberEmail=${userObject?.email}`,
    queryKey: ["GetSubscriptionsForViewer"],
    enabled: !!userObject?.email,
  });

  const usernameByEmail = useMemo(() => {
    const content =
      (subscriptionsData as { data?: { content?: { creator?: CreatorUser }[] } })
        ?.data?.content ?? [];
    const map = new Map<string, string>();
    for (const sub of content) {
      if (sub?.creator?.email && sub.creator.username) {
        map.set(sub.creator.email.toLowerCase(), sub.creator.username);
      }
    }
    return map;
  }, [subscriptionsData]);

  const list = Array.from(liveCreators.values());

  return (
    <div className="content">
      <h2 className="display t26" style={{ marginBottom: 2 }}>
        Live now
      </h2>
      <div className="muted t13" style={{ marginBottom: 20 }}>
        {list.length} creator{list.length === 1 ? "" : "s"} streaming right
        now
      </div>

      {list.length === 0 && (
        <div
          className="card col center gap10"
          style={{ padding: 52, textAlign: "center" }}
        >
          <div className="feature-ic" style={{ background: "var(--fill)" }}>
            <Icon n="live" c="var(--muted)" />
          </div>
          <div className="b7">No one's live right now</div>
          <div className="muted t13">Check back later.</div>
        </div>
      )}

      <div
        className="grid gap20"
        style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}
      >
        {list.map((c) => {
          const username = usernameByEmail.get(c.creatorId.toLowerCase());
          return (
            <div
              key={c.creatorId}
              className="col gap10"
              style={{
                cursor: username ? "pointer" : "default",
                minWidth: 0,
                opacity: username ? 1 : 0.6,
              }}
              onClick={() => username && navigate(`/live/${username}`)}
            >
              <div
                className="col center"
                style={{
                  height: 160,
                  borderRadius: 12,
                  position: "relative",
                  overflow: "hidden",
                  background: "var(--card2)",
                }}
              >
                <Avatar name={username ?? c.creatorId} size={56} ring="var(--coral)" />
                <div
                  className="badge-live"
                  style={{ position: "absolute", top: 10, left: 10 }}
                >
                  <span className="dot" />
                  LIVE
                </div>
              </div>
              <div className="row gap8" style={{ alignItems: "flex-start" }}>
                <div className="col" style={{ minWidth: 0 }}>
                  <div
                    className="t14 b6"
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {username ? `@${username}` : c.creatorId}
                  </div>
                  <div className="muted2 t12">
                    {username ? "Live now" : "Follow to watch"}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
