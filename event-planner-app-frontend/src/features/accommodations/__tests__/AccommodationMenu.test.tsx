import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi } from "../../../test-utils/mockApi";
import { renderWithProviders } from "../../../test-utils/renderWithProviders";
import { TRIP_ID, ok, trip } from "../../../test-utils/tripFixtures";
import AccommodationMenu from "../components/AccommodationMenu";
import { accommodation } from "./fixtures";

const hotel = accommodation(3, { name: "Memmo Alfama" });

async function openMenu(role: string, onDeleted = vi.fn()) {
  const api = mockApi({
    [`DELETE /itineraries/${TRIP_ID}/accommodations/3`]: ok(null),
  });
  renderWithProviders(
    <AccommodationMenu
      trip={trip(role)}
      accommodation={hotel}
      onDeleted={onDeleted}
    />,
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Memmo Alfama options" }),
  );
  return api;
}

afterEach(() => vi.unstubAllGlobals());

describe("AccommodationMenu", () => {
  it("gives a viewer only the read-only actions", async () => {
    await openMenu("viewer");

    expect(
      await screen.findByRole("menuitem", { name: "Copy address" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Open in Maps" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Edit" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Delete" }),
    ).not.toBeInTheDocument();
  });

  it("copies the address", async () => {
    const writeText = vi.fn();
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    await openMenu("viewer");

    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Copy address" }),
    );
    expect(writeText).toHaveBeenCalledWith("3 Rua Augusta, Lisbon");
  });

  it("deletes the accommodation once confirmed", async () => {
    const onDeleted = vi.fn();
    const { requests } = await openMenu("editor", onDeleted);

    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete accommodation" }),
    );

    await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
    expect(requests).toContainEqual(
      expect.objectContaining({
        method: "DELETE",
        path: `/itineraries/${TRIP_ID}/accommodations/3`,
      }),
    );
  });
});
