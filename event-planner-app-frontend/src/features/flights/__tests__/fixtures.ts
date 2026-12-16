import type { Flight } from "../types";

export function savedFlight(
  id: number,
  overrides: Partial<Flight> = {},
): Flight {
  return {
    id,
    itineraryId: 5,
    airline: "BA",
    flightNumber: String(100 + id),
    departureAirport: "LHR",
    arrivalAirport: "LIS",
    departureTimezone: "Europe/London",
    arrivalTimezone: "Europe/Lisbon",
    departureLatitude: 51.47,
    departureLongitude: -0.45,
    arrivalLatitude: 38.77,
    arrivalLongitude: -9.13,
    departAt: "2026-08-01T08:10:00Z",
    arriveAt: "2026-08-01T10:45:00Z",
    departureAirportName: "Heathrow Airport",
    departureCity: "London",
    arrivalAirportName: "Humberto Delgado Airport",
    arrivalCity: "Lisbon",
    travelClass: "Economy",
    luggage: ["1 cabin bag included"],
    extras: [],
    purchaseUrl: null,
    airlineLogo: null,
    notes: null,
    expense: null,
    ...overrides,
  };
}
