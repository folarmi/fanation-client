// src/routes/live.tsx
//
// Real-ified from the fully-mocked directory (static CREATORS list, fake
// per-card viewer counts, category chips derived from mock tags). Now reads
// the real liveCreators map from WebSocketContext (populated by
// /user/queue/live-notify + the live/hosts poll), the same source
// LiveStreamPage.tsx's "who else is live" sidebar already uses.
//
// Each entry only carries {creatorId, sessionId, streamStartTime} — no
// display name, avatar, category or viewer count — so cards are labeled by
// creatorId (an email, per the identity convention documented in
// studio/live.tsx and LiveStreamPage.tsx) instead of inventing data that
// isn't there. Category chips and per-card thumbnails are dropped
// accordingly; wire them back in once a real profile-by-creatorId lookup
// exists.

import { useNavigate } from "react-router-dom";
import { Avatar, Icon } from "@/lib/ui";
import { useWebSocket } from "@/context/WebSocketContext";

export default function LivePage() {
  const navigate = useNavigate();
  const { liveCreators } = useWebSocket();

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
        {list.map((c) => (
          <div
            key={c.creatorId}
            className="col gap10"
            style={{ cursor: "pointer", minWidth: 0 }}
            onClick={() => navigate(`/live/${encodeURIComponent(c.creatorId)}`)}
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
              <Avatar name={c.creatorId} size={56} ring="var(--coral)" />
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
                  {c.creatorId}
                </div>
                <div className="muted2 t12">Live now</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
