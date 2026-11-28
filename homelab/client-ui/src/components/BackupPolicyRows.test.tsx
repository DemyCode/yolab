import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ScheduleRow, SpaceRow } from "./BackupPolicyRows";

const customInput = () =>
  screen.getByLabelText("Custom schedule") as HTMLInputElement;

describe("ScheduleRow, editing a custom schedule", () => {
  it("seeds the editor with the schedule in force when custom is chosen", () => {
    const { rerender } = render(
      <ScheduleRow schedule="0 3 * * *" busy={false} onSave={() => {}} />,
    );
    rerender(
      <ScheduleRow schedule="0 */6 * * *" busy={false} onSave={() => {}} />,
    );
    fireEvent.change(screen.getByLabelText("How often"), {
      target: { value: "__custom" },
    });
    expect(customInput().value).toBe("0 */6 * * *");
  });

  it("does not spell-check a schedule", () => {
    render(<ScheduleRow schedule="1 2 3 4 5" busy={false} onSave={() => {}} />);
    expect(customInput().getAttribute("spellcheck")).toBe("false");
  });

  it("explains the five fields before the example", () => {
    render(<ScheduleRow schedule="1 2 3 4 5" busy={false} onSave={() => {}} />);
    expect(screen.getByText(/^Minute, hour/).textContent).toContain(
      "in the server’s time. 0 3 1 * * is the 1st",
    );
  });

  it("does not save the same schedule with spaces around it", () => {
    render(<ScheduleRow schedule="1 2 3 4 5" busy={false} onSave={() => {}} />);
    fireEvent.change(customInput(), { target: { value: " 1 2 3 4 5 " } });
    expect(screen.getByRole("button", { name: "Save" })).toHaveProperty(
      "disabled",
      true,
    );
  });
});

describe("SpaceRow, a size that is not a number", () => {
  it("cannot be saved", () => {
    const onSave = vi.fn();
    render(
      <SpaceRow
        label="Space"
        bytes={10_000_000_000}
        detail="d"
        busy={false}
        onSave={onSave}
      />,
    );
    fireEvent.change(screen.getByLabelText("Space in GB"), {
      target: { value: "lots" },
    });
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toHaveProperty("disabled", true);
    fireEvent.click(save);
    expect(onSave).not.toHaveBeenCalled();
  });
});
