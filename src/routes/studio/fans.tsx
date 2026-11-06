// src/routes/studio/fans.tsx
//
// Real-ified from the fully-mocked FAN_SEED version. Found directly in
// profile-service's swagger docs (not documented in any feed doc):
//   GET subscriptions/creator/{usid}/subscribers?page=0&size=20
// Each row is SubscriptionResponse-shaped — {publicId, endDate, creator,
// subscriber, fee} — confirmed from a real payload against this exact
// endpoint. That same payload also showed some subscribers' profileImageUrl
// coming back as the literal string "null" rather than an actual null —
// Avatar now normalizes that (see lib/ui/index.tsx), not just this page.
//
// What this does NOT have a real field for, dropped rather than faked:
//   - Tier (VIP/Premium/Basic) — not on SubscriptionResponse; tier only
//     exists on the creator's own pricing bundles, never stamped onto a
//     subscription record.
//   - Lifetime spend — no such field; only the current `fee`.
//   - "New this week" — no created/start date on this record.
//   - Per-fan "Send free trial" — subscriptions/freetrial creates a
//     shareable LINK (name/limitSize/endDate/duration), not a grant aimed
//     at one subscriber; that's studio/promos.tsx's feature, not this
//     page's.
//   - "Add to Top spenders" as a manual tag — no backing endpoint. "Top
//     spenders" is now a real sort (by `fee` descending) instead.
// Block/unblock were ALREADY real (S.block/S.unblock in app-store.ts call
// POST/DELETE profile/block/{username}) even while the rest of this page
// was mock — unchanged here, just now operating on real fan rows.

import { useMemo, useState } from "react";
import { useAppStore } from "@/lib/core";
import { Avatar, Icon, Menu, StatCard } from "@/lib/ui";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useInfiniteGetData } from "@/hooks/api/use-api";
import type { CreatorUser } from "@/utils/types";
import { InfiniteLoader } from "@/components/infinite-loader";

interface SubscriptionResponse {
  publicId: string;
  endDate: string;
  creator: CreatorUser;
  subscriber: CreatorUser;
  fee: number;
}

const EXPIRING_WITHIN_DAYS = 7;

type Status = "Active" | "Expiring" | "Expired";

function statusOf(endDate: string): Status {
  const end = new Date(endDate).getTime();
  const now = Date.now();
  if (end <= now) return "Expired";
  const daysLeft = (end - now) / (1000 * 60 * 60 * 24);
  return daysLeft <= EXPIRING_WITHIN_DAYS ? "Expiring" : "Active";
}

const SEGS = ["All", "Active", "Top spenders", "Expiring", "Expired", "Blocked"];

