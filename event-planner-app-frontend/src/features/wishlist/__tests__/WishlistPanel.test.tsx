import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi } from "../../../test-utils/mockApi";
import { renderWithProviders } from "../../../test-utils/renderWithProviders";
import {
  TRIP_ID,
  TRIP_PATH,
  TRIP_ROUTE,
  ok,
  trip,
} from "../../../test-utils/tripFixtures";
import WishlistPanel from "../components/WishlistPanel";
import type { Wishlist, WishlistItem } from "../types";

const vote = (isThumbsUp: boolean, id: number) => ({
  isThumbsUp,
  user: { id, username: `user${id}`, email: "" },
});

const item = (
  id: number,
  overrides: Partial<WishlistItem> = {},
): WishlistItem => ({
  id,
  wishlistId: 1,
  name: `Place ${id}`,
  address: `${id} Rua Augusta, Lisbon`,
  isPromoted: false,
  votes: [],
  ...overrides,
});

const bars: Wishlist = {
  id: 1,
  tripId: TRIP_ID,
  name: "Bars",
  items: [
    item(1, { name: "Pensão Amor", votes: [vote(false, 2)] }),
    item(2, {
      name: "Park Bar",
      description: "Rooftop over the car park",
      votes: [vote(true, 2), vote(true, 3)],
    }),
  ],
};

function renderPanel(role: string, wishlists: unknown) {
  const api = mockApi({
    [`GET /itineraries/${TRIP_ID}`]: ok(trip(role)),
    [`GET /itineraries/${TRIP_ID}/wishlists`]: wishlists,
    [`PATCH /itineraries/${TRIP_ID}/wishlists/1`]: ok({
      ...bars,
      name: "Late bars",
    }),
  });
  renderWithProviders(
    <WishlistPanel
      tripId={TRIP_ID}
      role={role}
      startDate="2026-08-01"
      endDate="2026-08-04"
      latitude={38.7}
      longitude={-9.1}
    />,
    { route: TRIP_ROUTE, path: TRIP_PATH },
  );
  return api;
}

afterEach(() => vi.unstubAllGlobals());

describe("WishlistPanel", () => {
  it("shows each list with its count and the most-liked places first", async () => {
    renderPanel("viewer", ok([bars]));

    expect(
      await screen.findByRole("button", { name: /Bars.*2 activities/ }),
    ).toHaveAttribute("aria-expanded", "true");
    const places = await screen.findAllByRole("heading", { level: 4 });
    expect(places.map((place) => place.textContent)).toEqual([
      "Park Bar",
      "Pensão Amor",
    ]);
    expect(screen.getByText("Rooftop over the car park")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Like Park Bar" }),
    ).toHaveTextContent("2");
  });

  it("gives a viewer no list menu or way to add", async () => {
    renderPanel("viewer", ok([bars]));

    await screen.findByText("Park Bar");
    expect(
      screen.queryByRole("button", { name: "Bars options" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "New list" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add activity" }),
    ).not.toBeInTheDocument();
  });

  it("lets an editor rename a list", async () => {
    const { requests } = renderPanel("editor", ok([bars]));

    await userEvent.click(
      await screen.findByRole("button", { name: "Bars options" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Rename" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Rename list" });
    const name = within(dialog).getByLabelText("List name");
    await userEvent.clear(name);
    await userEvent.type(name, "Late bars");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(requests).toContainEqual(
        expect.objectContaining({
          method: "PATCH",
          body: { name: "Late bars" },
        }),
      ),
    );
  });

  it("says when there are no lists", async () => {
    renderPanel("editor", ok([]));

    expect(await screen.findByText("No lists yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New list" })).toBeVisible();
  });
});
