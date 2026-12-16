import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Plus } from "lucide-react";
import StateGate from "../StateGate";

describe("StateGate", () => {
  it("shows the error with a retry that calls back", async () => {
    const onRetry = vi.fn();
    render(
      <StateGate
        errorStateProps={{
          isError: true,
          message: "Couldn't load tips",
          description: "Try again in a moment.",
          onRetry,
        }}
      >
        content
      </StateGate>,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load tips");
    expect(alert).toHaveTextContent("Try again in a moment.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("has no retry button when there is nothing to retry", () => {
    render(<StateGate errorStateProps={{ isError: true }}>content</StateGate>);

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the empty state with its description and actions", async () => {
    const onAdd = vi.fn();
    render(
      <StateGate
        emptyStateProps={{
          isEmpty: true,
          icon: Plus,
          message: "No flights yet",
          description: "Search by route or flight number.",
          actions: [{ text: "Search flights", onClick: onAdd }],
        }}
      >
        content
      </StateGate>,
    );

    expect(
      screen.getByRole("heading", { name: "No flights yet" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Search by route or flight number."),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Search flights" }),
    );
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("shows the custom skeleton while loading", () => {
    render(
      <StateGate
        loadingStateProps={{ isLoading: true, customSkeleton: <p>skeleton</p> }}
      >
        content
      </StateGate>,
    );

    expect(screen.getByText("skeleton")).toBeInTheDocument();
    expect(screen.queryByText("content")).not.toBeInTheDocument();
  });

  it("shows the children once loaded", () => {
    render(<StateGate>content</StateGate>);

    expect(screen.getByText("content")).toBeInTheDocument();
  });
});
