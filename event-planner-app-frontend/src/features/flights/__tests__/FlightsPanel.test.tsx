import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi } from "../../../test-utils/mockApi";
import { renderWithProviders } from "../../../test-utils/renderWithProviders";
import { TRIP_ID, ok, trip } from "../../../test-utils/tripFixtures";
import FlightsPanel from "../components/FlightsPanel";
import { savedFlight } from "./fixtures";

vi.mock("../components/FlightSearchSection", () => ({
  default: () => <form aria-label="Search flights" />,
}));

const FLIGHTS = `GET /itineraries/${TRIP_ID}/flights`;

const toHeathrow = savedFlight(1, {
  departureAirport: "EDI",
  departureCity: "Edinburgh",
  departureAirportName: "Edinburgh Airport",
  arrivalAirport: "LHR",
  arrivalCity: "London",
  arrivalAirportName: "Heathrow Airport",
  departAt: "2026-08-01T05:10:00Z",
  arriveAt: "2026-08-01T06:35:00Z",
});
const toLisbon = savedFlight(2, {
  departAt: "2026-08-01T08:10:00Z",
  arriveAt: "2026-08-01T10:45:00Z",
});

function renderPanel(role: string, flights: unknown) {
  const api = mockApi({
    [FLIGHTS]: flights,
    [`DELETE /itineraries/${TRIP_ID}/flights/1`]: ok(null),
    [`DELETE /itineraries/${TRIP_ID}/flights/2`]: ok(null),
  });
  renderWithProviders(<FlightsPanel trip={trip(role)} />);
  return api;
}

afterEach(() => vi.unstubAllGlobals());

describe("FlightsPanel", () => {
  it("shows connecting flights as one journey from first departure to last arrival", async () => {
    renderPanel("viewer", ok([toLisbon, toHeathrow]));

    const card = await screen.findByTestId("flight-card");
    expect(card).toHaveTextContent("BA101 + BA102");
    expect(card).toHaveTextContent("06:10EDIEdinburgh");
    expect(card).toHaveTextContent("5h 35m");
    expect(card).toHaveTextContent("1 stop · LHR");
    expect(card).toHaveTextContent("11:45LISLisbon");
    expect(screen.getByText("1 journey · 2 flights")).toBeInTheDocument();
    expect(screen.getByText("Sat 1 Aug")).toBeInTheDocument();
  });

  it("expands to every leg with its airports and the layover", async () => {
    renderPanel("viewer", ok([toHeathrow, toLisbon]));

    const toggle = await screen.findByRole("button", {
      name: "Show flight & layover details",
    });
    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAccessibleName("Hide flight & layover details");
    const details = screen.getByText("Times are local to each airport.")
      .parentElement as HTMLElement;
    expect(details).toHaveTextContent("Edinburgh Airport, Edinburgh");
    expect(details).toHaveTextContent("1h 35m layover in London (LHR)");
    expect(details).toHaveTextContent("Humberto Delgado Airport, Lisbon");
  });

  it("deletes every flight in a journey once confirmed", async () => {
    const { requests } = renderPanel("editor", ok([toHeathrow, toLisbon]));

    await userEvent.click(
      await screen.findByRole("button", { name: "BA101 + BA102 options" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete 2 flights" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete 2 flights" }),
    );

    await waitFor(() =>
      expect(
        requests.filter((request) => request.method === "DELETE"),
      ).toHaveLength(2),
    );
  });

  it("hides delete from a viewer", async () => {
    renderPanel("viewer", ok([toLisbon]));

    await userEvent.click(
      await screen.findByRole("button", { name: "BA102 options" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "Copy flight details" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Delete" }),
    ).not.toBeInTheDocument();
  });

  it("invites an editor to search when there are no flights", async () => {
    renderPanel("editor", ok([]));

    expect(
      await screen.findByRole("heading", { name: "No flights yet" }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Search flights" }),
    );
    expect(
      screen.getByRole("form", { name: "Search flights" }),
    ).toBeInTheDocument();
  });

  it("retries a failed load", async () => {
    let calls = 0;
    renderPanel("viewer", () => {
      calls += 1;
      return calls === 1 ? new Response("{}", { status: 500 }) : ok([toLisbon]);
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load flights",
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("flight-card")).toBeInTheDocument();
  });
});
