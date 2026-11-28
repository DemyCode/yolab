import { describe, expect, it } from "vitest";
import type { CatalogApp } from "@/types/apps";
import {
  COLLECTIONS,
  COLLECTION_SIZE,
  formatCount,
  githubUrl,
  hasCommunity,
  inCollection,
  matchesSearch,
  packMemberEntries,
  similarApps,
  SIMILAR_SIZE,
  sortApps,
  statsById,
  updatedAgo,
  type AppStats,
} from "./store";

function app(id: string, extra: Partial<CatalogApp> = {}): CatalogApp {
  return {
    id,
    repo: "official",
    chart_version: "1.0.0",
    name: id,
    description: "",
    home: "",
    icon: "",
    category: "",
    github: "",
    tagline: "",
    collections: [],
    stars: null,
    pushed_at: null,
    schema: {},
    ...extra,
  };
}

function stats(app_id: string, extra: Partial<AppStats> = {}): AppStats {
  return {
    app_id,
    installs: 0,
    hearts: 0,
    comment_count: 0,
    ...extra,
  };
}

describe("formatCount", () => {
  it("shortens large counts the way people say them", () => {
    expect(formatCount(950)).toBe("950");
    expect(formatCount(1000)).toBe("1k");
    expect(formatCount(52_300)).toBe("52.3k");
    expect(formatCount(150_400)).toBe("150k");
    expect(formatCount(1_240_000)).toBe("1.2M");
  });

  it("never shows a negative or a non-number", () => {
    expect(formatCount(-3)).toBe("0");
    expect(formatCount(Number.NaN)).toBe("0");
  });
});

describe("sortApps", () => {
  const apps = [
    app("b", { stars: 10, pushed_at: "2026-01-01T00:00:00Z" }),
    app("a", { stars: 500, pushed_at: "2025-01-01T00:00:00Z" }),
    app("c", { stars: null, pushed_at: "2026-09-01T00:00:00Z" }),
  ];

  it("puts the most starred first", () => {
    const order = sortApps(apps, "popular", new Map());
    expect(order.map((a) => a.id)).toEqual(["a", "b", "c"]);
  });

  it("lets YoLab installs outrank GitHub stars", () => {
    const byId = statsById([stats("c", { installs: 12 })]);
    expect(sortApps(apps, "popular", byId)[0].id).toBe("c");
  });

  it("orders by most recent update", () => {
    const order = sortApps(apps, "updated", new Map());
    expect(order.map((a) => a.id)).toEqual(["c", "b", "a"]);
  });

  it("orders by name", () => {
    const order = sortApps(apps, "name", new Map());
    expect(order.map((a) => a.id)).toEqual(["a", "b", "c"]);
  });

  it("never reorders the list it was given", () => {
    sortApps(apps, "name", new Map());
    expect(apps.map((a) => a.id)).toEqual(["b", "a", "c"]);
  });
});

describe("inCollection", () => {
  it("keeps the collection's apps, most popular first, one row", () => {
    const many = Array.from({ length: COLLECTION_SIZE + 2 }, (_, i) =>
      app(`x${i}`, { collections: ["play"], stars: i }),
    );
    const row = inCollection([...many, app("other")], "play", new Map());
    expect(row).toHaveLength(COLLECTION_SIZE);
    expect(row[0].id).toBe(`x${COLLECTION_SIZE + 1}`);
  });

  it("names every collection the charts are allowed to use", () => {
    expect(COLLECTIONS.map((c) => c.id)).toEqual([
      "start-here",
      "replace-google",
      "family",
      "watch-and-listen",
      "privacy",
      "for-developers",
      "play",
    ]);
  });
});

describe("links and community", () => {
  it("links only a real owner/repo path to GitHub", () => {
    expect(githubUrl({ github: "immich-app/immich" })).toBe(
      "https://github.com/immich-app/immich",
    );
    expect(githubUrl({ github: "" })).toBeNull();
    expect(githubUrl({ github: "javascript:alert(1)" })).toBeNull();
  });

  it("opens hearts and comments only for official catalog apps", () => {
    expect(hasCommunity({ repo: "official" })).toBe(true);
    expect(hasCommunity({ repo: "custom" })).toBe(false);
  });
});

