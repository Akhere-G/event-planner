import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../../../test-utils/renderWithProviders";
import EventList from "../components/EventList";
import type { Event } from "../types";
import { TRIP_PATH, TRIP_ROUTE, event, mockTripApi } from "./tripPageFixtures";

function renderList(events: Event[]) {
  mockTripApi("viewer", events);
  renderWithProviders(<EventList events={events} />, {
    route: TRIP_ROUTE,
    path: TRIP_PATH,
  });
}

describe("EventList", () => {
  it("puts directions between each event and the next", async () => {
    renderList([event(1), event(2), event(3)]);

    expect(
      await screen.findAllByRole("button", { name: "Directions" }),
    ).toHaveLength(2);
  });

  it("has no directions for a single event", async () => {
    renderList([event(1)]);

    expect((await screen.findAllByText("Event 1")).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: "Directions" }),
    ).not.toBeInTheDocument();
  });

  it("says when nothing is planned", () => {
    renderList([]);

    expect(screen.getByText("Nothing planned yet.")).toBeInTheDocument();
  });
});
