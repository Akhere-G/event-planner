import { MapPin } from "lucide-react";
import { format } from "date-fns";
import type { Accommodation } from "../types";
import type { Trip } from "../../trips/types";
import { ExpenseChip } from "../../expenses/components";
import { PlaceImage } from "../../../components";
import AccommodationMenu from "./AccommodationMenu";
import AccommodationDescription from "./AccommodationDescription";
import { countNights } from "../utils";

const dayLabel = (date: string) => format(new Date(date), "EEE d");

const railTime =
  "absolute -left-21 w-13 text-right text-sm font-semibold tabular-nums";

export default function AccommodationTimelineItem({
  trip,
  accommodation,
}: {
  trip: Trip;
  accommodation: Accommodation;
}) {
  const nights = countNights(accommodation);

  return (
    <>
      <li className="relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 py-3 before:absolute before:-left-6 before:top-4.5 before:size-2.5 before:rounded-full before:border-2 before:border-brand-primary before:bg-surface sm:grid-cols-[minmax(0,1fr)_132px_auto]">
        <time
          dateTime={accommodation.startDate}
          className={`${railTime} top-3 leading-tight`}
        >
          {dayLabel(accommodation.startDate)}
          <small className="block text-xs font-normal text-text-secondary">
            {nights} {nights === 1 ? "night" : "nights"}
          </small>
        </time>
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold">{accommodation.name}</h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-text-secondary">
            <MapPin size={14} className="shrink-0" aria-hidden="true" />
            {accommodation.address}
          </p>
          {accommodation.description && (
            <div className="mt-2">
              <AccommodationDescription
                description={accommodation.description}
              />
            </div>
          )}
          <div className="mt-2.5 flex items-center">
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
        <PlaceImage
          src={accommodation.imageUrl}
          className="hidden h-24 w-33 rounded-lg sm:block"
        />
        <div className="col-start-2 row-start-1 sm:col-start-3">
          <AccommodationMenu trip={trip} accommodation={accommodation} />
        </div>
      </li>
      <li className="relative pb-1 text-[13px] text-text-secondary before:absolute before:-left-5.5 before:top-1/2 before:-mt-0.75 before:size-1.5 before:rounded-full before:bg-surface-border not-last:border-b not-last:border-surface-border not-last:pb-4.5">
        <time
          dateTime={accommodation.endDate}
          className={`${railTime} text-text-primary`}
        >
          {dayLabel(accommodation.endDate)}
        </time>
        Check out
      </li>
    </>
  );
}
