import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createTestStore,
  renderWithProviders,
} from "../../../test-utils/renderWithProviders";
import { setEventViewMode } from "../service/eventViewSlice";
import EventCard from "../components/EventCard";
import type { EventViewMode } from "../service/eventViewSlice";
import { TRIP_PATH, TRIP_ROUTE, event, mockTripApi } from "./tripPageFixtures";

const louvre = event(1, {
  name: "Louvre visit",
  address: "Rue de Rivoli, Paris",
  description: "Book ahead",
});

const eiffel = event(2, {
  name: "Eiffel Tower",
  address: "Port de la Bourdonnais, Paris",
});

async function renderCard(
  role: string,
  view: EventViewMode = "detailed",
  store = createTestStore(),
) {
  mockTripApi(role, [louvre, eiffel]);
  store.dispatch(setEventViewMode(view));
  renderWithProviders(<EventCard event={louvre} next={eiffel} />, {
    store,
    route: TRIP_ROUTE,
    path: TRIP_PATH,
  });
  return screen.findByRole("button", { name: "Louvre visit options" });
}

describe("EventCard", () => {
  it("gives an editor every action in the event's menu", async () => {
    await userEvent.click(await renderCard("editor"));

    for (const name of [
      "View",
      "Copy address",
      "Open in Maps",
      "Directions to Eiffel Tower",
      "Edit",
      "Delete",
    ]) {
      expect(await screen.findByRole("menuitem", { name })).toBeInTheDocument();
    }
  });

  it("gives a viewer only the read-only actions", async () => {
    await userEvent.click(await renderCard("viewer"));

    expect(
      await screen.findByRole("menuitem", { name: "Copy address" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Edit" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Delete" }),
    ).not.toBeInTheDocument();
  });

  it("lets an editor change the times but not a viewer", async () => {
    await renderCard("editor");
    expect(screen.getAllByTitle("Change event times")).toHaveLength(2);
  });

  it("shows a viewer the times as text", async () => {
    await renderCard("viewer");

    expect(screen.queryByTitle("Change event times")).not.toBeInTheDocument();
    expect(screen.getByTestId("event-card")).toHaveTextContent(
      /\d{2}:\d{2}.*\d{2}:\d{2}/,
    );
  });

  it("shows the place, notes and photo in the detailed view", async () => {
    await renderCard("viewer");

    expect(screen.getByText("Rue de Rivoli, Paris")).toBeInTheDocument();
    expect(screen.getAllByText("Book ahead").length).toBeGreaterThan(0);
    expect(
      screen.getByTestId("event-card").querySelector("img"),
    ).not.toBeNull();
  });

  it("keeps the compact view to one line with the photo", async () => {
    await renderCard("editor", "compact");

    expect(screen.queryByText("Rue de Rivoli, Paris")).not.toBeInTheDocument();
    expect(screen.queryByText("Book ahead")).not.toBeInTheDocument();
    expect(screen.getAllByTitle("Change event times")).toHaveLength(1);
    expect(
      screen.getByTestId("event-card").querySelector("img"),
    ).not.toBeNull();
  });

  it("shows walking directions to the next event on the map", async () => {
    const store = createTestStore();
    await userEvent.click(await renderCard("viewer", "detailed", store));
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: "Directions to Eiffel Tower",
      }),
    );

    expect(store.getState().map.routes).toEqual([
      { from: louvre, to: eiffel, mode: "WALKING" },
    ]);
  });
});
