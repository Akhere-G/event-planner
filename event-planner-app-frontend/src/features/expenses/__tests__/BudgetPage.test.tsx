import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setCredentials } from "../../auth/services/authSlice";
import { mockApi } from "../../../test-utils/mockApi";
import {
  createTestStore,
  renderWithProviders,
} from "../../../test-utils/renderWithProviders";
import { TRIP_ID, ok, trip } from "../../../test-utils/tripFixtures";
import BudgetPage from "../components/BudgetPage";
import type { Balances, Expense } from "../types";

const dinner: Expense = {
  id: 1,
  itineraryId: TRIP_ID,
  description: "Dinner at the harbour",
  category: "food",
  amount: 50,
  currency: "GBP",
  amountGbp: 50,
  fxRate: 1,
  spentOn: "2026-08-01",
  paidById: 5,
  paidBy: { id: 5, username: "sam" },
  splitType: "even_all",
  shares: [],
  createdById: 5,
};

const balances: Balances = {
  totalSpentGbp: 50,
  balances: [
    { userId: 5, username: "sam", netGbp: 25 },
    { userId: 6, username: "kit", netGbp: -25 },
  ],
  transfers: [{ fromUserId: 6, toUserId: 5, amountGbp: 25 }],
};

function renderPage(expenses: unknown, role = "admin") {
  mockApi({
    [`GET /itineraries/${TRIP_ID}/expenses`]: expenses,
    [`GET /itineraries/${TRIP_ID}/expenses/balances`]: ok(balances),
    [`GET /itineraries/${TRIP_ID}/expenses/settlements`]: ok([]),
    [`GET /itineraries/${TRIP_ID}/events`]: ok({ events: [] }),
  });
  const store = createTestStore();
  store.dispatch(setCredentials({ id: 5 }));
  renderWithProviders(
    <BudgetPage trip={trip(role, { budgetAmountGbp: 200 })} />,
    { store },
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("BudgetPage", () => {
  it("leads with what has been spent against the budget", async () => {
    renderPage(ok([dinner]));

    const budget = await screen.findByRole("region", { name: "Budget" });
    expect(budget).toHaveTextContent("£50.00spent of £200.00");
    expect(budget).toHaveTextContent("£150.00 left · 25% used");
    expect(within(budget).getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "25",
    );
    expect(budget).toHaveTextContent("food£50.00");
  });

  it("shows who owes whom and the suggested payment", async () => {
    renderPage(ok([dinner]));

    const panel = await screen.findByRole("region", { name: "Balances" });
    expect(await within(panel).findByText("sam")).toBeInTheDocument();
    expect(panel).toHaveTextContent("samis owed£25.00");
    expect(panel).toHaveTextContent("kitowes£25.00");
    expect(
      within(panel).getByRole("button", { name: "Mark paid" }),
    ).toBeInTheDocument();
  });

  it("lists each expense with its menu", async () => {
    renderPage(ok([dinner]));

    const expenses = await screen.findByRole("region", { name: "Expenses" });
    expect(expenses).toHaveTextContent(
      "1 AugDinner at the harbourfood · Paid by sam£50.00",
    );
    await userEvent.click(
      within(expenses).getByRole("button", {
        name: "Dinner at the harbour options",
      }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "Edit" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Delete" }),
    ).toBeInTheDocument();
  });

  it("invites the first expense and hides balances until there is one", async () => {
    renderPage(ok([]));

    expect(
      await screen.findByRole("heading", { name: "No expenses yet" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add expense" })).toBeVisible();
    expect(
      screen.queryByRole("region", { name: "Balances" }),
    ).not.toBeInTheDocument();
  });

  it("hides adding an expense from a viewer", async () => {
    renderPage(ok([]), "viewer");

    await screen.findByRole("heading", { name: "No expenses yet" });
    expect(
      screen.queryByRole("button", { name: "Add expense" }),
    ).not.toBeInTheDocument();
  });

  it("retries a failed load", async () => {
    let calls = 0;
    renderPage(() => {
      calls += 1;
      return calls === 1 ? new Response("{}", { status: 500 }) : ok([dinner]);
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load the budget",
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText("Dinner at the harbour"),
    ).toBeInTheDocument();
  });
});
