import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createTestStore,
  renderWithProviders,
} from "../../../test-utils/renderWithProviders";
import { setDays } from "../../maps/service/mapSlice";
import DayCard from "../components/DayCard";
import type { Day } from "../types";
import {
  TRIP_PATH,
  TRIP_ROUTE,
  day,
  event,
  mockTripApi,
} from "./tripPageFixtures";

function renderDay(role: string, shown: Day) {
  mockTripApi(role, shown.events);
  const store = createTestStore();
  store.dispatch(setDays([shown]));
  renderWithProviders(<DayCard day={shown} canEdit={role !== "viewer"} />, {
    store,
    route: TRIP_ROUTE,
    path: TRIP_PATH,
  });
  return store;
}

async function openDayMenu() {
  await userEvent.click(screen.getByRole("button", { name: "Day 1 options" }));
}

describe("DayCard", () => {
  it("names the day and counts its events in the toggle", () => {
    renderDay("viewer", day([event(1), event(2)]));

    const toggle = screen.getByRole("button", { name: /Day 1.*2 events/ });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  it("collapses the day in the store when its toggle is used", async () => {
    const store = renderDay("viewer", day([event(1)]));

    await userEvent.click(
      screen.getByRole("button", { name: /Day 1.*1 event/ }),
    );

    expect(store.getState().map.days[0].isOpen).toBe(false);
  });

  it("keeps the day open when its menu is used", async () => {
    const store = renderDay("viewer", day([event(1)]));

    await openDayMenu();

    expect(store.getState().map.days[0].isOpen).toBe(true);
  });

  it("offers a viewer the routes but not the AI actions", async () => {
    renderDay("viewer", day([event(1)]));

    await openDayMenu();

    expect(
      await screen.findByRole("menuitem", { name: "View all routes" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Fill in day" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Optimise day" }),
    ).not.toBeInTheDocument();
  });

  it("offers an editor the AI actions too", async () => {
    renderDay("editor", day([event(1)]));

    await openDayMenu();

    expect(
      await screen.findByRole("menuitem", { name: "Fill in day" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Optimise day" }),
    ).toBeInTheDocument();
  });

  it("has no routes to show on a day without events", async () => {
    renderDay("editor", day([]));

    await openDayMenu();

    expect(
      await screen.findByRole("menuitem", { name: "View all routes" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByRole("button", { name: /Day 1.*No events/ }),
    ).toBeInTheDocument();
  });
});
