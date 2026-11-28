import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ForceHealCard, HealBanner } from "./ForceHeal";
import { fakeServer, reply, settle } from "@/test/server";
import { renderAt } from "@/test/render";
import type { Heal, HealStatus, MachineReset } from "@/lib/heal";

type Machine = HealStatus["survey"]["machines"][number];

const machine = (over: Partial<Machine> = {}): Machine => ({
  label: "node1",
  name: "node1",
  addr: "fd00::1",
  this_machine: false,
  answers: true,
  reset: null,
  ...over,
});

function status(
  over: Partial<HealStatus> = {},
  survey: Partial<HealStatus["survey"]> = {},
): HealStatus {
  return {
    survey: {
      me: "node2",
      machines: [
        machine(),
        machine({ label: "node2", name: "node2", this_machine: true }),
      ],
      unreadable: [],
      ceph_quorum: true,
      kubernetes: true,
      uptime_secs: 100,
      lost_groups: 0,
      ...survey,
    },
    problems: [],
    refusal: null,
    plan: { keep_machines: ["node2"], remove_machines: [] },
    heal: null,
    ...over,
  };
}

const nowSecs = () => Math.floor(Date.now() / 1000);

function heal(over: Partial<Heal> = {}): Heal {
  return {
    id: "h1",
    driver: "node2",
    running: true,
    failed: null,
    started_at: nowSecs() - 100,
    finished_at: null,
    step: "restart",
    steps: ["prepare", "arm", "restart", "rebuild"],
    members: ["node2"],
    removed_machines: [],
    waiting: null,
    ...over,
  };
}

const reset = (phase: MachineReset["phase"]): MachineReset => ({
  heal_id: "h1",
  driver: "node3",
  phase,
  error: null,
});

function serve(s: HealStatus) {
  return fakeServer({ "GET /api/heal": s, "POST /api/heal": undefined });
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((a) => {
    resolve = a;
  });
  return { promise, resolve };
}

const classOf = (el: Element | null | undefined) =>
  el?.getAttribute("class") ?? "";

describe("ForceHeal lists", () => {
  it("gives every problem and every machine to leave out its own row", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    serve(
      status({
        problems: ["machines_gone", "data_unreachable"],
        plan: { keep_machines: ["node2"], remove_machines: ["node1", "node3"] },
      }),
    );
    renderAt(<ForceHealCard />);
    fireEvent.click(await screen.findByRole("button", { name: "FORCE HEAL" }));
    expect(screen.getByLabelText("Type node3 to confirm")).toBeTruthy();
    const messages = errors.mock.calls.map((c) => String(c[0]));
    expect(messages.filter((m) => /\bkey\b/.test(m))).toEqual([]);
  });
});

