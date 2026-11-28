import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RecoveryKeyOverlay } from "./RecoveryKeyOverlay";

describe("RecoveryKeyOverlay saving", () => {
  it("waits while the acknowledgement is saved, and clears an old problem on a new try", async () => {
    let attempt = 0;
    const onAcknowledge = () => {
      attempt += 1;
      return attempt === 1
        ? Promise.reject(new Error("down"))
        : new Promise<void>(() => {});
    };
    render(
      <RecoveryKeyOverlay
        recoveryKey="K"
        mandatory
        onClose={() => {}}
        onAcknowledge={onAcknowledge}
      />,
    );
    fireEvent.click(screen.getByRole("checkbox"));
    const go = screen.getByRole("button", { name: /continue/ });
    fireEvent.click(go);
    await screen.findByRole("alert");
    await waitFor(() => expect(go.getAttribute("aria-busy")).toBeNull());
    fireEvent.click(go);
    expect(go.getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