describe("updatedAgo", () => {
  const now = new Date("2026-10-06T12:00:00Z");

  it("speaks in days, then months, then gives up counting", () => {
    expect(updatedAgo("2026-10-06T08:00:00Z", now)).toBe("today");
    expect(updatedAgo("2026-10-05T08:00:00Z", now)).toBe("yesterday");
    expect(updatedAgo("2026-10-02T12:00:00Z", now)).toBe("4 days ago");
    expect(updatedAgo("2026-09-01T12:00:00Z", now)).toBe("a month ago");
    expect(updatedAgo("2026-05-01T12:00:00Z", now)).toBe("5 months ago");
    expect(updatedAgo("2024-01-01T12:00:00Z", now)).toBe("over a year ago");
  });

  it("says nothing about a date it cannot read or one in the future", () => {
    expect(updatedAgo("not a date", now)).toBeNull();
    expect(updatedAgo("2026-12-01T00:00:00Z", now)).toBeNull();
  });
});

describe("sortApps with hearts", () => {
  it("counts a heart as much as an install", () => {
    const apps = [app("a", { stars: 900 }), app("b"), app("c")];
    const byId = statsById([
      stats("b", { hearts: 2 }),
      stats("c", { installs: 1 }),
    ]);
    expect(sortApps(apps, "popular", byId).map((a) => a.id)).toEqual([
      "b",
      "c",
      "a",
    ]);
  });
});

describe("similarApps", () => {
  const immich = app("immich", { collections: ["replace-google", "family"] });

  it("puts apps of the same kind first, then those sharing collections", () => {
    const found = similarApps(
      immich,
      [
        immich,
        app("nextcloud", { collections: ["replace-google"] }),
        app("photoprism"),
        app("mealie", { collections: ["family"] }),
        app("gitea", { collections: ["for-developers"] }),
      ],
      new Map(),
    );
    expect(found.map((a) => a.id)).toEqual([
      "photoprism",
      "mealie",
      "nextcloud",
    ]);
  });

  it("never suggests the app itself or anything unrelated", () => {
    const found = similarApps(
      immich,
      [immich, app("gitea", { collections: ["for-developers"] })],
      new Map(),
    );
    expect(found).toEqual([]);
  });

  it("keeps the most popular when there are too many", () => {
    const many = Array.from({ length: SIMILAR_SIZE + 3 }, (_, i) =>
      app(`x${i}`, { collections: ["family"], stars: i }),
    );
    const found = similarApps(immich, many, new Map());
    expect(found).toHaveLength(SIMILAR_SIZE);
    expect(found[0].id).toBe(`x${SIMILAR_SIZE + 2}`);
  });
});

describe("the apps a pack is made of", () => {
  it("are its catalog entries, in the pack's own order, with their stars and links", () => {
    const catalog = [
      app("sonarr", { stars: 12000, github: "Sonarr/Sonarr" }),
      app("jellyfin", { stars: 40000, github: "jellyfin/jellyfin" }),
      app("movies-tv", { kind: "pack", members: ["jellyfin", "sonarr"] }),
    ];
    const members = packMemberEntries(catalog[2], catalog);
    expect(members.map((m) => m.id)).toEqual(["jellyfin", "sonarr"]);
    expect(members[0].stars).toBe(40000);
  });

  it("prefer the pack's own source and skip a member nobody offers", () => {
    const mine = app("jellyfin", { repo: "mine" });
    const official = app("jellyfin");
    const pack = app("watch", { repo: "mine", members: ["jellyfin", "gone"] });
    expect(packMemberEntries(pack, [official, mine])).toEqual([mine]);
  });

  it("an app that is not a pack has none", () => {
    expect(packMemberEntries(app("jellyfin"), [app("jellyfin")])).toEqual([]);
  });
});

