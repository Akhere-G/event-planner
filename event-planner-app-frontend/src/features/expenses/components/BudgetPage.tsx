import { useState } from "react";
import { Plus, Receipt } from "lucide-react";
import { EmptyState, StateGate } from "../../../components";
import type { Trip } from "../../trips/types";
import { canUserEdit } from "../../users/utils";
import { useGetExpensesQuery } from "../services/expenseApiSlice";
import BalancesPanel from "./BalancesPanel";
import BudgetSkeleton from "./BudgetSkeleton";
import BudgetSummary from "./BudgetSummary";
import ExpenseList from "./ExpenseList";
import ExpenseModal from "./ExpenseModal";
import PaymentsList from "./PaymentsList";

export default function BudgetPage({ trip }: { trip: Trip }) {
  const { data, isLoading, isError, refetch } = useGetExpensesQuery(trip.id);
  const [isAdding, setIsAdding] = useState(false);
  const expenses = data?.data ?? [];
  const canEdit = canUserEdit(trip.role);
  const openForm = () => setIsAdding(true);

  return (
    <StateGate
      loadingStateProps={{ isLoading, customSkeleton: <BudgetSkeleton /> }}
      containerClasses="card"
      errorStateProps={{
        isError,
        message: "Couldn't load the budget",
        description:
          "Check your connection and try again. No expenses have been lost.",
        onRetry: refetch,
      }}
    >
      <div className="flex flex-col gap-4 pb-4">
        <BudgetSummary trip={trip} expenses={expenses} />

        {expenses.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Receipt}
              message="No expenses yet"
              description="Add what the group spends, who paid and how to split it. Balances and suggested payments work themselves out."
              actions={
                canEdit
                  ? [
                      {
                        text: "Add expense",
                        icon: Plus,
                        className: "btn-primary",
                        onClick: openForm,
                      },
                    ]
                  : []
              }
            />
          </div>
        ) : (
          <>
            <BalancesPanel trip={trip} />
            <section aria-label="Expenses" className="card flex flex-col gap-1">
              <div className="section-head">
                <h2>Expenses</h2>
                <span className="text-sm text-text-secondary tabular-nums">
                  {expenses.length}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    className="btn-primary btn-sm ml-auto"
                    onClick={openForm}
                  >
                    <Plus size={14} aria-hidden="true" />
                    Add expense
                  </button>
                )}
              </div>
              <ExpenseList trip={trip} expenses={expenses} />
            </section>
            <PaymentsList trip={trip} />
          </>
        )}

        {isAdding && (
          <ExpenseModal open onOpenChange={setIsAdding} trip={trip} />
        )}
      </div>
    </StateGate>
  );
}
