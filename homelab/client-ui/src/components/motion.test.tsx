import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnimatedList, Collapse, RollingNumber, Swap } from "./motion";

interface Anim {
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  el: Element;
  onfinish: (() => void) | null;
  cancel: ReturnType<typeof vi.fn>;
}

const proto = Element.prototype as unknown as Record<string, unknown>;

function motion({ getAnimations = true } = {}) {
  const anims: Anim[] = [];
  proto.animate = function (
    this: Element,
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions,
  ) {
    const a: Anim = {
      keyframes,
      options,
      el: this,
      onfinish: null,
      cancel: vi.fn(),
    };
    anims.push(a);
    return a;
  };
  if (getAnimations) {
    proto.getAnimations = function (this: Element) {
      return anims.filter((a) => a.el === this);
    };
  }
  return anims;
}

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

function placedBy(stepX: number, stepY: number) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const i = [...(this.parentElement?.children ?? [])].indexOf(this);
      return { left: i * stepX, top: i * stepY } as DOMRect;
    },
  );
}

function placed() {
  placedBy(0, 10);
}

function reducedMotion() {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("reduce"),
  }));
}

afterEach(() => {
  delete proto.animate;
  delete proto.getAnimations;
});

const list = (items: string[], as?: "div" | "li" | "tr") => (
  <AnimatedList items={items} keyOf={(s) => s} itemClassName="row" as={as}>
    {(s) => s}
  </AnimatedList>
);

const shown = (container: HTMLElement) =>
  [...container.querySelectorAll(".row")].map((r) => r.textContent);

describe("AnimatedList without animation", () => {
  it("adds and drops rows at once", () => {
    const { container, rerender } = render(list(["a", "b"]));
    expect(shown(container)).toEqual(["a", "b"]);
    rerender(list(["b", "c"]));
    expect(shown(container)).toEqual(["b", "c"]);
  });

  it("renders as list items or table rows", () => {
    const { container } = render(<ul>{list(["a"], "li")}</ul>);
    expect(container.querySelector("li.row")).not.toBeNull();
    const table = render(
      <table>
        <tbody>{list(["a"], "tr")}</tbody>
      </table>,
    );
    expect(table.container.querySelector("tr.row")).not.toBeNull();
  });

  it("does not animate when the person asked for less motion", () => {
    const anims = motion();
    reducedMotion();
    const { container, rerender } = render(list(["a"]));
    rerender(list(["b"]));
    expect(anims).toHaveLength(0);
    expect(shown(container)).toEqual(["b"]);
  });
});

describe("AnimatedList with animation", () => {
  it("fades a new row in, but not the rows it started with", () => {
    const anims = motion();
    const { rerender } = render(list(["a"]));
    expect(anims).toHaveLength(0);
    rerender(list(["a", "b"]));
    expect(anims).toHaveLength(1);
    expect(anims[0].el.textContent).toBe("b");
    expect(anims[0].keyframes[0]).toMatchObject({ opacity: 0 });
  });

  it("fades a removed row out, keeps it unclickable, and drops it when done", () => {
    const anims = motion();
    const { container, rerender } = render(list(["a", "b"]));
    rerender(list(["a"]));
    const leaving = container.querySelector("[data-leaving]") as HTMLElement;
    expect(leaving.textContent).toBe("b");
    expect(leaving.getAttribute("aria-hidden")).toBe("true");
    expect(leaving.style.pointerEvents).toBe("none");
    expect(anims[0].options.fill).toBe("forwards");
    rerender(list(["a"]));
    expect(anims).toHaveLength(1);
    act(() => anims[0].onfinish!());
    expect(shown(container)).toEqual(["a"]);
  });

  it("a row that comes back while fading out is kept and its fade stopped", () => {
    const anims = motion();
    const { container, rerender } = render(list(["a", "b"]));
    rerender(list(["a"]));
    rerender(list(["a", "b"]));
    expect(container.querySelector("[data-leaving]")).toBeNull();
    const b = [...container.querySelectorAll(".row")][1] as HTMLElement;
    expect(b.style.pointerEvents).toBe("");
    expect(anims[0].cancel).toHaveBeenCalledOnce();
  });

  it("a returning row in a browser without getAnimations is just kept", () => {
    motion({ getAnimations: false });
    const { container, rerender } = render(list(["a", "b"]));
    rerender(list(["a"]));
    rerender(list(["a", "b"]));
    expect(shown(container)).toEqual(["a", "b"]);
  });

  it("slides rows that moved, and leaves still rows alone", () => {
    const anims = motion();
    placed();
    const { rerender } = render(<div>{list(["a", "b", "c"])}</div>);
    rerender(<div>{list(["b", "a", "c"])}</div>);
    expect(anims.map((a) => [a.el.textContent, a.keyframes[0]])).toEqual([
      ["b", { transform: "translate(0px, 10px)" }],
      ["a", { transform: "translate(0px, -10px)" }],
    ]);
  });
});

