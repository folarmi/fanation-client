// src/routes/settings-blocked.tsx
//
// New page — GET profile/block, listing everyone the signed-in user has
// blocked, each with a real Unblock action (S.unblock, already wired to
// DELETE profile/block/{username} in app-store.ts).
//
// The raw list isn't shown with a resolved avatar/name — same call made in
// routes/live.tsx for a comparable gap ("the who's-live sidebar only has
// an id to work with — labeled by it instead of inventing a name"). The
// block-controller's unblock path is literally DELETE
// profile/block/{username}, which is the strongest signal this list is
// username-keyed (same shape WebSocketContext.tsx's existing hydration
// already assumed) — but that's inference, not a confirmed payload, so
// nothing beyond the raw identifier is displayed.

import { useMemo } from "react";
import { useAppStore } from "@/lib/core";
import { Avatar, Icon } from "@/lib/ui";
import { SettingsNav } from "@/components/settings-nav";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useGetData } from "@/hooks/api/use-api";

export default function SettingsBlockedPage() {
  const S = useAppStore();
  const { userObject } = useAppSelector((state: RootState) => state.auth);

  const { data: blockedData, isLoading } = useGetData({
    url: "profile/block",
    queryKey: ["GetBlockedUsers"],
    enabled: !!userObject?.email,
  });

  const handles = useMemo(() => {
    const payload = (blockedData as { data?: unknown } | undefined)?.data;
    const list: unknown[] = Array.isArray(payload)
      ? payload
      : ((payload as { content?: unknown[] } | undefined)?.content ?? []);
    return list
      .map((entry) =>
        typeof entry === "string"
          ? entry
          : (entry as { username?: string } | undefined)?.username,
      )
      .filter((h): h is string => !!h);
  }, [blockedData]);

  return (
    <div className="content" style={{ maxWidth: 980 }}>
      <div className="split" style={{ alignItems: "flex-start" }}>
        <SettingsNav />
        <div className="grow col gap16">
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>
              Blocked accounts
            </div>
            <hr className="divider" />

            {isLoading && (
              <div className="muted t13" style={{ padding: "16px 18px" }}>
                Loading…
              </div>
            )}

            {!isLoading && handles.length === 0 && (
              <div
                className="col center gap8"
                style={{ padding: "40px 18px", textAlign: "center" }}
              >
                <div className="feature-ic" style={{ background: "var(--fill)" }}>
                  <Icon n="shield" c="var(--muted)" />
                </div>
                <div className="b7">No blocked accounts</div>
                <div className="muted t13">
                  Accounts you block from a profile or post will show up
                  here.
                </div>
              </div>
            )}

            {handles.map((handle, i) => (
              <div key={handle}>
                <div
                  className="row between"
                  style={{ padding: "13px 18px", gap: 16 }}
                >
                  <div className="row gap10">
                    <Avatar name={handle} size={36} />
                    <span className="t14 b6">@{handle}</span>
                  </div>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => S.unblock(handle)}
                  >
                    Unblock
                  </button>
                </div>
                {i < handles.length - 1 && <hr className="divider" />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
