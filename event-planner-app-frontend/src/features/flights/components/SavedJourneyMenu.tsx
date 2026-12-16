import { useState } from "react";
import { Copy, MoreVertical, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmModal } from "../../../components";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu";
import { isApiError } from "../../api/utils";
import type { Trip } from "../../trips/types";
import { useDeleteFlightMutation } from "../flightApiSlice";
import type { Flight } from "../types";
import { flightTitle, savedJourneyDetailsText } from "../utils";

interface SavedJourneyMenuProps {
  trip: Trip;
  journey: Flight[];
  label: string;
  canEdit: boolean;
}

export default function SavedJourneyMenu({
  trip,
  journey,
  label,
  canEdit,
}: SavedJourneyMenuProps) {
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleteFlight] = useDeleteFlightMutation();
  const isConnection = journey.length > 1;
  const deleteLabel = isConnection
    ? `Delete ${journey.length} flights`
    : "Delete flight";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(savedJourneyDetailsText(journey));
      toast.success("Flight details copied.");
    } catch {
      toast.error("Could not copy flight details.");
    }
  };

  const handleDelete = async () => {
    try {
      for (const flight of journey) {
        await deleteFlight({ tripId: trip.id, flightId: flight.id }).unwrap();
      }
      setIsDeleteOpen(false);
      toast.success(isConnection ? "Flights deleted." : "Flight deleted.");
    } catch (err) {
      if (isApiError(err)) return toast.error(err.data.message);
      toast.error("Could not delete the flight.");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`${label} options`}
          className="btn-menu p-1.5 text-text-secondary"
        >
          <MoreVertical size={16} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem
            onClick={handleCopy}
            className="flex items-center gap-2"
          >
            <Copy size={16} />
            Copy flight details
          </DropdownMenuItem>
          {canEdit && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setIsDeleteOpen(true)}
                className="flex items-center gap-2 text-error"
              >
                <Trash2 size={16} />
                {isConnection ? deleteLabel : "Delete"}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmModal
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title={isConnection ? "Delete flights" : "Delete flight"}
        confirmText={deleteLabel}
        confirmAction={handleDelete}
      >
        <div className="py-4">
          <p className="mb-2 text-text-primary">
            {isConnection
              ? "Delete every flight in this journey?"
              : "Are you sure you want to delete this flight?"}
          </p>
          <ul className="rounded-md bg-surface-muted p-3">
            {journey.map((flight) => (
              <li key={flight.id} className="font-semibold text-text-primary">
                {flightTitle(flight)}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-text-secondary">
            This action cannot be undone.
          </p>
        </div>
      </ConfirmModal>
    </>
  );
}
