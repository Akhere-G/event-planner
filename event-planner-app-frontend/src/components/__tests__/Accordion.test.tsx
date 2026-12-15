import { useState } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Accordion from "../Accordion";

function Host() {
  const [renders, setRenders] = useState(0);

  // Inline closures, as callers write them: new function identities every render.
  return (
    <>
      <button onClick={() => setRenders((n) => n + 1)}>
        Rerender {renders}
      </button>
      <Accordion
        open
        TitleComponent={() => <span>Title</span>}
        ContentComponent={() => <input aria-label="Draft" />}
      />
    </>
  );
}

describe("Accordion", () => {
  it("keeps what was typed in its content when the parent re-renders", async () => {
    const user = userEvent.setup();
    render(<Host />);

    await user.type(screen.getByLabelText("Draft"), "half written");
    await user.click(screen.getByRole("button", { name: /Rerender/ }));

    expect(screen.getByLabelText("Draft")).toHaveValue("half written");
  });

  it("keeps its actions outside the toggle, so using them leaves it as it is", async () => {
    const user = userEvent.setup();
    render(
      <Accordion
        TitleComponent={() => <span>Day 1</span>}
        ContentComponent={() => <p>Day 1 events</p>}
        ActionsComponent={() => <button>Day 1 options</button>}
      />,
    );
    const toggle = screen.getByRole("button", { name: "Day 1" });
    const actions = screen.getByRole("button", { name: "Day 1 options" });

    expect(toggle).not.toContainElement(actions);
    await user.click(actions);
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });
});
