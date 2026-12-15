import { useState } from "react";
import { MoreVertical, Pencil, Trash2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { useSelector } from "react-redux";
import { ConfirmModal } from "../../../components";
import type { RootState } from "../../../store";
import { BASE_CURRENCY } from "../../currency/constants";
import useTripEvents from "../../events/hooks/useTripEvents";
import type { Trip } from "../../trips/types";
import useDeleteExpense from "../hooks/useDeleteExpense";
import type { Expense } from "../types";
import { canChangeExpense, formatCurrency, formatGbp } from "../utils";
import ExpenseModal from "./ExpenseModal";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu";

export default function ExpenseList({
  trip,
  expenses,
}: {
  trip: Trip;
  expenses: Expense[];
}) {
  const userId = useSelector((state: RootState) => state.auth.userId);
  const { events } = useTripEvents(trip.id);
  const { remove } = useDeleteExpense(trip.id);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);

  const canChange = (expense: Expense) =>
    canChangeExpense(trip.role, userId, expense);

  const linkedName = (expense: Expense) =>
    events.find((e) => e.id === expense.eventId)?.name;

  const handleDelete = async () => {
    if (!deleting) return;
    if (await remove(deleting.id)) setDeleting(null);
  };

  return (
    <>
      <ul className="flex flex-col divide-y divide-surface-border">
        {expenses.map((expense) => (
          <li
            key={expense.id}
            className="grid grid-cols-[52px_minmax(0,1fr)_auto_32px] items-center gap-3 py-3"
          >
            <time
              dateTime={expense.spentOn}
              className="text-[13px] text-text-secondary tabular-nums"
            >
              {format(parseISO(expense.spentOn), "d MMM")}
            </time>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold">
                {expense.description}
              </h3>
              <p className="text-[13px] text-text-secondary">
                <span className="capitalize">{expense.category}</span> · Paid by{" "}
                {expense.paidBy?.username ?? "someone"}
                {linkedName(expense) ? ` · ${linkedName(expense)}` : ""}
              </p>
            </div>
            <div className="text-right">
              <span className="font-semibold tabular-nums">
                {formatCurrency(expense.amount, expense.currency)}
              </span>
              {expense.currency !== BASE_CURRENCY && (
                <p className="text-xs text-text-secondary tabular-nums">
                  {formatGbp(expense.amountGbp)}
                </p>
              )}
            </div>
            {canChange(expense) && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`${expense.description} options`}
                  className="btn-menu p-1.5 text-text-secondary"
                >
                  <MoreVertical size={16} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-36">
                  <DropdownMenuItem
                    onClick={() => setEditing(expense)}
                    className="flex items-center gap-2"
                  >
                    <Pencil size={16} />
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setDeleting(expense)}
                    className="flex items-center gap-2 text-error"
                  >
                    <Trash2 size={16} />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </li>
        ))}
      </ul>
      {editing && (
        <ExpenseModal
          open
          onOpenChange={(open) => !open && setEditing(null)}
          trip={trip}
          expense={editing}
        />
      )}
      {deleting && (
        <ConfirmModal
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          title={`Delete '${deleting.description}'`}
          confirmAction={handleDelete}
        />
      )}
    </>
  );
}
