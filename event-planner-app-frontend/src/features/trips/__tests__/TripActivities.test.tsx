import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../../test-utils/renderWithProviders";
import TripActivities from "../components/TripActivities";
import type { Trip } from "../types";
import { TRIP } from "../../aiTasks/__tests__/fixtures";

vi.mock("../../calendar/components", () => ({
  TripCalendar: () => <p>Trip calendar</p>,
}));
vi.mock("../../wishlist/components/WishlistPanel", () => ({
  default: () => null,
}));
vi.mock("../../events/components", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../events/components")>()),
  DayList: () => <p>Day list</p>,
}));

describe("TripActivities", () => {
  it("keeps the event view toggle when switching to the calendar", async () => {
    renderWithProviders(<TripActivities trip={TRIP as unknown as Trip} />);
    const eventView = () => screen.getByRole("group", { name: "Event view" });

    expect(eventView()).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Calendar" }));

    expect(screen.getByText("Trip calendar")).toBeInTheDocument();
    expect(eventView()).toBeInTheDocument();
  });
});
