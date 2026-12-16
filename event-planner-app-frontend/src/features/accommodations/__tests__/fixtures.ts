import type { Accommodation } from "../types";

export function accommodation(
  id: number,
  overrides: Partial<Accommodation> = {},
): Accommodation {
  return {
    id,
    itineraryId: 5,
    name: `Hotel ${id}`,
    address: `${id} Rua Augusta, Lisbon`,
    latitude: 38.71,
    longitude: -9.14,
    startDate: "2026-08-01",
    endDate: "2026-08-03",
    imageUrl: null,
    expense: null,
    ...overrides,
  };
}
