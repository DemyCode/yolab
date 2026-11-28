import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, onTestFinished } from "vitest";
import { AppsPage } from "./AppsPage";
import { buttonClass } from "@/components/ui/button-variants";
import { fakeServer, never } from "@/test/server";
import { renderAt } from "@/test/render";
import { appInfo, catalogApp } from "@/test/fixtures";

const catalog = [
  catalogApp({
    id: "immich",
    name: "Immich",
    collections: ["start-here", "replace-google"],
  }),
  catalogApp({
    id: "jellyfin",
    name: "Jellyfin",
    description: "Films",
    collections: ["start-here"],
  }),
  catalogApp({ id: "zz", name: "Zeta jelly", tagline: "  " }),
  catalogApp({ id: "yy", name: "Yak", description: "Spreads jelly" }),
  catalogApp({ id: "mine", name: "Mine", repo: "custom" }),
  catalogApp({ id: "other", name: "Other", repo: "friends" }),
];

function serve(over: Record<string, unknown> = {}) {
  return fakeServer({
    "GET /api/apps/catalog": catalog,
    "GET /api/apps": [
      appInfo({ app_id: "immich" }),
      appInfo({ app_id: "immich", instance_name: "immich-2" }),
    ],
    "GET /api/store/stats": [
      { app_id: "jellyfin", installs: 5, hearts: 0, comment_count: 0 },
    ],
    "GET /api/apps/repos": never(),
    ...over,
  });
}

const names = (root: HTMLElement | Document = document) =>
  [...root.querySelectorAll("a span.truncate.font-medium")].map(
    (s) => s.textContent,
  );
const search = () => screen.getByLabelText("Search services");
const section = (title: string) =>
  within(screen.getByRole("heading", { name: title }).closest("section")!);

