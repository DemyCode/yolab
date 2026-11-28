import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CardDescription, CardHeader, CardTitle } from "./card";

function classes(el: Element) {
  return (el.getAttribute("class") ?? "").split(" ");
}

describe("card part looks", () => {
  it("a card header stacks its parts with padding above", () => {
    render(<CardHeader>head</CardHeader>);
    expect(classes(screen.getByText("head"))).toEqual(
      expect.arrayContaining(["flex", "flex-col", "p-5", "pb-0"]),
    );
  });

  it("a card title is a semibold line", () => {
    render(<CardTitle>title</CardTitle>);
    expect(classes(screen.getByText("title"))).toEqual(
      expect.arrayContaining(["text-base", "font-semibold", "text-fg"]),
    );
  });

  it("a card description is small and muted", () => {
    render(<CardDescription>desc</CardDescription>);
    expect(classes(screen.getByText("desc"))).toEqual(
      expect.arrayContaining(["text-sm", "text-fg-muted"]),
    );
  });
});
