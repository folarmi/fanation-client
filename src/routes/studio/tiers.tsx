// src/routes/studio/tiers.tsx
//
// Real-ified against profile-service's real subscription-pricing endpoints
// (found directly in its swagger docs, not documented in any feed doc):
//   POST   subscriptions/amount?amount=     sets the base monthly fee
//   POST   subscriptions/bundle             creates a bundle
//   PUT    subscriptions/bundle/{publicId}  edits a bundle
//   DELETE subscriptions/bundle/{publicId}  removes a bundle
// No dedicated "list my bundles" endpoint exists — bundles live nested
// under creatorProfile.subscriptionBundles on the creator's own profile
// (GET profile/view, same fetch profile.tsx/_shell.tsx already use), so
// that's where they're read from here too, not a second request.
//
// The old mock's bundle shape — {months, discountPercent} — doesn't match
// the real one at all. A real bundle is {amount, durationInMonths, tier},
// where `tier` is a fixed BASIC/VIP enum (not a free label) and `amount`
// is the flat total price for that duration, not a percentage off the
// monthly rate — there's no discount math on this backend, so none is
// computed or displayed here.
//
// src/utils/types.ts's own SubscriptionBundle type is missing `tier`
// entirely (predates it being added, going by the swagger schema) — this
// file defines its own, matching SubscriptionBundleRq/Rs exactly, rather
// than widening the shared one on a guess.

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAppStore } from "@/lib/core";
import { Icon } from "@/lib/ui";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useCustomMutation } from "@/hooks/api/use-api";
import { useFetchProfile } from "@/hooks/apiHooks";
import { ConfirmDialog } from "@/components/confirm-dialog";

const FEATURES = ["Feed access", "Direct messages", "Exclusive drops", "Live streams"];

type Tier = "BASIC" | "VIP";

