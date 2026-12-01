// src/components/reverify-button.tsx
//
// Lets a user manually re-check a stuck transaction against
// POST finances/payments/{reference}/verify — the same call
// useCheckoutPayment's own polling makes, just triggered on demand instead
// of on an interval. Useful when a payment is still PENDING/PROCESSING in
// the transaction list (e.g. the checkout tab was closed and the modal's
// own ~2-minute poll already gave up) and the user wants to check again
// later without reopening a payment modal.
//
// Only shown for transaction types that actually go through finances/payments
// (COIN_PURCHASE, SUBSCRIPTION_PAYMENT, DEPOSIT) and only while the status is
// non-terminal (PENDING/PROCESSING) — verifying an already-SUCCESSFUL/FAILED/
// REVERSED/CANCELLED transaction, or a COIN_TRANSFER/WITHDRAWAL/REFUND/
// ADJUSTMENT one that was never a `payments` reference to begin with, has
// nothing to check and the endpoint isn't meant for it.

import { useState } from "react";
import { useAppStore } from "@/lib/core";
import { verifyPayment, useInvalidateWallet, type TransactionRs } from "@/hooks/useFinance";

const REVERIFIABLE_TYPES = new Set([
  "COIN_PURCHASE",
  "SUBSCRIPTION_PAYMENT",
  "DEPOSIT",
]);

// TEMPORARY — "FAILED" added for testing on 2026-11-19, revert once done:
// should normally only be PENDING/PROCESSING (no point reverifying something
// already terminal).
const NON_TERMINAL_STATUSES = new Set(["PENDING", "PROCESSING", "FAILED"]);

export function isReverifiable(t: TransactionRs): boolean {
  return (
    !!t.reference &&
    !!t.type &&
    REVERIFIABLE_TYPES.has(t.type) &&
    !!t.status &&
    NON_TERMINAL_STATUSES.has(t.status)
  );
}

export function ReverifyButton({ reference }: { reference: string }) {
  const { toast } = useAppStore();
  const invalidateWallet = useInvalidateWallet();
  const [pending, setPending] = useState(false);

  const reverify = async () => {
    if (pending) return;
    setPending(true);
    try {
      const res = await verifyPayment(reference);
      const status = res?.data?.status;
      invalidateWallet();
      if (status === "SUCCESSFUL") {
        toast("Payment confirmed — balance updated", "ok");
      } else if (status === "FAILED" || status === "REVERSED" || status === "CANCELLED") {
        toast(res?.data?.message || "Payment failed", "err");
      } else {
        toast("Still processing — check again shortly", "");
      }
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : "Couldn't check this transaction", "err");
    } finally {
      setPending(false);
    }
  };

  return (
    <button
      className="btn btn-ghost btn-sm"
      style={{ fontSize: 12 }}
      disabled={pending}
      onClick={reverify}
    >
      {pending ? "Checking…" : "Reverify"}
    </button>
  );
}
