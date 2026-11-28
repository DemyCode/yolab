import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppSources } from "./AppSources";
import { fakeServer, never, reply } from "@/test/server";
import { renderAt } from "@/test/render";

const builtIn = {
  name: "yolab",
  url: "https://charts.yolab.io",
  removable: false,
};
const extra = { name: "community", url: "https://c.example", removable: true };
const other = { name: "other", url: "https://o.example", removable: true };

const field = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;
const button = (name: string) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;
const spinner = () =>
  button("Refresh").querySelector("svg")!.getAttribute("class") ?? "";

function fill(name: string, url: string) {
  fireEvent.change(field("Source name"), { target: { value: name } });
  fireEvent.change(field("Source URL"), { target: { value: url } });
}

describe("AppSources form", () => {
  it("opens with both fields empty", () => {
    fakeServer({ "GET /api/apps/repos": [builtIn] });
    renderAt(<AppSources />);
    fireEvent.click(button("Add"));
    expect(field("Source name").value).toBe("");
    expect(field("Source URL").value).toBe("");
  });

  it("only allows adding once both a name and an address are typed", () => {
    fakeServer({ "GET /api/apps/repos": [builtIn] });
    renderAt(<AppSources />);
    fireEvent.click(button("Add"));
    fill("", "https://c.example");
    expect(button("Add source").disabled).toBe(true);
    fill("   ", "https://c.example");
    expect(button("Add source").disabled).toBe(true);
    fill("community", "   ");
    expect(button("Add source").disabled).toBe(true);
    fill("community", "https://c.example");
    expect(button("Add source").disabled).toBe(false);
  });

  it("clears both fields once a source is added, even with no one to tell", async () => {
    const server = fakeServer({
      "GET /api/apps/repos": [builtIn],
      "POST /api/apps/repos": undefined,
    });
    const { container } = renderAt(<AppSources />);
    fireEvent.click(button("Add"));
    fill("community", "https://c.example");
    server.routes["GET /api/apps/repos"] = [builtIn, extra];
    fireEvent.click(button("Add source"));
    expect(await screen.findByText("community")).toBeTruthy();
    await waitFor(() => expect(button("Add").disabled).toBe(false));
    expect(screen.queryByLabelText("Source name")).toBeNull();
    expect(container.querySelector("p.text-danger")).toBeNull();
    fireEvent.click(button("Add"));
    expect(field("Source name").value).toBe("");
    expect(field("Source URL").value).toBe("");
  });

  it("says Adding and locks everything while a source is being added", async () => {
    const server = fakeServer({
      "GET /api/apps/repos": [builtIn],
      "POST /api/apps/repos": reply(400, '{"error":"not a chart repo"}'),
    });
    renderAt(<AppSources />);
    fireEvent.click(button("Add"));
    fill("community", "https://c.example");
    fireEvent.click(button("Add source"));
    expect(await screen.findByText("not a chart repo")).toBeTruthy();
    server.routes["POST /api/apps/repos"] = never();
    fireEvent.click(button("Add source"));
    expect(button("Adding…").disabled).toBe(true);
    expect(button("Refresh").disabled).toBe(true);
    expect(spinner()).toContain("animate-spin");
    expect(screen.queryByText("not a chart repo")).toBeNull();
  });
});

describe("AppSources errors", () => {
  it("shows no error line while nothing went wrong", async () => {
    fakeServer({ "GET /api/apps/repos": [builtIn] });
    const { container } = renderAt(<AppSources />);
    expect(await screen.findByText("yolab")).toBeTruthy();
    expect(container.querySelector("p.text-danger")).toBeNull();
    expect(spinner()).toContain("h-3.5");
    expect(spinner()).not.toContain("animate-spin");
  });
});

