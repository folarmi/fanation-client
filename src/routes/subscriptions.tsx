// src/routes/subscriptions.tsx
//
// Real-ified from the fully-mocked version (CREATORS, S.subs, S.unsub,
// S.openModal("subscribe", c)) — same real `subscriptions` endpoint and
// the same isActivelySubscribed()/publicId shape collections.tsx's
// Subscriptions tab and the dead, commented-out FollowBtn subscribe flow
// in post-card.tsx already confirmed work. Shares the "GetSubscriptionsForViewer"
// query key with those, so subscribing/cancelling from here keeps every
// other place that reads the same list in sync.
//
// Tier names/prices ("Premium"/"Basic"/"VIP" picked by array index, a flat
// $price) were fabricated — no real tier/plan endpoint exists yet
// (studio/tiers.tsx is local-only; see its own file header), so this only
// shows the one real price field confirmed on CreatorUser:
// creatorProfile.monthlyFee. Likewise "Change tier" and "Pause renewal"
// have no backing endpoint — they toast the same "isn't available yet"
// placeholder the rest of the app already uses for unbuilt features
// (settings-account-link.tsx, settings-privacy.tsx) instead of silently
// disappearing or pretending to work.
//
// "Resubscribe" skips the old SubscribeModal (still on the mock multi-month
// plan picker, with no real backend equivalent for anything but a single
// monthly fee) and calls subscriptions/subscribe/{username} directly — the
// same real endpoint the dead FollowBtn code already proved works.

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Avatar, Menu, Verified } from "@/lib/ui";
import { useAppStore } from "@/lib/core";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useCustomMutation, useGetData } from "@/hooks/api/use-api";
import { isActivelySubscribed } from "@/utils/helper";
import type { CreatorUser } from "@/utils/types";
import { ConfirmDialog } from "@/components/confirm-dialog";

interface SubscriptionRecord {
  publicId: string;
  creator: CreatorUser;
  endDate: string;
}

