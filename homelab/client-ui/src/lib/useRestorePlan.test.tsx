import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useRestorePlan } from "./useRestorePlan";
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

const json = (body: unknown) => new Response(JSON.stringify(body));

function choosing() {
  return renderHook(({ snap }) => useRestorePlan("a", snap), {
    initialProps: { snap: "s1" },
  });
}

describe("useRestorePlan, when the chosen point changes", () => {
  it("keeps the plan of the point now chosen when an older answer comes later", async () => {
    const { answers } = heldAnswers();
    const { result, rerender } = choosing();
    rerender({ snap: "s2" });
    await act(async () => answers[1](json({ which: 2 })));
    await waitFor(() => expect(result.current.plan).toEqual({ which: 2 }));
    await act(async () => answers[0](json({ which: 1 })));
    await settle();
    expect(result.current).toEqual({ plan: { which: 2 }, error: null });
  });

  it("keeps the plan of the point now chosen when an older failure comes later", async () => {
    const { answers, failures } = heldAnswers();
    const { result, rerender } = choosing();
    rerender({ snap: "s2" });
    await act(async () => answers[1](json({ which: 2 })));
    await waitFor(() => expect(result.current.plan).toEqual({ which: 2 }));
    await act(async () => failures[0](new Error("late")));
    await settle();
    expect(result.current).toEqual({ plan: { which: 2 }, error: null });
  });

  it("shows no plan while the newly chosen point is read", async () => {
    const { answers } = heldAnswers();
    const { result, rerender } = choosing();
    await act(async () => answers[0](json({ which: 1 })));
    await waitFor(() => expect(result.current.plan).toEqual({ which: 1 }));
    rerender({ snap: "s2" });
    expect(result.current).toEqual({ plan: null, error: null });
  });
});
