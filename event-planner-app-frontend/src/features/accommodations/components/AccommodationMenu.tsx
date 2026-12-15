import { useState } from "react";
import { Copy, Edit2, ExternalLink, MoreVertical, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Accommodation } from "../types";
import type { Trip } from "../../trips/types";
import UpdateAccommodationModal from "./UpdateAccommodationModal";
import DeleteAccommodationModal from "./DeleteAccommodationModal";
import { useDeleteAccommodationMutation } from "../accomodationApiSlice";
import { isApiError } from "../../api/utils";
import { getCityBounds } from "../../maps/utils";
import { canUserEdit } from "../../users/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu";

interface AccommodationMenuProps {
  trip: Trip;
  accommodation: Accommodation;
  onDeleted?: () => void;
}

export default function AccommodationMenu({
  trip,
  accommodation,
  onDeleted,
}: AccommodationMenuProps) {
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteAccommodation] = useDeleteAccommodationMutation();
  const editable = canUserEdit(trip.role);

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(accommodation.address);
    toast.info("Address copied.");
  };

  const handleOpenInMaps = () => {
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(accommodation.name)},${encodeURIComponent(accommodation.address)}`,
      "_blank",
    );
  };

  const handleDeleteConfirm = async () => {
    try {
      await deleteAccommodation({
        tripId: trip.id,
        accommodationId: accommodation.id,
      }).unwrap();
      setIsDeleteModalOpen(false);
      toast.success("Successfully deleted accommodation.");
      onDeleted?.();
    } catch (err) {
      if (isApiError(err)) {
        return toast.error(err.data.message);
      }
      toast.error("Could not delete accommodation.");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`${accommodation.name} options`}
          className="btn-menu p-1.5 text-text-secondary"
        >
          <MoreVertical size={16} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem
            onClick={handleCopyAddress}
            className="flex gap-2 items-center"
          >
            <Copy size={16} />
            Copy address
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={handleOpenInMaps}
            className="flex gap-2 items-center"
          >
            <ExternalLink size={16} />
            Open in Maps
          </DropdownMenuItem>
          {editable && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setIsUpdateModalOpen(true)}
                className="flex gap-2 items-center"
              >
                <Edit2 size={16} />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setIsDeleteModalOpen(true)}
                className="flex gap-2 items-center text-error"
              >
                <Trash2 size={16} />
                Delete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {isUpdateModalOpen && (
        <UpdateAccommodationModal
          open
          onOpenChange={setIsUpdateModalOpen}
          accommodation={accommodation}
          tripId={trip.id}
          cityBounds={getCityBounds(trip)}
          tripStart={trip.startDate}
          tripEnd={trip.endDate}
        />
      )}

      <DeleteAccommodationModal
        open={isDeleteModalOpen}
        onOpenChange={setIsDeleteModalOpen}
        accommodation={accommodation}
        onConfirm={handleDeleteConfirm}
      />
    </>
  );
}
