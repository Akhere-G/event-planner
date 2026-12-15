import { mockApi } from "../../../test-utils/mockApi";
import type { Day, Event } from "../types";

export const TRIP_ID = 5;
export const TRIP_ROUTE = `/trips/${TRIP_ID}`;
export const TRIP_PATH = "/trips/:tripId";

export function trip(role: string) {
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
  };
}

export function event(id: number, overrides: Partial<Event> = {}): Event {
  return {
    id,
    name: `Event ${id}`,
    address: `${id} Rue de Rivoli, Paris`,
    latitude: 48.86,
    longitude: 2.33,
    startAt: "2026-08-01T08:00:00Z",
    endAt: "2026-08-01T10:00:00Z",
    category: "sightseeing",
    description: "Book ahead",
    imageUrl: "https://example.com/photo.jpg",
    ...overrides,
  };
}

export function day(events: Event[], overrides: Partial<Day> = {}): Day {
  return {
    date: "2026-08-01",
    day: 1,
    events,
    show: true,
    isOpen: true,
    ...overrides,
  };
}

const ok = (data: unknown) => ({ success: true, message: "ok", data });

/** Answers every request the trip page's day and event components make. */
export function mockTripApi(role: string, events: Event[] = []) {
  return mockApi({
    [`GET /itineraries/${TRIP_ID}`]: ok(trip(role)),
    [`GET /itineraries/${TRIP_ID}/events`]: ok({ events }),
    [`GET /itineraries/${TRIP_ID}/accommodations`]: ok([]),
    [`GET /itineraries/${TRIP_ID}/flights`]: ok([]),
    [`GET /itineraries/${TRIP_ID}/ai-tasks`]: ok([]),
    [`GET /itineraries/${TRIP_ID}/ai-tasks/pending`]: ok([]),
    [`GET /itineraries/${TRIP_ID}/preferences`]: ok(null),
  });
}
