import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../../test-utils/renderWithProviders";
import EventActions from "../components/EventActions";
import { TRIP_PATH, TRIP_ROUTE, event } from "./tripPageFixtures";

const from = event(1, { address: "Rue de Rivoli, Paris" });
const to = event(2, { address: "Port de la Bourdonnais, Paris" });

function renderActions() {
  return renderWithProviders(<EventActions from={from} to={to} />, {
    route: TRIP_ROUTE,
    path: TRIP_PATH,
  });
}

describe("EventActions", () => {
  it("links to Google Maps directions from one event to the next", () => {
    renderActions();

    const href = screen
      .getByRole("link", { name: "Open in Maps" })
      .getAttribute("href");
    expect(href).toContain(`origin=${encodeURIComponent(from.address)}`);
    expect(href).toContain(`destination=${encodeURIComponent(to.address)}`);
    expect(href).toContain("travelmode=walking");
  });

  it("uses the chosen travel mode in the link", async () => {
    renderActions();

    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Travel mode" }),
      "TRANSIT",
    );

    expect(screen.getByRole("link", { name: "Open in Maps" })).toHaveAttribute(
      "href",
      expect.stringContaining("travelmode=transit"),
    );
  });

  it("shows the route on the map", async () => {
    const { store } = renderActions();

    await userEvent.click(screen.getByRole("button", { name: "Directions" }));

    expect(store.getState().map.routes).toEqual([
      { from, to, mode: "WALKING" },
    ]);
  });
});
