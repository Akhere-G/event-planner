import { useState } from "react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { FormInput } from "../../../components";
import { isApiError } from "../../api/utils";
import { useEditTripMutation } from "../../trips/services/tripsApiSlice";
import type { Trip } from "../../trips/types";
import { isAdmin } from "../../users/utils";
import { budgetSchema, type BudgetFormValues } from "../schema";
import type { Expense } from "../types";
import {
  budgetProgress,
  formatGbp,
  spentByCategory,
  totalSpent,
} from "../utils";

export default function BudgetSummary({
  trip,
  expenses,
}: {
  trip: Trip;
  expenses: Expense[];
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editTrip, { isLoading }] = useEditTripMutation();
  const { register, handleSubmit, formState } = useForm<BudgetFormValues>({
    resolver: yupResolver(budgetSchema),
    defaultValues: { budgetAmountGbp: trip.budgetAmountGbp ?? undefined },
  });

  const spent = totalSpent(expenses);
  const budget = trip.budgetAmountGbp;
  const progress = budgetProgress(spent, budget);
  const categories = spentByCategory(expenses);

  const onSubmit = async ({ budgetAmountGbp }: BudgetFormValues) => {
    try {
      await editTrip({
        tripId: trip.id,
        updatedTrip: { budgetAmountGbp },
      }).unwrap();
      toast.success("Budget updated.");
      setIsEditing(false);
    } catch (err) {
      toast.error(
        isApiError(err) ? err.data.message : "Could not update the budget.",
      );
    }
  };

  return (
    <section aria-label="Budget" className="card flex flex-col">
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold tracking-tight tabular-nums">
          {formatGbp(spent)}
        </span>
        <span className="text-[15px] text-text-secondary tabular-nums">
          {budget ? `spent of ${formatGbp(budget)}` : "spent · no budget set"}
        </span>
        {isAdmin(trip.role) && !isEditing && (
          <button
            type="button"
            className="btn-menu btn-sm ml-auto text-text-secondary"
            onClick={() => setIsEditing(true)}
          >
            <Pencil size={14} aria-hidden="true" />
            {budget ? "Edit budget" : "Set budget"}
          </button>
        )}
      </div>

      {isEditing && (
        <form
          className="mt-3 flex items-end gap-2"
          onSubmit={handleSubmit(onSubmit)}
        >
          <FormInput
            label="Total budget (£)"
            type="number"
            step="0.01"
            min="0"
            formClassNames="flex-1"
            {...register("budgetAmountGbp")}
            errorMessage={formState.errors.budgetAmountGbp?.message}
          />
          <button
            type="submit"
            className="btn-primary h-11 px-4"
            disabled={isLoading}
          >
            {isLoading ? "Saving..." : "Save"}
          </button>
          <button
            type="button"
            className="btn-secondary h-11 px-4"
            onClick={() => setIsEditing(false)}
            disabled={isLoading}
          >
            Cancel
          </button>
        </form>
      )}

      {budget ? (
        <>
          <div
            role="progressbar"
            aria-label="Budget used"
            aria-valuenow={progress.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface-muted"
          >
            <div
              className={`${progress.isOver ? "bg-error" : "bg-brand-primary"} h-full rounded-full transition-all duration-500`}
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <p
            className={`mt-1.5 text-[13px] tabular-nums ${progress.isOver ? "text-error" : "text-text-secondary"}`}
          >
            {progress.isOver
              ? `${formatGbp(Math.abs(progress.remaining ?? 0))} over budget`
              : `${formatGbp(progress.remaining ?? 0)} left · ${progress.percent}% used`}
          </p>
        </>
      ) : null}

      {categories.length > 0 && (
        <dl className="mt-4 grid grid-cols-[96px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 text-[13px]">
          {categories.map(({ category, amount }) => (
            <div key={category} className="contents">
              <dt className="capitalize text-text-secondary">{category}</dt>
              <span className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                <span
                  className="block h-full rounded-full bg-text-secondary/60"
                  style={{ width: `${spent ? (amount / spent) * 100 : 0}%` }}
                />
              </span>
              <dd className="text-right tabular-nums">{formatGbp(amount)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
