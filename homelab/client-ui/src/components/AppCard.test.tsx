import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppCard, FeaturedAppCard } from "./AppCard";
import { renderAt } from "@/test/render";
import { catalogApp } from "@/test/fixtures";

const surface =
  "group rounded-card border border-border bg-surface transition hover:border-border-strong hover:shadow-[var(--shadow-lift)] active:scale-[0.99]";

const stats = (hearts: number) => ({
  app_id: "gitea",
  installs: 0,
  hearts,
  comment_count: 0,
});

describe("AppCard", () => {
  it("lays a card out as a row on a lifting surface", () => {
    renderAt(<AppCard app={catalogApp()} count={0} />);
    expect(screen.getByRole("link").className).toBe(
      `${surface} flex h-full items-start gap-3.5 p-4`,
    );
  });

  it("lays a featured card out as a column from small screens up", () => {
    renderAt(<FeaturedAppCard app={catalogApp()} count={0} />);
    expect(screen.getByRole("link").className).toBe(
      `${surface} flex h-full items-start gap-4 p-5 sm:flex-col sm:gap-5`,
    );
  });

  for (const [name, Card] of [
    ["AppCard", AppCard],
    ["FeaturedAppCard", FeaturedAppCard],
  ] as const) {
    it(`${name} says nothing about installs or facts when there are none`, () => {
      const { container } = renderAt(
        <Card app={catalogApp()} count={0} stats={stats(0)} />,
      );
      expect(screen.queryByText(/installed/i)).toBeNull();
      expect(container.querySelector(".font-mono")).toBeNull();
    });

    it(`${name} shows GitHub stars without a heart count of zero`, () => {
      renderAt(
        <Card app={catalogApp({ stars: 5 })} count={0} stats={stats(0)} />,
      );
      expect(screen.getByTitle("5 stars on GitHub").textContent).toBe("5");
      expect(screen.queryByTitle(/heart/)).toBeNull();
    });
  }
});
