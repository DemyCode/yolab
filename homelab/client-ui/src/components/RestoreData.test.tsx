import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RestoreData } from "./RestoreData";
import { NO_CHOICES } from "@/lib/restore";

describe("RestoreData", () => {
  it("names each volume after the service it belongs to", () => {
    render(
      <RestoreData
        plan={{
          data: [{ claim: "jellyfin-data", capacity: "5Gi", backed_up: true }],
        }}
        error={null}
        mode="reinstall"
        app="jellyfin"
        picked={NO_CHOICES}
        onPick={() => {}}
      />,
    );
    expect(screen.getByText("jellyfin's own data")).toBeTruthy();
  });
});
