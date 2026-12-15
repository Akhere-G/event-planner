import { useState } from "react";
import { ArrowRight, HandCoins } from "lucide-react";
import { useSelector } from "react-redux";
import { StateGate } from "../../../components";
import type { RootState } from "../../../store";
import type { Trip } from "../../trips/types";
import { canUserEdit, getAvatarColor, isAdmin } from "../../users/utils";
import { useGetBalancesQuery } from "../services/expenseApiSlice";
import type { Transfer } from "../types";
import { formatGbp } from "../utils";
import SettlementModal from "./SettlementModal";

const balanceLabel = (netGbp: number) => {
  if (netGbp > 0) return "is owed";
  return netGbp < 0 ? "owes" : "settled";
};

export default function BalancesPanel({ trip }: { trip: Trip }) {
  const userId = useSelector((state: RootState) => state.auth.userId);
  const { data, isLoading, isError, refetch } = useGetBalancesQuery(trip.id);
  const [settling, setSettling] = useState<{ suggestion?: Transfer } | null>(
    null,
  );

  const balances = data?.data;
  const canMarkPaid = (t: Transfer) =>
    canUserEdit(trip.role) && (isAdmin(trip.role) || t.fromUserId === userId);
  const nameOf = (id: number) =>
    balances?.balances.find((b) => b.userId === id)?.username ?? "Unknown";

  return (
    <section aria-label="Balances" className="flex flex-col gap-3">
      <div className="section-head">
        <h2>Balances</h2>
        {canUserEdit(trip.role) && (
          <button
            type="button"
            className="btn-secondary btn-sm ml-auto"
            onClick={() => setSettling({})}
          >
            <HandCoins size={14} aria-hidden="true" />
            Record payment
          </button>
        )}
      </div>
      <StateGate
        loadingStateProps={{
          isLoading,
          customSkeleton: <span className="skeleton block h-14" />,
        }}
        errorStateProps={{
          isError,
          message: "Couldn't load balances",
          onRetry: refetch,
        }}
        emptyStateProps={{
          isEmpty: !!balances && balances.totalSpentGbp === 0,
          message: "No expenses yet, so nobody owes anything.",
        }}
      >
        <ul className="grid gap-2 sm:grid-cols-2">
          {balances?.balances.map((b) => (
            <li
              key={b.userId}
              className="flex items-center gap-2.5 rounded-lg bg-surface-muted px-3 py-2.5 text-sm"
            >
              <span
                aria-hidden="true"
                style={{ backgroundColor: getAvatarColor(b.userId) }}
                className="grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold text-text-inverse"
              >
                {b.username.charAt(0).toUpperCase()}
              </span>
              {b.username}
              <span className="ml-auto text-right text-[13px] text-text-secondary">
                {balanceLabel(b.netGbp)}
                {b.netGbp !== 0 && (
                  <b
                    className={`block text-sm tabular-nums ${b.netGbp > 0 ? "text-success" : "text-error"}`}
                  >
                    {formatGbp(Math.abs(b.netGbp))}
                  </b>
                )}
              </span>
            </li>
          ))}
        </ul>
        <h3 className="text-[13px] font-semibold text-text-secondary">
          Suggested payments
        </h3>
        {balances?.transfers.length === 0 ? (
          <p className="text-sm text-text-secondary">Everyone is settled up.</p>
        ) : (
          <ul className="divide-y divide-surface-border">
            {balances?.transfers.map((t) => (
              <li
                key={`${t.fromUserId}-${t.toUserId}`}
                className="flex items-center gap-2.5 py-2.5 text-sm"
              >
                {nameOf(t.fromUserId)}
                <ArrowRight
                  size={14}
                  className="text-text-secondary"
                  aria-label="pays"
                />
                {nameOf(t.toUserId)}
                <span className="ml-auto font-semibold tabular-nums">
                  {formatGbp(t.amountGbp)}
                </span>
                {canMarkPaid(t) && (
                  <button
                    type="button"
                    className="btn-menu btn-sm text-brand-primary"
                    onClick={() => setSettling({ suggestion: t })}
                  >
                    Mark paid
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </StateGate>
      {settling && (
        <SettlementModal
          open
          onOpenChange={(open) => !open && setSettling(null)}
          trip={trip}
          suggestion={settling.suggestion}
        />
      )}
    </section>
  );
}
