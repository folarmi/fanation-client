// src/routes/wallet.tsx
//
// Real-ified against finance-service's GET wallet + GET wallet/transactions
// (see src/hooks/useFinance.ts for the full endpoint list and what's
// deliberately NOT wired). Replaces S.coins/S.walletTx (local-only mock,
// never called an API) with the real WalletRs/TransactionRs.
//
// Dropped rather than faked: the old "Earnings $4,280" / "This month $612
// gifted" stat cards had no backing field in WalletRs at all (it only has
// balance/availableBalance/reservedAmount/coinBalance — no per-category
// breakdown). Replaced with the three real numbers the endpoint actually
// returns.
//
// "Withdraw"/PayoutModal now calls the real finances/withdrawals endpoint —
// the payout-requests section below reads real history from
// useWithdrawalHistory() instead of the old local-only S.payoutReqs mock.
//
// "Reserved" copy corrected per backend confirmation: it's balance tied up
// by a withdrawal the payment gateway hasn't finished processing yet, not a
// dispute/chargeback — the old "pending or in dispute" wording was a guess
// that overstated it. Backend also said this figure is "most important to
// the backend service" and we could choose not to show it at all; kept
// visible for now with accurate copy rather than removed outright.
//
// "Payment methods" stays decorative — always was, nothing in this spec
// backs a saved-card concept either.

import { useAppStore } from "@/lib/core";
import { Icon } from "@/lib/ui";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import {
  useWallet,
  useWalletTransactions,
  useWithdrawalHistory,
  type TransactionRs,
} from "@/hooks/useFinance";
import { InfiniteLoader } from "@/components/infinite-loader";
import { ReverifyButton, isReverifiable } from "@/components/reverify-button";
import { formatMoney, statusChipClass } from "@/utils/helper";