describe("AnimatedList motion", () => {
  it("fades a new row up into place with the shared easing", () => {
    const anims = motion();
    const { rerender } = render(list(["a"]));
    rerender(list(["a", "b"]));
    expect(anims[0].keyframes).toEqual([
      { opacity: 0, transform: "translateY(6px) scale(0.98)" },
      { opacity: 1, transform: "none" },
    ]);
    expect(anims[0].options).toEqual({ duration: 260, easing: EASE });
  });

  it("fades a removed row out by shrinking it a little", () => {
    const anims = motion();
    const { rerender } = render(list(["a", "b"]));
    rerender(list(["a"]));
    expect(anims[0].keyframes).toEqual([
      { opacity: 1, transform: "scale(1)" },
      { opacity: 0, transform: "scale(0.96)" },
    ]);
    expect(anims[0].options).toEqual({
      duration: 200,
      easing: EASE,
      fill: "forwards",
    });
  });

  it("slides the rows below a dropped row up into its place", () => {
    const anims = motion();
    placed();
    const { container, rerender } = render(<div>{list(["a", "b", "c"])}</div>);
    rerender(<div>{list(["a", "c"])}</div>);
    act(() => anims[0].onfinish!());
    expect(shown(container)).toEqual(["a", "c"]);
    expect(
      anims.slice(1).map((a) => [a.el.textContent, a.keyframes, a.options]),
    ).toEqual([
      [
        "c",
        [{ transform: "translate(0px, 10px)" }, { transform: "none" }],
        { duration: 320, easing: EASE },
      ],
    ]);
  });

  it("slides a row that moved sideways by a single pixel", () => {
    const anims = motion();
    placedBy(1, 0);
    const { rerender } = render(<div>{list(["a", "b"])}</div>);
    rerender(<div>{list(["b", "a"])}</div>);
    expect(anims.map((a) => [a.el.textContent, a.keyframes[0]])).toEqual([
      ["b", { transform: "translate(1px, 0px)" }],
      ["a", { transform: "translate(-1px, 0px)" }],
    ]);
  });

  it("slides a row that moved down by a single pixel", () => {
    const anims = motion();
    placedBy(0, 1);
    const { rerender } = render(<div>{list(["a", "b"])}</div>);
    rerender(<div>{list(["b", "a"])}</div>);
    expect(anims.map((a) => [a.el.textContent, a.keyframes[0]])).toEqual([
      ["b", { transform: "translate(0px, 1px)" }],
      ["a", { transform: "translate(0px, -1px)" }],
    ]);
  });

  it("drops only the row whose fade finished, while another still fades", () => {
    const anims = motion();
    const { container, rerender } = render(list(["a", "b", "c"]));
    rerender(list(["a"]));
    expect(anims.map((a) => a.el.textContent)).toEqual(["b", "c"]);
    act(() => anims[0].onfinish!());
    expect(shown(container)).toEqual(["a", "c"]);
    expect(container.querySelector("[data-leaving]")?.textContent).toBe("c");
  });

  it("fades each new row in only once", () => {
    const anims = motion();
    const { rerender } = render(list(["a"]));
    rerender(list(["a", "b"]));
    rerender(list(["a", "b", "c"]));
    expect(anims.map((a) => a.el.textContent)).toEqual(["b", "c"]);
  });

  it("fades a row out again when it leaves a second time", () => {
    const anims = motion();
    const { container, rerender } = render(list(["a", "b"]));
    rerender(list(["a"]));
    rerender(list(["a", "b"]));
    rerender(list(["a"]));
    expect(anims).toHaveLength(2);
    act(() => anims[1].onfinish!());
    expect(shown(container)).toEqual(["a"]);
  });

  it("a row that comes back after its fade finished has no fade to stop", () => {
    const anims = motion();
    const getAnimations = vi.fn(() => []);
    proto.getAnimations = getAnimations;
    const { container, rerender } = render(list(["a", "b"]));
    rerender(list(["a"]));
    act(() => anims[0].onfinish!());
    rerender(list(["a", "b"]));
    expect(shown(container)).toEqual(["a", "b"]);
    expect(getAnimations).not.toHaveBeenCalled();
  });

  it("forgets where a dropped row was, so it does not slide in from there", () => {
    const anims = motion();
    placed();
    const { container, rerender } = render(<div>{list(["a", "b"])}</div>);
    rerender(<div>{list(["a"])}</div>);
    act(() => anims[0].onfinish!());
    rerender(<div>{list(["a", "b"])}</div>);
    expect(shown(container)).toEqual(["a", "b"]);
    expect(anims).toHaveLength(1);
  });

  it("keys rows with the newest keyOf it was given", () => {
    motion();
    const { container, rerender } = render(
      <AnimatedList items={["a1"]} keyOf={(s) => s[0]} itemClassName="row">
        {(s) => s}
      </AnimatedList>,
    );
    rerender(
      <AnimatedList items={["a2"]} keyOf={(s) => s} itemClassName="row">
        {(s) => s}
      </AnimatedList>,
    );
    expect(shown(container)).toEqual(["a1", "a2"]);
    expect(container.querySelector("[data-leaving]")?.textContent).toBe("a1");
  });
});

