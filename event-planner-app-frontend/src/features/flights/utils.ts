import { differenceInMinutes, format } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import type { ExpensePrefill } from "../expenses/types";
import type { Trip } from "../trips/types";
import type {
  Flight,
  FlightJourney,
  FlightLegCode,
  FlightOffer,
} from "./types";

export const todayDate = () => format(new Date(), "yyyy-MM-dd");

/** Searches start on the trip's first day, or today once the trip has begun. */
export const defaultDepartureDate = (trip: Trip) =>
  trip.startDate >= todayDate() ? trip.startDate : todayDate();

export const flightDepartureDate = (flight: Flight) =>
  formatInTimeZone(flight.departAt, flight.departureTimezone, "yyyy-MM-dd");

export const flightArrivalDate = (flight: Flight) =>
  formatInTimeZone(flight.arriveAt, flight.arrivalTimezone, "yyyy-MM-dd");

export const formatFlightTime = (utc: string, timeZone: string) =>
  formatInTimeZone(utc, timeZone, "HH:mm");

export const flightTitle = (flight: Flight) =>
  `${flight.airline}${flight.flightNumber} ${flight.departureAirport} → ${flight.arrivalAirport}`;

export const flightCardId = (flightId: number) => `flight-card-${flightId}`;

const placeLabel = (
  code: string,
  city?: string | null,
  name?: string | null,
) => {
  const place = city ? `${city} (${code})` : code;
  return name ? `${place}, ${name}` : place;
};

const endpointLine = (
  label: string,
  utc: string,
  timeZone: string,
  place: string,
) =>
  `${label}: ${formatInTimeZone(utc, timeZone, "EEE d MMM yyyy, HH:mm")} · ${place}`;

/** Plain text a user can paste into a message to share the flight. */
export const flightDetailsText = (flight: Flight) => {
  const lines = [
    flightTitle(flight),
    endpointLine(
      "Departs",
      flight.departAt,
      flight.departureTimezone,
      placeLabel(
        flight.departureAirport,
        flight.departureCity,
        flight.departureAirportName,
      ),
    ),
    endpointLine(
      "Arrives",
      flight.arriveAt,
      flight.arrivalTimezone,
      placeLabel(
        flight.arrivalAirport,
        flight.arrivalCity,
        flight.arrivalAirportName,
      ),
    ),
    `Duration: ${formatDuration(flightDurationMinutes(flight))}`,
  ];
  if (flight.travelClass) lines.push(`Class: ${flight.travelClass}`);
  if (flight.notes) lines.push(`Notes: ${flight.notes}`);
  return lines.join("\n");
};

/** What the Add expense form starts with for a flight that has no expense. */
export const flightExpensePrefill = (flight: Flight): ExpensePrefill => ({
  flightId: flight.id,
  description: `${flight.airline}${flight.flightNumber} · ${flight.departureAirport} → ${flight.arrivalAirport}`,
  category: "transport",
  spentOn: flightDepartureDate(flight),
});

/** A flight appears on the day it departs, and on the day it lands if that differs. */
export const getFlightsForDay = (flights: Flight[], date: string) =>
  flights.filter(
    (flight) =>
      flightDepartureDate(flight) === date ||
      flightArrivalDate(flight) === date,
  );

export const flightDurationMinutes = (flight: Flight) =>
  Math.round(
    (new Date(flight.arriveAt).getTime() -
      new Date(flight.departAt).getTime()) /
      60000,
  );

export const formatDuration = (minutes: number) =>
  `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;

export const formatGbp = (amount: number) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0,
  }).format(amount);

const stopsLabel = (stops: number) => {
  if (stops === 0) return "Direct flight";
  return stops === 1 ? "1 stop" : `${stops} stops`;
};

export const connectorLabel = (stops: number) =>
  stops === 0 ? "Non-stop" : stopsLabel(stops);

/** Where the plane changes, e.g. "Via Beijing (PEK)"; empty for a nonstop flight. */
export const journeyVia = (journey: FlightJourney) => {
  const stopovers = journey.legs
    .slice(0, -1)
    .map(
      (leg) =>
        `${leg.arrivalCity ?? leg.arrivalAirport} (${leg.arrivalAirport})`,
    );
  return stopovers.length > 0 ? `Via ${stopovers.join(", ")}` : "";
};

export const journeyFlightCodes = (journey: FlightJourney) =>
  journey.legs.map((leg) => `${leg.airline}${leg.flightNumber}`).join(" + ");

export const journeySummary = (journey: FlightJourney) =>
  [stopsLabel(journey.stops), ...journey.legs[0].luggage].join(" · ");

export const journeyLegCodes = (journey: FlightJourney): FlightLegCode[] =>
  journey.legs.map(({ airline, flightNumber }) => ({ airline, flightNumber }));

export const journeyKey = (journey: FlightJourney) =>
  journey.legs
    .map((leg) => `${leg.airline}${leg.flightNumber}@${leg.departAt}`)
    .join("|");

export const layoverMinutes = (
  arriving: Pick<FlightOffer, "arriveAt">,
  departing: Pick<FlightOffer, "departAt">,
) =>
  differenceInMinutes(
    new Date(departing.departAt),
    new Date(arriving.arriveAt),
  );

export const isLegSaved = (flights: Flight[], leg: FlightOffer) =>
  flights.some(
    (flight) =>
      flight.airline === leg.airline &&
      flight.flightNumber === leg.flightNumber &&
      new Date(flight.departAt).getTime() === new Date(leg.departAt).getTime(),
  );

export const isJourneySaved = (flights: Flight[], journey: FlightJourney) =>
  journey.legs.every((leg) => isLegSaved(flights, leg));

/** Longest wait between two saved flights that still reads as one connection. */
const MAX_LAYOVER_MINUTES = 12 * 60;

const continuesJourney = (journey: Flight[], next: Flight) => {
  const previous = journey[journey.length - 1];
  const wait = layoverMinutes(previous, next);
  return (
    previous.arrivalAirport === next.departureAirport &&
    next.arrivalAirport !== journey[0].departureAirport &&
    wait >= 0 &&
    wait <= MAX_LAYOVER_MINUTES
  );
};

/**
 * Saved flights are stored as single legs. Legs that land where the next one
 * departs, within a layover's wait, are shown together as one journey.
 */
export const groupFlightsIntoJourneys = (flights: Flight[]) => {
  const sorted = [...flights].sort(
    (a, b) => new Date(a.departAt).getTime() - new Date(b.departAt).getTime(),
  );
  const journeys: Flight[][] = [];
  for (const flight of sorted) {
    const current = journeys[journeys.length - 1];
    if (current && continuesJourney(current, flight)) {
      current.push(flight);
    } else {
      journeys.push([flight]);
    }
  }
  return journeys;
};

export const savedJourneyDetailsText = (journey: Flight[]) =>
  journey.map(flightDetailsText).join("\n\n");

export const savedJourneyDurationMinutes = (journey: Flight[]) =>
  differenceInMinutes(
    new Date(journey[journey.length - 1].arriveAt),
    new Date(journey[0].departAt),
  );

/** Each leg's own notes, once each, in flight order. */
export const savedJourneyNotes = (journey: Flight[]) => {
  const notes: string[] = [];
  for (const flight of journey) {
    if (flight.notes && !notes.includes(flight.notes)) notes.push(flight.notes);
  }
  return notes;
};

export const savedJourneyDateLabel = (journey: Flight[]) =>
  formatInTimeZone(
    journey[0].departAt,
    journey[0].departureTimezone,
    "EEE d MMM",
  );