describe("AppSources list", () => {
  it("marks only the built-in source as built in", async () => {
    fakeServer({ "GET /api/apps/repos": [extra, builtIn] });
    renderAt(<AppSources />);
    const badges = await screen.findAllByText("Built in");
    expect(badges).toHaveLength(1);
    expect(badges[0].parentElement!.textContent).toBe("yolabBuilt in");
  });

  it("reads the custom-service link as one sentence", () => {
    fakeServer({ "GET /api/apps/repos": [builtIn] });
    renderAt(<AppSources />);
    expect(screen.getByRole("link").textContent).toBe(
      "Not here at all? Add your own service from Kubernetes YAML.",
    );
  });

  it("keeps each source's own row when another one is removed, with no one to tell", async () => {
    const server = fakeServer({
      "GET /api/apps/repos": [builtIn, extra, other],
      "DELETE /api/apps/repos/community": undefined,
    });
    const { container } = renderAt(<AppSources />);
    const before = (await screen.findByText("other")).closest("li");
    server.routes["GET /api/apps/repos"] = [builtIn, other];
    fireEvent.click(button("Remove community"));
    await waitFor(() => expect(screen.queryByText("community")).toBeNull());
    expect(screen.getByText("other").closest("li")).toBe(before);
    await waitFor(() => expect(button("Refresh").disabled).toBe(false));
    expect(container.querySelector("p.text-danger")).toBeNull();
  });

  it("locks the list and clears an earlier error while a source is being removed", async () => {
    const server = fakeServer({
      "GET /api/apps/repos": [builtIn, extra],
      "DELETE /api/apps/repos/community": reply(409, '{"error":"in use"}'),
    });
    renderAt(<AppSources />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Remove community" }),
    );
    expect(await screen.findByText("in use")).toBeTruthy();
    server.routes["DELETE /api/apps/repos/community"] = never();
    fireEvent.click(button("Remove community"));
    expect(button("Remove community").disabled).toBe(true);
    expect(button("Refresh").disabled).toBe(true);
    expect(screen.queryByText("in use")).toBeNull();
  });
});

describe("AppSources refresh", () => {
  it("locks and spins while refreshing, clearing the last error and count", async () => {
    const server = fakeServer({
      "GET /api/apps/repos": [builtIn],
      "POST /api/apps/repos/sync": { yolab: { ok: true, charts: 1 } },
    });
    renderAt(<AppSources />);
    fireEvent.click(button("Refresh"));
    expect(await screen.findByText("1 service available")).toBeTruthy();
    server.routes["POST /api/apps/repos/sync"] = never();
    fireEvent.click(button("Refresh"));
    expect(button("Refresh").disabled).toBe(true);
    expect(button("Add").disabled).toBe(true);
    expect(spinner()).toContain("animate-spin");
    expect(screen.queryByText("1 service available")).toBeNull();
  });

  it("clears an earlier error while refreshing again", async () => {
    const server = fakeServer({
      "GET /api/apps/repos": [builtIn],
      "POST /api/apps/repos/sync": { a: { ok: false, error: "404" } },
    });
    renderAt(<AppSources />);
    fireEvent.click(button("Refresh"));
    expect(await screen.findByText("a: 404")).toBeTruthy();
    server.routes["POST /api/apps/repos/sync"] = never();
    fireEvent.click(button("Refresh"));
    expect(screen.queryByText("a: 404")).toBeNull();
  });

  it("drops the count when a refresh finds no catalogs", async () => {
    const server = fakeServer({
      "GET /api/apps/repos": [builtIn],
      "POST /api/apps/repos/sync": { yolab: { ok: true, charts: 1 } },
    });
    renderAt(<AppSources />);
    fireEvent.click(button("Refresh"));
    expect(await screen.findByText("1 service available")).toBeTruthy();
    server.routes["POST /api/apps/repos/sync"] = {};
    fireEvent.click(button("Refresh"));
    await waitFor(() => expect(button("Refresh").disabled).toBe(false));
    expect(screen.queryByText(/available/)).toBeNull();
  });

  it("counts no services from a catalog that could not be read", async () => {
    const server = fakeServer({
      "GET /api/apps/repos": [builtIn],
      "POST /api/apps/repos/sync": { a: { ok: false, charts: 2 } },
      "POST /api/apps/repos": undefined,
    });
    renderAt(<AppSources />);
    fireEvent.click(button("Refresh"));
    expect(await screen.findByText("a: could not be read")).toBeTruthy();
    fireEvent.click(button("Add"));
    fill("community", "https://c.example");
    fireEvent.click(button("Add source"));
    await waitFor(() =>
      expect(screen.queryByText("a: could not be read")).toBeNull(),
    );
    await waitFor(() => expect(button("Refresh").disabled).toBe(false));
    expect(screen.queryByText(/available/)).toBeNull();
  });
});
