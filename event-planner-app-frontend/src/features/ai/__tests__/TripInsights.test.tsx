import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi } from "../../../test-utils/mockApi";
import { renderWithProviders } from "../../../test-utils/renderWithProviders";
import type { Trip } from "../../trips/types";
import TripInsights from "../components/TripInsights";

const trip = { id: 7, destination: "Lisbon" } as Trip;
const tips = [
  { title: "Ride Tram 28 early", content: "Queues build from 10:00." },
  { title: "Carry some cash", content: "Smaller tascas take cards above €10." },
];

const ok = (data: unknown) => ({ success: true, data, message: "" });

afterEach(() => vi.unstubAllGlobals());

describe("TripInsights", () => {
  it("lists the tips in order under the destination", async () => {
    mockApi({ "GET /ai/insights/7": ok(tips) });
    renderWithProviders(<TripInsights trip={trip} />);

    const items = await screen.findAllByRole("listitem");
    expect(items[0]).toHaveTextContent("1Ride Tram 28 early");
    expect(items[1]).toHaveTextContent("2Carry some cash");
    expect(
      screen.getByRole("heading", { name: "Tips for Lisbon" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2 tips")).toBeInTheDocument();
  });

  it("says the tips are being written while they load", () => {
    mockApi({ "GET /ai/insights/7": () => new Promise(() => {}) });
    renderWithProviders(<TripInsights trip={trip} />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Writing tips for Lisbon…",
    );
  });

  it("offers another go when no tips come back", async () => {
    const { requests } = mockApi({ "GET /ai/insights/7": ok([]) });
    renderWithProviders(<TripInsights trip={trip} />);

    expect(
      await screen.findByRole("heading", { name: "No tips this time" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(requests).toHaveLength(2);
  });

  it("explains a failed load and retries it", async () => {
    let calls = 0;
    mockApi({
      "GET /ai/insights/7": () => {
        calls += 1;
        return calls === 1 ? new Response("{}", { status: 500 }) : ok(tips);
      },
    });
    renderWithProviders(<TripInsights trip={trip} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load tips",
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ride Tram 28 early")).toBeInTheDocument();
  });
});
