import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi } from "../../../test-utils/mockApi";
import { renderWithProviders } from "../../../test-utils/renderWithProviders";
import { TRIP_ID, ok, trip } from "../../../test-utils/tripFixtures";
import PackingPage from "../components/PackingPage";
import type { PackingItem } from "../types";

const item = (
  id: number,
  overrides: Partial<PackingItem> = {},
): PackingItem => ({
  id,
  name: `Item ${id}`,
  category: "clothing",
  isShared: false,
  isChecked: false,
  ...overrides,
});

const ITEMS = `GET /itineraries/${TRIP_ID}/packing_items`;

function renderPage(items: unknown) {
  const api = mockApi({
    [ITEMS]: items,
    [`GET /itineraries/${TRIP_ID}/ai-tasks`]: ok([]),
    [`POST /itineraries/${TRIP_ID}/ai-tasks/generate_packing`]: ok({
      id: 1,
      type: "generate_packing",
      status: "queued",
    }),
    [`POST /itineraries/${TRIP_ID}/packing_items`]: ok(item(9)),
    [`PATCH /itineraries/${TRIP_ID}/packing_items/1`]: ok(item(1)),
  });
  renderWithProviders(<PackingPage trip={trip("editor")} />);
  return api;
}

const mine = [
  item(1, {
    name: "Rain jacket",
    isChecked: true,
    checkedBy: { id: 5, username: "sam", email: "" },
  }),
  item(2, { name: "Swimwear" }),
  item(3, { name: "Passport", category: "documents" }),
];
const group = [
  item(4, { name: "First aid kit", category: "shared", isShared: true }),
];

afterEach(() => vi.unstubAllGlobals());

describe("PackingPage", () => {
  it("shows my items by category with how many are packed", async () => {
    renderPage(ok([...mine, ...group]));

    expect(
      await screen.findByRole("button", { name: "My items 3" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Group gear 1" })).toBeVisible();
    expect(screen.getByText("1 of 3").parentElement).toHaveTextContent(
      "1 of 3 packed",
    );
    const clothing = screen.getByRole("region", { name: "Clothing" });
    expect(clothing).toHaveTextContent("Clothing1/2");
    expect(clothing).toHaveTextContent("Rain jacketPacked by sam");
    expect(screen.getByRole("region", { name: "Documents" })).toHaveTextContent(
      "Passport",
    );
    expect(screen.queryByText("First aid kit")).not.toBeInTheDocument();
  });

  it("switches to the group's gear", async () => {
    renderPage(ok([...mine, ...group]));

    await userEvent.click(
      await screen.findByRole("button", { name: "Group gear 1" }),
    );
    expect(screen.getByText("First aid kit")).toBeInTheDocument();
    expect(screen.queryByText("Rain jacket")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Group item")).toBeInTheDocument();
  });

  it("ticks an item off", async () => {
    const { requests } = renderPage(ok(mine));

    const swimwear = await screen.findByText("Swimwear");
    await userEvent.click(
      within(swimwear.closest("li") as HTMLElement).getByRole("checkbox", {
        name: "Mark complete",
      }),
    );
    await waitFor(() =>
      expect(requests).toContainEqual(
        expect.objectContaining({ method: "PATCH", body: { isChecked: true } }),
      ),
    );
  });

  it("adds an item to the list shown", async () => {
    const { requests } = renderPage(ok(mine));

    await userEvent.type(
      await screen.findByLabelText("Personal item"),
      "Sun cream",
    );
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() =>
      expect(requests).toContainEqual(
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            name: "Sun cream",
            category: "Clothing",
            isShared: false,
          }),
        }),
      ),
    );
  });

  it("offers one way to generate a list when mine is empty", async () => {
    const { requests } = renderPage(ok([]));

    expect(
      await screen.findByRole("heading", { name: "Your list is empty" }),
    ).toBeInTheDocument();
    const generate = screen.getAllByRole("button", {
      name: "Generate packing list",
    });
    expect(generate).toHaveLength(1);
    await userEvent.click(generate[0]);
    await waitFor(() =>
      expect(requests).toContainEqual(
        expect.objectContaining({
          method: "POST",
          path: `/itineraries/${TRIP_ID}/ai-tasks/generate_packing`,
        }),
      ),
    );
  });

  it("retries a failed load", async () => {
    let calls = 0;
    renderPage(() => {
      calls += 1;
      return calls === 1 ? new Response("{}", { status: 500 }) : ok(mine);
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load your packing list",
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Swimwear")).toBeInTheDocument();
  });
});
