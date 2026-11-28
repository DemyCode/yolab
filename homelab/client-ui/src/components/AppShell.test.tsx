import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppShell, Page } from "./AppShell";

function shellAt(path: string, route = "*") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route} element={<AppShell onLogout={vi.fn()} />} />
      </Routes>
    </MemoryRouter>,
  );
}

function classes(el: Element) {
  return el.className.split(" ");
}

describe("the navigation", () => {
  it("draws the side links as rows, the current one highlighted", () => {
    shellAt("/add");
    const [home] = screen.getAllByRole("link", { name: "Home" });
    const [services] = screen.getAllByRole("link", { name: "Services" });
    expect(classes(home)).toEqual(
      expect.arrayContaining(["flex", "rounded-control", "text-fg-muted"]),
    );
    expect(classes(services)).toEqual(
      expect.arrayContaining(["flex", "rounded-control", "text-primary"]),
    );
  });

  it("draws the bottom bar fixed to the screen, only on small screens", () => {
    shellAt("/add");
    const bar = screen.getAllByRole("navigation")[1];
    expect(classes(bar)).toEqual(
      expect.arrayContaining(["fixed", "bottom-0", "md:hidden"]),
    );
    const home = screen.getAllByRole("link", { name: "Home" })[1];
    expect(classes(home)).toEqual(
      expect.arrayContaining(["flex-1", "flex-col", "text-fg-subtle"]),
    );
  });

  it("the Home link goes to the top, whatever route the shell sits under", () => {
    shellAt("/deep/x", "/deep/*");
    for (const home of screen.getAllByRole("link", { name: "Home" })) {
      expect(home.getAttribute("href")).toBe("/");
    }
  });
});

describe("a page", () => {
  it("is centred with room around it", () => {
    const { container } = render(<Page>body</Page>);
    expect(classes(container.firstElementChild!)).toEqual(
      expect.arrayContaining(["mx-auto", "w-full", "px-5"]),
    );
  });

  it("has no subtitle line without a subtitle", () => {
    const { container } = render(<Page title="T">body</Page>);
    expect(container.querySelector("p")).toBeNull();
  });
});
