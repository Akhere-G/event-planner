import { test, expect, type Page } from "@playwright/test";
import {
  buildTrip,
  json,
  mockApiDefaults,
  mockAuth,
  mockTrip,
} from "./helpers/api";

const events = () => [
  {
    id: 11,
    name: "Louvre visit",
    address: "Rue de Rivoli, Paris",
    latitude: 48.86,
    longitude: 2.33,
    startAt: "2026-08-01T07:30:00Z",
    endAt: "2026-08-01T10:00:00Z",
    category: "general",
    description: null,
  },
  {
    id: 12,
    name: "Seine dinner cruise",
    address: "Port de la Bourdonnais, Paris",
    latitude: 48.86,
    longitude: 2.29,
    startAt: "2026-08-01T17:00:00Z",
    endAt: "2026-08-01T19:00:00Z",
    category: "general",
    description: null,
  },
];

const eventCard = (page: Page, name: string) =>
  page.getByTestId("event-card").filter({ hasText: name });

async function openTrip(page: Page, role: string, now?: Date) {
  const stored = events();
  const deleted: number[] = [];

  await mockApiDefaults(page);
  if (now) await page.clock.setFixedTime(now);
  await mockAuth(page, { signedIn: true });
  await mockTrip(page, buildTrip({ role }));
  await page.route("**/api/itineraries/1/events", (route) =>
    route.fulfill(json({ events: stored })),
  );
  await page.route("**/api/itineraries/1/events/*", (route) => {
    const id = Number(route.request().url().split("/").pop());
    deleted.push(id);
    stored.splice(
      stored.findIndex((event) => event.id === id),
      1,
    );
    return route.fulfill(json({ deletedId: id }));
  });

  await page.goto("/trips/1");
  return { deleted };
}

test.describe("Trip events", () => {
  test("an editor sees events at their local time and can delete one", async ({
    page,
  }) => {
    const { deleted } = await openTrip(page, "editor");

    const louvre = eventCard(page, "Louvre visit");
    await expect(louvre).toContainText("9:30");
    await expect(louvre).toContainText("12:00");
    await expect(eventCard(page, "Seine dinner cruise")).toBeVisible();

    await page.getByRole("button", { name: "Louvre visit options" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page
      .getByRole("dialog", { name: "Delete 'Louvre visit'" })
      .getByRole("button", { name: "Delete" })
      .click();

    await expect(page.getByText("Event deleted!")).toBeVisible();
    await expect(eventCard(page, "Louvre visit")).toHaveCount(0);
    await expect(eventCard(page, "Seine dinner cruise")).toBeVisible();
    expect(deleted).toEqual([11]);
  });

  test("a viewer can read events but is given no way to change them", async ({
    page,
  }) => {
    await openTrip(page, "viewer");

    const louvre = eventCard(page, "Louvre visit");
    await expect(louvre).toContainText("9:30");
    await expect(page.getByTitle("Change event times")).toHaveCount(0);

    await page.getByRole("button", { name: "Louvre visit options" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Copy address" }),
    ).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Delete" })).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Edit" })).toHaveCount(0);
  });

  test("opens the first day and lets each day be collapsed and reopened", async ({
    page,
  }) => {
    await openTrip(page, "viewer");

    const firstDay = page.getByRole("button", { name: /Day 1.*2 events/ });
    await expect(firstDay).toHaveAttribute("aria-expanded", "true");
    await expect(eventCard(page, "Louvre visit")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Day 2.*No events/ }),
    ).toHaveAttribute("aria-expanded", "false");

    await firstDay.click();
    await expect(firstDay).toHaveAttribute("aria-expanded", "false");
    await expect(eventCard(page, "Louvre visit")).toBeHidden();

    await firstDay.click();
    await expect(eventCard(page, "Louvre visit")).toBeVisible();
  });

  test("puts each day's menu at the end of its row", async ({ page }) => {
    await openTrip(page, "viewer");

    const menu = page.getByRole("button", { name: "Day 1 options" });
    const row = menu.locator("xpath=..");
    const rowBox = (await row.boundingBox())!;
    const menuBox = (await menu.boundingBox())!;

    expect(rowBox.x + rowBox.width - (menuBox.x + menuBox.width)).toBeLessThan(
      2,
    );
  });

  test("opens today's day while the trip is under way", async ({ page }) => {
    await openTrip(page, "viewer", new Date("2026-08-02T10:00:00"));

    await expect(
      page.getByRole("button", { name: /Day 2.*\(Today\)/ }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByRole("button", { name: /Day 1.*2 events/ }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  test("offers directions from one event to the next", async ({ page }) => {
    await openTrip(page, "viewer");

    await page.getByRole("button", { name: "Louvre visit options" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Directions to Seine dinner cruise" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);

    await page
      .getByRole("button", { name: "Seine dinner cruise options" })
      .click();
    await expect(
      page.getByRole("menuitem", { name: "Open in Maps" }),
    ).toBeVisible();
    await expect(
      page.getByRole("menuitem", { name: /^Directions to/ }),
    ).toHaveCount(0);
  });
});
