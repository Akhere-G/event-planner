import { Fragment, type ReactNode } from "react";
import { Clock, Plane } from "lucide-react";
import { ExpenseChip } from "../../expenses/components";
import type { Trip } from "../../trips/types";
import type { Flight } from "../types";
import {
  flightDurationMinutes,
  flightExpensePrefill,
  formatDuration,
  formatFlightTime,
  layoverMinutes,
} from "../utils";

const railDot =
  "before:absolute before:-left-5.5 before:top-1.25 before:size-2 before:rounded-full before:border-2 before:border-brand-primary before:bg-surface";

function Stop({
  time,
  code,
  airportName,
  city,
}: {
  time: string;
  code: string;
  airportName: string | null;
  city: string | null;
}) {
  const place = [airportName, city].filter(Boolean).join(", ");

  return (
    <div
      className={`relative grid grid-cols-[56px_minmax(0,1fr)] gap-2.5 ${railDot}`}
    >
      <span className="text-sm font-semibold tabular-nums">{time}</span>
      <p className="text-sm">
        <span className="font-semibold">{code}</span>{" "}
        {place && (
          <span className="text-[13px] text-text-secondary">{place}</span>
        )}
      </p>
    </div>
  );
}

function Hop({ children }: { children: ReactNode }) {
  return (
    <div className="my-2 ml-16.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-text-secondary">
      {children}
    </div>
  );
}

export default function SavedJourneyDetails({
  id,
  trip,
  journey,
}: {
  id: string;
  trip: Trip;
  journey: Flight[];
}) {
  const showLegExpenses = journey.length > 1;

  return (
    <div id={id} className="rounded-xl border border-surface-border bg-surface px-4 py-3.5">
      <p className="mb-2.5 text-[13px] text-text-secondary">
        Times are local to each airport.
      </p>
      <div className="relative pl-5.5 before:absolute before:left-1.25 before:top-2.5 before:bottom-2.5 before:w-0.5 before:bg-surface-border">
        {journey.map((flight, index) => (
          <Fragment key={flight.id}>
            {index > 0 && (
              <p className="relative my-2.5 flex items-center gap-2 rounded-lg border border-dashed border-surface-border bg-surface px-2.5 py-2 text-[13px] before:absolute before:-left-5.25 before:top-1/2 before:-mt-0.75 before:size-1.5 before:rounded-full before:bg-text-secondary">
                <Clock
                  size={14}
                  className="text-text-secondary"
                  aria-hidden="true"
                />
                <span>
                  <b className="tabular-nums">
                    {formatDuration(layoverMinutes(journey[index - 1], flight))}
                  </b>{" "}
                  layover in{" "}
                  {journey[index - 1].arrivalCity ?? flight.departureAirport} (
                  {flight.departureAirport})
                </span>
              </p>
            )}
            <Stop
              time={formatFlightTime(flight.departAt, flight.departureTimezone)}
              code={flight.departureAirport}
              airportName={flight.departureAirportName}
              city={flight.departureCity}
            />
            <Hop>
              <span className="inline-flex items-center gap-1.5">
                <Plane size={14} aria-hidden="true" />
                {flight.airline}
                {flight.flightNumber}
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Clock size={14} aria-hidden="true" />
                {formatDuration(flightDurationMinutes(flight))}
              </span>
              {flight.extras.length > 0 && (
                <span>{flight.extras.join(" · ")}</span>
              )}
              {showLegExpenses && (
                <ExpenseChip
                  trip={trip}
                  expense={flight.expense}
                  prefill={flightExpensePrefill(flight)}
                />
              )}
            </Hop>
            <Stop
              time={formatFlightTime(flight.arriveAt, flight.arrivalTimezone)}
              code={flight.arrivalAirport}
              airportName={flight.arrivalAirportName}
              city={flight.arrivalCity}
            />
          </Fragment>
        ))}
      </div>
    </div>
  );
}
