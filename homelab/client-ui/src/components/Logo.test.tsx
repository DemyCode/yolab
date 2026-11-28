import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo, Wordmark } from "./Logo";

describe("Logo images", () => {
  it("cannot be dragged off the page", () => {
    const { container } = render(
      <>
        <Logo />
        <Wordmark />
      </>,
    );
    const imgs = [...container.querySelectorAll("img")];
    expect(imgs).toHaveLength(4);
    expect(imgs.map((i) => i.getAttribute("draggable"))).toEqual([
      "false",
      "false",
      "false",
      "false",
    ]);
  });
});
