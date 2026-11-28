import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge, StatusDot } from "./badge";

function classes(el: Element) {
  return (el.getAttribute("class") ?? "").split(" ");
}

describe("badge looks", () => {
  it("a badge is a small rounded pill", () => {
    const { container } = render(<Badge>New</Badge>);
    expect(classes(container.firstElementChild!)).toEqual(
      expect.arrayContaining([
        "inline-flex",
        "rounded-full",
        "px-2.5",
        "text-xs",
        "font-medium",
      ]),
    );
  });

  it("every variant has its own colours", () => {
    const colours = {
      primary: "bg-primary-soft",
      success: "bg-success-soft",
      warning: "bg-warning-soft",
      outline: "border",
      muted: "bg-surface-2",
    } as const;
    for (const [variant, colour] of Object.entries(colours)) {
      const { container, unmount } = render(
        <Badge variant={variant as keyof typeof colours}>x</Badge>,
      );
      expect(classes(container.firstElementChild!)).toContain(colour);
      unmount();
    }
  });

  it("a dot that is not ok stays visible at full size", () => {
    const { container } = render(<StatusDot tone="warn" />);
    expect(classes(container.firstElementChild!)).not.toContain("opacity-0");
  });
});
