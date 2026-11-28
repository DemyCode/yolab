import { render } from "@testing-library/react";
import type { ObjectFieldTemplateProps } from "@rjsf/utils";
import { describe, expect, it } from "vitest";
import { ObjectFieldTemplate } from "./templates";

const object = (id: string) =>
  render(
    <ObjectFieldTemplate
      {...({
        idSchema: { $id: id },
        properties: [{ name: "a", content: <span>A</span> }],
      } as unknown as ObjectFieldTemplateProps)}
    />,
  );

describe("ObjectFieldTemplate", () => {
  it("spaces the fields of the whole form without framing them", () => {
    const { container } = object("root");
    expect(container.firstElementChild!.className).toBe("space-y-5");
  });

  it("frames a nested object", () => {
    const { container } = object("root_inner");
    expect(container.firstElementChild!.className).toBe(
      "space-y-5 rounded-control border border-border p-4",
    );
  });
});
