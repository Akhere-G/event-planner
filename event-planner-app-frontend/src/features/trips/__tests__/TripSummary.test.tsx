import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../../test-utils/renderWithProviders";
import { mockApi } from "../../../test-utils/mockApi";
import TripSummary from "../components/TripSummary";
import type { Trip } from "../types";
import { TRIP } from "../../aiTasks/__tests__/fixtures";

const ok = (data: unknown) => ({ success: true, message: "ok", data });

function renderSummary(
  role: string,
  props: Partial<React.ComponentProps<typeof TripSummary>> = {},
) {
  const trip = {
    ...TRIP,
    role,
    description: "Long lunches and museums.",
  } as unknown as Trip;
  mockApi({
    [`GET /itineraries/${trip.id}`]: ok(trip),
    [`GET /itineraries/${trip.id}/users`]: ok({ users: [] }),
    [`GET /itineraries/${trip.id}/events`]: ok({ events: [] }),
    "GET /calendar/google/status": ok({ connected: false, syncedTripIds: [] }),
  });
  renderWithProviders(<TripSummary trip={trip} isSummary {...props} />);
}

describe("TripSummary", () => {
  it("titles the trip page with the trip's name", () => {
    renderSummary("viewer");

    expect(
      screen.getByRole("heading", { level: 1, name: "Paris" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Long lunches and museums.")).toBeInTheDocument();
  });

  it("shows the actions it is given under the description", () => {
    renderSummary("editor", { actions: <button>Ask AI to edit</button> });

    expect(
      screen.getByRole("button", { name: "Ask AI to edit" }),
    ).toBeInTheDocument();
  });

  it("lets an admin edit and delete the trip from its menu", async () => {
    renderSummary("admin");

    await userEvent.click(screen.getByRole("button", { name: "Trip options" }));

    expect(
      await screen.findByRole("menuitem", { name: "Edit" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Delete" }),
    ).toBeInTheDocument();
  });

  it("gives a viewer only the exports and leaving", async () => {
    renderSummary("viewer");

    await userEvent.click(screen.getByRole("button", { name: "Trip options" }));

    expect(
      await screen.findByRole("menuitem", { name: "Export to calendar" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Leave" })).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Edit" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Delete" }),
    ).not.toBeInTheDocument();
  });

  it("has no title or menu inside an invite", () => {
    renderSummary("viewer", { isSummary: false, hideTitle: true });

    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Trip options" }),
    ).not.toBeInTheDocument();
  });
});