interface SubscriptionBundle {
  publicId: string;
  amount: number;
  durationInMonths: number;
  tier: Tier;
}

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
              subscriptionBundles?: SubscriptionBundle[];
            };
          };
        }
      | undefined
  )?.data?.creatorProfile;

  const price = creatorProfile?.monthlyFee ?? 0;
  const bundles = creatorProfile?.subscriptionBundles ?? [];

  const invalidateProfile = () =>
    queryClient.invalidateQueries({ queryKey: ["viewProfile"], exact: false });

  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState("");

  const setAmount = useCustomMutation({
    endpoint: "subscriptions/amount",
    method: "post",
    useQueryParams: true,
    successMessage: (data: any) =>
      data?.message || "Price updated — applies to new subscribers only",
    onSuccessCallback: () => {
      invalidateProfile();
      setEditing(false);
    },
  });

  const save = () => {
    const p = parseInt(val, 10) || 0;
    if (p < 5) {
      S.toast("Minimum price is $5", "err");
      return;
    }
    setAmount.mutate({ params: { amount: p }, body: {} });
  };

  // inline add-bundle form
  const [adding, setAdding] = useState(false);
  const [newTier, setNewTier] = useState<Tier>("BASIC");
  const [newMonths, setNewMonths] = useState("");
  const [newAmount, setNewAmount] = useState("");

  // single edit form per row (all fields at once)
  const [rowEdit, setRowEdit] = useState<string | null>(null);
  const [editTier, setEditTier] = useState<Tier>("BASIC");
  const [editMonths, setEditMonths] = useState("");
  const [editAmount, setEditAmount] = useState("");

  const createBundle = useCustomMutation({
    endpoint: "subscriptions/bundle",
    method: "post",
    successMessage: () => "Bundle added — fans see it at checkout",
    onSuccessCallback: () => {
      invalidateProfile();
      setAdding(false);
      setNewMonths("");
      setNewAmount("");
    },
  });

  const updateBundle = useCustomMutation({
    endpoint: `subscriptions/bundle/${rowEdit}`,
    method: "put",
    successMessage: () => "Bundle updated",
    onSuccessCallback: () => {
      invalidateProfile();
      setRowEdit(null);
    },
  });

  // Set by the trash icon, read by the confirm dialog's onConfirm — two
  // separate clicks with a render in between, so the mutation's endpoint
  // closure always reflects the bundle actually being confirmed, the same
  // way subscriptions.tsx's cancel-subscription flow sequences it (and the
  // reason this ISN'T a single click: there's no other way for a mutation
  // hook here to pick up a per-row id without first re-rendering with it).
  const [deleting, setDeleting] = useState<SubscriptionBundle | null>(null);

  const deleteBundle = useCustomMutation({
    method: "delete",
    endpoint: `subscriptions/bundle/${deleting?.publicId}`,
    successMessage: () => "Bundle removed",
    onSuccessCallback: () => {
      invalidateProfile();
      setDeleting(null);
    },
  });

  const confirmAdd = () => {
    const mo = parseInt(newMonths, 10);
    const amt = parseInt(newAmount, 10);
    if (!mo || mo < 2 || mo > 36) {
      S.toast("Enter a duration between 2–36 months", "err");
      return;
    }
    if (!amt || amt < 1) {
      S.toast("Enter a price for this bundle", "err");
      return;
    }
    createBundle.mutate({ amount: amt, durationInMonths: mo, tier: newTier });
  };

  const openRowEdit = (b: SubscriptionBundle) => {
    setRowEdit(b.publicId);
    setEditTier(b.tier);
    setEditMonths(String(b.durationInMonths));
    setEditAmount(String(b.amount));
  };

  const saveRow = () => {
    const mo = parseInt(editMonths, 10);
    const amt = parseInt(editAmount, 10);
    if (!mo || mo < 2 || mo > 36) {
      S.toast("Enter a duration between 2–36 months", "err");
      return;
    }
    if (!amt || amt < 1) {
      S.toast("Enter a price for this bundle", "err");
      return;
    }
    updateBundle.mutate({ amount: amt, durationInMonths: mo, tier: editTier });
  };

  return (
    <div className="content">
      <h1 className="display t32" style={{ marginBottom: 6 }}>Subscriptions</h1>
      <p className="muted" style={{ marginBottom: 20 }}>One plan, one price. Fans always see exactly what's included.</p>

      {isLoading && (
        <div className="card row center" style={{ padding: 40, maxWidth: 340, marginBottom: 24 }}>
          <span className="muted t13">Loading…</span>
        </div>
      )}

      {!isLoading && (
        <div className="card" style={{ padding: 20, maxWidth: 340, marginBottom: 24 }}>
          <span className="b7 t18">Subscription</span>
          {editing ? (
            <div className="row gap8" style={{ margin: "6px 0 14px" }}>
              <div className="row hair grow gap4" style={{ padding: "0 12px", borderRadius: 12 }}>
                <span className="muted t18">$</span>
                <input className="input" style={{ border: "none", background: "none", padding: "9px 6px" }} value={val} autoFocus
                  onChange={(e) => setVal(e.target.value.replace(/[^0-9]/g, ""))} />
              </div>
              <button className="btn btn-blue btn-sm" disabled={setAmount.isPending} onClick={save}>
                {setAmount.isPending ? "Saving…" : "Save"}
              </button>
            </div>
          ) : (
            <div className="row" style={{ alignItems: "flex-end", gap: 4, margin: "6px 0 14px" }}>
              <span className="display t32 amber">${price}</span>
              <span className="muted t13" style={{ marginBottom: 5 }}>/mo</span>
            </div>
          )}
          {FEATURES.map((f) => (
            <div key={f} className="row gap8 t14" style={{ marginBottom: 8 }}><Icon n="check" s={15} c="var(--mint-ink)" />{f}</div>
          ))}
          <button className="btn btn-ghost btn-block btn-sm" style={{ marginTop: 8 }} onClick={() => { setEditing(true); setVal(String(price)); }}>
            {editing ? "Editing…" : "Edit price"}
          </button>
        </div>
      )}

      {!isLoading && (
        <div className="card" style={{ padding: 20 }}>
          <div className="row between" style={{ marginBottom: 14 }}>
            <div><div className="b7">Bundles</div><div className="muted t13">Multi-month plans, on top of the monthly default.</div></div>
            {!adding && bundles.length < 4 && (
              <button className="btn btn-ghost btn-sm" onClick={() => setAdding(true)}><Icon n="plus" s={15} />Add bundle</button>
            )}
          </div>

          {/* default row */}
          <div className="row between hair" style={{ padding: "12px 14px", borderRadius: 12, marginBottom: 8 }}>
            <span className="b6">Monthly</span>
            <span className="muted t13">Default</span>
          </div>

          {bundles.length === 0 && !adding && (
            <div className="muted t13" style={{ padding: "8px 0" }}>No bundles yet.</div>
          )}

          {/* existing bundles */}
          {bundles.map((b) => (
            <div key={b.publicId}>
              {rowEdit === b.publicId ? (
                <div className="col gap10 hair" style={{ padding: 14, borderRadius: 12, marginBottom: 8 }}>
                  <div className="row gap10">
                    <div className="col gap4 grow">
                      <span className="muted t11 up">Tier</span>
                      <select className="input" value={editTier} onChange={(e) => setEditTier(e.target.value as Tier)}>
                        <option value="BASIC">Basic</option>
                        <option value="VIP">VIP</option>
                      </select>
                    </div>
                    <div className="col gap4 grow">
                      <span className="muted t11 up">Months</span>
                      <div className="row hair gap4" style={{ padding: "0 10px", borderRadius: 10 }}>
                        <input className="input" style={{ border: "none", background: "none", padding: "8px 4px", width: "100%" }}
                          value={editMonths} autoFocus onChange={(e) => setEditMonths(e.target.value.replace(/[^0-9]/g, ""))}
                          onKeyDown={(e) => { if (e.key === "Escape") setRowEdit(null); }} />
                      </div>
                    </div>
                    <div className="col gap4 grow">
                      <span className="muted t11 up">Price $</span>
                      <div className="row hair gap4" style={{ padding: "0 10px", borderRadius: 10 }}>
                        <input className="input" style={{ border: "none", background: "none", padding: "8px 4px", width: "100%" }}
                          value={editAmount} onChange={(e) => setEditAmount(e.target.value.replace(/[^0-9]/g, ""))}
                          onKeyDown={(e) => { if (e.key === "Enter") saveRow(); if (e.key === "Escape") setRowEdit(null); }} />
                      </div>
                    </div>
                  </div>
                  <div className="row gap8" style={{ justifyContent: "flex-end" }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => setRowEdit(null)}>Cancel</button>
                    <button className="btn btn-blue btn-sm" disabled={updateBundle.isPending} onClick={() => saveRow()}>
                      {updateBundle.isPending ? "Saving…" : "Save"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="row between hair" style={{ padding: "12px 14px", borderRadius: 12, marginBottom: 8 }}>
                  <div className="row gap8">
                    <span className="tag">{b.tier === "VIP" ? "VIP" : "Basic"}</span>
                    <span className="b6">{b.durationInMonths} months</span>
                  </div>
                  <div className="row gap8">
                    <span className="chip-mint">${b.amount}</span>
                    <button className="muted" onClick={() => openRowEdit(b)} aria-label="Edit bundle"><Icon n="edit" s={14} /></button>
                    <button
                      className="muted"
                      onClick={() => setDeleting(b)}
                      aria-label="Remove bundle"
                    >
                      <Icon n="x" s={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* inline add form */}
          {adding && (
            <div className="col gap10 hair" style={{ padding: 14, borderRadius: 12, marginTop: 4 }}>
              <div className="b6 t13">New bundle</div>
              <div className="row gap10">
                <div className="col gap4 grow">
                  <span className="muted t11 up">Tier</span>
                  <select className="input" value={newTier} onChange={(e) => setNewTier(e.target.value as Tier)}>
                    <option value="BASIC">Basic</option>
                    <option value="VIP">VIP</option>
                  </select>
                </div>
                <div className="col gap4 grow">
                  <span className="muted t11 up">Months</span>
                  <div className="row hair gap4" style={{ padding: "0 10px", borderRadius: 10 }}>
                    <input className="input" placeholder="e.g. 6" style={{ border: "none", background: "none", padding: "8px 4px", width: "100%" }}
                      value={newMonths} autoFocus onChange={(e) => setNewMonths(e.target.value.replace(/[^0-9]/g, ""))}
                      onKeyDown={(e) => { if (e.key === "Escape") { setAdding(false); setNewMonths(""); setNewAmount(""); } }} />
                  </div>
                </div>
                <div className="col gap4 grow">
                  <span className="muted t11 up">Price $</span>
                  <div className="row hair gap4" style={{ padding: "0 10px", borderRadius: 10 }}>
                    <input className="input" placeholder="e.g. 30" style={{ border: "none", background: "none", padding: "8px 4px", width: "100%" }}
                      value={newAmount} onChange={(e) => setNewAmount(e.target.value.replace(/[^0-9]/g, ""))}
                      onKeyDown={(e) => { if (e.key === "Enter") confirmAdd(); if (e.key === "Escape") { setAdding(false); setNewMonths(""); setNewAmount(""); } }} />
                  </div>
                </div>
              </div>
              <div className="row gap8" style={{ justifyContent: "flex-end" }}>
                <button className="btn btn-ghost btn-sm" onClick={() => { setAdding(false); setNewMonths(""); setNewAmount(""); }}>Cancel</button>
                <button className="btn btn-blue btn-sm" disabled={createBundle.isPending} onClick={confirmAdd}>
                  {createBundle.isPending ? "Adding…" : "Add"}
                </button>
              </div>
            </div>
          )}

          {bundles.length >= 4 && !adding && (
            <div className="muted t12" style={{ textAlign: "center", marginTop: 6 }}>Maximum of 4 bundles reached.</div>
          )}
        </div>
      )}

      {deleting && (
        <ConfirmDialog
          title="Remove bundle"
          message={`Remove the ${deleting.durationInMonths}-month ${deleting.tier === "VIP" ? "VIP" : "Basic"} bundle ($${deleting.amount})? New subscribers won't see it at checkout anymore.`}
          confirmLabel={deleteBundle.isPending ? "Removing…" : "Remove"}
          isPending={deleteBundle.isPending}
          onConfirm={() => deleteBundle.mutate({})}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
