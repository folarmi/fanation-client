// src/hooks/useFinance.ts
//
// Real finance-service wiring, confirmed from the service's own OpenAPI doc
// (finances/docs — only reachable with an explicit `Accept: application/json`;
// without it the gateway's own 500 page comes back instead of the spec).
// All endpoints live under `finances/`:
//   GET  wallet                        -> balance/availableBalance/reservedAmount/coinBalance
//   GET  wallet/transactions           -> paginated TransactionRs (Spring Page, same
//                                          shape useInfiniteGetData already expects)
//   GET  coins/balance, GET coins/rates/{currency}
//   GET  payments/quote                -> { planAmount, planCurrency, rate, payAmount,
//                                          payCurrency } for a subscription, in any
//                                          currency the backend has an fx-rate for
//   POST payments                      -> { reference, checkoutUrl, ... } to start a charge
//   POST payments/{reference}/verify   -> poll this until a terminal status
//   POST passes/verify, POST passes/purchases, POST coins/transfers
//   POST withdrawals, GET withdrawals, POST withdrawals/{reference}/cancel
//   GET/POST wallet/currency-change, POST wallet/currency-change/cancel
//   (admin/* endpoints, including admin/fx-rates and admin/wallet-currency-
//   changes, exist too — no admin panel lives in this app, so there's
//   nothing here to wire them into)
//
// Multi-currency payment: the backend now has a real fx-rate system
// (admin-configured, admin-only to list/create — no public "list supported
// currencies" endpoint exists). SubscribeModal lets the user pick a currency
// and calls GET payments/quote (creatorUsername + currency [+ bundleId],
// subscription-specific — this quote endpoint has no coin-purchase
// equivalent) to get the real payAmount/payCurrency to actually charge,
// rather than computing a conversion client-side. CoinsModal already took a
// currency param on GET coins/rates/{currency} before this — that's the
// coin-purchase equivalent of a "quote," just framed as a per-coin rate
// instead of a lump-sum conversion, so it gets the same free currency choice
// without needing a new endpoint. The candidate currency list in both pickers
// is the same static SUPPORTED_CURRENCIES already used for display elsewhere
// (lib/core/currency.ts) — there's no backend enumeration to drive it from,
// so an unconfigured currency simply fails the quote/rate call with the
// backend's own error, surfaced inline rather than silently guessed around.
//
// Every endpoint except the webhook receiver (backend-to-backend only, no
// frontend caller makes sense) and passes/purchases is wired somewhere in
// the app:
//   - payments initiate/verify + wallet/coin balance+history: CoinsModal,
//     SubscribeModal, DepositModal (purpose: "DEPOSIT" — a direct wallet
//     top-up, no coins/subscription involved), wallet.tsx, studio/earnings.tsx.
//   - coins/transfers (peer-to-peer): GiftModal, TipModal (re-based onto
//     coins — see modals.tsx's comment on TipModal for why), LiveStreamPage's
//     live-gift buttons.
//   - coins/rates: CoinsModal's pack/custom-amount coin math.
//   - passes/verify: a best-effort enrichment right after a
//     SUBSCRIPTION-purpose payment's verify succeeds, to surface a real validUntil.
//   - withdrawals: PayoutModal, studio/payouts.tsx, wallet.tsx's payout-
//     requests section.
//
// passes/purchases (EntitlementPurchaseRq) is NOT wired anywhere, and
// shouldn't be forced: it exists to let a backend claim a purchase a mobile
// app already made through the OS store (RevenueCat/Google Play), using a
// receipt this browser-based client structurally doesn't have. There's
// nothing to call it with here.
//
// WithdrawalRq takes a raw {bankCode, accountNumber} per request — there is
// no "saved payout methods" concept anywhere in this spec (no endpoint to
// list/create/delete one, no account-name-resolution endpoint either). The
// old studio/payouts.tsx had a whole saved-accounts UI with a simulated
// Paystack name-resolution call; that's been dropped rather than kept as
// decoration, since presenting "saved accounts" as a real feature when
// nothing backs persistence or resolution would be actively misleading on a
// money-movement screen. bankCode is a plain text field for the same reason:
// there's no bank-list/lookup endpoint in this spec to populate a dropdown
// from, and hardcoding a name->code table here would mean shipping payment
// routing numbers that were never verified against this backend.
//
// PpvModal/PaidMsgModal (per-post, per-message pay-to-unlock) deliberately
// still don't call coins/transfers even though it's now wired elsewhere:
// it's pure peer-to-peer (recipientUsername + amount, no content reference),
// so it could move coins but couldn't record *what* was unlocked — moving
// real money for a unlock that's then only tracked in local state was
// explicitly rejected in favor of leaving it mocked and disabled.

