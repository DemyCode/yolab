import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RecoveryKeyGate } from "./RecoveryKeyGate";
import { fakeServer, settle } from "@/test/server";

async function shownFor(answer: unknown) {
  fakeServer({ "GET /api/backups/recovery-key": answer });
  const { container } = render(<RecoveryKeyGate />);
  await settle();
  return container.innerHTML;
}

describe("RecoveryKeyGate", () => {
  it("shows a key that is set up and not yet acknowledged", async () => {
    const shown = await shownFor({ configured: true, recovery_key: "RK" });
    expect(shown).not.toBe("");
    expect(screen.getByText("RK")).toBeTruthy();
  });

  it("shows nothing while backups are not set up, even with a key", async () => {
    const answer = { configured: false, recovery_key: "RK" };
    expect(await shownFor(answer)).toBe("");
  });

  it("shows nothing once the key was acknowledged", async () => {
    const answer = { configured: true, recovery_key: "RK", acknowledged: true };
    expect(await shownFor(answer)).toBe("");
  });

  it("shows nothing without a key to show", async () => {
    expect(await shownFor({ configured: true })).toBe("");
  });

  it("goes away once the key is acknowledged", async () => {
    fakeServer({
      "GET /api/backups/recovery-key": {
        configured: true,
        recovery_key: "RK",
      },
      "POST /api/backups/recovery-key/ack": undefined,
    });
    render(<RecoveryKeyGate />);
    await screen.findByText("RK");
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /continue/ }));
    await waitFor(() => expect(screen.queryByText("RK")).toBeNull());
  });
});