describe("AppsPage", () => {
  it("shows placeholders while the catalog loads", () => {
    serve({ "GET /api/apps/catalog": never() });
    const { container } = renderAt(<AppsPage />);
    expect(container.querySelectorAll(".shimmer")).toHaveLength(7);
    expect(search().getAttribute("placeholder")).toBe("Search services");
  });

  it("says when there is nothing to install", async () => {
    serve({ "GET /api/apps/catalog": [] });
    renderAt(<AppsPage />);
    expect(await screen.findByText("No services yet")).toBeTruthy();
  });

  it("shows the featured services, the collections and every service by group", async () => {
    serve();
    renderAt(<AppsPage />);
    expect(
      await screen.findByRole("heading", { name: "Start here" }),
    ).toBeTruthy();
    expect(search().getAttribute("placeholder")).toBe(
      "Search 6 services, like photos, films or passwords",
    );
    expect(
      screen.getByText(/What most people set up first\. Pick one/),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Leave Google" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Family" })).toBeNull();
    const all = section("All services");
    expect(
      all.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual(["Photos", "Films & TV", "Tools"]);
    expect(all.getByText("2 installed")).toBeTruthy();
    expect(all.queryByRole("button", { name: /Clear/ })).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: /Add from backup/ }));
    expect(screen.getByTestId("where").textContent).toBe("/system/backups");
  });

  it("filters by group with the chips", async () => {
    serve();
    renderAt(<AppsPage />);
    const chip = await screen.findByRole("button", { name: /^Films & TV/ });
    expect(chip.textContent).toBe("Films & TV1");
    fireEvent.click(chip);
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    expect(chip.querySelector("span")!.className).toContain("text-bg/70");
    expect(
      names(section("All services").getByText("Jellyfin").closest("section")!),
    ).toEqual(["Jellyfin"]);
    expect(screen.getByRole("heading", { name: "Start here" })).toBeTruthy();
    fireEvent.click(chip);
    expect(chip.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(chip);
    fireEvent.click(screen.getByRole("button", { name: /^Everything/ }));
    expect(chip.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(chip);
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(
      screen
        .getByRole("button", { name: /^Everything/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("searches names first, then other words, hiding the collections", async () => {
    serve();
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    fireEvent.change(search(), { target: { value: " Jel " } });
    expect(
      screen.getByRole("heading", { name: "Results for “Jel”" }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Start here" })).toBeNull();
    expect(names()).toEqual(["Jellyfin", "Zeta jelly", "Yak"]);
    expect(screen.getByLabelText("Sort")).toHaveProperty("disabled", true);
    fireEvent.change(search(), { target: { value: "y" } });
    expect(names()).toEqual(["Yak", "Jellyfin", "Zeta jelly"]);
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect((search() as HTMLInputElement).value).toBe("");
  });

  it("says when nothing matches, and clears everything", async () => {
    serve();
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    fireEvent.change(search(), { target: { value: "nothing like this" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Clear search and filters" }),
    );
    expect(screen.getByRole("heading", { name: "Start here" })).toBeTruthy();
  });

  it("filters by installed or not, and by source", async () => {
    serve();
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    fireEvent.change(screen.getByLabelText("Installed or not"), {
      target: { value: "installed" },
    });
    expect(names()).toEqual(["Immich"]);
    expect(screen.getByRole("heading", { name: "All services" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Installed or not"), {
      target: { value: "not-installed" },
    });
    expect(names()).not.toContain("Immich");
    fireEvent.change(screen.getByLabelText("Installed or not"), {
      target: { value: "any" },
    });
    const source = screen.getByLabelText("Source");
    expect(
      [...source.querySelectorAll("option")].map((o) => o.textContent),
    ).toEqual(["Every source", "Your own", "friends", "YoLab catalog"]);
    fireEvent.change(source, { target: { value: "custom" } });
    expect(names()).toEqual(["Mine"]);
  });

  it("offers no source filter with a single source, and sorts", async () => {
    serve({ "GET /api/apps/catalog": catalog.slice(0, 4) });
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    expect(screen.queryByLabelText("Source")).toBeNull();
    fireEvent.change(screen.getByLabelText("Sort"), {
      target: { value: "name" },
    });
    expect((screen.getByLabelText("Sort") as HTMLSelectElement).value).toBe(
      "name",
    );
  });

  it("reloads the catalog after its sources are refreshed", async () => {
    const server = serve({
      "GET /api/apps/repos": [],
      "POST /api/apps/repos/sync": { official: { ok: true, charts: 6 } },
    });
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() =>
      expect(server.sent("GET", "/api/apps/catalog")).toHaveLength(2),
    );
  });
});

const shelf = (title: string | RegExp) =>
  screen.getByRole("heading", { name: title }).closest("section")!;

const allServices = () => shelf(/^(All services|Results for)/);

const featuredNames = () =>
  [...shelf("Start here").querySelectorAll("a span.truncate")].map(
    (s) => s.textContent,
  );

const chip = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`^${name}`) });

const CHIP =
  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors";
const IDLE = "border-border-strong bg-surface text-fg-muted hover:text-fg";
const COUNT = "font-mono text-xs tabular-nums";

function animated() {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.animate = () => ({ onfinish: null, cancel: () => {} });
  onTestFinished(() => {
    delete proto.animate;
  });
}

describe("AppsPage, the store front", () => {
  it("puts the most popular featured services first, with their installs", async () => {
    serve();
    renderAt(<AppsPage />);
    await waitFor(() =>
      expect(featuredNames()).toEqual(["Jellyfin", "Immich"]),
    );
    expect(section("Start here").getByText("2 installed")).toBeTruthy();
  });

  it("hides the featured shelf when nothing is featured", async () => {
    serve({ "GET /api/apps/catalog": catalog.slice(2) });
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "All services" });
    expect(screen.queryByRole("heading", { name: "Start here" })).toBeNull();
  });

  it("lists every service once under its group, and skips empty collections", async () => {
    serve();
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    expect(names(allServices())).toEqual([
      "Immich",
      "Jellyfin",
      "Mine",
      "Other",
      "Yak",
      "Zeta jelly",
    ]);
    expect(
      screen.queryByRole("heading", { name: "For the family" }),
    ).toBeNull();
    expect(allServices().className).toBe("mt-12");
  });

  it("links to adding a service from a backup as a small secondary button", async () => {
    serve();
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    expect(
      screen.getByRole("link", { name: /Add from backup/ }).className,
    ).toBe(buttonClass({ variant: "secondary", size: "sm" }));
  });
});

describe("AppsPage, the chips", () => {
  it("offers a chip only for groups that have services", async () => {
    serve();
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    expect(
      [...document.querySelectorAll("button[aria-pressed]")].map(
        (b) => b.textContent,
      ),
    ).toEqual(["Everything6", "Photos1", "Films & TV1", "Tools4"]);
  });

  it("fills in the chosen chip and its count, and leaves the others outlined", async () => {
    serve();
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    const everything = chip("Everything");
    const films = chip("Films & TV");
    const photos = chip("Photos");
    const active = `${CHIP} border-fg bg-fg text-bg`;
    const idle = `${CHIP} ${IDLE}`;
    expect(everything.className).toBe(active);
    expect(everything.querySelector("span")!.className).toBe(
      `${COUNT} text-bg/70`,
    );
    expect(films.className).toBe(idle);
    expect(photos.querySelector("span")!.className).toBe(
      `${COUNT} text-fg-subtle`,
    );
    fireEvent.click(films);
    expect(everything.getAttribute("aria-pressed")).toBe("false");
    expect(everything.className).toBe(idle);
    expect(everything.querySelector("span")!.className).toBe(
      `${COUNT} text-fg-subtle`,
    );
    expect(films.className).toBe(active);
    expect(photos.querySelector("span")!.className).toBe(
      `${COUNT} text-fg-subtle`,
    );
  });
});

describe("AppsPage, filtering and sorting", () => {
  it("offers every order, starting with the most popular", async () => {
    serve();
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    const sort = screen.getByLabelText("Sort") as HTMLSelectElement;
    expect([...sort.options].map((o) => [o.value, o.textContent])).toEqual([
      ["popular", "Most popular"],
      ["updated", "Recently updated"],
      ["name", "A to Z"],
    ]);
    expect(sort.value).toBe("popular");
  });

  it("sorts a filtered list by popularity until asked for another order", async () => {
    serve();
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    fireEvent.change(screen.getByLabelText("Source"), {
      target: { value: "official" },
    });
    await waitFor(() =>
      expect(names()).toEqual(["Jellyfin", "Immich", "Yak", "Zeta jelly"]),
    );
    expect(allServices().className).toBe("mt-6");
    fireEvent.change(screen.getByLabelText("Sort"), {
      target: { value: "name" },
    });
    expect(names()).toEqual(["Immich", "Jellyfin", "Yak", "Zeta jelly"]);
  });

  it("lists exactly the services not installed yet", async () => {
    serve();
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    fireEvent.change(screen.getByLabelText("Installed or not"), {
      target: { value: "not-installed" },
    });
    await waitFor(() =>
      expect(names()).toEqual([
        "Jellyfin",
        "Mine",
        "Other",
        "Yak",
        "Zeta jelly",
      ]),
    );
  });

  it("fades out the services a narrower search leaves behind", async () => {
    animated();
    serve();
    renderAt(<AppsPage />);
    await screen.findByRole("heading", { name: "Start here" });
    fireEvent.change(search(), { target: { value: "e" } });
    fireEvent.change(search(), { target: { value: "jel" } });
    const leaving = document.querySelectorAll("[data-leaving] span.truncate");
    const gone = Array.from(leaving, (s) => s.textContent).sort();
    expect(gone).toEqual(["Mine", "Other"]);
  });
});