import { useState } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import api from "@/services/axios";
import { useCustomMutation, useGetData, useInfiniteGetData } from "@/hooks/api/use-api";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useAppStore } from "@/lib/core";

// Default currency pre-selected in every "pay in" / "price in" picker across
// the finance module (CoinsModal, SubscribeModal, studio/tiers.tsx) — not a
// hard lock, every one of those pickers lets the user change it. Centralized
// here so there's one source of truth instead of three copies of "NGN".
export const PAYMENT_CURRENCY = "NGN";

export interface WalletRs {
  username?: string;
  currency?: string;
  balance?: number;
  availableBalance?: number;
  reservedAmount?: number;
  coinBalance?: number;
}

export interface TransactionRs {
  reference?: string;
  type?: string;
  amount?: number;
  currency?: string;
  status?: string;
  provider?: string;
  businessReference?: string;
  payeeUsername?: string;
  narration?: string;
  failureReason?: string;
  createdDate?: string;
  completedDate?: string;
}

export interface CoinBalanceRs {
  username?: string;
  coinBalance?: number;
}

export interface CoinExchangeRate {
  publicId?: string;
  currency?: string;
  ratePerCoin?: number;
  effectiveFrom?: string;
  note?: string;
}

export interface RatesView {
  currency?: string;
  current?: CoinExchangeRate;
  history?: CoinExchangeRate[];
}

export interface CoinTransferRq {
  recipientUsername: string;
  amount: number;
}

export interface VerifyPassRq {
  passCode: string;
  subscriberUsername: string;
  creatorUsername: string;
}

export interface PassVerifyRs {
  valid?: boolean;
  reason?: string;
  ownerUsername?: string;
  creatorUsername?: string;
  subscriptionType?: string;
  bundleId?: string;
  validUntil?: string;
}

export interface InitiatePaymentRq {
  amount: number;
  currency: string;
  provider: string;
  // Confirmed with the backend team: valid values are "SUBSCRIPTION",
  // "COIN_PURCHASE", "DEPOSIT" — NOT "SUBSCRIPTION_PAYMENT" (that's the
  // TransactionType enum value a resulting transaction gets, a different
  // field with a different vocabulary; sending it here 400s as "Unknown
  // payment purpose").
  purpose: "SUBSCRIPTION" | "COIN_PURCHASE" | "DEPOSIT" | string;
  // Required by Paystack on the backend's side. useCheckoutPayment fills this
  // in from the signed-in user's own email — callers of `pay(...)` never pass
  // it directly (see the "Email Address is required" backend error this
  // schema field was added to fix).
  email: string;
  creatorUsername?: string;
  subscriptionType?: "BUNDLE" | "NORMAL" | "FREE_TRIAL" | "CAMPAIGN";
  bundleId?: string;
  description?: string;
  metadata?: Record<string, string>;
}

export interface InitiatePaymentRs {
  reference?: string;
  checkoutUrl?: string;
  provider?: string;
  purpose?: string;
  status?: string;
}

export interface PaymentQuoteRs {
  planAmount?: number;
  planCurrency?: string;
  rate?: number;
  payAmount?: number;
  payCurrency?: string;
}

export interface VerifyPaymentRs {
  reference?: string;
  status?:
    | "PENDING"
    | "PROCESSING"
    | "SUCCESSFUL"
    | "FAILED"
    | "REVERSED"
    | "CANCELLED";
  message?: string;
  passCode?: string;
}

export const useWallet = () =>
  useGetData<{ data?: WalletRs }>({ url: "finances/wallet", queryKey: ["Wallet"] });

