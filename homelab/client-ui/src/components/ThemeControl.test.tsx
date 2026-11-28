import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ThemeControl } from "./ThemeControl";

function classes(el: Element) {
  return (el.getAttribute("class") ?? "").split(" ");
}

describe("ThemeControl looks", () => {
  it("is a row of choices on a tinted track", () => {
    render(<ThemeControl />);
    expect(classes(screen.getByRole("radiogroup"))).toEqual(
      expect.arrayContaining(["flex", "gap-1", "rounded-control", "p-1"]),
    );
  });

  it("raises the chosen option and mutes the others", () => {
    render(<ThemeControl />);
    const auto = screen.getByRole("radio", { name: "Automatic" });
    const light = screen.getByRole("radio", { name: "Light" });
    expect(classes(auto)).toEqual(
      expect.arrayContaining(["flex", "flex-1", "bg-surface", "font-medium"]),
    );
    expect(classes(light)).toEqual(
      expect.arrayContaining(["flex", "flex-1", "text-fg-muted"]),
    );
  });

  it("picking Light remembers light", () => {
    render(<ThemeControl />);
    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(localStorage.getItem("yolab.theme")).toBe("light");
    expect(
      screen.getByRole("radio", { name: "Light" }).getAttribute("aria-checked"),
    ).toBe("true");
  });
});
