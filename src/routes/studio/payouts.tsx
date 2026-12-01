// src/routes/studio/payouts.tsx
//
// Real-ified against finance-service's GET wallet + GET/POST finances/withdrawals
// (see src/hooks/useFinance.ts's file header). The old "Payout method" card
// and its bank-accounts modal (add/remove/default, simulated Paystack
// account-name resolution) are dropped rather than kept as decoration: there
// is no endpoint anywhere in this spec to list, save, or resolve a bank
// account against, so a "saved payout methods" UI would be showing a feature
// that doesn't exist. PayoutModal now collects bank code + account number
// directly on each withdrawal request instead, matching what WithdrawalRq
// actually takes.

import { useAppStore } from "@/lib/core";
import { Icon } from "@/lib/ui";
import {
  useWallet,
  useWithdrawalHistory,
  useInvalidateWithdrawals,
  cancelWithdrawal,
  type WithdrawalRs,
} from "@/hooks/useFinance";
import { formatMoney, statusChipClass } from "@/utils/helper";

export default function PayoutsPage() {
  const S = useAppStore();
  const { data: walletData, isLoading: walletLoading } = useWallet();
  const wallet = walletData?.data;
  const { data: historyData, isLoading: historyLoading } = useWithdrawalHistory();
  const history: WithdrawalRs[] = historyData?.data ?? [];
  const invalidateWithdrawals = useInvalidateWithdrawals();

  const handleCancel = async (reference?: string) => {
    if (!reference) return;
    try {
      await cancelWithdrawal(reference);
      invalidateWithdrawals();
      S.toast("Withdrawal cancelled", "ok");
    } catch (e: unknown) {
      S.toast(
        e instanceof Error ? e.message : "Couldn't cancel this withdrawal",
        "err",
      );
    }
  };

  return (
    <div className="content" style={{ maxWidth: 820 }}>
      <h1 className="display t32" style={{ marginBottom: 18 }}>Payouts</h1>
      <div className="card" style={{ padding: 20, marginBottom: 16, maxWidth: 360 }}>
        <span className="up muted">Available</span>
        <div className="statnum mint" style={{ margin: "10px 0 14px" }}>
          {walletLoading ? "—" : formatMoney(wallet?.availableBalance, wallet?.currency)}
        </div>
        <button className="btn btn-blue btn-block" onClick={() => S.openModal("payout")}>
          Withdraw
        </button>
      </div>
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div className="b7" style={{ padding: "14px 18px" }}>Payout history</div>
        <hr className="divider" />
        {historyLoading && (
          <div className="muted t13" style={{ padding: "14px 18px" }}>Loading…</div>
        )}
        {!historyLoading && history.length === 0 && (
          <div className="muted t13" style={{ padding: "14px 18px" }}>
            No withdrawal requests yet.
          </div>
        )}
        {history.map((w, i) => (
          <div key={w.reference ?? i}>
            <div className="row between" style={{ padding: "13px 18px" }}>
              <div className="row gap12">
                <Icon n="dollar" s={17} c="var(--mint-ink)" />
                <div className="col">
                  <span className="b6 t14">{formatMoney(w.amount, w.currency)}</span>
                  <span className="muted t12">
                    {w.destinationBankCode} ·· {w.destinationAccountNumber}
                    {w.createdDate ? ` · ${new Date(w.createdDate).toLocaleDateString()}` : ""}
                  </span>
                </div>
              </div>
              <div className="row gap8">
                <span className={statusChipClass(w.status)}>{w.status ?? "Unknown"}</span>
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: 12 }}
                  onClick={() => handleCancel(w.reference)}
                >
                  Cancel
                </button>
              </div>
            </div>
            {i < history.length - 1 && <hr className="divider" />}
          </div>
        ))}
      </div>
    </div>
  );
}
