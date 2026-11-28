import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useRestorePoints } from "./useRestorePoints";
import { settle } from "@/test/server";

function heldAnswers() {
  const answers: ((r: Response) => void)[] = [];
  const failures: ((e: Error) => void)[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((resolve, reject) => {
          answers.push(resolve);
          failures.push(reject);
        }),
    ),
  );
  return { answers, failures };
}

const listing = (id: string) =>
  new Response(
    JSON.stringify({
      points: [{ snapshot_id: id, time: "2026-01-01T00:00:00Z" }],
    }),
  );

function switching() {
  return renderHook(({ ns }) => useRestorePoints(ns), {
    initialProps: { ns: "a" },
  });
}

const ids = (points: { snapshot_id: string }[] | null) =>
  points?.map((p) => p.snapshot_id);

describe("useRestorePoints, when the service changes", () => {
  it("keeps the points of the service now shown when an older answer comes later", async () => {
    const { answers } = heldAnswers();
    const { result, rerender } = switching();
    rerender({ ns: "b" });
    await act(async () => answers[1](listing("b1")));
    await waitFor(() => expect(ids(result.current.points)).toEqual(["b1"]));
    await act(async () => answers[0](listing("a1")));
    await settle();
    expect(ids(result.current.points)).toEqual(["b1"]);
  });

  it("keeps the points of the service now shown when an older failure comes later", async () => {
    const { answers, failures } = heldAnswers();
    const { result, rerender } = switching();
    rerender({ ns: "b" });
    await act(async () => answers[1](listing("b1")));
    await waitFor(() => expect(ids(result.current.points)).toEqual(["b1"]));
    await act(async () => failures[0](new Error("late")));
    await settle();
    expect(ids(result.current.points)).toEqual(["b1"]);
    expect(result.current.error).toBeNull();
  });

  it("shows no points while the newly shown service is read", async () => {
    const { answers } = heldAnswers();
    const { result, rerender } = switching();
    await act(async () => answers[0](listing("a1")));
    await waitFor(() => expect(ids(result.current.points)).toEqual(["a1"]));
    rerender({ ns: "b" });
    expect(result.current).toEqual({ points: null, error: null });
  });
});