export const useCoinBalance = () =>
  useGetData<{ data?: CoinBalanceRs }>({
    url: "finances/coins/balance",
    queryKey: ["CoinBalance"],
  });

export const useWalletTransactions = () =>
  useInfiniteGetData({
    url: "finances/wallet/transactions?sort=createdDate,desc",
    queryKey: ["WalletTransactions"],
    pageSize: 20,
  });

/** Plain function, not a mutation hook — needs a fresh Idempotency-Key header
 *  generated per call (the finance-service spec now documents this header on
 *  POST payments), which useCustomMutation's fixed per-hook headers can't
 *  express. Prevents a double-click or a retried request from initiating two
 *  separate charges for what the user intended as one payment. */
export async function initiatePayment(body: InitiatePaymentRq) {
  const res = await api.post("finances/payments", body, {
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  return res.data as { data?: InitiatePaymentRs };
}

/** Plain function, not a mutation hook — this gets called repeatedly from
 *  inside a setInterval poll, where a hook's stale-closure/toast-per-call
 *  behavior would be wrong (same reasoning as useMessaging.ts's
 *  markConversationRead). */
export async function verifyPayment(reference: string) {
  const res = await api.post(
    `finances/payments/${encodeURIComponent(reference)}/verify`,
  );
  return res.data as { data?: VerifyPaymentRs };
}

export const useInvalidateWallet = () => {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["Wallet"] });
    qc.invalidateQueries({ queryKey: ["CoinBalance"] });
    qc.invalidateQueries({ queryKey: ["WalletTransactions"] });
  };
};

/** GET coins/rates/{currency} — current.ratePerCoin is that currency's cost
 *  of exactly one coin. Used to replace the old fabricated "100 coins per
 *  USD" constant that drove CoinsModal's pack/custom-amount labels — those
 *  numbers were never guaranteed to match what the backend actually credits
 *  on a real COIN_PURCHASE, only this real rate is. */
export const useCoinRates = (currency: string) =>
  useGetData<{ data?: RatesView }>({
    url: `finances/coins/rates/${encodeURIComponent(currency)}`,
    queryKey: ["CoinRates", currency],
    enabled: !!currency,
  });

/** GET payments/quote — the real conversion for paying a subscription in a
 *  currency other than the plan's own. Subscription-specific (creatorUsername
 *  is a required param); there's no equivalent for coin purchases, which use
 *  coins/rates/{currency} instead. Always use payAmount/payCurrency from the
 *  response for the actual finances/payments call — never recompute the
 *  conversion client-side, this is the one source of truth for the rate. */
export const usePaymentQuote = (
  creatorUsername: string | undefined,
  currency: string,
  bundleId?: string,
  enabled = true,
) =>
  useGetData<{ data?: PaymentQuoteRs }>({
    url: `finances/payments/quote?creatorUsername=${encodeURIComponent(creatorUsername ?? "")}&currency=${encodeURIComponent(currency)}${bundleId ? `&bundleId=${encodeURIComponent(bundleId)}` : ""}`,
    queryKey: ["PaymentQuote", creatorUsername, currency, bundleId],
    enabled: enabled && !!creatorUsername && !!currency,
  });

/** POST coins/transfers — real peer-to-peer coin movement (gifts/tips to a
 *  creator). No content/purpose reference at all, which is exactly why
 *  PpvModal/PaidMsgModal (per-post, per-message unlocks) stay off this —
 *  see useFinance.ts's file header. */
export const useCoinTransfer = () => {
  const invalidateWallet = useInvalidateWallet();
  return useCustomMutation<{ data?: TransactionRs }, unknown, CoinTransferRq>({
    endpoint: "finances/coins/transfers",
    onSuccessCallback: () => invalidateWallet(),
  });
};

/** POST passes/verify — plain function (same reasoning as verifyPayment):
 *  a best-effort enrichment call made right after a SUBSCRIPTION-purpose
 *  payment's verify succeeds, to surface the real validUntil/subscriptionType
 *  rather than nothing. Never thrown on failure by callers — see SubscribeModal. */
export async function verifyPass(body: VerifyPassRq) {
  const res = await api.post("finances/passes/verify", body);
  return res.data as { data?: PassVerifyRs };
}