describe("RollingNumber", () => {
  function frames(startAt = 0) {
    const queue: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) =>
      queue.push(cb),
    );
    const cancel = vi.fn();
    vi.stubGlobal("cancelAnimationFrame", cancel);
    vi.spyOn(performance, "now").mockReturnValue(startAt);
    return {
      cancel,
      pending: () => queue.length,
      run(at: number) {
        const cb = queue.shift()!;
        act(() => cb(at));
      },
    };
  }

  it("rolls to a new value over its time and stops there", () => {
    const f = frames();
    const { container, rerender } = render(
      <RollingNumber value={0} className="n" />,
    );
    expect(container.textContent).toBe("0");
    expect(container.firstElementChild!.className).toBe("tabular-nums n");
    rerender(<RollingNumber value={100} />);
    f.run(350);
    const mid = Number(container.textContent);
    expect(mid).toBeGreaterThan(50);
    expect(mid).toBeLessThan(100);
    f.run(700);
    expect(container.textContent).toBe("100");
  });

  it("rolls by the time passed since it started, not by the clock", () => {
    const f = frames(1000);
    const { container, rerender } = render(<RollingNumber value={0} />);
    rerender(<RollingNumber value={100} />);
    f.run(1350);
    expect(container.textContent).toBe("88");
  });

  it("lands on the value at the end of its time and asks for no more frames", () => {
    const f = frames();
    const { container, rerender } = render(<RollingNumber value={0} />);
    rerender(<RollingNumber value={100} />);
    f.run(700);
    expect(container.textContent).toBe("100");
    expect(f.pending()).toBe(0);
  });

  it("rolls from the value it showed before, not from zero", () => {
    const f = frames();
    const { container, rerender } = render(<RollingNumber value={100} />);
    rerender(<RollingNumber value={200} />);
    f.run(350);
    expect(container.textContent).toBe("188");
  });

  it("does nothing when the value did not change", () => {
    const f = frames();
    const { rerender } = render(<RollingNumber value={5} />);
    rerender(<RollingNumber value={5} />);
    expect(f.cancel).not.toHaveBeenCalled();
  });

  it("stops rolling when it goes away", () => {
    const f = frames();
    const { rerender, unmount } = render(<RollingNumber value={0} />);
    rerender(<RollingNumber value={10} />);
    unmount();
    expect(f.cancel).toHaveBeenCalled();
  });

  it("jumps straight to the value with less motion or without frames", () => {
    reducedMotion();
    const a = render(<RollingNumber value={1} format={(n) => `${n}%`} />);
    a.rerender(<RollingNumber value={2.5} format={(n) => `${n}%`} />);
    expect(a.container.textContent).toBe("2.5%");
    vi.unstubAllGlobals();
    vi.stubGlobal("requestAnimationFrame", undefined);
    const b = render(<RollingNumber value={1} />);
    b.rerender(<RollingNumber value={2.25} />);
    expect(b.container.textContent).toBe("2.25");
  });
});

