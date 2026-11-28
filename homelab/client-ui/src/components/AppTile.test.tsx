import { describe, expect, it } from "vitest";
import { AppTile } from "./AppTile";
import { renderAt } from "@/test/render";
import { appInfo } from "@/test/fixtures";
import type { AppInfo } from "@/types/apps";

function tile(status: AppInfo["status"]) {
  const { container } = renderAt(
    <AppTile app={appInfo({ status })} name="Gitea" icon="" />,
  );
  const link = container.querySelector("a")!;
  return { link, dot: link.querySelector("span.rounded-full")! };
}

describe("AppTile", () => {
  it("shows a running service at full strength", () => {
    expect(tile("running").link.className).toBe(
      "group flex flex-col items-center rounded-card p-3 transition-[background-color,opacity,transform] duration-300 hover:bg-surface active:scale-[0.97]",
    );
  });

  it("hides the dot of a service that is running fine", () => {
    const { dot } = tile("running");
    expect(dot.getAttribute("aria-hidden")).toBe("true");
    expect(dot.className).toContain("opacity-0");
  });

  it("shows only the icon and name when there is nothing to say", () => {
    const { link } = tile("running");
    expect(link.children).toHaveLength(2);
  });

  it("says what a busy service is doing under its name", () => {
    const { link } = tile("starting");
    expect(link.children).toHaveLength(3);
    const said = link.lastElementChild!;
    expect(said.textContent).toBe("Starting up…");
    expect(said.className).toBe(
      "mt-0.5 line-clamp-2 text-balance text-center text-xs text-fg-muted",
    );
  });
});
