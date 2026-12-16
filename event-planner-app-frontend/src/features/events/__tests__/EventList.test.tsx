import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
  it("offers directions to the next event from every event but the last", async () => {
    renderList([event(1), event(2), event(3)]);

    await userEvent.click(
      await screen.findByRole("button", { name: "Event 2 options" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "Directions to Event 3" }),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(
      screen.getByRole("button", { name: "Event 3 options" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "Open in Maps" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: /^Directions to/ }),
    ).not.toBeInTheDocument();
  });

  it("says when nothing is planned", () => {
    renderList([]);

    expect(screen.getByText("Nothing planned yet.")).toBeInTheDocument();
  });
});
