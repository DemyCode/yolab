import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DisclosureRow, IconButton, Row, RowAction } from "./list";

function classes(el: Element) {
  return (el.getAttribute("class") ?? "").split(" ");
}

describe("list part looks", () => {
  it("a row's label is small and medium weight", () => {
    render(<Row label="One" />);
    expect(classes(screen.getByText("One"))).toEqual(
      expect.arrayContaining(["text-sm", "font-medium", "text-fg"]),
    );
  });

  it("a row without detail draws no detail line", () => {
    const { container } = render(<Row label="One" />);
    expect(container.querySelector(".text-fg-muted")).toBeNull();
  });

  it("a clickable row fills its line, rings inside on focus and fades when disabled", () => {
    render(<Row label="Go" onClick={() => {}} />);
    expect(classes(screen.getByRole("button"))).toEqual(
      expect.arrayContaining([
        "flex",
        "w-full",
        "px-5",
        "focus-visible:-outline-offset-2",
        "disabled:pointer-events-none",
        "disabled:opacity-50",
      ]),
    );
  });

  it("a disclosure row shows its detail and a chevron, and fills its line", () => {
    render(
      <DisclosureRow label="More" detail="hidden things">
        inside
      </DisclosureRow>,
    );
    const button = screen.getByRole("button");
    expect(screen.getByText("hidden things")).toBeTruthy();
    expect(classes(button)).toEqual(
      expect.arrayContaining([
        "flex",
        "w-full",
        "px-5",
        "focus-visible:-outline-offset-2",
      ]),
    );
    expect(classes(button.querySelector("svg")!)).toEqual(
      expect.arrayContaining(["h-5", "w-5", "transition-transform"]),
    );
  });

  it("a row action is a small inline button that fades when disabled", () => {
    render(<RowAction onClick={() => {}}>Edit</RowAction>);
    expect(classes(screen.getByRole("button", { name: "Edit" }))).toEqual(
      expect.arrayContaining([
        "inline-flex",
        "rounded-control",
        "font-medium",
        "focus-visible:outline-offset-2",
        "disabled:pointer-events-none",
        "disabled:opacity-60",
      ]),
    );
  });

  it("an icon button is a padded square that rings outside on focus", () => {
    render(
      <IconButton label="Open" onClick={() => {}}>
        o
      </IconButton>,
    );
    expect(classes(screen.getByRole("button", { name: "Open" }))).toEqual(
      expect.arrayContaining([
        "inline-flex",
        "rounded-control",
        "p-2",
        "focus-visible:outline-2",
        "focus-visible:outline-offset-2",
        "focus-visible:outline-primary",
      ]),
    );
  });
});
