import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppAccess } from "./AppAccess";
import { fakeServer, never, reply, settle } from "@/test/server";
import type { AppOutput } from "@/types/apps";

const out = (over: Partial<AppOutput>): AppOutput => ({
  key: "k",
  title: "T",
  format: "text",
  value: "v",
  found_at: new Date().toISOString(),
  ...over,
});

const web = { label: "Web", url: "https://git.example" };
const admin = { label: "Admin", url: "https://admin.example" };

function icon(name: string) {
  const svg = screen.getByRole("button", { name }).querySelector("svg");
  return svg!.getAttribute("class") ?? "";
}

describe("AppAccess values", () => {
  it("shows a plain value in code type with no spacing and no show button", async () => {
    fakeServer({
      "GET /api/apps/a/outputs": {
        outputs: [out({ key: "user", title: "User", value: "admin" })],
      },
    });
    render(<AppAccess instanceName="a" links={[]} />);
    const code = await screen.findByTitle("admin");
    expect(code.className).toContain("font-mono");
    expect(code.className).not.toContain("tracking-widest");
    expect(screen.queryByRole("button", { name: "Show User" })).toBeNull();
    expect(screen.queryByLabelText("Loading")).toBeNull();
  });

  it("spaces out the dots of a hidden secret, and not the secret once shown", async () => {
    fakeServer({
      "GET /api/apps/a/outputs": {
        outputs: [
          out({ key: "pw", title: "Password", format: "secret", value: "pw" }),
        ],
      },
    });
    render(<AppAccess instanceName="a" links={[]} />);
    const dots = await screen.findByText("••••••••••••");
    expect(dots.className).toContain("tracking-widest");
    fireEvent.click(screen.getByRole("button", { name: "Show Password" }));
    expect(screen.getByTitle("pw").className).not.toContain("tracking-widest");
  });

  it("waits with a spinner on an output found but with no value yet", async () => {
    fakeServer({
      "GET /api/apps/a/outputs": {
        outputs: [out({ key: "half", title: "Half", value: null })],
      },
    });
    render(<AppAccess instanceName="a" links={[web]} />);
    expect(await screen.findByText("Half")).toBeTruthy();
    expect(screen.getByLabelText("Loading")).toBeTruthy();
    expect(screen.queryByText(/^Reported /)).toBeNull();
  });
});

describe("AppAccess loading", () => {
  it("shows no rows and no spinner of its own beside links while it waits", () => {
    fakeServer({ "GET /api/apps/a/outputs": never() });
    render(<AppAccess instanceName="a" links={[web]} />);
    expect(screen.getByTitle(web.url)).toBeTruthy();
    expect(screen.queryByLabelText("Loading")).toBeNull();
    expect(screen.queryByText(/^Reported /)).toBeNull();
  });

  it("keeps showing the links of an app that reports nothing else", async () => {
    const server = fakeServer({ "GET /api/apps/a/outputs": { outputs: [] } });
    render(<AppAccess instanceName="a" links={[web]} />);
    await waitFor(() => expect(server.calls).toHaveLength(1));
    await settle();
    expect(screen.getByTitle(web.url)).toBeTruthy();
  });

  it("says the details could not be loaded when a check fails before the first answer", async () => {
    fakeServer({
      "GET /api/apps/a/outputs": never(),
      "POST /api/apps/a/scan-outputs": reply(500, "down"),
    });
    render(<AppAccess instanceName="a" links={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(
      await screen.findByText(/could not be loaded right now/),
    ).toBeTruthy();
  });

  it("spins its icon only while checking", () => {
    fakeServer({
      "GET /api/apps/a/outputs": { outputs: [] },
      "POST /api/apps/a/scan-outputs": never(),
    });
    render(<AppAccess instanceName="a" links={[web]} />);
    expect(icon("Check again")).toContain("h-3.5");
    expect(icon("Check again")).not.toContain("animate-spin");
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(icon("Checking…")).toContain("animate-spin");
    expect(icon("Checking…")).toContain("h-3.5");
  });

  it("checks the app it now shows, not the one it showed first", async () => {
    const server = fakeServer({
      "GET /api/apps/a/outputs": { outputs: [] },
      "GET /api/apps/b/outputs": { outputs: [] },
      "POST /api/apps/b/scan-outputs": { outputs: [] },
    });
    const { rerender } = render(<AppAccess instanceName="a" links={[web]} />);
    rerender(<AppAccess instanceName="b" links={[web]} />);
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() =>
      expect(server.sent("POST", "/api/apps/b/scan-outputs")).toHaveLength(1),
    );
    expect(server.sent("POST", "/api/apps/a/scan-outputs")).toHaveLength(0);
  });
});

describe("AppAccess rows", () => {
  it("keeps a link's own row when another link goes away", () => {
    fakeServer({ "GET /api/apps/a/outputs": never() });
    const { rerender } = render(
      <AppAccess instanceName="a" links={[web, admin]} />,
    );
    const before = screen.getByTitle(admin.url);
    rerender(<AppAccess instanceName="a" links={[admin]} />);
    expect(screen.getByTitle(admin.url)).toBe(before);
  });

  it("keeps an output's own row when another output goes away", async () => {
    fakeServer({
      "GET /api/apps/a/outputs": {
        outputs: [
          out({ key: "x", title: "X", value: "one" }),
          out({ key: "y", title: "Y", value: "two" }),
        ],
      },
      "POST /api/apps/a/scan-outputs": {
        outputs: [out({ key: "y", title: "Y", value: "two" })],
      },
    });
    render(<AppAccess instanceName="a" links={[]} />);
    const before = await screen.findByTitle("two");
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() => expect(screen.queryByTitle("one")).toBeNull());
    expect(screen.getByTitle("two")).toBe(before);
  });
});
