// src/routes/studio/analytics.tsx
//
// Real-ified against GET profile/analytics (email/role/usid as query
// params, same as profile/preferences/all and /my — see
// useFetchProfileAnalytics's own comment). The old version's four stat
// cards, growth line and "Top content" list were every one of them a
// hardcoded fake number.
//
// Confirmed shape, from a live response:
//   { period, totalSubscribers, newSubscribersInPeriod, totalFollowers,
//     newFollowersInPeriod, totalProfileViews, profileViewsInPeriod,
//     churnRate, lostSubscribersInPeriod }
// No watch time, no engagement rate, no subscriber-growth series, no
// top-content list — none of that exists on this endpoint, so the old
// chart and "Top content" card are dropped rather than kept pointed at
// nothing. What's here now is exactly what the endpoint actually returns:
// subscribers/followers/profile views, each with their change over
// `period`, plus churn. `period` isn't a query param this pass takes — the
// one real response seen so far came back "MONTH" on its own with no
// period sent, so that reads as the server's default rather than
// something this page needs to request.

import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useFetchProfileAnalytics } from "@/hooks/apiHooks";
import { StatCard } from "@/lib/ui";

interface AnalyticsPayload {
  period?: string;
  totalSubscribers?: number;
  newSubscribersInPeriod?: number;
  totalFollowers?: number;
  newFollowersInPeriod?: number;
  totalProfileViews?: number;
  profileViewsInPeriod?: number;
  churnRate?: number;
  lostSubscribersInPeriod?: number;
}

function periodLabel(period?: string) {
  switch (period) {
    case "WEEK":
      return "this week";
    case "MONTH":
      return "this month";
    case "YEAR":
      return "this year";
    default:
      return "this period";
  }
}

function num(n: number | undefined) {
  return n == null ? "—" : n.toLocaleString();
}

function signed(n: number | undefined) {
  if (n == null) return undefined;
  return n > 0 ? `+${n.toLocaleString()}` : n.toLocaleString();
}

export default function AnalyticsPage() {
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data, isLoading } = useFetchProfileAnalytics(userObject);
  const a: AnalyticsPayload = (data as { data?: AnalyticsPayload } | undefined)?.data ?? {};
  const when = periodLabel(a.period);

  return (
    <div className="content">
      <h1 className="display t32" style={{ marginBottom: 18 }}>Analytics</h1>

      {isLoading && <div className="muted t13" style={{ marginBottom: 16 }}>Loading…</div>}

      <div className="grid g4 gap16">
        <StatCard
          label="Subscribers"
          value={num(a.totalSubscribers)}
          sub={a.newSubscribersInPeriod != null ? `${signed(a.newSubscribersInPeriod)} ${when}` : undefined}
          icon="users"
          color="var(--blue-ink)"
        />
        <StatCard
          label="Followers"
          value={num(a.totalFollowers)}
          sub={a.newFollowersInPeriod != null ? `${signed(a.newFollowersInPeriod)} ${when}` : undefined}
          icon="heart"
          color="var(--mint-ink)"
        />
        <StatCard
          label="Profile views"
          value={num(a.totalProfileViews)}
          sub={a.profileViewsInPeriod != null ? `${num(a.profileViewsInPeriod)} ${when}` : undefined}
          icon="eye"
          color="var(--coral-ink)"
        />
        <StatCard
          label="Churn"
          value={a.churnRate != null ? `${a.churnRate}%` : "—"}
          sub={a.lostSubscribersInPeriod != null ? `${num(a.lostSubscribersInPeriod)} lost ${when}` : undefined}
          icon="chart"
          color="var(--amber-ink)"
        />
      </div>
    </div>
  );
}
