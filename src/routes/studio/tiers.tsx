// src/routes/studio/tiers.tsx
//
// Real-ified against profile-service's real subscription-pricing endpoints
// (found directly in its swagger docs, not documented in any feed doc):
//   POST   subscriptions/amount?amount=&currency=   sets the base monthly fee
//   POST   subscriptions/bundle                      creates a bundle
//   PUT    subscriptions/bundle/{publicId}           edits a bundle
//   DELETE subscriptions/bundle/{publicId}           removes a bundle
// No dedicated "list my bundles" endpoint exists — bundles live nested
// under creatorProfile.subscriptionBundles on the creator's own profile
// (GET profile/view, same fetch profile.tsx/_shell.tsx already use), so
// that's where they're read from here too, not a second request.
//
// Billing-cycle tiers (Monthly/Quarterly/Biannually/Yearly), replacing the
// old BASIC/VIP tier selector + free-text "months" input: the real
// SubscriptionBundleRq/Rs schema has `durationInMonths` as a plain integer
// (no enum) and `tier` as an OPTIONAL BASIC/VIP field — nothing in the spec
// requires exposing BASIC/VIP in the UI at all, and that field is omitted
// entirely from every request this file sends now. Monthly isn't a bundle —
// it's the base price from subscriptions/amount, same as before. Quarterly/
// Biannually/Yearly are bundles pinned to fixed durationInMonths values
// (3/6/12); since the backend only stores a bare integer and has no "name"
// for a bundle, each fixed slot is matched back to an existing bundle by
// comparing durationInMonths — that's the only honest way to tell which
// bundle is "the Yearly one" without inventing a field that doesn't exist.
//
// Currency: `currency` is a required query param on subscriptions/amount,
// and CreatorProfileRs/SubscriptionBundleRq/Rs all carry their own
// `currency` field — this page reads the real currency back from
// creatorProfile.currency/bundle.currency for display and lets the creator
// pick one per save via the shared PAYMENT_CURRENCY default.
//
// Also dropped: the old "$5 minimum" validation on the monthly price. No
// minimum is documented anywhere on subscriptions/amount — that check was
// invented, and a USD-denominated minimum makes no sense once price can be
// set in NGN or anything else.

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAppStore } from "@/lib/core";
import { Icon } from "@/lib/ui";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useCustomMutation } from "@/hooks/api/use-api";
import { useFetchProfile } from "@/hooks/apiHooks";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PAYMENT_CURRENCY } from "@/hooks/useFinance";
import { SUPPORTED_CURRENCIES } from "@/lib/core";
import { formatMoney } from "@/utils/helper";

const FEATURES = ["Feed access", "Direct messages", "Exclusive drops", "Live streams"];

interface SubscriptionBundle {
  publicId: string;
  amount: number;
  currency?: string;
  durationInMonths: number;
}

// The only billing cycles this page exposes. Matched back to a real bundle
// by durationInMonths — there's no other identifier a bundle carries.
const PERIODS = [
  { key: "QUARTERLY", label: "Quarterly", months: 3 },
  { key: "BIANNUALLY", label: "Biannually", months: 6 },
  { key: "YEARLY", label: "Yearly", months: 12 },
] as const;

