import { differenceInCalendarDays } from "date-fns";
import type { Accommodation } from "./types";

export function countNights(accommodation: Accommodation) {
  return differenceInCalendarDays(
    new Date(accommodation.endDate),
    new Date(accommodation.startDate),
  );
}
