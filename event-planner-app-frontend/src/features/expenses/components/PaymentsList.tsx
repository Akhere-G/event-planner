import { useState } from "react";
import { HandCoins, Trash2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { useSelector } from "react-redux";
import { ConfirmModal, StateGate } from "../../../components";
import type { RootState } from "../../../store";
import type { Trip } from "../../trips/types";
import useDeleteSettlement from "../hooks/useDeleteSettlement";
import { useGetSettlementsQuery } from "../services/expenseApiSlice";
import type { Settlement } from "../types";
import { canChangeSettlement, formatGbp } from "../utils";
import { canUserEdit } from "../../users/utils";
import SettlementModal from "./SettlementModal";

export default function PaymentsList({ trip }: { trip: Trip }) {
  const userId = useSelector((state: RootState) => state.auth.userId);
  const { data, isLoading, isError, refetch } = useGetSettlementsQuery(trip.id);
  const { remove } = useDeleteSettlement(trip.id);
  const [deleting, setDeleting] = useState<Settlement | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const payments = data?.data ?? [];

  const handleDelete = async () => {
    if (deleting && (await remove(deleting.id))) setDeleting(null);
  };

  return (
    <section aria-label="Payments" className="card flex flex-col gap-1">
      <div className="section-head justify-between">
        <h2>Payments</h2>
        {canUserEdit(trip.role) && (
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setIsRecording(true)}
          >
            <HandCoins size={14} aria-hidden="true" />
            Record payment
          </button>
        )}
      </div>
      <StateGate
        loadingStateProps={{
          isLoading,
          customSkeleton: <span className="skeleton block h-10" />,
        }}
        errorStateProps={{
          isError,
          message: "Couldn't load payments",
          onRetry: refetch,
        }}
        emptyStateProps={{
          isEmpty: payments.length === 0,
          message: "No payments recorded yet.",
        }}
      >
        <ul className="divide-y divide-surface-border">
          {payments.map((payment) => {
            const from = payment.fromUser?.username ?? "Someone";
            const to = payment.toUser?.username ?? "someone";
            return (
              <li
                key={payment.id}
                className="flex items-center gap-2.5 py-2.5 text-sm"
              >
                <span>
                  {from} paid {to}
                </span>
                <span className="font-semibold tabular-nums">
                  {formatGbp(payment.amountGbp)}
                </span>
                <time
                  dateTime={payment.settledOn}
                  className="ml-auto text-[13px] text-text-secondary tabular-nums"
                >
                  {format(parseISO(payment.settledOn), "d MMM")}
                </time>
                {canChangeSettlement(trip.role, userId, payment) && (
                  <button
                    type="button"
                    aria-label={`Delete payment from ${from} to ${to}`}
                    className="btn-menu p-1.5 text-text-secondary hover:text-error"
                    onClick={() => setDeleting(payment)}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </StateGate>
      {isRecording && (
        <SettlementModal open onOpenChange={setIsRecording} trip={trip} />
      )}
      {deleting && (
        <ConfirmModal
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          title={`Delete the ${formatGbp(deleting.amountGbp)} payment`}
          confirmAction={handleDelete}
        />
      )}
    </section>
  );
}
