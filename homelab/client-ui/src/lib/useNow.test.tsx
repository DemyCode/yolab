import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useNow } from "./useNow";

describe("useNow with a changing interval", () => {
  it("ticks at the new interval once it changes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    const { result, rerender } = renderHook(({ every }) => useNow(every), {
      initialProps: { every: 1000 },
    });
    rerender({ every: 5000 });
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe(1_000_000);
    act(() => vi.advanceTimersByTime(4000));
    expect(result.current).toBe(1_005_000);
  });
});
