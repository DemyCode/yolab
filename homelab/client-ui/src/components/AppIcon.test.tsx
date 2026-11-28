import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppIcon, AppIconTile } from "./AppIcon";

describe("AppIcon", () => {
  it("loads a plain http icon link", () => {
    const { container } = render(<AppIcon name="X" icon="http://x/i.png" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "http://x/i.png",
    );
  });

  it("shows text that only contains a link as text", () => {
    const { container } = render(<AppIcon name="X" icon="a https://x" />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("a https://x");
  });

  it("fits a loaded icon inside its box", () => {
    const { container } = render(
      <AppIcon name="X" icon="/i.png" className="h-7" />,
    );
    expect(container.querySelector("img")!.className).toBe(
      "object-contain h-7",
    );
  });

  it("sets an emoji icon without extra line height", () => {
    const { container } = render(
      <AppIcon name="X" icon="📦" className="h-7" />,
    );
    expect(container.firstElementChild!.className).toBe("leading-none h-7");
  });

  it("centres the initial letter in bold muted text", () => {
    const { container } = render(<AppIcon name="x" className="h-7" />);
    expect(container.firstElementChild!.className).toBe(
      "flex items-center justify-center font-semibold text-fg-muted h-7",
    );
  });
});

describe("AppIconTile", () => {
  it("sizes the glyph inside the plate for each tile size", () => {
    const glyphs = (["sm", "md", "lg"] as const).map((size) => {
      const { container, unmount } = render(
        <AppIconTile name="A" size={size} />,
      );
      const glyph = container.querySelector("span")!.className;
      unmount();
      return glyph;
    });
    const letter =
      "flex items-center justify-center font-semibold text-fg-muted";
    expect(glyphs).toEqual([
      `${letter} h-7 w-7 text-2xl`,
      `${letter} h-9 w-9 text-3xl`,
      `${letter} h-9 w-9 text-3xl`,
    ]);
  });

  it("puts the icon on a bordered plate", () => {
    const { container } = render(<AppIconTile name="A" size="sm" />);
    expect(container.firstElementChild!.className).toBe(
      "flex shrink-0 items-center justify-center border border-border bg-[var(--icon-plate)] p-2 h-12 w-12 rounded-xl",
    );
  });
});
