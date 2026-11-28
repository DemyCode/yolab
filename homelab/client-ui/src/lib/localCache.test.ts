import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_AGE_MS, forget, forgetAll, recall, remember } from "./localCache";

describe("localCache", () => {
  beforeEach(() => {
    forgetAll();
    localStorage.clear();
  });

  it("gives back what it was told, with when it was true", () => {
    remember("apps", [{ id: "immich" }], 1_000);
    expect(recall("apps", 2_000)).toEqual({
      data: [{ id: "immich" }],
      savedAt: 1_000,
    });
  });

  it("survives a reload through localStorage", () => {
    remember("apps", ["a"], 1_000);
    const raw = localStorage.getItem("yolab:cache:v1:apps");
    forgetAll();
    localStorage.setItem("yolab:cache:v1:apps", raw ?? "");
    expect(recall("apps", 2_000)?.data).toEqual(["a"]);
  });

  it("never replaces a newer value with an older one", () => {
    remember("apps", ["new"], 5_000);
    remember("apps", ["old"], 1_000);
    expect(recall("apps", 6_000)?.data).toEqual(["new"]);
  });

  it("drops a value older than a week", () => {
    remember("apps", ["a"], 0);
    expect(recall("apps", MAX_AGE_MS + 1)).toBeNull();
  });

  it("forgets everything on sign-out, and only its own keys", () => {
    localStorage.setItem("yolab-theme", "dark");
    remember("apps", ["a"], 1_000);
    forgetAll();
    expect(recall("apps", 2_000)).toBeNull();
    expect(localStorage.getItem("yolab-theme")).toBe("dark");
  });

  it("treats a corrupt entry as nothing remembered", () => {
    localStorage.setItem("yolab:cache:v1:apps", "{not json");
    expect(recall("apps")).toBeNull();
  });
});

describe("localCache without working storage", () => {
  beforeEach(() => {
    forgetAll();
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("knows nothing about a key it was never told", () => {
    expect(recall("never-told")).toBeNull();
  });

  it("ignores a stored entry that is not a remembered value", () => {
    for (const raw of [
      "null",
      '{"data":1}',
      '{"savedAt":"x","data":1}',
      '{"savedAt":1}',
    ]) {
      localStorage.setItem("yolab:cache:v1:odd", raw);
      expect(recall("odd", 1), raw).toBeNull();
    }
  });

  it("still remembers in memory when there is no localStorage", () => {
    vi.stubGlobal("localStorage", undefined);
    remember("k", 1, 10);
    expect(recall("k", 10)).toEqual({ data: 1, savedAt: 10 });
    forgetAll();
    expect(recall("k", 10)).toBeNull();
  });

  it("still remembers in memory when localStorage refuses to be opened", () => {
    const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("blocked");
      },
    });
    try {
      remember("k", 2, 10);
      expect(recall("k", 10)).toEqual({ data: 2, savedAt: 10 });
    } finally {
      Object.defineProperty(globalThis, "localStorage", real!);
    }
  });

  it("keeps the value in memory when localStorage is full", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    remember("k", 3, 10);
    expect(recall("k", 10)).toEqual({ data: 3, savedAt: 10 });
  });

  it("forgets from memory even when localStorage cannot be listed", () => {
    localStorage.setItem("unrelated", "x");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    remember("k", 4, 10);
    vi.spyOn(Storage.prototype, "key").mockImplementation(() => {
      throw new Error("blocked");
    });
    forgetAll();
    expect(recall("k", 10)).toBeNull();
  });

  it("an old value is dropped even when localStorage cannot remove it", () => {
    remember("k", 5, 0);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(recall("k", MAX_AGE_MS + 1)).toBeNull();
  });

  it("a stored entry that cannot be read is nothing remembered", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(recall("k")).toBeNull();
  });
});

describe("localCache lifetimes", () => {
  const week = 7 * 24 * 60 * 60 * 1000;
  const raw = (key: string) => localStorage.getItem(`yolab:cache:v1:${key}`);

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps a value for exactly a week", () => {
    remember("apps", ["a"], 0);
    expect(recall("apps", week)?.data).toEqual(["a"]);
  });

  it("removes a value older than a week from localStorage too", () => {
    remember("apps", ["a"], 0);
    expect(recall("apps", week + 1)).toBeNull();
    expect(raw("apps")).toBeNull();
  });

  it("lets a value saved at the same moment replace the one before", () => {
    remember("apps", ["first"], 5);
    remember("apps", ["second"], 5);
    expect(recall("apps", 6)?.data).toEqual(["second"]);
  });

  it("prefers what it holds in memory over what localStorage says", () => {
    remember("apps", ["memory"], 1);
    localStorage.setItem(
      "yolab:cache:v1:apps",
      JSON.stringify({ data: ["disk"], savedAt: 1 }),
    );
    expect(recall("apps", 2)?.data).toEqual(["memory"]);
  });

  it("keeps what it read from localStorage in memory", () => {
    localStorage.setItem(
      "yolab:cache:v1:apps",
      JSON.stringify({ data: ["disk"], savedAt: 1 }),
    );
    expect(recall("apps", 2)?.data).toEqual(["disk"]);
    localStorage.clear();
    expect(recall("apps", 2)?.data).toEqual(["disk"]);
  });

  it("forgets one key from memory and from localStorage", () => {
    remember("apps", ["a"], 1);
    remember("disks", ["d"], 1);
    expect(forget("apps")).toBe(true);
    expect(raw("apps")).toBeNull();
    expect(recall("apps", 2)).toBeNull();
    expect(recall("disks", 2)?.data).toEqual(["d"]);
  });

  it("says when localStorage would not let go of a key, and still forgets it in memory", () => {
    remember("apps", ["a"], 1);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(forget("apps")).toBe(false);
    vi.restoreAllMocks();
    localStorage.clear();
    expect(recall("apps", 2)).toBeNull();
  });

  it("drops the older stored value when a newer one cannot be stored", () => {
    remember("apps", ["old"], 1);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    remember("apps", ["new"], 2);
    expect(raw("apps")).toBeNull();
    expect(recall("apps", 3)?.data).toEqual(["new"]);
  });

  it("says whether localStorage could be cleared", () => {
    remember("apps", ["a"], 1);
    expect(forgetAll()).toBe(true);
    expect(raw("apps")).toBeNull();
    vi.stubGlobal("localStorage", undefined);
    expect(forgetAll()).toBe(false);
  });
});
