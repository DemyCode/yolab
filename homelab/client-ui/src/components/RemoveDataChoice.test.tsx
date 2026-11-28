import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RemoveDataChoice } from "./RemoveDataChoice";
import { fakeServer, never, reply } from "@/test/server";

const verdict = (over = {}) => ({ delete: [], shared: [], kept: [], ...over });

function choice(instance = "gitea") {
  return (
    <RemoveDataChoice
      instance={instance}
      open
      deleteShared={false}
      onChange={() => {}}
    />
  );
}

describe("RemoveDataChoice answers", () => {
  it("stops looking and shows no error once the folders are known", async () => {
    fakeServer({
      "GET /api/apps/gitea/data": verdict({ delete: ["gitea"] }),
    });
    render(choice());
    expect(screen.queryByText(/could not be read/)).toBeNull();
    expect(await screen.findByText("/gitea")).toBeTruthy();
    expect(screen.queryByText("Looking at its folders…")).toBeNull();
    expect(screen.queryByText(/could not be read/)).toBeNull();
  });

  it("stops looking once the folders could not be read", async () => {
    fakeServer({ "GET /api/apps/gitea/data": reply(500, '{"error":"x"}') });
    render(choice());
    expect(await screen.findByText(/could not be read: x/)).toBeTruthy();
    expect(screen.queryByText("Looking at its folders…")).toBeNull();
  });

  it("looks at the folders afresh every time it opens", async () => {
    const server = fakeServer({ "GET /api/apps/gitea/data": verdict() });
    const first = render(choice());
    expect(await screen.findByText(/keeps no data/)).toBeTruthy();
    first.unmount();
    server.routes["GET /api/apps/gitea/data"] = never();
    render(choice());
    expect(screen.getByText("Looking at its folders…")).toBeTruthy();
    expect(screen.queryByText(/keeps no data/)).toBeNull();
  });

  it("lists only the data being deleted when nothing is shared or kept", async () => {
    fakeServer({
      "GET /api/apps/gitea/data": verdict({ delete: ["gitea"] }),
    });
    render(choice());
    expect(await screen.findByText("This data will be deleted:")).toBeTruthy();
    expect(screen.queryByText(/keeps no data/)).toBeNull();
    expect(screen.queryByText(/Delete it too/)).toBeNull();
    expect(screen.queryByText(/Kept, because/)).toBeNull();
  });

  it("asks only about shared data when that is all there is", async () => {
    fakeServer({
      "GET /api/apps/gitea/data": verdict({
        shared: [{ folder: "media", used_by: ["jellyfin"] }],
      }),
    });
    render(choice());
    expect(await screen.findByText(/Delete it too/)).toBeTruthy();
    expect(screen.queryByText(/keeps no data/)).toBeNull();
    expect(screen.queryByText("This data will be deleted:")).toBeNull();
    const yes = screen.getByRole("radio", { name: "Yes" }) as HTMLInputElement;
    const no = screen.getByRole("radio", { name: "No" }) as HTMLInputElement;
    expect(yes.name).toBe("delete-shared-gitea");
    expect(no.name).toBe("delete-shared-gitea");
    expect(no.checked).toBe(true);
  });

  it("lists only the kept data when that is all there is", async () => {
    fakeServer({
      "GET /api/apps/gitea/data": verdict({
        kept: [{ folder: "photos", used_by: ["immich"] }],
      }),
    });
    render(choice());
    expect(await screen.findByText(/Kept, because/)).toBeTruthy();
    expect(screen.queryByText(/keeps no data/)).toBeNull();
    expect(screen.queryByText(/Delete it too/)).toBeNull();
  });
});