describe("Collapse", () => {
  it("shows its content while open and hides it at once without animation", () => {
    const { container, rerender } = render(
      <Collapse open className="c">
        <p>inside</p>
      </Collapse>,
    );
    expect(container.firstElementChild!.className).toBe("flow-root c");
    rerender(
      <Collapse open={false}>
        <p>inside</p>
      </Collapse>,
    );
    expect(container.innerHTML).toBe("");
    rerender(
      <Collapse open>
        <p>again</p>
      </Collapse>,
    );
    expect(screen.getByText("again")).toBeTruthy();
  });

  it("starts closed with nothing in it", () => {
    const { container } = render(
      <Collapse open={false}>
        <p>inside</p>
      </Collapse>,
    );
    expect(container.innerHTML).toBe("");
  });

  it("animates closed keeping the last content, then removes it", () => {
    const anims = motion();
    const { container, rerender } = render(
      <Collapse open>
        <p>first</p>
      </Collapse>,
    );
    rerender(
      <Collapse open>
        <p>latest</p>
      </Collapse>,
    );
    rerender(
      <Collapse open={false}>
        <p>ignored</p>
      </Collapse>,
    );
    expect(screen.getByText("latest")).toBeTruthy();
    expect(anims).toHaveLength(1);
    expect(anims[0].keyframes[1]).toEqual({ height: "0px", opacity: 0 });
    const el = container.firstElementChild as HTMLElement;
    expect(el.style.overflow).toBe("hidden");
    act(() => anims[0].onfinish!());
    expect(container.innerHTML).toBe("");
  });

  it("animates open and lets its content overflow again when done", () => {
    const anims = motion();
    const { container, rerender } = render(
      <Collapse open={false}>
        <p>inside</p>
      </Collapse>,
    );
    rerender(
      <Collapse open>
        <p>inside</p>
      </Collapse>,
    );
    expect(anims[0].keyframes[0]).toEqual({ height: "0px", opacity: 0 });
    const el = container.firstElementChild as HTMLElement;
    act(() => anims[0].onfinish!());
    expect(el.style.overflow).toBe("");
    expect(screen.getByText("inside")).toBeTruthy();
  });

  it("opens to its full height with the shared easing", () => {
    const anims = motion();
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(120);
    const { rerender } = render(
      <Collapse open={false}>
        <p>inside</p>
      </Collapse>,
    );
    rerender(
      <Collapse open>
        <p>inside</p>
      </Collapse>,
    );
    expect(anims[0].keyframes).toEqual([
      { height: "0px", opacity: 0 },
      { height: "120px", opacity: 1 },
    ]);
    expect(anims[0].options).toEqual({ duration: 260, easing: EASE });
  });

  it("closes at once in a place with no DOM elements to animate", () => {
    const { container, rerender } = render(
      <Collapse open>
        <p>inside</p>
      </Collapse>,
    );
    vi.stubGlobal("Element", undefined);
    rerender(
      <Collapse open={false}>
        <p>inside</p>
      </Collapse>,
    );
    vi.unstubAllGlobals();
    expect(container.innerHTML).toBe("");
  });

  it("stops a running animation before starting the next", () => {
    const anims = motion();
    const { rerender } = render(
      <Collapse open>
        <p>x</p>
      </Collapse>,
    );
    rerender(
      <Collapse open={false}>
        <p>x</p>
      </Collapse>,
    );
    rerender(
      <Collapse open>
        <p>x</p>
      </Collapse>,
    );
    expect(anims[0].cancel).toHaveBeenCalledOnce();
    expect(anims).toHaveLength(2);
  });
});

describe("Swap", () => {
  it("fades in new content when its id changes", () => {
    const anims = motion();
    const { container, rerender } = render(<Swap id="a">A</Swap>);
    expect(container.firstElementChild!.className).toBe("inline-block");
    rerender(<Swap id="a">A</Swap>);
    expect(anims).toHaveLength(0);
    rerender(
      <Swap id="b" className="s">
        B
      </Swap>,
    );
    expect(anims).toHaveLength(1);
    expect(container.firstElementChild!.className).toBe("s");
  });

  it("fades its new content up into place with the shared easing", () => {
    const anims = motion();
    const { rerender } = render(<Swap id="a">A</Swap>);
    rerender(<Swap id="b">B</Swap>);
    expect(anims[0].keyframes).toEqual([
      { opacity: 0, transform: "translateY(3px)" },
      { opacity: 1, transform: "none" },
    ]);
    expect(anims[0].options).toEqual({ duration: 260, easing: EASE });
  });

  it("just swaps without animation", () => {
    const { container, rerender } = render(<Swap id={1}>A</Swap>);
    rerender(<Swap id={2}>B</Swap>);
    expect(container.textContent).toBe("B");
  });
});