describe("HealBanner", () => {
  it("shows nothing before it knows, or when all is well", async () => {
    serve(status());
    const { container } = renderAt(<HealBanner />);
    await settle();
    expect(container.querySelector("[role]")).toBeNull();
  });

  it("follows a running heal", async () => {
    serve(status({ heal: heal() }));
    renderAt(<HealBanner className="b" />);
    expect(
      await screen.findByText("Your home server is being healed"),
    ).toBeTruthy();
    expect(screen.getByText(/Restarting every machine\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "See progress" }));
    expect(screen.getByTestId("where").textContent).toBe("/system/storage");
  });

  it("says another machine is healing this one", async () => {
    serve(
      status(
        {},
        { machines: [machine({ this_machine: true, reset: reset("armed") })] },
      ),
    );
    renderAt(<HealBanner />);
    expect(
      await screen.findByText(/node3 is rebuilding the cluster/),
    ).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("reports a heal that just finished or was stopped", async () => {
    serve(
      status({ heal: heal({ running: false, finished_at: nowSecs() - 10 }) }),
    );
    const first = renderAt(<HealBanner />);
    expect(await screen.findByText("Your home server was healed")).toBeTruthy();
    expect(screen.getByText(/Add from backup/)).toBeTruthy();
    first.unmount();
    serve(
      status({
        heal: heal({
          running: false,
          failed: "node1 failed",
          finished_at: nowSecs() - 10,
        }),
      }),
    );
    renderAt(<HealBanner />);
    expect(await screen.findByText("The heal was stopped")).toBeTruthy();
    expect(
      screen.getByText("Every machine was put back as it was."),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Details" })).toBeTruthy();
  });

  it("names the first problem", async () => {
    serve(status({ problems: ["ceph_no_quorum", "machines_gone"] }));
    renderAt(<HealBanner />);
    expect(await screen.findByText("Storage has lost its quorum")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Look at it" })).toBeTruthy();
  });
});

describe("ForceHealCard", () => {
  it("shows nothing when all is well, or long after a heal", async () => {
    serve(status({ heal: heal({ running: false, finished_at: 1000 }) }));
    const { container } = renderAt(<ForceHealCard />);
    await settle();
    expect(container.querySelector("ol, button")).toBeNull();
  });

  it("follows a running heal step by step", async () => {
    serve(status({ heal: heal({ waiting: "Waiting for node1" }) }));
    const { container } = renderAt(<ForceHealCard />);
    expect(
      await screen.findByText("Healing the cluster from node2"),
    ).toBeTruthy();
    expect(screen.getByText(/This page updates by itself/)).toBeTruthy();
    const items = [...container.querySelectorAll("ol li p")];
    expect(items.map((p) => p.className.includes("text-fg-muted"))).toEqual([
      true,
      true,
      false,
      true,
      false,
    ]);
    expect(items[2].className).toContain("font-medium");
    expect(items[3].textContent).toBe("Waiting for node1");
    expect(items[4].className).toContain("text-fg-subtle");
    expect(screen.getByText("Waiting for node1")).toBeTruthy();
    expect(container.querySelector(".animate-spin")).not.toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a stop in progress as its own single step", async () => {
    serve(
      status({
        heal: heal({ step: "undo", failed: "node1 could not prepare" }),
      }),
    );
    const { container } = renderAt(<ForceHealCard />);
    expect(await screen.findByText("Stopping the heal")).toBeTruthy();
    expect(
      screen.getByText(/node1 could not prepare\. Nothing was deleted/),
    ).toBeTruthy();
    expect(container.querySelectorAll("ol li")).toHaveLength(1);
  });

  it("offers to heal again when a heal is stuck rebuilding with problems", async () => {
    serve(
      status({
        heal: heal({ step: "rebuild" }),
        problems: ["kubernetes_down"],
      }),
    );
    renderAt(<ForceHealCard />);
    fireEvent.click(
      await screen.findByRole("button", { name: "FORCE HEAL again" }),
    );
    expect(screen.getByText("Force heal the cluster?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Force heal the cluster?")).toBeNull();
  });

  it("does not offer to heal again when refused, or not stuck", async () => {
    serve(
      status({
        heal: heal({ step: "undo" }),
        problems: ["kubernetes_down"],
        refusal: "No",
      }),
    );
    const first = renderAt(<ForceHealCard />);
    await screen.findByText("Healing the cluster from node2");
    expect(screen.queryByRole("button")).toBeNull();
    first.unmount();
    serve(status({ heal: heal({ step: "rebuild" }) }));
    renderAt(<ForceHealCard />);
    await screen.findByText("Healing the cluster from node2");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says when another machine is healing this one", async () => {
    serve(
      status(
        {},
        {
          machines: [
            machine({ this_machine: true, reset: reset("preparing") }),
          ],
        },
      ),
    );
    renderAt(<ForceHealCard />);
    expect(
      await screen.findByText("node3 is healing the cluster"),
    ).toBeTruthy();
  });

  it("shows a heal that just finished, with what was left out", async () => {
    serve(
      status({
        heal: heal({
          running: false,
          finished_at: nowSecs() - 5,
          removed_machines: ["node1", "node3"],
        }),
      }),
    );
    renderAt(<ForceHealCard />);
    expect(await screen.findByText("The cluster was healed")).toBeTruthy();
    expect(screen.getByText("node1, node3")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("link", { name: "Add services from backup" }),
    );
    expect(screen.getByTestId("where").textContent).toBe("/");
  });

  it("shows a stopped heal without offering backups", async () => {
    serve(
      status({
        heal: heal({
          running: false,
          failed: "x",
          finished_at: nowSecs() - 5,
          removed_machines: ["node1"],
        }),
      }),
    );
    renderAt(<ForceHealCard />);
    expect(await screen.findByText("The heal was stopped")).toBeTruthy();
    expect(screen.queryByText(/Left out/)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("lists the problems, who is gone and what is lost, and refuses when told to", async () => {
    serve(
      status(
        {
          problems: ["machines_gone", "data_unreachable"],
          refusal: "node1 might come back",
        },
        {
          machines: [
            machine({ answers: false }),
            machine({ label: "node3", answers: false }),
          ],
          lost_groups: 1,
        },
      ),
    );
    renderAt(<ForceHealCard />);
    expect(await screen.findByText("A machine does not answer")).toBeTruthy();
    expect(screen.getByText("node1, node3")).toBeTruthy();
    expect(screen.getByText(/1 group of files have no copy/)).toBeTruthy();
    expect(screen.getByText("node1 might come back")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "FORCE HEAL" })).toBeNull();
  });

  it("counts lost groups in the plural, and says nothing of them when unknown or none", async () => {
    serve(status({ problems: ["ceph_no_quorum"] }, { lost_groups: 3 }));
    const first = renderAt(<ForceHealCard />);
    expect(await screen.findByText(/3 groups of files/)).toBeTruthy();
    expect(screen.queryByText(/Not answering/)).toBeNull();
    first.unmount();
    serve(status({ problems: ["ceph_no_quorum"] }, { lost_groups: null }));
    renderAt(<ForceHealCard />);
    await screen.findByText("Storage has lost its quorum");
    await waitFor(() =>
      expect(screen.queryByText(/groups? of files/)).toBeNull(),
    );
  });

  it("heals only after every gone machine and HEAL are typed", async () => {
    const s = status(
      {
        problems: ["machines_gone"],
        plan: { keep_machines: ["node2"], remove_machines: ["node1", "node3"] },
      },
      { unreadable: ["node1: timeout"] },
    );
    const server = serve(s);
    renderAt(<ForceHealCard />);
    fireEvent.click(await screen.findByRole("button", { name: "FORCE HEAL" }));
    expect(screen.getByText(/Could not read: node1: timeout/)).toBeTruthy();
    expect(screen.getAllByText("node1, node3").length).toBeGreaterThan(0);
    const go = screen.getByRole("button", {
      name: "Erase everything and heal",
    });
    expect(go).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText("Type HEAL to continue"), {
      target: { value: " HEAL " },
    });
    fireEvent.change(screen.getByLabelText("Type node1 to confirm"), {
      target: { value: "node1" },
    });
    expect(go).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText("Type node3 to confirm"), {
      target: { value: "node3 " },
    });
    expect(go).toHaveProperty("disabled", false);
    fireEvent.click(go);
    await waitFor(() =>
      expect(screen.queryByText("Force heal the cluster?")).toBeNull(),
    );
    expect(server.sent("POST", "/api/heal")[0].body).toEqual({
      keep_machines: ["node2"],
      remove_machines: ["node1", "node3"],
    });
    await waitFor(() =>
      expect(server.sent("GET", "/api/heal").length).toBeGreaterThan(1),
    );
  });

  it("says why the heal did not start", async () => {
    const server = serve(status({ problems: ["kubernetes_down"] }));
    server.routes["POST /api/heal"] = reply(409, '{"error":"already healing"}');
    renderAt(<ForceHealCard />);
    fireEvent.click(await screen.findByRole("button", { name: "FORCE HEAL" }));
    expect(screen.queryByLabelText(/to confirm/)).toBeNull();
    expect(screen.queryByText(/Left out for good/)).toBeNull();
    expect(screen.queryByText(/Could not read/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Type HEAL to continue"), {
      target: { value: "HEAL" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Erase everything and heal" }),
    );
    expect(await screen.findByText("already healing")).toBeTruthy();
    server.routes["POST /api/heal"] = () => Promise.reject("x");
    fireEvent.click(
      screen.getByRole("button", { name: "Erase everything and heal" }),
    );
    expect(await screen.findByText("Could not start the heal")).toBeTruthy();
  });

  it("starts a second heal from a stuck one and refreshes", async () => {
    const server = serve(
      status({
        heal: heal({ step: "rebuild" }),
        problems: ["kubernetes_down"],
      }),
    );
    renderAt(<ForceHealCard />);
    fireEvent.click(
      await screen.findByRole("button", { name: "FORCE HEAL again" }),
    );
    fireEvent.change(screen.getByLabelText("Type HEAL to continue"), {
      target: { value: "HEAL" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Erase everything and heal" }),
    );
    await waitFor(() =>
      expect(server.sent("GET", "/api/heal").length).toBeGreaterThan(1),
    );
  });
});

describe("HealBanner details", () => {
  it("links to the progress with a small secondary button", async () => {
    serve(status({ heal: heal() }));
    renderAt(<HealBanner />);
    const link = await screen.findByRole("link", { name: "See progress" });
    expect(link.classList.contains("h-9")).toBe(true);
    expect(link.classList.contains("bg-surface")).toBe(true);
  });
});

describe("ForceHealCard steps", () => {
  it("names the single step of a stop", async () => {
    serve(status({ heal: heal({ step: "undo", failed: "node1 failed" }) }));
    const { container } = renderAt(<ForceHealCard />);
    await screen.findByText("Stopping the heal");
    expect(container.querySelector("ol li")?.textContent).toBe(
      "Putting every machine back as it was",
    );
  });

  it("ticks off steps already done, spins the current one and dims the rest", async () => {
    serve(status({ heal: heal() }));
    const { container } = renderAt(<ForceHealCard />);
    await screen.findByText("Healing the cluster from node2");
    const rows = [...container.querySelectorAll("ol li")];
    const icons = rows.map((li) => classOf(li.querySelector("svg")));
    expect(icons.map((c) => c.includes("text-success"))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(icons.map((c) => c.includes("animate-spin"))).toEqual([
      false,
      false,
      true,
      false,
    ]);
    expect(icons[3]).toContain("text-fg-subtle");
    const labels = rows.map((li) => classOf(li.querySelector(".min-w-0 > p")));
    expect(labels.every((c) => c.includes("text-sm"))).toBe(true);
    expect(labels.map((c) => c.includes("font-medium"))).toEqual([
      false,
      false,
      true,
      false,
    ]);
  });

  it("shows every step done once the heal finished", async () => {
    serve(status({ heal: heal({ running: false, finished_at: nowSecs() }) }));
    const { container } = renderAt(<ForceHealCard />);
    await screen.findByText("The cluster was healed");
    const rows = [...container.querySelectorAll("ol li")];
    expect(rows).toHaveLength(4);
    for (const li of rows) {
      expect(classOf(li.querySelector("svg"))).toContain("text-success");
      expect(classOf(li.querySelector(".min-w-0 > p"))).toContain(
        "text-fg-muted",
      );
    }
    expect(
      screen.getByText(
        "The cluster is as fresh as a new installation. Add your services back from backup on the home page, and switch your disks back on here.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Left out/)).toBeNull();
    const backup = screen.getByRole("link", {
      name: "Add services from backup",
    });
    expect(backup.classList.contains("h-9")).toBe(true);
  });

  it("names the machines a finished heal left out", async () => {
    serve(
      status({
        heal: heal({
          running: false,
          finished_at: nowSecs(),
          removed_machines: ["node1", "node3"],
        }),
      }),
    );
    renderAt(<ForceHealCard />);
    expect((await screen.findByText(/Left out:/)).textContent).toBe(
      "Left out: node1, node3. To use them again, install them again.",
    );
  });
});

describe("ForceHealCard healing again", () => {
  it("does not offer it before the cluster is being rebuilt", async () => {
    serve(
      status({
        heal: heal({ step: "restart" }),
        problems: ["kubernetes_down"],
      }),
    );
    renderAt(<ForceHealCard />);
    await screen.findByText("Healing the cluster from node2");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("offers it while every machine is being put back", async () => {
    serve(
      status({
        heal: heal({ step: "undo" }),
        problems: ["kubernetes_down"],
      }),
    );
    renderAt(<ForceHealCard />);
    expect(
      await screen.findByRole("button", { name: "FORCE HEAL again" }),
    ).toBeTruthy();
    expect(screen.queryByText("Force heal the cluster?")).toBeNull();
  });
});

describe("ForceHealCard problems", () => {
  it("lists who does not answer after a colon", async () => {
    serve(
      status(
        { problems: ["machines_gone"] },
        {
          machines: [
            machine({ answers: false }),
            machine({ label: "node3", answers: false }),
          ],
        },
      ),
    );
    renderAt(<ForceHealCard />);
    expect((await screen.findByText(/Not answering:/)).textContent).toBe(
      "Not answering: node1, node3",
    );
  });

  it("says nothing of lost files when no group is lost", async () => {
    serve(status({ problems: ["ceph_no_quorum"] }, { lost_groups: 0 }));
    renderAt(<ForceHealCard />);
    await screen.findByText("Storage has lost its quorum");
    expect(screen.queryByText(/groups? of files/)).toBeNull();
  });
});

describe("HealDialog", () => {
  it("words the plan with its spaces and separators", async () => {
    serve(
      status(
        {
          problems: ["machines_gone"],
          plan: {
            keep_machines: ["node2", "node4"],
            remove_machines: ["node1", "node3"],
          },
        },
        { unreadable: ["node1: timeout", "node3: refused"] },
      ),
    );
    renderAt(<ForceHealCard />);
    fireEvent.click(await screen.findByRole("button", { name: "FORCE HEAL" }));
    expect(screen.getByText(/brand new\./).textContent).toContain(
      "they were brand new. Every service and every stored file on them is erased. Afterwards,",
    );
    expect(screen.getByText(/The new cluster:/).textContent).toContain(
      "The new cluster: node2, node4, created by node2.",
    );
    expect(screen.getByText(/Left out for good:/).textContent).toContain(
      "Left out for good: node1, node3. They must",
    );
    expect(screen.getByText(/Could not read:/).textContent).toContain(
      "Could not read: node1: timeout; node3: refused. The list of",
    );
  });

  it("starts with empty boxes and keeps what is typed in them", async () => {
    serve(
      status({
        problems: ["machines_gone"],
        plan: { keep_machines: ["node2"], remove_machines: ["node1"] },
      }),
    );
    renderAt(<ForceHealCard />);
    fireEvent.click(await screen.findByRole("button", { name: "FORCE HEAL" }));
    const phrase = screen.getByLabelText(
      "Type HEAL to continue",
    ) as HTMLInputElement;
    const node1 = screen.getByLabelText(
      "Type node1 to confirm",
    ) as HTMLInputElement;
    expect([phrase.value, node1.value]).toEqual(["", ""]);
    fireEvent.change(node1, { target: { value: "nod" } });
    expect(node1.value).toBe("nod");
  });

  it("asks for HEAL even when no machine is left out", async () => {
    serve(status({ problems: ["kubernetes_down"] }));
    renderAt(<ForceHealCard />);
    fireEvent.click(await screen.findByRole("button", { name: "FORCE HEAL" }));
    expect(screen.queryByText(/Make sure each of these machines/)).toBeNull();
    const go = screen.getByRole("button", {
      name: "Erase everything and heal",
    });
    expect(go).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText("Type HEAL to continue"), {
      target: { value: "HEAL" },
    });
    expect(go).toHaveProperty("disabled", false);
  });

  it("locks the dialog while the heal starts and clears the last error", async () => {
    const server = serve(status({ problems: ["kubernetes_down"] }));
    server.routes["POST /api/heal"] = reply(409, '{"error":"already healing"}');
    renderAt(<ForceHealCard />);
    fireEvent.click(await screen.findByRole("button", { name: "FORCE HEAL" }));
    expect(document.querySelector("p.text-danger")).toBeNull();
    fireEvent.change(screen.getByLabelText("Type HEAL to continue"), {
      target: { value: "HEAL" },
    });
    const go = screen.getByRole("button", {
      name: "Erase everything and heal",
    });
    fireEvent.click(go);
    const shown = await screen.findByText("already healing");
    expect(shown.tagName).toBe("P");
    expect(shown.className).toContain("text-danger");
    const pending = deferred<undefined>();
    server.routes["POST /api/heal"] = () => pending.promise;
    fireEvent.click(go);
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveProperty(
      "disabled",
      true,
    );
    expect(screen.queryByText("already healing")).toBeNull();
    await act(async () => pending.resolve(undefined));
    await waitFor(() =>
      expect(screen.queryByText("Force heal the cluster?")).toBeNull(),
    );
  });
});
