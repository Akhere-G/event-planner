import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../../test-utils/renderWithProviders";
import TripDetails from "../components/TripDetails";
import type { Trip } from "../types";
import { TRIP } from "../../aiTasks/__tests__/fixtures";

vi.mock("../components/TripSummary", () => ({
  default: ({ actions }: { actions?: React.ReactNode }) => actions,
}));
vi.mock("../components/TripActivities", () => ({ default: () => null }));
vi.mock("../../accommodations/components/AccommodationPage", () => ({
  default: () => null,
}));
vi.mock("../../packing/components", () => ({ PackingPage: () => null }));
vi.mock("../../flights/components/FlightsPanel", () => ({
  default: () => null,
}));
vi.mock("../../expenses/components", () => ({ BudgetPage: () => null }));
vi.mock("../../realtime", () => ({ useTripRealtime: () => undefined }));
vi.mock("../hooks/useLoadAnonTrip", () => ({
  default: () => ({ anonTrip: null }),
}));
vi.mock("../../aiTasks/components", () => ({
  ProposalsHost: () => null,
  TaskProgressCards: () => null,
  ProposalReviewModal: () => null,
}));

function renderAs(role: string) {
  renderWithProviders(
    <TripDetails {...(TRIP as unknown as Trip)} role={role} />,
  );
}

describe("TripDetails", () => {
  it.each(["admin", "editor"])("lets a %s ask the AI to edit", (role) => {
    renderAs(role);

    expect(
      screen.getByRole("button", { name: "Ask AI to edit" }),
    ).toBeInTheDocument();
  });

  it("hides the AI editing from viewers", () => {
    renderAs("viewer");

    expect(
      screen.queryByRole("button", { name: "Ask AI to edit" }),
    ).not.toBeInTheDocument();
  });

  it("marks the open tab and switches tabs", async () => {
    renderAs("viewer");

    expect(screen.getByRole("button", { name: "Activities" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await userEvent.click(screen.getByRole("button", { name: "Budget" }));

    expect(screen.getByRole("button", { name: "Budget" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Activities" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});
