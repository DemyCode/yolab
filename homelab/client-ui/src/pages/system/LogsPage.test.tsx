import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LogsPage } from "./LogsPage";
import { recall } from "@/lib/localCache";
import { fakeServer, never, settle } from "@/test/server";

const ALL = "GET /api/logs?limit=500";

function entry(over: Record<string, unknown> = {}) {
  return {
    timestamp: "2026-01-01T10:00:00Z",
    unit: "k3s.service",
    priority: 6,
    message: "hello",
    ...over,
  };
}

function lines(...entries: ReturnType<typeof entry>[]) {
  return { entries, units: [], truncated: false };
}

function classes(el: Element) {
  return (el.getAttribute("class") ?? "").split(" ");
}

describe("LogsPage", () => {
  it("shows times with two digits for hours, minutes and seconds", async () => {
    const nine = new Date(2026, 0, 1, 9, 5, 7).toISOString();
    fakeServer({ [ALL]: lines(entry({ timestamp: nine })) });
    render(<LogsPage />);
    await screen.findByText("hello");
    const time = document.querySelector("span.tabular-nums");
    expect(time?.textContent).toMatch(/^09:05:07/);
  });

  it("only drops .service from the end of a unit name", async () => {
    fakeServer({ [ALL]: lines(entry({ unit: "app.service.wants" })) });
    render(<LogsPage />);
    expect(await screen.findByText("app.service.wants")).toBeTruthy();
  });

  it("does not search for blank space", async () => {
    const server = fakeServer({ [ALL]: lines(entry()) });
    render(<LogsPage />);
    await screen.findByText("hello");
    fireEvent.change(screen.getByPlaceholderText("Search the messages"), {
      target: { value: "   " },
    });
    await settle();
    expect(new Set(server.calls.map((c) => c.url))).toEqual(
      new Set(["/api/logs?limit=500"]),
    );
    expect(screen.queryByText("Could not read the logs")).toBeNull();
  });

  it("never keeps the logs in the browser", async () => {
    fakeServer({ [ALL]: lines(entry()) });
    render(<LogsPage />);
    await screen.findByText("hello");
    expect(recall("logs?limit=500")).toBeNull();
  });

  it("offers only the whole machine before the units are known", () => {
    fakeServer({ [ALL]: never() });
    render(<LogsPage />);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Everything on this machine",
    ]);
  });

  it("draws the refresh icon at its size", () => {
    fakeServer({ [ALL]: never() });
    render(<LogsPage />);
    const icon = screen.getByRole("button", { name: "Refresh" }).firstChild;
    expect(classes(icon as Element)).toContain("size-4");
  });

  it("shows no error while the logs read fine", async () => {
    fakeServer({ [ALL]: lines(entry()) });
    render(<LogsPage />);
    await screen.findByText("hello");
    expect(screen.queryByText("Could not read the logs")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("draws a new line afresh when the logs change", async () => {
    const server = fakeServer({ [ALL]: lines(entry({ message: "first" })) });
    render(<LogsPage />);
    const first = (await screen.findByText("first")).parentElement;
    server.routes[ALL] = lines(
      entry({ message: "second", timestamp: "2026-01-01T11:00:00Z" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    const second = (await screen.findByText("second")).parentElement;
    expect(second).not.toBe(first);
  });

  it("wraps long messages instead of widening the page", async () => {
    fakeServer({ [ALL]: lines(entry()) });
    render(<LogsPage />);
    const message = await screen.findByText("hello");
    expect(classes(message)).toEqual(
      expect.arrayContaining(["min-w-0", "break-all"]),
    );
  });

  it("marks only the chosen level and range", async () => {
    fakeServer({ [ALL]: lines(entry()) });
    render(<LogsPage />);
    await screen.findByText("hello");
    const chosen = screen.getByRole("button", { name: "Everything" });
    const other = screen.getByRole("button", { name: "Errors" });
    expect(classes(chosen)).toEqual(
      expect.arrayContaining(["rounded-control", "px-3", "font-medium"]),
    );
    expect(classes(other)).toEqual(
      expect.arrayContaining(["rounded-control", "px-3", "text-fg-muted"]),
    );
    expect(classes(other)).not.toContain("font-medium");
  });
});
