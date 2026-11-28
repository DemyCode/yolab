import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SettingsPage } from "./SettingsPage";
import { fakeServer, never, reply } from "@/test/server";

const settings = {
  backup_schedule: "0 3 * * *",
  backup_budget_bytes: 10_000_000_000,
};

function space() {
  return screen.getByLabelText("Space in GB") as HTMLInputElement;
}

function saveSpace(gb: string) {
  fireEvent.change(space(), { target: { value: gb } });
  fireEvent.click(screen.getAllByRole("button", { name: "Save" })[0]);
}

describe("SettingsPage saving", () => {
  it("holds the controls while a change is saved", async () => {
    fakeServer({
      "GET /api/settings": settings,
      "PUT /api/settings": never(),
      "GET /api/ssh/keys": never(),
    });
    render(<SettingsPage />);
    fireEvent.change(await screen.findByLabelText("How often"), {
      target: { value: "0 */6 * * *" },
    });
    expect(screen.getByLabelText("How often")).toHaveProperty("disabled", true);
  });

  it("sends the new space with the other settings", async () => {
    const server = fakeServer({
      "GET /api/settings": settings,
      "PUT /api/settings": reply(409, '{"error":"busy"}'),
      "GET /api/ssh/keys": never(),
    });
    render(<SettingsPage />);
    await screen.findByLabelText("Space in GB");
    saveSpace("20");
    await screen.findByText("busy");
    expect(server.sent("PUT", "/api/settings")[0].body).toEqual({
      ...settings,
      backup_budget_bytes: 20_000_000_000,
    });
  });

  it("frees the controls after a failed save, and clears the note on the next try", async () => {
    const server = fakeServer({
      "GET /api/settings": settings,
      "PUT /api/settings": reply(409, '{"error":"busy"}'),
      "GET /api/ssh/keys": never(),
    });
    render(<SettingsPage />);
    await screen.findByLabelText("Space in GB");
    saveSpace("20");
    const note = await screen.findByText("busy");
    expect(note.className.split(" ")).toContain("text-xs");
    expect(screen.getByLabelText("How often")).toHaveProperty(
      "disabled",
      false,
    );
    server.routes["PUT /api/settings"] = never();
    saveSpace("25");
    expect(screen.queryByText("busy")).toBeNull();
  });

  it("shows what the server kept once it rereads the settings", async () => {
    const server = fakeServer({
      "GET /api/settings": settings,
      "PUT /api/settings": settings,
      "GET /api/ssh/keys": never(),
    });
    render(<SettingsPage />);
    await screen.findByLabelText("Space in GB");
    server.routes["GET /api/settings"] = {
      ...settings,
      backup_budget_bytes: 30_000_000_000,
    };
    saveSpace("20");
    await waitFor(() => expect(space().value).toBe("30"));
    expect(screen.queryByText("Saved")).toBeNull();
  });
});
