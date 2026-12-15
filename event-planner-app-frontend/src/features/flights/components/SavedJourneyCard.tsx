import { useState } from "react";
import { ChevronDown, ExternalLink, Luggage } from "lucide-react";
import { ExpenseChip } from "../../expenses/components";
import type { Trip } from "../../trips/types";
import type { Flight } from "../types";
import {
  flightCardId,
  flightExpensePrefill,
  formatDuration,
  formatFlightTime,
  savedJourneyDurationMinutes,
  savedJourneyNotes,
} from "../utils";
import SavedJourneyDetails from "./SavedJourneyDetails";
import SavedJourneyMenu from "./SavedJourneyMenu";

interface SavedJourneyCardProps {
  trip: Trip;
  journey: Flight[];
  canEdit: boolean;
  isHighlighted?: boolean;
}

function Endpoint({
  time,
  code,
  city,
  align = "left",
}: {
  time: string;
  code: string;
  city: string | null;
  align?: "left" | "right";
}) {
  return (
    <div className={align === "right" ? "text-right" : ""}>
      <p className="text-[22px] font-semibold leading-tight tabular-nums">
        {time}
      </p>
      <p className="mt-0.5 text-[13px] font-semibold">{code}</p>
      {city && <p className="text-xs text-text-secondary">{city}</p>}
    </div>
  );
}

const stopsLabel = (journey: Flight[]) => {
  const stopovers = journey.slice(0, -1).map((flight) => flight.arrivalAirport);
  if (stopovers.length === 0) return "Direct";
  const count = stopovers.length === 1 ? "1 stop" : `${stopovers.length} stops`;
  return `${count} · ${stopovers.join(", ")}`;
};

const routeDot = "absolute -top-0.75 size-2 rounded-full border-2 bg-surface";

export default function SavedJourneyCard({
  trip,
  journey,
  canEdit,
  isHighlighted = false,
}: SavedJourneyCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const first = journey[0];
  const last = journey[journey.length - 1];
  const isConnection = journey.length > 1;
  const codes = journey
    .map((flight) => `${flight.airline}${flight.flightNumber}`)
    .join(" + ");
  const detailsId = `${flightCardId(first.id)}-details`;
  const toggleLabel = `${isExpanded ? "Hide" : "Show"} flight${isConnection ? " & layover" : ""} details`;
  const notes = savedJourneyNotes(journey);

  return (
    <li
      id={flightCardId(first.id)}
      data-testid="flight-card"
      className={`flex flex-col gap-3 rounded-lg py-4 transition-shadow ${isHighlighted ? "ring-2 ring-brand-primary ring-offset-4 ring-offset-surface" : ""}`}
    >
      <div className="flex items-center gap-2.5">
        {first.airlineLogo ? (
          <img
            src={first.airlineLogo}
            alt=""
            className="size-8 rounded-lg object-contain"
          />
        ) : (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-muted text-[11px] font-bold">
            {first.airline}
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold tabular-nums">{codes}</h3>
          {first.travelClass && (
            <p className="text-[13px] text-text-secondary">
              {first.travelClass}
            </p>
          )}
        </div>
        <div className="ml-auto">
          <SavedJourneyMenu
            trip={trip}
            journey={journey}
            label={codes}
            canEdit={canEdit}
          />
        </div>
      </div>

      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4">
        <Endpoint
          time={formatFlightTime(first.departAt, first.departureTimezone)}
          code={first.departureAirport}
          city={first.departureCity}
        />
        <div className="text-center text-xs text-text-secondary">
          <span className="tabular-nums">
            {formatDuration(savedJourneyDurationMinutes(journey))}
          </span>
          <div className="relative my-1.5 h-0.5 bg-surface-border">
            <span className={`${routeDot} left-0 border-brand-primary`} />
            {isConnection && (
              <span
                className={`${routeDot} left-[calc(50%-4px)] border-text-secondary`}
              />
            )}
            <span className={`${routeDot} right-0 border-brand-primary`} />
          </div>
          {stopsLabel(journey)}
        </div>
        <Endpoint
          time={formatFlightTime(last.arriveAt, last.arrivalTimezone)}
          code={last.arrivalAirport}
          city={last.arrivalCity}
          align="right"
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {first.luggage.length > 0 && (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-text-secondary">
            <Luggage size={14} aria-hidden="true" />
            {first.luggage.join(" · ")}
          </span>
        )}
        {!isConnection && (
          <ExpenseChip
            trip={trip}
            expense={first.expense}
            prefill={flightExpensePrefill(first)}
          />
        )}
        {first.purchaseUrl && (
          <a
            href={first.purchaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[13px] font-medium"
          >
            Book flight
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        )}
      </div>

      {notes.length > 0 && (
        <p className="text-[13px] text-text-secondary">{notes.join(" ")}</p>
      )}

      <div>
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={detailsId}
          onClick={() => setIsExpanded(!isExpanded)}
          className="inline-flex items-center gap-1.5 p-0 text-[13px] font-medium text-text-secondary hover:text-text-primary hover:brightness-100"
        >
          {toggleLabel}
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`transition-transform ${isExpanded ? "rotate-180" : ""}`}
          />
        </button>
      </div>
      {isExpanded && (
        <SavedJourneyDetails id={detailsId} trip={trip} journey={journey} />
      )}
    </li>
  );
}