describe("searching the catalog", () => {
  it("finds an app when every word appears somewhere, in any order", () => {
    const text = "Immich immich Photo and video backup";
    expect(matchesSearch(text, "photo backup")).toBe(true);
    expect(matchesSearch(text, "backup  PHOTO")).toBe(true);
    expect(matchesSearch(text, "photo music")).toBe(false);
  });

  it("an empty search matches everything", () => {
    expect(matchesSearch("anything", "   ")).toBe(true);
  });
});

describe("store edge cases", () => {
  const names = (apps: CatalogApp[]) => apps.map((a) => a.id);

  it("no stats means no counts", () => {
    expect(statsById(undefined).size).toBe(0);
  });

  it("apps never pushed, or with a broken date, sort last and then by name", () => {
    const apps = [
      app("b", { pushed_at: undefined }),
      app("a", { pushed_at: "not a date" }),
      app("c", { pushed_at: "2026-01-01T00:00:00Z" }),
    ];
    expect(names(sortApps(apps, "updated", new Map()))).toEqual([
      "c",
      "a",
      "b",
    ]);
  });

  it("equally popular apps sort by name", () => {
    expect(names(sortApps([app("b"), app("a")], "popular", new Map()))).toEqual(
      ["a", "b"],
    );
  });

  it("an app in no collection is in none of them", () => {
    expect(
      inCollection([app("a", { collections: undefined })], "media", new Map()),
    ).toEqual([]);
  });

  it("a date in the future is not shown as an age", () => {
    expect(updatedAgo("2999-01-01T00:00:00Z")).toBeNull();
  });

  it("apps in no collection can still be similar through their group", () => {
    const lone = app("x", { collections: undefined });
    const similar = similarApps(
      lone,
      [lone, app("y", { collections: undefined })],
      new Map(),
    );
    expect(names(similar)).toEqual(["y"]);
  });
});

describe("store boundaries", () => {
  it("shows a million as 1M and an even hundred thousand without decimals", () => {
    expect(formatCount(1_000_000)).toBe("1M");
    expect(formatCount(100_400)).toBe("100k");
    expect(formatCount(Number.POSITIVE_INFINITY)).toBe("0");
  });

  it("orders by name even when popularity says otherwise", () => {
    const apps = [app("b", { stars: 9 }), app("a", { stars: 1 })];
    expect(sortApps(apps, "name", new Map()).map((a) => a.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("titles and describes every collection", () => {
    expect(COLLECTIONS).toEqual([
      {
        id: "start-here",
        title: "Start here",
        blurb: "What most people set up first",
      },
      {
        id: "replace-google",
        title: "Leave Google",
        blurb: "Photos, files, documents and search, kept at home",
      },
      {
        id: "family",
        title: "For the family",
        blurb: "Recipes, groceries, budgets and the baby",
      },
      {
        id: "watch-and-listen",
        title: "Watch and listen",
        blurb: "Films, music, books and podcasts you own",
      },
      {
        id: "privacy",
        title: "Privacy first",
        blurb: "Passwords, codes and sharing that never leave your hands",
      },
      {
        id: "for-developers",
        title: "For developers",
        blurb: "Code, automation and monitoring",
      },
      {
        id: "play",
        title: "Game night",
        blurb: "Servers for you and your friends",
      },
    ]);
  });

  it("links nothing that is more or less than exactly owner/repo", () => {
    expect(githubUrl({ github: "https://github.com/owner/repo" })).toBeNull();
    expect(githubUrl({ github: "owner/repo/tree/main" })).toBeNull();
  });

  it("calls thirty days a month and twelve months over a year", () => {
    const now = new Date("2026-10-06T12:00:00Z");
    expect(updatedAgo("2026-09-06T12:00:00Z", now)).toBe("a month ago");
    expect(updatedAgo("2025-10-11T12:00:00Z", now)).toBe("over a year ago");
  });

  it("takes a member from another source when the pack's own source lacks it", () => {
    const official = app("jellyfin");
    const pack = app("watch", { repo: "mine", members: ["jellyfin"] });
    expect(packMemberEntries(pack, [official])).toEqual([official]);
  });
});