function toCsv(rows: { fan: SubscriptionResponse; status: Status }[]): string {
  const header = "Name,Username,Fee,Status,EndDate\n";
  const body = rows
    .map(({ fan, status }) =>
      [
        fan.subscriber?.fullName ?? "",
        fan.subscriber?.username ?? "",
        fan.fee ?? "",
        status,
        fan.endDate ?? "",
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    )
    .join("\n");
  return header + body;
}

export default function FansPage() {
  const S = useAppStore();
  const [seg, setSeg] = useState("All");
  const { userObject } = useAppSelector((state: RootState) => state.auth);

  const {
    data: subscribersData,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteGetData({
    url: `subscriptions/creator/${userObject?.usid}/subscribers`,
    queryKey: ["GetCreatorSubscribers", userObject?.usid ?? ""],
    enabled: !!userObject?.usid,
    pageSize: 20,
  });

  const allFans: SubscriptionResponse[] = useMemo(
    () =>
      (
        subscribersData?.pages?.flatMap(
          (page: any) => page?.data?.content ?? [],
        ) ?? []
      ).filter((f: SubscriptionResponse) => !!f?.subscriber?.username),
    [subscribersData],
  );

  // The Page wrapper's totalElements is stable across every page of the
  // same query, so the first loaded page already carries the true total —
  // no need to have fetched every page to show an accurate count.
  const totalSubscribers: number =
    (subscribersData?.pages?.[0] as any)?.data?.totalElements ??
    allFans.length;

  const isBlocked = (username: string) => !!S.blocked[username];

  const rows = useMemo(() => {
    const withStatus = allFans.map((fan) => ({
      fan,
      status: statusOf(fan.endDate),
    }));
    let filtered = withStatus.filter(({ fan }) => {
      const blocked = isBlocked(fan.subscriber.username);
      if (seg === "Blocked") return blocked;
      return !blocked; // hide blocked fans from every other segment
    });
    if (seg === "Active" || seg === "Top spenders")
      filtered = filtered.filter(({ status }) => status !== "Expired");
    if (seg === "Expiring")
      filtered = filtered.filter(({ status }) => status === "Expiring");
    if (seg === "Expired")
      filtered = filtered.filter(({ status }) => status === "Expired");
    if (seg === "Top spenders")
      filtered = [...filtered].sort((a, b) => (b.fan.fee ?? 0) - (a.fan.fee ?? 0));
    return filtered;
  }, [allFans, seg, S.blocked]);

  const blockedCount = allFans.filter((f) =>
    isBlocked(f.subscriber.username),
  ).length;
  const expiringCount = allFans.filter(
    (f) => !isBlocked(f.subscriber.username) && statusOf(f.endDate) === "Expiring",
  ).length;

  const stStyle = (st: Status) =>
    st === "Active"
      ? { color: "var(--mint-ink)", borderColor: "rgba(93,221,144,.3)" }
      : st === "Expired"
        ? { color: "var(--coral-ink)", borderColor: "rgba(243,106,70,.3)" }
        : { color: "var(--amber-ink)", borderColor: "rgba(252,164,75,.3)" };

  const exportCsv = () => {
    const csv = toCsv(rows);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fans_${seg.toLowerCase().replace(/ /g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    // Only the rows paginated in so far — same coverage limit every other
    // infinite-scroll list in this app has (useSubscriptionStatus.ts's own
    // note on its 20-row cap applies here too).
    S.toast(
      rows.length < allFans.length || hasNextPage
        ? `Exported ${rows.length} loaded fans — scroll to load more before exporting for the full list`
        : `Exported ${rows.length} fans — fans_${seg.toLowerCase().replace(/ /g, "_")}.csv`,
      "ok",
    );
  };

  return (
    <div className="content">
      <div className="row between wrap" style={{ marginBottom: 18, gap: 12 }}>
        <div className="col gap4">
          <h1 className="display t32">Fans</h1>
          <span className="muted">{totalSubscribers} subscribers</span>
        </div>
        <button className="btn btn-ghost" onClick={exportCsv}>
          <Icon n="chart" s={15} />
          Export
        </button>
      </div>
      <div className="grid g4 gap16" style={{ marginBottom: 18 }}>
        <StatCard
          label="Subscribers"
          value={String(totalSubscribers)}
          icon="users"
          color="var(--blue-ink)"
        />
        <StatCard
          label="Expiring soon"
          value={String(expiringCount)}
          icon="bell"
          color="var(--coral-ink)"
        />
      </div>
      <div className="row gap8 wrap" style={{ marginBottom: 16 }}>
        {SEGS.map((t) => (
          <span
            key={t}
            className={"tag" + (seg === t ? " on" : "")}
            style={{ cursor: "pointer", position: "relative" }}
            onClick={() => setSeg(t)}
          >
            {t}
            {t === "Blocked" && blockedCount > 0 && (
              <span
                style={{
                  marginLeft: 5,
                  background: "var(--coral-ink)",
                  color: "#fff",
                  borderRadius: 99,
                  fontSize: 10,
                  padding: "1px 5px",
                  fontWeight: 700,
                }}
              >
                {blockedCount}
              </span>
            )}
          </span>
        ))}
      </div>
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div
          className="row up muted"
          style={{ padding: "12px 18px", borderBottom: "1px solid var(--line)" }}
        >
          <div style={{ flex: 2 }}>Fan</div>
          <div className="fan-col-fee" style={{ flex: 1 }}>Fee</div>
          <div className="fan-col-status" style={{ flex: 1 }}>Status</div>
          <div style={{ flex: 1, textAlign: "right" }}>Action</div>
        </div>
        {isLoading && (
          <div className="col center gap6" style={{ padding: 36 }}>
            <span className="muted t13">Loading…</span>
          </div>
        )}
        {!isLoading && rows.length === 0 && (
          <div className="col center gap6" style={{ padding: 36 }}>
            <div className="b7">
              {seg === "Blocked" ? "No blocked fans" : `No fans in "${seg}"`}
            </div>
            <div className="muted t13">
              {seg === "Blocked"
                ? "Fans you block will appear here."
                : "Try another segment."}
            </div>
          </div>
        )}
        {rows.map(({ fan, status }, i) => {
          const blocked = isBlocked(fan.subscriber.username);
          return (
            <div
              key={fan.publicId}
              className="row"
              style={{
                padding: "13px 18px",
                borderBottom: i < rows.length - 1 ? "1px solid var(--line)" : "none",
                opacity: blocked ? 0.6 : 1,
              }}
            >
              <div style={{ flex: 2 }} className="row gap12">
                <Avatar
                  name={fan.subscriber?.fullName}
                  src={fan.subscriber?.profileImageUrl}
                  size={36}
                  initialsOnly
                />
                <div className="col">
                  <div className="row gap6" style={{ alignItems: "center" }}>
                    <span className="b6 t14 uname">
                      {fan.subscriber?.fullName}
                    </span>
                    {blocked && (
                      <span
                        className="tag t11"
                        style={{
                          color: "var(--coral-ink)",
                          borderColor: "rgba(243,106,70,.3)",
                          padding: "1px 6px",
                        }}
                      >
                        Blocked
                      </span>
                    )}
                  </div>
                  <span className="muted t12">@{fan.subscriber?.username}</span>
                </div>
              </div>
              <div className="fan-col-fee b6 t14 mint" style={{ flex: 1 }}>
                {fan.fee != null ? `$${fan.fee}` : "—"}
              </div>
              <div className="fan-col-status" style={{ flex: 1 }}>
                <span className="tag" style={stStyle(status)}>
                  {status}
                </span>
              </div>
              <div
                style={{ flex: 1, display: "flex", justifyContent: "flex-end", gap: 8 }}
              >
                {!blocked && (
                  // openChatPopup's key is a conversation's real publicId,
                  // OR — when there's no conversation with this fan yet —
                  // the pending:<email> sentinel chat-popups.tsx knows how
                  // to resolve (see app-store.ts's chatPopups comment).
                  // CreatorUser does carry a real email (subscriber.email),
                  // confirmed in the same real payload this page's header
                  // comment already cites — a prior pass here wrongly
                  // assumed it didn't, going off a truncated type read.
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => S.openChatPopup(`pending:${fan.subscriber.email}`)}
                  >
                    <Icon n="msg" s={14} />
                  </button>
                )}
                <Menu
                  items={
                    blocked
                      ? [
                          {
                            ic: "shield",
                            t: "Unblock fan",
                            fn: () => S.unblock(fan.subscriber.username),
                          },
                        ]
                      : [
                          {
                            ic: "shield",
                            t: "Block fan",
                            danger: true,
                            fn: () => S.block(fan.subscriber.username),
                          },
                        ]
                  }
                />
              </div>
            </div>
          );
        })}
      </div>
      <InfiniteLoader
        onLoadMore={fetchNextPage}
        hasMore={hasNextPage}
        isLoading={isFetchingNextPage}
      />
    </div>
  );
}
