import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  HEAL_PROBLEM_LABELS,
  HEAL_STEP_LABELS,
  healBannerTone,
  healedFrom,
  oneBanner,
  recentlyFinished,
  useHealStatus,
  type Heal,
  type HealProblem,
  type HealStatus,
  type MachineReset,
} from "./heal";
import { fakeServer } from "@/test/server";

const reset = (phase: MachineReset["phase"]): MachineReset => ({
  heal_id: "h1",
  driver: "node1",
  phase,
  error: null,
});

function status(machines: HealStatus["survey"]["machines"]): HealStatus {
  return {
    survey: {
      me: "node2",
      machines,
      unreadable: [],
      ceph_quorum: true,
      kubernetes: true,
      uptime_secs: 100,
      lost_groups: 0,
    },
    problems: [],
    refusal: null,
    plan: { keep_machines: [], remove_machines: [] },
    heal: null,
  };
}

const machine = (
  over: Partial<HealStatus["survey"]["machines"][number]> = {},
) => ({
  label: "node2",
  name: "node2",
  addr: "fd00:cafe::2",
  this_machine: false,
  answers: true,
  reset: null as MachineReset | null,
  ...over,
});

describe("heal labels", () => {
  it("has plain-language wording for every step", () => {
    for (const [step, label] of Object.entries(HEAL_STEP_LABELS)) {
      expect(label.length, step).toBeGreaterThan(10);
      expect(label, step).not.toMatch(/ceph|k3s|systemd|etcd|osd/i);
    }
  });

  it("has plain-language wording for every problem", () => {
    for (const [problem, label] of Object.entries(HEAL_PROBLEM_LABELS)) {
      expect(label.length, problem).toBeGreaterThan(10);
      expect(label, problem).not.toMatch(/ceph|k3s|kubernetes|etcd|osd|rbd/i);
    }
  });
});

describe("healedFrom", () => {
  it("reports a heal another machine is running on this one", () => {
    for (const phase of ["preparing", "prepared", "armed"] as const) {
      const found = healedFrom(
        status([machine({ this_machine: true, reset: reset(phase) })]),
      );
      expect(found?.phase, phase).toBe(phase);
    }
  });

  it("stops reporting once the reset is over", () => {
    for (const phase of ["failed", "restarted", "undone"] as const) {
      expect(
        healedFrom(
          status([machine({ this_machine: true, reset: reset(phase) })]),
        ),
        phase,
      ).toBeNull();
    }
  });

  it("ignores a reset that belongs to a different machine", () => {
    expect(
      healedFrom(
        status([machine({ this_machine: false, reset: reset("armed") })]),
      ),
    ).toBeNull();
  });

  it("copes with this machine not being in the survey at all", () => {
    expect(healedFrom(status([]))).toBeNull();
  });
});

const finishedHeal = (
  finished_at: number,
  failed: string | null = null,
): Heal => ({
  id: "h1",
  driver: "node1",
  running: false,
  failed,
  started_at: 0,
  finished_at,
  step: "rebuild",
  steps: ["prepare", "arm", "restart", "rebuild"],
  members: [],
  removed_machines: [],
  waiting: null,
});

describe("the one banner a screen shows", () => {
  it("the most serious one wins, and the first listed breaks a tie", () => {
    expect(
      oneBanner<"a" | "b" | "c">([
        ["a", "info"],
        ["b", "error"],
        ["c", "error"],
      ]),
    ).toBe("b");
    expect(
      oneBanner<"a" | "b">([
        ["a", "warning"],
        ["b", "info"],
      ]),
    ).toBe("a");
  });

  it("nothing to say shows nothing", () => {
    expect(oneBanner<"a">([["a", null]])).toBeNull();
  });
});

describe("the heal banner", () => {
  it("is red while a machine or disk is lost, and quiet when nothing happened", () => {
    expect(
      healBannerTone({ ...status([]), problems: ["machines_gone"] }, 0),
    ).toBe("error");
    expect(healBannerTone(status([]), 0)).toBeNull();
    expect(healBannerTone(undefined, 0)).toBeNull();
  });

  it("reports a finished heal for a day, as a warning if it was stopped", () => {
    const done = { ...status([]), heal: finishedHeal(1000) };
    expect(healBannerTone(done, 1000 + 3600)).toBe("info");
    expect(healBannerTone(done, 1000 + 25 * 3600)).toBeNull();
    expect(
      healBannerTone(
        { ...status([]), heal: finishedHeal(1000, "stopped") },
        1001,
      ),
    ).toBe("warning");
    expect(recentlyFinished(finishedHeal(1000), 1000 + 25 * 3600)).toBeNull();
  });
});

describe("the heal banner while healing", () => {
  it("is informational while a heal runs, even with problems", () => {
    const running = {
      ...status([]),
      problems: ["machines_gone"] as HealProblem[],
      heal: { ...finishedHeal(1000), running: true, finished_at: null },
    };
    expect(healBannerTone(running, 0)).toBe("info");
  });

  it("is informational while this machine is being reset", () => {
    expect(
      healBannerTone(
        status([machine({ this_machine: true, reset: reset("armed") })]),
        0,
      ),
    ).toBe("info");
  });
});

describe("when a heal counts as recently finished", () => {
  it("is the finished heal itself, so its outcome can be shown", () => {
    const heal = finishedHeal(1000);
    expect(recentlyFinished(heal, 1001)).toBe(heal);
  });

  it("stops exactly a day after the heal finished", () => {
    expect(recentlyFinished(finishedHeal(1000), 1000 + 24 * 3600)).toBeNull();
    expect(
      recentlyFinished(finishedHeal(1000), 1000 + 24 * 3600 - 1),
    ).not.toBeNull();
  });

  it("is not a heal that never finished, or still runs", () => {
    expect(
      recentlyFinished({ ...finishedHeal(0), finished_at: null }, 0),
    ).toBeNull();
    expect(
      recentlyFinished({ ...finishedHeal(1000), running: true }, 1001),
    ).toBeNull();
    expect(recentlyFinished(null, 0)).toBeNull();
  });
});

describe("useHealStatus", () => {
  it("asks again after the interval it is given", async () => {
    vi.useFakeTimers();
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    const server = fakeServer({ "GET /api/heal": status([]) });
    renderHook(() => useHealStatus(5000));
    await act(async () => {});
    expect(server.sent("GET", "/api/heal")).toHaveLength(1);
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(server.sent("GET", "/api/heal")).toHaveLength(2);
  });
});
