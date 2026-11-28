import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { PackMembers } from "./PackMembers";
import { catalogApp } from "@/test/fixtures";

const sonarr = catalogApp({
  id: "sonarr",
  name: "Sonarr",
  github: "Sonarr/Sonarr",
  home: "https://sonarr.tv",
});
const radarr = catalogApp({ id: "radarr", name: "Radarr" });

describe("PackMembers rows", () => {
  it("keeps a member's own row when another member leaves the list", () => {
    const { rerender } = render(
      <MemoryRouter>
        <PackMembers members={[radarr, sonarr]} />
      </MemoryRouter>,
    );
    const before = screen.getByRole("button", { name: /Sonarr/ });
    rerender(
      <MemoryRouter>
        <PackMembers members={[sonarr]} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: /Sonarr/ })).toBe(before);
  });

  it("names the website link and styles both links as quiet links", () => {
    render(
      <MemoryRouter>
        <PackMembers members={[sonarr]} />
      </MemoryRouter>,
    );
    const website = screen.getByTitle("Sonarr website");
    expect(website.getAttribute("href")).toBe("https://sonarr.tv");
    expect(website.className).toContain("hover:text-fg");
    expect(screen.getByTitle("Sonarr/Sonarr on GitHub").className).toContain(
      "text-fg-muted",
    );
  });
});
