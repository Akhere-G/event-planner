import { screen, within } from "@testing-library/react";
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
import AccommodationPage from "../components/AccommodationPage";
import type { Accommodation } from "../types";
import { accommodation } from "./fixtures";

vi.mock("../components/AccommodationForm", () => ({
  default: () => <form aria-label="Accommodation form" />,
}));

const bounds = { north: 1, south: 0, east: 1, west: 0 };
const ACCOMMODATIONS = `GET /itineraries/${TRIP_ID}/accommodations`;

function renderPage(role: string, response: unknown) {
  const api = mockApi({
    [ACCOMMODATIONS]: response,
    [`GET /itineraries/${TRIP_ID}`]: ok(trip(role)),
  });
  renderWithProviders(
    <AccommodationPage trip={trip(role)} cityBounds={bounds} />,
    { route: TRIP_ROUTE, path: TRIP_PATH },
  );
  return api;
}

const sintra = accommodation(2, {
  name: "Casa do Valle",
  startDate: "2026-08-03",
  endDate: "2026-08-04",
});
const alfama = accommodation(1, {
  name: "Memmo Alfama",
  startDate: "2026-08-01",
  endDate: "2026-08-03",
});

afterEach(() => vi.unstubAllGlobals());

describe("AccommodationPage", () => {
  it("lists accommodation in check-in order with nights and check-out", async () => {
    renderPage("viewer", ok([sintra, alfama] satisfies Accommodation[]));

    await screen.findByText("Memmo Alfama");
    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^Sat 12 nights.*Memmo Alfama/),
      "Mon 3Check out",
      expect.stringMatching(/^Mon 31 night.*Casa do Valle/),
      "Tue 4Check out",
    ]);
    expect(screen.getByText("3 nights")).toBeInTheDocument();
  });

  it("lets an editor add accommodation but not a viewer", async () => {
    renderPage("editor", ok([alfama]));

    await userEvent.click(
      await screen.findByRole("button", { name: "Add accommodation" }),
    );
    expect(
      screen.getByRole("form", { name: "Accommodation form" }),
    ).toBeInTheDocument();
  });

  it("hides the add button from a viewer", async () => {
    renderPage("viewer", ok([alfama]));

    await screen.findByText("Memmo Alfama");
    expect(
      screen.queryByRole("button", { name: "Add accommodation" }),
    ).not.toBeInTheDocument();
  });

  it("invites an editor to add the first accommodation", async () => {
    renderPage("editor", ok([]));

    expect(
      await screen.findByRole("heading", { name: "No accommodation yet" }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Add accommodation" }),
    );
    expect(
      screen.getByRole("form", { name: "Accommodation form" }),
    ).toBeInTheDocument();
  });

  it("retries a failed load", async () => {
    let calls = 0;
    renderPage("viewer", () => {
      calls += 1;
      return calls === 1 ? new Response("{}", { status: 500 }) : ok([alfama]);
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load accommodation",
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Memmo Alfama")).toBeInTheDocument();
  });
});
