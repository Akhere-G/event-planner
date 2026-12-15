import { mockApi } from "../../../test-utils/mockApi";
import type { Day, Event } from "../types";
import { TRIP_ID, ok, trip } from "../../../test-utils/tripFixtures";

export {
  TRIP_ID,
  TRIP_PATH,
  TRIP_ROUTE,
  ok,
  trip,
} from "../../../test-utils/tripFixtures";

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
