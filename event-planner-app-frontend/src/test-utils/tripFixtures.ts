import type { Trip } from "../features/trips/types";

export const TRIP_ID = 5;
export const TRIP_ROUTE = `/trips/${TRIP_ID}`;
export const TRIP_PATH = "/trips/:tripId";

export function trip(role: string, overrides: Partial<Trip> = {}): Trip {
  return {
    id: TRIP_ID,
    name: "Paris",
    destination: "Paris",
    timezone: "Europe/Paris",
    role,
    startDate: "2026-08-01",
    endDate: "2026-08-03",
    latitude: 0,
    longitude: 0,
    createdAt: "2026-01-01T00:00:00Z",
    anonymousAccessCode: null,
    backgroundImageUrl: null,
    backgroundImageCreditName: null,
    backgroundImageCreditUrl: null,
    ...overrides,
  };
}

/** The backend's success envelope around `data`. */
export const ok = (data: unknown) => ({ success: true, message: "ok", data });