export default function SubscriptionsPage() {
  const S = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const [cancelling, setCancelling] = useState<SubscriptionRecord | null>(
    null,
  );
  const [resubscribing, setResubscribing] =
    useState<SubscriptionRecord | null>(null);

  const { data: subsData, isLoading } = useGetData({
    url: `subscriptions?page=0&size=20&subscriberEmail=${userObject?.email}`,
    queryKey: ["GetSubscriptionsForViewer"],
    enabled: !!userObject?.email,
  });
  const subscriptions: SubscriptionRecord[] =
    (subsData as { data?: { content?: SubscriptionRecord[] } } | undefined)
      ?.data?.content ?? [];

  const active = subscriptions.filter(
    (sub) => isActivelySubscribed([sub], sub.creator?.username).isActive,
  );
  const expired = subscriptions.filter(
    (sub) => !isActivelySubscribed([sub], sub.creator?.username).isActive,
  );

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: ["GetSubscriptionsForViewer"],
      exact: false,
    });

  const unsubscribeMutation = useCustomMutation({
    method: "delete",
    endpoint: `subscriptions/unsubscribe/${cancelling?.publicId}`,
    successMessage: () => "Subscription cancelled",
    onSuccessCallback: () => {
      invalidate();
      setCancelling(null);
    },
  });

  const subscribeMutation = useCustomMutation({
    endpoint: `subscriptions/subscribe/${resubscribing?.creator?.username}`,
    successMessage: () => `Subscribed to @${resubscribing?.creator?.username}`,
    onSuccessCallback: () => {
      invalidate();
      setResubscribing(null);
    },
  });

  return (
    <div className="content">
      <h1 className="display t32" style={{ marginBottom: 6 }}>
        Subscriptions
      </h1>
      <p className="muted" style={{ marginBottom: 20 }}>
        Manage the creators you support · {active.length} active.
      </p>

      {isLoading && (
        <div
          className="card row center"
          style={{ padding: 44, marginBottom: 24 }}
        >
          <span className="muted t13">Loading…</span>
        </div>
      )}

      {!isLoading && active.length === 0 && (
        <div
          className="card col center gap10"
          style={{ padding: 44, textAlign: "center", marginBottom: 24 }}
        >
          <div className="b7">No active subscriptions</div>
          <div className="muted t13">
            Explore creators and subscribe — everything you unlock lives
            here.
          </div>
        </div>
      )}

      {!isLoading && active.length > 0 && (
        <div className="grid g3 gap16" style={{ marginBottom: 24 }}>
          {active.map((sub) => (
            <div key={sub.publicId} className="card" style={{ padding: 16 }}>
              <div className="row between">
                <button
                  className="row gap12"
                  style={{ textAlign: "left" }}
                  onClick={() => navigate(`/creator/${sub.creator?.username}`)}
                >
                  <Avatar
                    name={sub.creator?.fullName}
                    src={sub.creator?.profileImageUrl}
                    size={46}
                    initialsOnly
                  />
                  <div className="col grow">
                    <div className="row gap6 b7 t14 uname">
                      {sub.creator?.fullName}{" "}
                      {sub.creator?.creatorProfile?.verified && (
                        <Verified s={13} />
                      )}
                    </div>
                    {sub.creator?.creatorProfile?.monthlyFee != null && (
                      <div className="muted t12">
                        ${sub.creator.creatorProfile.monthlyFee}/mo
                      </div>
                    )}
                  </div>
                </button>
                <Menu
                  items={[
                    {
                      ic: "star",
                      t: "Change tier",
                      fn: () =>
                        S.toast("Changing tiers isn't available yet."),
                    },
                    {
                      ic: "bell",
                      t: "Pause renewal",
                      fn: () =>
                        S.toast("Pausing renewal isn't available yet."),
                    },
                    "-",
                    {
                      ic: "x",
                      t: "Cancel subscription",
                      danger: true,
                      fn: () => setCancelling(sub),
                    },
                  ]}
                />
              </div>
              {sub.endDate && (
                <div className="row between" style={{ marginTop: 14 }}>
                  <span className="chip-mint">
                    Renews {new Date(sub.endDate).toLocaleDateString()}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!isLoading && expired.length > 0 && (
        <>
          <div className="up muted" style={{ marginBottom: 12 }}>
            Expired
          </div>
          <div className="grid g3 gap16">
            {expired.map((sub) => (
              <div
                key={sub.publicId}
                className="card"
                style={{ padding: 16, opacity: 0.8 }}
              >
                <button
                  className="row gap12"
                  style={{ textAlign: "left", width: "100%" }}
                  onClick={() => navigate(`/creator/${sub.creator?.username}`)}
                >
                  <Avatar
                    name={sub.creator?.fullName}
                    src={sub.creator?.profileImageUrl}
                    size={46}
                    initialsOnly
                  />
                  <div className="col grow">
                    <div className="b7 t14 uname">{sub.creator?.fullName}</div>
                    {sub.endDate && (
                      <div className="muted t12">
                        Expired {new Date(sub.endDate).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                </button>
                <button
                  className="btn btn-blue btn-sm btn-block"
                  style={{ marginTop: 12 }}
                  disabled={
                    subscribeMutation.isPending &&
                    resubscribing?.publicId === sub.publicId
                  }
                  onClick={() => {
                    setResubscribing(sub);
                    subscribeMutation.mutate({});
                  }}
                >
                  {subscribeMutation.isPending &&
                  resubscribing?.publicId === sub.publicId
                    ? "Subscribing…"
                    : sub.creator?.creatorProfile?.monthlyFee != null
                      ? `Resubscribe · $${sub.creator.creatorProfile.monthlyFee}/mo`
                      : "Resubscribe"}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {cancelling && (
        <ConfirmDialog
          title="Cancel subscription"
          message={`Cancel your subscription to @${cancelling.creator?.username}? You'll lose access to their subscriber-only content.`}
          confirmLabel={
            unsubscribeMutation.isPending ? "Cancelling…" : "Cancel subscription"
          }
          isPending={unsubscribeMutation.isPending}
          onConfirm={() => unsubscribeMutation.mutate({})}
          onCancel={() => setCancelling(null)}
        />
      )}
    </div>
  );
}