export interface WithdrawalRq {
  amount: number;
  currency: string;
  bankCode: string;
  accountNumber: string;
}

export interface WithdrawalRs {
  reference?: string;
  amount?: number;
  currency?: string;
  status?: string;
  destinationBankCode?: string;
  destinationAccountNumber?: string;
  destinationAccountName?: string;
  payoutProvider?: string;
  failureReason?: string;
  createdDate?: string;
  completedDate?: string;
}

/** POST withdrawals — plain function (same Idempotency-Key reasoning as
 *  initiatePayment): needs a fresh key per request, generated at call time,
 *  not fixed at hook-setup time. */
export async function requestWithdrawal(body: WithdrawalRq) {
  const res = await api.post("finances/withdrawals", body, {
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  return res.data as { data?: WithdrawalRs };
}

/** POST withdrawals/{reference}/cancel — plain function for the same reason
 *  as verifyPayment: called with a specific row's reference from a list,
 *  not fixed at hook-setup time. The backend is the source of truth on
 *  whether a given status is still cancelable — this never guesses that
 *  client-side, it just surfaces whatever the backend returns or rejects
 *  with. */
export async function cancelWithdrawal(reference: string) {
  const res = await api.post(
    `finances/withdrawals/${encodeURIComponent(reference)}/cancel`,
  );
  return res.data as { data?: WithdrawalRs };
}

/** GET withdrawals — a plain list (AppResponseListWithdrawalRs), not a
 *  paginated Page like wallet/transactions, per the spec. Only creators
 *  withdraw, so callers pass `enabled: isCreator` to skip firing this for
 *  fan accounts. */
export const useWithdrawalHistory = (enabled = true) =>
  useGetData<{ data?: WithdrawalRs[] }>({
    url: "finances/withdrawals",
    queryKey: ["WithdrawalHistory"],
    enabled,
  });

export const useInvalidateWithdrawals = () => {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["WithdrawalHistory"] });
    qc.invalidateQueries({ queryKey: ["Wallet"] });
  };
};

export interface WalletCurrencyChangeRq {
  currency: string;
  reason?: string;
}

export interface WalletCurrencyChangeRs {
  id?: number;
  username?: string;
  fromCurrency?: string;
  toCurrency?: string;
  status?: "REQUESTED" | "EXECUTED" | "REJECTED" | "CANCELLED";
  executableAt?: string;
  appliedRate?: number;
  executedDate?: string;
  reason?: string;
  adminNote?: string;
}

/** GET wallet/currency-change — the account's current (or most recent)
 *  one-time currency-change request, confirmed from the backend team: a
 *  wallet's currency can only ever be changed once, and a REQUESTED change
 *  needs admin approval after a 7-day wait (status becomes EXECUTED once
 *  approved, REJECTED/CANCELLED otherwise — exact enum confirmed directly).
 *  `data` comes back null/absent when no change has ever been requested. */
export const useCurrencyChangeStatus = () =>
  useGetData<{ data?: WalletCurrencyChangeRs }>({
    url: "finances/wallet/currency-change",
    queryKey: ["WalletCurrencyChangeStatus"],
  });

/** POST wallet/currency-change — plain function, not a mutation hook, so
 *  PayoutModal-style callers can await the result directly (same reasoning
 *  as requestWithdrawal). */
export async function requestCurrencyChange(body: WalletCurrencyChangeRq) {
  const res = await api.post("finances/wallet/currency-change", body);
  return res.data as { data?: WalletCurrencyChangeRs };
}

/** POST wallet/currency-change/cancel — no body, no path param; cancels
 *  whatever REQUESTED change is currently pending for the signed-in account. */
export async function cancelCurrencyChange() {
  const res = await api.post("finances/wallet/currency-change/cancel");
  return res.data as { data?: WalletCurrencyChangeRs };
}

export const useInvalidateCurrencyChange = () => {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["WalletCurrencyChangeStatus"] });
    qc.invalidateQueries({ queryKey: ["Wallet"] });
  };
};

export type CheckoutPhase = "idle" | "initiating" | "failed";

const POLL_INTERVAL_MS = 3000;
const MAX_POLL_ATTEMPTS = 40; // ~2 minutes

