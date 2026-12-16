import { MapPin, Calendar } from "lucide-react";
import type { Accommodation } from "../types";
import { formatDateRange } from "../../../utils/dateFormattors";
import { useParams } from "react-router";
import { useGetTripQuery } from "../../trips/services/tripsApiSlice";
import { ExpenseChip } from "../../expenses/components";
import { PlaceImage } from "../../../components";
import AccommodationMenu from "./AccommodationMenu";
import AccommodationDescription from "./AccommodationDescription";

interface AccommodationCardProps {
  accommodation: Accommodation;
  deleteFuncProps?: { onSuccess?: () => void };
}

export default function AccommodationCard({
  accommodation,
  deleteFuncProps,
}: AccommodationCardProps) {
  const tripId = Number(useParams().tripId);
  const { data } = useGetTripQuery(tripId);
  const trip = data?.data;

  if (!trip) return null;

  return (
    <div className="card p-0 overflow-hidden relative">
      <PlaceImage src={accommodation.imageUrl} className="w-full h-36" />
      <div className="p-4 space-y-3">
        <div className="flex-1">
          <div className="flex gap-2 justify-between">
            <h3 className="font-semibold text-text-primary text-lg">
              {accommodation.name}
            </h3>
            <AccommodationMenu
              trip={trip}
              accommodation={accommodation}
              onDeleted={deleteFuncProps?.onSuccess}
            />
          </div>
          <div className="flex items-center gap-2 text-text-secondary text-sm mt-1">
            <MapPin size={14} className="shrink-0" />
            <span>{accommodation.address}</span>
          </div>
          <div className="flex items-center gap-2 text-text-secondary text-sm mt-1">
            <Calendar size={14} />
            <span>
              {formatDateRange(accommodation.startDate, accommodation.endDate)}
            </span>
          </div>
        </div>

        {accommodation.description && (
          <AccommodationDescription description={accommodation.description} />
        )}

        <div className="flex justify-end">
          <ExpenseChip
            trip={trip}
            expense={accommodation.expense}
            prefill={{
              accommodationId: accommodation.id,
              description: accommodation.name,
              category: "lodging",
              spentOn: accommodation.startDate,
            }}
          />
        </div>
      </div>
    </div>
  );
}
