import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useHideOnScroll } from "./useHideOnScroll";

let frames: FrameRequestCallback[] = [];

function at(y: number) {
  Object.defineProperty(window, "scrollY", { configurable: true, value: y });
}

function scrollTo(y: number) {
  at(y);
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
  act(() => frames.splice(0).forEach((f) => f(0)));
}

function watch(startY: number, threshold?: number) {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) =>
    frames.push(cb),
  );
  at(startY);
  return renderHook(({ t }) => useHideOnScroll(t), {
    initialProps: { t: threshold },
  });
}

afterEach(() => at(0));

describe("hiding the bottom bar on scroll", () => {
  it("ignores a scroll of exactly the threshold", () => {
    const { result } = watch(100);
    scrollTo(110);
    expect(result.current).toBe(false);
  });

  it("hides once a scroll down passes the threshold", () => {
    const { result } = watch(100);
    scrollTo(111);
    expect(result.current).toBe(true);
  });

  it("stays hidden through a small scroll back up", () => {
    const { result } = watch(0);
    scrollTo(80);
    expect(result.current).toBe(true);
    scrollTo(75);
    expect(result.current).toBe(true);
  });

  it("stays shown when a scroll down ends exactly at the top bar's height", () => {
    const { result } = watch(50);
    scrollTo(72);
    expect(result.current).toBe(false);
  });

  it("uses the threshold it is given now, not the first one", () => {
    const { result, rerender } = watch(0, 10);
    rerender({ t: 100 });
    scrollTo(80);
    expect(result.current).toBe(false);
  });

  it("listens to scrolling without blocking it", () => {
    const listen = vi.spyOn(window, "addEventListener");
    watch(0);
    expect(listen).toHaveBeenCalledWith("scroll", expect.any(Function), {
      passive: true,
    });
  });
});