/** Confirmed with the backend team (webhook settlement lands ~2-10s after
 *  checkout, depending on provider traffic): don't block the UI on verify at
 *  all. Fire-and-forget, detached from any component's lifecycle on
 *  purpose — the modal that started this closes immediately once checkout
 *  opens (see useCheckoutPayment below), so this keeps running on a bare
 *  setInterval/closure rather than a useRef/useEffect that would get torn
 *  down the moment that modal unmounts. `onResolved` still runs whenever the
 *  payment actually finishes, however long after the user stopped looking
 *  at it — same two-consecutive-FAILED debounce as before, to absorb the
 *  backend's own verify racing the provider's webhook. */
export function pollPaymentInBackground(
  reference: string,
  qc: QueryClient,
  onResolved?: (result: VerifyPaymentRs) => void | Promise<void>,
) {
  let attempts = 0;
  let consecutiveFail = 0;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["Wallet"] });
    qc.invalidateQueries({ queryKey: ["CoinBalance"] });
    qc.invalidateQueries({ queryKey: ["WalletTransactions"] });
  };

  const timer = setInterval(async () => {
    attempts += 1;
    try {
      const v = await verifyPayment(reference);
      const status = v?.data?.status;
      if (status === "SUCCESSFUL") {
        clearInterval(timer);
        invalidate();
        await onResolved?.(v.data!);
      } else if (
        status === "FAILED" ||
        status === "REVERSED" ||
        status === "CANCELLED"
      ) {
        consecutiveFail += 1;
        if (consecutiveFail >= 2) {
          clearInterval(timer);
          useAppStore.getState().toast(v?.data?.message || "Payment failed", "err");
        }
      } else {
        consecutiveFail = 0;
        if (attempts >= MAX_POLL_ATTEMPTS) {
          clearInterval(timer);
          useAppStore
            .getState()
            .toast("Still processing — check your wallet again shortly", "");
        }
      }
    } catch {
      if (attempts >= MAX_POLL_ATTEMPTS) {
        clearInterval(timer);
        useAppStore
          .getState()
          .toast("Couldn't confirm payment — check your wallet again shortly", "err");
      }
    }
  }, POLL_INTERVAL_MS);
}

/** Shared "pay for something real-money" flow: initiate -> open the
 *  provider's checkout in a new tab -> hand off to pollPaymentInBackground
 *  and let the caller close its modal right away. Used by both CoinsModal
 *  (coin purchases) and SubscribeModal (creator subscriptions) — the only
 *  difference between them is what `onResolved` does once a payment
 *  actually succeeds. `pay()` resolves `true` once checkout has opened
 *  (nothing left for the modal to wait on) or `false` if initiation itself
 *  failed (`phase`/`error` explain why, for an inline message). */
export function useCheckoutPayment(
  onResolved?: (result: VerifyPaymentRs) => void | Promise<void>,
) {
  const { userObject } = useAppSelector((s: RootState) => s.auth);
  const qc = useQueryClient();
  const [phase, setPhase] = useState<CheckoutPhase>("idle");
  const [error, setError] = useState<string | null>(null);

  const pay = async (
    body: Omit<InitiatePaymentRq, "email">,
  ): Promise<boolean> => {
    setError(null);
    if (!userObject?.email) {
      setPhase("failed");
      setError("Your account has no email on file — add one in settings before paying");
      return false;
    }
    setPhase("initiating");
    try {
      const res = await initiatePayment({ ...body, email: userObject.email });
      const { reference, checkoutUrl } = res?.data ?? {};
      if (!reference || !checkoutUrl) {
        setPhase("failed");
        setError("Payment couldn't be started — try again");
        return false;
      }
      window.open(checkoutUrl, "_blank", "noopener,noreferrer");
      setPhase("idle");
      pollPaymentInBackground(reference, qc, onResolved);
      return true;
    } catch (e: unknown) {
      setPhase("failed");
      setError(e instanceof Error ? e.message : "Payment couldn't be started");
      return false;
    }
  };

  const reset = () => {
    setPhase("idle");
    setError(null);
  };

  return { phase, error, pay, reset };
}
