import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SegmentedControl from "../SegmentedControl";

const options = [
  { value: "list", label: "List" },
  { value: "calendar", label: "Calendar" },
] as const;

describe("SegmentedControl", () => {
  it("marks only the chosen option as pressed", () => {
    render(
      <SegmentedControl
        label="Activities view"
        options={[...options]}
        value="calendar"
        onChange={() => {}}
      />,
    );

    expect(
      screen.getByRole("group", { name: "Activities view" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Calendar" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "List" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("reports the option the user picks", async () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="Activities view"
        options={[...options]}
        value="list"
        onChange={onChange}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Calendar" }));

    expect(onChange).toHaveBeenCalledWith("calendar");
  });
});
