import { describe, expect, it } from "vitest";
import { buttonClass } from "./button-variants";

const BASE = [
  "inline-flex items-center justify-center gap-2 rounded-control font-medium",
  "transition-[background-color,border-color,color,transform] duration-150",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
  "disabled:pointer-events-none disabled:opacity-50",
  "active:scale-[0.97]",
].join(" ");

const VARIANTS = {
  primary: "bg-primary text-primary-fg hover:bg-primary-deep",
  secondary:
    "border border-border-strong bg-surface text-fg hover:border-fg-subtle hover:bg-surface-2",
  outline:
    "border border-border-strong bg-transparent text-fg hover:bg-surface-2",
  ghost: "bg-transparent text-fg-muted hover:bg-surface-2 hover:text-fg",
  danger: "bg-danger text-white hover:bg-danger-deep",
  quiet:
    "bg-transparent text-danger hover:bg-danger-soft border border-transparent",
} as const;

const SIZES = {
  md: "h-11 px-4 text-sm",
  sm: "h-9 px-3 text-sm",
  lg: "h-12 px-6 text-base",
  icon: "h-11 w-11",
  "icon-sm": "h-9 w-9",
} as const;

type Variant = keyof typeof VARIANTS;
type Size = keyof typeof SIZES;

function tokens(...parts: string[]) {
  return parts.join(" ").split(" ").filter(Boolean).sort();
}

describe("button classes", () => {
  it("a plain button is a medium primary button that does not fill its row", () => {
    const want = tokens(BASE, VARIANTS.primary, SIZES.md);
    expect(tokens(buttonClass())).toEqual(want);
  });

  it("every variant has its own colours", () => {
    for (const variant of Object.keys(VARIANTS) as Variant[]) {
      const want = tokens(BASE, VARIANTS[variant], SIZES.md);
      expect(tokens(buttonClass({ variant }))).toEqual(want);
    }
  });

  it("every size has its own height and padding", () => {
    for (const size of Object.keys(SIZES) as Size[]) {
      const want = tokens(BASE, VARIANTS.primary, SIZES[size]);
      expect(tokens(buttonClass({ size }))).toEqual(want);
    }
  });

  it("a full button fills its row", () => {
    const want = tokens(BASE, VARIANTS.primary, SIZES.md, "w-full");
    expect(tokens(buttonClass({ full: true }))).toEqual(want);
  });
});