function humanizeType(type?: string) {
  if (!type) return "Transaction";
  return type
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function iconFor(type?: string) {
  switch (type) {
    case "COIN_PURCHASE":
    case "COIN_TRANSFER":
      return "coin";
    case "REFUND":
      return "gift";
    default:
      return "dollar";
  }
}

export default function WalletPage() {
  const S = useAppStore();
  // S.isCreator is a local-only mock flag (only ever set by the mock
  // "Become a creator" button, never synced from the real account) — a
  // genuine creator's role never flips it, so "Withdraw" stayed hidden for
  // real creators too. userObject.role is the actual signed-in role.
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const isCreator = userObject?.role === "CREATOR";

  const { data: walletData } = useWallet();
  const wallet = walletData?.data;

  const {
    data: txData,
    isLoading: txLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useWalletTransactions();
  const transactions: TransactionRs[] =
    txData?.pages?.flatMap((page: any) => page?.data?.content ?? []) ?? [];

  const { data: withdrawalData } = useWithdrawalHistory(isCreator);
  const payoutReqs = withdrawalData?.data ?? [];

  return (
    <div className="content">
      <div className="row between wrap" style={{ marginBottom: 20, gap: 12 }}>
        <div className="col gap4">
          <h1 className="display t32">Wallet</h1>
          <span className="muted">Coins, cards, and your gifting history.</span>
        </div>
        <div className="row gap10">
          {isCreator && (
            <>
              <button className="btn btn-ghost" onClick={() => S.openModal("deposit")}><Icon n="plus" s={16} />Fund wallet</button>
              <button className="btn btn-ghost" onClick={() => S.openModal("payout")}><Icon n="dollar" s={16} />Withdraw</button>
            </>
          )}
          <button className="btn btn-coin" onClick={() => S.openModal("coins")}><Icon n="plus" s={16} />Buy coins</button>
        </div>
      </div>
      <div className="grid g3 gap16" style={{ marginBottom: 20 }}>
        <div className="card" style={{ padding: 20 }}>
          <div className="row between"><span className="up muted">Coin balance</span><Icon n="coin" c="var(--amber-ink)" /></div>
          <div className="statnum amber" style={{ marginTop: 12 }}>
            {(wallet?.coinBalance ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="card" style={{ padding: 20 }}>
          <div className="row between"><span className="up muted">Available balance</span><Icon n="dollar" c="var(--mint-ink)" /></div>
          <div className="statnum mint" style={{ marginTop: 12 }}>
            {formatMoney(wallet?.availableBalance, wallet?.currency)}
          </div>
          <button
            className="muted t12"
            style={{ marginTop: 6 }}
            onClick={() => S.openModal("walletCurrencyChange")}
          >
            Change currency
          </button>
        </div>
        <div className="card" style={{ padding: 20 }}>
          <div className="row between"><span className="up muted">Reserved</span><Icon n="gift" c="var(--coral-ink)" /></div>
          <div className="statnum" style={{ marginTop: 12 }}>
            {formatMoney(wallet?.reservedAmount, wallet?.currency)}
          </div>
          <div className="muted t13">held while a withdrawal is processing</div>
        </div>
      </div>
      {payoutReqs.length > 0 && (
        <div className="card" style={{ padding: 16, marginBottom: 16 }}>
          <div className="up muted" style={{ marginBottom: 10 }}>Payout requests</div>
          {payoutReqs.map((r, i) => (
            <div key={r.reference ?? i} className="row gap10" style={{ padding: "6px 0" }}>
              <Icon n="dollar" s={16} c="var(--mint-ink)" />
              <span className="b7 t14">{formatMoney(r.amount, r.currency)}</span>
              <span className="muted t12">
                {r.destinationBankCode} ·· {r.destinationAccountNumber}
                {r.createdDate ? ` · ${new Date(r.createdDate).toLocaleDateString()}` : ""}
              </span>
              <div className="grow" />
              <span className={statusChipClass(r.status)}>{r.status ?? "Unknown"}</span>
            </div>
          ))}
        </div>
      )}
      <div className="grid gmain-14 gap16">
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="row between" style={{ padding: "16px 18px" }}>
            <span className="b7">Transaction history</span>
            <span className="muted t13">{transactions.length} records</span>
          </div>
          <hr className="divider" />
          {txLoading && (
            <div className="muted t13" style={{ padding: "14px 18px" }}>Loading…</div>
          )}
          {!txLoading && transactions.length === 0 && (
            <div className="muted t13" style={{ padding: "14px 18px" }}>No transactions yet.</div>
          )}
          {transactions.map((t, i) => (
            <div key={t.reference ?? i}>
              <div className="row between" style={{ padding: "14px 18px" }}>
                <div className="row gap12">
                  <div className="feature-ic" style={{ width: 38, height: 38, background: "var(--fill)" }}>
                    <Icon n={iconFor(t.type)} s={17} c="var(--muted)" />
                  </div>
                  <div className="col">
                    <span className="b6 t14">{t.narration || humanizeType(t.type)}</span>
                    <span className="muted t12">
                      {[t.provider, t.createdDate ? new Date(t.createdDate).toLocaleString() : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                </div>
                <div className="col gap6" style={{ alignItems: "flex-end" }}>
                  <span className="b7 t14">{formatMoney(t.amount, t.currency)}</span>
                  <span className={statusChipClass(t.status)} style={{ padding: "3px 8px", fontSize: 11 }}>
                    {t.status ?? "Unknown"}
                  </span>
                  {isReverifiable(t) && <ReverifyButton reference={t.reference as string} />}
                </div>
              </div>
              {i < transactions.length - 1 && <hr className="divider" />}
            </div>
          ))}
          <InfiniteLoader onLoadMore={fetchNextPage} hasMore={hasNextPage} isLoading={isFetchingNextPage} />
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div className="b7" style={{ marginBottom: 14 }}>Payment methods</div>
          <div className="row between hair" style={{ padding: "12px 14px", borderRadius: 12, marginBottom: 10 }}>
            <div className="row gap10"><Icon n="wallet" s={18} /><span className="t14 b6">Visa ·· 6411</span></div>
            <span className="chip-mint">Default</span>
          </div>
          <div className="row between hair" style={{ padding: "12px 14px", borderRadius: 12, marginBottom: 14 }}>
            <div className="row gap10"><Icon n="dollar" s={18} /><span className="t14 b6">Paystack</span></div>
            <span className="muted t12">Connected</span>
          </div>
          <button className="btn btn-ghost btn-block btn-sm" onClick={() => S.toast("Card form opens here — Paystack tokenised, we never store PANs")}>
            <Icon n="plus" s={15} />Add method
          </button>
        </div>
      </div>
    </div>
  );
}
