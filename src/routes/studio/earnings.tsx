// src/routes/studio/earnings.tsx
//
// Real-ified against finance-service's GET wallet + GET wallet/transactions
// (see src/hooks/useFinance.ts). The old "Revenue by source" breakdown
// (Subscriptions/Live gifts/PPV/Tips, with invented percentages) has no
// backing field anywhere in the spec — WalletRs has no per-category split —
// so it's replaced with the real wallet summary instead of a guess.
//
// "Fund wallet" (POST finances/payments, purpose: "DEPOSIT") lets a creator
// top up their available balance directly — confirmed from finances/docs:
// DEPOSIT is a real TransactionType the spec already supports (reverify-
// button.tsx already treats it as reverifiable), it just had no initiating
// UI anywhere before this. See DepositModal in components/modals.tsx.

import { useAppStore } from "@/lib/core";
import { Icon } from "@/lib/ui";
import { useWallet, useWalletTransactions, type TransactionRs } from "@/hooks/useFinance";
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

export default function EarningsPage() {
  const S = useAppStore();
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

  return (
    <div className="content">
      <div className="row between wrap" style={{ marginBottom: 20, gap: 12 }}>
        <div className="col gap4">
          <h1 className="display t32">Earnings</h1>
          <span className="muted">Your wallet balance and transaction history.</span>
        </div>
        <div className="row gap10">
          <button className="btn btn-ghost" onClick={() => S.openModal("deposit")}>
            <Icon n="plus" s={16} />
            Fund wallet
          </button>
          <button className="btn btn-grad" onClick={() => S.openModal("payout")}>
            <Icon n="dollar" s={16} />
            Withdraw
          </button>
        </div>
      </div>
      <div className="grid grail-14 gap16">
        <div className="card" style={{ padding: 22 }}>
          <span className="up muted">Available balance</span>
          <div className="statnum mint" style={{ fontSize: 44, margin: "12px 0 4px" }}>
            {formatMoney(wallet?.availableBalance, wallet?.currency)}
          </div>
          <button className="btn btn-blue btn-block" style={{ marginTop: 16 }} onClick={() => S.openModal("payout")}>
            Withdraw now
          </button>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div className="b7" style={{ marginBottom: 16 }}>Wallet summary</div>
          <div className="row between t14" style={{ marginBottom: 12 }}>
            <span className="muted">Total balance</span>
            <span className="b7">{formatMoney(wallet?.balance, wallet?.currency)}</span>
          </div>
          <div className="row between t14" style={{ marginBottom: 12 }}>
            <span className="muted">Reserved (pending/held)</span>
            <span className="b7">{formatMoney(wallet?.reservedAmount, wallet?.currency)}</span>
          </div>
          <div className="row between t14">
            <span className="muted">Coin balance</span>
            <span className="b7 amber">{(wallet?.coinBalance ?? 0).toLocaleString()} coins</span>
          </div>
        </div>
      </div>
      <div className="card" style={{ padding: 0, overflow: "hidden", marginTop: 16 }}>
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
                  <Icon n="dollar" s={17} c="var(--muted)" solid />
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
    </div>
  );
}