export default function TiersPage() {
  const S = useAppStore();
  const queryClient = useQueryClient();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data: myProfile, isLoading } = useFetchProfile(userObject, true);

  const creatorProfile = (
    myProfile as
      | {
          data?: {
            creatorProfile?: {
              monthlyFee?: number;
              currency?: string;
              subscriptionBundles?: SubscriptionBundle[];
            };
          };
        }
      | undefined
  )?.data?.creatorProfile;

  const price = creatorProfile?.monthlyFee ?? 0;
  const priceCurrency = creatorProfile?.currency || PAYMENT_CURRENCY;
  const bundles = creatorProfile?.subscriptionBundles ?? [];

  const bundleFor = (months: number) =>
    bundles.find((b) => b.durationInMonths === months);

  const invalidateProfile = () =>
    queryClient.invalidateQueries({ queryKey: ["viewProfile"], exact: false });

  // ---- Monthly (base price, not a bundle) ----
  const [editingMonthly, setEditingMonthly] = useState(false);
  const [val, setVal] = useState("");
  const [valCurrency, setValCurrency] = useState(PAYMENT_CURRENCY);

  const setAmount = useCustomMutation({
    endpoint: "subscriptions/amount",
    method: "post",
    useQueryParams: true,
    successMessage: (data: any) =>
      data?.message || "Price updated — applies to new subscribers only",
    onSuccessCallback: () => {
      invalidateProfile();
      setEditingMonthly(false);
    },
  });

  const saveMonthly = () => {
    const p = parseInt(val, 10) || 0;
    if (p <= 0) {
      S.toast("Enter a price", "err");
      return;
    }
    setAmount.mutate({ params: { amount: p, currency: valCurrency }, body: {} });
  };

  // ---- Quarterly / Biannually / Yearly (bundles pinned to fixed durations) ----
  const [editingPeriod, setEditingPeriod] = useState<number | null>(null); // months
  const [periodAmount, setPeriodAmount] = useState("");
  const [periodCurrency, setPeriodCurrency] = useState(PAYMENT_CURRENCY);

  const openPeriodEdit = (months: number) => {
    const existing = bundleFor(months);
    setEditingPeriod(months);
    setPeriodAmount(existing ? String(existing.amount) : "");
    setPeriodCurrency(existing?.currency || priceCurrency);
  };

  const createBundle = useCustomMutation({
    endpoint: "subscriptions/bundle",
    method: "post",
    successMessage: () => "Price set — fans see it at checkout",
    onSuccessCallback: () => {
      invalidateProfile();
      setEditingPeriod(null);
    },
  });

  const [updatingPublicId, setUpdatingPublicId] = useState<string | null>(null);

  const updateBundle = useCustomMutation({
    endpoint: `subscriptions/bundle/${updatingPublicId}`,
    method: "put",
    successMessage: () => "Price updated",
    onSuccessCallback: () => {
      invalidateProfile();
      setEditingPeriod(null);
    },
  });

  const savePeriod = (months: number) => {
    const amt = parseInt(periodAmount, 10);
    if (!amt || amt < 1) {
      S.toast("Enter a price", "err");
      return;
    }
    const existing = bundleFor(months);
    if (existing) {
      setUpdatingPublicId(existing.publicId);
      updateBundle.mutate({
        amount: amt,
        durationInMonths: months,
        currency: periodCurrency,
      });
    } else {
      createBundle.mutate({
        amount: amt,
        durationInMonths: months,
        currency: periodCurrency,
      });
    }
  };

  // Set by the trash icon, read by the confirm dialog's onConfirm — two
  // separate clicks with a render in between, so the mutation's endpoint
  // closure always reflects the bundle actually being confirmed, the same
  // way subscriptions.tsx's cancel-subscription flow sequences it.
  const [deleting, setDeleting] = useState<SubscriptionBundle | null>(null);

  const deleteBundle = useCustomMutation({
    method: "delete",
    endpoint: `subscriptions/bundle/${deleting?.publicId}`,
    successMessage: () => "Price removed",
    onSuccessCallback: () => {
      invalidateProfile();
      setDeleting(null);
    },
  });

  const periodSaving = createBundle.isPending || updateBundle.isPending;

  return (
    <div className="content">
      <h1 className="display t32" style={{ marginBottom: 6 }}>Subscriptions</h1>
      <p className="muted" style={{ marginBottom: 20 }}>Set a price for each billing cycle. Fans pick whichever works for them.</p>

      {isLoading && (
        <div className="card row center" style={{ padding: 40, maxWidth: 420, marginBottom: 24 }}>
          <span className="muted t13">Loading…</span>
        </div>
      )}

      {!isLoading && (
        <div className="card" style={{ padding: 20, maxWidth: 420 }}>
          <div className="row between" style={{ marginBottom: 14 }}>
            <span className="b7 t18">Billing cycles</span>
          </div>

          {FEATURES.map((f) => (
            <div key={f} className="row gap8 t14" style={{ marginBottom: 8 }}>
              <Icon n="check" s={15} c="var(--mint-ink)" />{f}
            </div>
          ))}

          <hr className="divider" style={{ margin: "14px 0" }} />

          {/* Monthly — base price, not a bundle */}
          {editingMonthly ? (
            <div className="col gap8 hair" style={{ padding: 14, borderRadius: 12, marginBottom: 8 }}>
              <div className="b6 t13">Monthly</div>
              <div className="row gap8">
                <input className="input" style={{ flex: 1 }} value={val} autoFocus
                  onChange={(e) => setVal(e.target.value.replace(/[^0-9]/g, ""))} />
                <select
                  className="input"
                  style={{ width: 90 }}
                  value={valCurrency}
                  onChange={(e) => setValCurrency(e.target.value)}
                  aria-label="Currency for monthly price"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="row gap8" style={{ justifyContent: "flex-end" }}>
                <button className="btn btn-ghost btn-sm" onClick={() => setEditingMonthly(false)}>Cancel</button>
                <button className="btn btn-blue btn-sm" disabled={setAmount.isPending} onClick={saveMonthly}>
                  {setAmount.isPending ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          ) : (
            <div className="row between hair" style={{ padding: "12px 14px", borderRadius: 12, marginBottom: 8 }}>
              <span className="b6">Monthly</span>
              <div className="row gap8">
                <span className="chip-mint">{price > 0 ? `${formatMoney(price, priceCurrency)}/mo` : "Not set"}</span>
                <button className="muted" onClick={() => { setEditingMonthly(true); setVal(String(price)); setValCurrency(priceCurrency); }} aria-label="Edit monthly price">
                  <Icon n="edit" s={14} />
                </button>
              </div>
            </div>
          )}

          {/* Quarterly / Biannually / Yearly — bundles pinned to fixed durations */}
          {PERIODS.map((period) => {
            const existing = bundleFor(period.months);
            const isEditing = editingPeriod === period.months;
            return (
              <div key={period.key}>
                {isEditing ? (
                  <div className="col gap8 hair" style={{ padding: 14, borderRadius: 12, marginBottom: 8 }}>
                    <div className="b6 t13">{period.label}</div>
                    <div className="row gap8">
                      <input
                        className="input"
                        style={{ flex: 1 }}
                        placeholder="Price"
                        value={periodAmount}
                        autoFocus
                        onChange={(e) => setPeriodAmount(e.target.value.replace(/[^0-9]/g, ""))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") savePeriod(period.months);
                          if (e.key === "Escape") setEditingPeriod(null);
                        }}
                      />
                      <select
                        className="input"
                        style={{ width: 90 }}
                        value={periodCurrency}
                        onChange={(e) => setPeriodCurrency(e.target.value)}
                        aria-label={`Currency for ${period.label} price`}
                      >
                        {SUPPORTED_CURRENCIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div className="row gap8" style={{ justifyContent: "flex-end" }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditingPeriod(null)}>Cancel</button>
                      <button className="btn btn-blue btn-sm" disabled={periodSaving} onClick={() => savePeriod(period.months)}>
                        {periodSaving ? "Saving…" : "Save"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="row between hair" style={{ padding: "12px 14px", borderRadius: 12, marginBottom: 8 }}>
                    <span className="b6">{period.label}</span>
                    <div className="row gap8">
                      {existing ? (
                        <>
                          <span className="chip-mint">{formatMoney(existing.amount, existing.currency || priceCurrency)}</span>
                          <button className="muted" onClick={() => openPeriodEdit(period.months)} aria-label={`Edit ${period.label} price`}>
                            <Icon n="edit" s={14} />
                          </button>
                          <button className="muted" onClick={() => setDeleting(existing)} aria-label={`Remove ${period.label} price`}>
                            <Icon n="x" s={14} />
                          </button>
                        </>
                      ) : (
                        <button className="btn btn-ghost btn-sm" onClick={() => openPeriodEdit(period.months)}>
                          <Icon n="plus" s={14} />Set price
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {deleting && (
        <ConfirmDialog
          title="Remove price"
          message={`Remove the ${deleting.durationInMonths}-month price (${formatMoney(deleting.amount, deleting.currency || priceCurrency)})? New subscribers won't see this billing cycle at checkout anymore.`}
          confirmLabel={deleteBundle.isPending ? "Removing…" : "Remove"}
          isPending={deleteBundle.isPending}
          onConfirm={() => deleteBundle.mutate({})}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
