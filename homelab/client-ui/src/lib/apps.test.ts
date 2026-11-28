import { describe, expect, it } from "vitest";
import {
  accessRows,
  appLinks,
  appState,
  appLabel,
  appStateLabel,
  appDisplayName,
  appAddress,
  instanceStem,
  installedByChart,
  newerVersion,
  availableActions,
  appStatus,
  latestRestore,
  RESTORE_DONE_SHOWN_MS,
  SLOW_START_MS,
  podStatus,
  podProblem,
  podsByMember,
  packMembers,
  homeLayout,
  waitNote,
  type RestoreRecord,
} from "./apps";
import type { AppInfo, AppOutput, CatalogApp } from "@/types/apps";

function app(over: Partial<AppInfo> = {}): AppInfo {
  return {
    app_id: "gitea",
    instance_name: "gitea",
    chart_version: "1.0.0",
    status: "running",
    detail: "",
    outputs: [],
    config: {},
    backup: { enabled: false, schedule: "", last_ok_at: null, running: false },
    ...over,
  };
}

const out = (
  key: string,
  value: string | null,
  format: AppOutput["format"] = "text",
  title = "",
): AppOutput => ({
  key,
  title,
  format,
  value,
  found_at: value === null ? null : "2026-10-16T12:00:00Z",
});

describe("installedByChart", () => {
  it("counts every copy, not just the first", () => {
    const counts = installedByChart([
      app({ app_id: "immich", instance_name: "immich" }),
      app({ app_id: "immich", instance_name: "immich-2" }),
      app({ app_id: "gitea", instance_name: "gitea" }),
    ]);
    expect(counts.get("immich")).toBe(2);
    expect(counts.get("gitea")).toBe(1);
    expect(counts.get("never-installed")).toBeUndefined();
  });

  it("copes with the list not having loaded yet", () => {
    expect(installedByChart(undefined).size).toBe(0);
  });
});

describe("appLinks", () => {
  it("returns every address an app publishes, not just the first", () => {
    const links = appLinks(
      app({
        outputs: [
          out("web", "https://a.example", "uri", "Open"),
          out("admin", "https://a.example/admin", "uri", "Admin"),
        ],
      }),
    );
    expect(links).toEqual([
      { label: "Open", url: "https://a.example" },
      { label: "Admin", url: "https://a.example/admin" },
    ]);
  });

  it("falls back to a label a person can read", () => {
    const [link] = appLinks(
      app({ outputs: [out("web", "https://a.example", "uri")] }),
    );
    expect(link.label).toBe("Open");
  });

  it("makes no link of a script address a hacked service prints", () => {
    expect(
      appLinks(
        app({
          outputs: [
            out("web", "javascript:fetch('/api/apps')", "uri", "Open"),
            out("admin", "https://a.example/admin", "uri", "Admin"),
          ],
        }),
      ),
    ).toEqual([{ label: "Admin", url: "https://a.example/admin" }]);
  });

  it("makes no link of an address not reported yet", () => {
    expect(
      appLinks(app({ outputs: [out("web", null, "uri", "Open")] })),
    ).toEqual([]);
  });

  it("never makes a link the chart did not output, not even from its subdomain", () => {
    expect(appLinks(app({ config: { subdomain: "git" } }))).toEqual([]);
  });

  it("does not offer the same address twice under two labels", () => {
    const links = appLinks(
      app({
        outputs: [
          out("url", "https://git.box.yolab.io/", "uri", "Open"),
          out("web", "https://git.box.yolab.io/", "uri", "Web"),
        ],
      }),
    );
    expect(links).toHaveLength(1);
  });

  it("ignores outputs that are not addresses", () => {
    const links = appLinks(
      app({ outputs: [out("password", "hunter2"), out("empty", "", "uri")] }),
    );
    expect(links).toEqual([]);
  });
});

describe("accessRows", () => {
  it("shows everything an app reports except the addresses already offered as links", () => {
    const rows = accessRows([
      out("web", "https://a.example", "uri"),
      out("password", "hunter2", "secret"),
      out("onion", "http://x.onion/", "uri"),
    ]);
    expect(rows.map((r) => r.key)).toEqual(["password"]);
  });

  it("keeps the order the chart declared", () => {
    const rows = accessRows([
      out("b", "2"),
      out("a", "1"),
      out("c", "line one\nline two", "multiline"),
    ]);
    expect(rows.map((r) => r.key)).toEqual(["b", "a", "c"]);
  });

  it("lists an output not reported yet, an address too, so it can wait with a spinner", () => {
    const rows = accessRows([
      out("web", null, "uri"),
      out("password", null, "secret"),
      out("onion", "http://x.onion/", "uri"),
    ]);
    expect(rows.map((r) => r.key)).toEqual(["web", "password"]);
  });
});

describe("appState", () => {
  it("distinguishes the two states a tile must not confuse", () => {
    expect(appState(app({ status: "uninstalling" }))).toBe("removing");
    expect(appState(app({ status: "starting" }))).toBe("starting");
    expect(appState(app({ status: "running" }))).toBe("ready");
  });

  it("treats a data copy as its own state, not as starting", () => {
    expect(appState(app({ status: "copying" }))).toBe("copying");
  });

  it("keeps a failed install as its own state instead of calling it ready", () => {
    expect(appState(app({ status: "failed" }))).toBe("failed");
  });

  it("labels a failed install plainly on its tile, keeping the reason for its page", () => {
    const failed = app({
      status: "failed",
      detail: "gitea could not be installed — the log above is helm's own",
    });
    expect(appLabel(failed, appState(failed))).toBe("Failed installation");
  });

  it("keeps an app that ran and then broke apart from a failed install", () => {
    const stopped = app({
      status: "stopped",
      detail: "app: panic: config.yaml: no such file",
    });
    expect(appState(stopped)).toBe("stopped");
    expect(appLabel(stopped, appState(stopped))).toBe("Stopped working");
  });

  it("shows a crashing app with the reason Kubernetes gives, as is", () => {
    const crashing = app({ status: "stopped", reason: "CrashLoopBackOff" });
    expect(appLabel(crashing, appState(crashing))).toBe("CrashLoopBackOff");
    expect(appStatus("stopped", "CrashLoopBackOff").label).toBe(
      "CrashLoopBackOff",
    );
  });

  it('keeps "Failed installation" for an install that never finished', () => {
    const failed = app({ status: "failed", reason: "CrashLoopBackOff" });
    expect(appLabel(failed, appState(failed))).toBe("Failed installation");
  });

  it("shows the server's copy progress instead of a generic label", () => {
    const copying = app({
      status: "copying",
      detail: "Copying this app's files… 37%",
    });
    expect(appLabel(copying, appState(copying))).toBe(
      "Copying this app's files… 37%",
    );
  });
});

describe("appDisplayName", () => {
  const catalog = [
    { id: "gitea", name: "Gitea" } as unknown as CatalogApp,
    { id: "immich", name: "Immich" } as unknown as CatalogApp,
  ];

  it("shows the catalog name when you have exactly one", () => {
    const only = app({ instance_name: "gitea-ab23", instance_id: "ab23" });
    expect(appDisplayName(only, catalog, [only])).toBe("Gitea");
  });

  it("tells two copies apart by their web address, since that is what differs", () => {
    const work = app({
      instance_name: "gitea-ab23",
      instance_id: "ab23",
      config: { subdomain: "git-work" },
    });
    const home = app({
      instance_name: "gitea-cd34",
      instance_id: "cd34",
      config: { subdomain: "git-home" },
    });
    expect(appDisplayName(work, catalog, [work, home])).toBe(
      "Gitea (git-work)",
    );
    expect(appDisplayName(home, catalog, [work, home])).toBe(
      "Gitea (git-home)",
    );
  });

  it("does not disambiguate against a different chart", () => {
    const gitea = app({ instance_name: "gitea-ab23", instance_id: "ab23" });
    const immich = app({
      app_id: "immich",
      instance_name: "immich-cd34",
      instance_id: "cd34",
    });
    expect(appDisplayName(gitea, catalog, [gitea, immich])).toBe("Gitea");
  });

  it("falls back to the generated id when a copy publishes no address", () => {
    const a = app({ instance_name: "gitea-ab23", instance_id: "ab23" });
    const b = app({ instance_name: "gitea-cd34", instance_id: "cd34" });
    expect(appDisplayName(a, catalog, [a, b])).toBe("Gitea (ab23)");
  });

  it("still honours a name chosen before names were dropped", () => {
    const named = app({ instance_name: "my-code-x7k2", instance_id: "x7k2" });
    expect(appDisplayName(named, catalog, [named])).toBe("my-code");
  });

  it("copes with a chart that is no longer in the catalog", () => {
    const gone = app({ instance_name: "gitea-ab23", instance_id: "ab23" });
    expect(appDisplayName(gone, [], [gone])).toBe("gitea");
  });
});

describe("newerVersion", () => {
  const listed = (chart_version: string) =>
    ({ id: "gitea", chart_version }) as unknown as CatalogApp;
  const running = (chart_version: string) => app({ chart_version });

  it("names the catalog's version when it differs from the installed one", () => {
    expect(newerVersion(running("0.1.6"), listed("0.1.7"))).toBe("0.1.7");
  });

  it("is quiet when the app already runs the catalog's version", () => {
    expect(newerVersion(running("0.1.7"), listed("0.1.7"))).toBeNull();
  });

  it("is quiet when either version is unknown", () => {
    expect(newerVersion(running(""), listed("0.1.7"))).toBeNull();
    expect(newerVersion(running("0.1.6"), undefined)).toBeNull();
  });
});

describe("availableActions", () => {
  it("offers a failed install a retry, an update, new settings and removal", () => {
    expect([...availableActions("failed", false)].sort()).toEqual([
      "remove",
      "retry",
      "settings",
      "update",
    ]);
  });

  it("offers the update to an app stuck starting, since a newer chart is often its fix", () => {
    expect(availableActions("starting", false).has("update")).toBe(true);
  });

  it("does not update an app while its data is still being copied", () => {
    expect(availableActions("copying", false).has("update")).toBe(false);
  });

  it("lets settings change in every state but removal", () => {
    for (const state of [
      "starting",
      "copying",
      "stopped",
      "ready",
      "failed",
    ] as const) {
      expect(availableActions(state, false).has("settings")).toBe(true);
    }
    expect(availableActions("removing", false).has("settings")).toBe(false);
  });

  it("offers nothing while the app is being removed or restored", () => {
    expect(availableActions("removing", false).size).toBe(0);
    expect(availableActions("ready", true).size).toBe(0);
  });

  it("does not offer to back up an app that is not up yet", () => {
    for (const state of ["starting", "copying"] as const) {
      const actions = availableActions(state, false);
      expect(actions.has("backup")).toBe(false);
      expect(actions.has("remove")).toBe(true);
    }
  });

  it("offers a running app everything but a retry", () => {
    const actions = availableActions("ready", false);
    expect(actions.has("retry")).toBe(false);
    expect(actions.has("backup")).toBe(true);
    expect(actions.has("update")).toBe(true);
  });
});

describe("appStatus", () => {
  it("gives each state one tone, with red kept for what needs the user", () => {
    expect(appStatus("ready").tone).toBe("live");
    expect(appStatus("starting").tone).toBe("busy");
    expect(appStatus("stopped").tone).toBe("warn");
    expect(appStatus("failed").tone).toBe("error");
  });
});

describe("latestRestore", () => {
  const now = Date.parse("2026-10-01T12:00:00Z");
  const rec = (over: Partial<RestoreRecord>): RestoreRecord => ({
    id: "r",
    namespace: "yolab-gitea",
    started_at: "2026-10-01T11:00:00Z",
    finished_at: null,
    state: "running",
    ...over,
  });

  it("follows the newest restore of this app, not an older one", () => {
    const old = rec({
      id: "old",
      state: "failed",
      started_at: "2026-09-01T00:00:00Z",
      finished_at: "2026-09-01T00:05:00Z",
    });
    const current = rec({ id: "new" });
    expect(latestRestore([old, current], "yolab-gitea", now)?.id).toBe("new");
  });

  it("ignores other apps' restores", () => {
    expect(
      latestRestore([rec({ namespace: "yolab-x" })], "yolab-gitea", now),
    ).toBeNull();
  });

  it("shows a finished restore for a while, then lets it go", () => {
    const recent = rec({
      state: "succeeded",
      finished_at: new Date(now - 60_000).toISOString(),
    });
    const stale = rec({
      state: "failed",
      finished_at: new Date(now - RESTORE_DONE_SHOWN_MS - 1).toISOString(),
    });
    expect(latestRestore([recent], "yolab-gitea", now)?.state).toBe(
      "succeeded",
    );
    expect(latestRestore([stale], "yolab-gitea", now)).toBeNull();
  });
});

describe("waitNote", () => {
  const now = Date.parse("2026-10-01T10:00:00Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const ahead = (ms: number) => new Date(now + ms).toISOString();

  it("says how long an app has been starting", () => {
    const a = app({ status: "starting", since: ago(3 * 60_000) });
    expect(waitNote(a, "starting", now)).toBe("Started 3 minutes ago.");
  });

  it("says a start is taking longer than usual once it is", () => {
    const a = app({
      status: "starting",
      since: ago(SLOW_START_MS + 4 * 60_000),
    });
    expect(waitNote(a, "starting", now)).toMatch(
      /^It has been 14 minutes, longer than usual/,
    );
  });

  it("does not call a long copy slow, big copies take time", () => {
    const a = app({ status: "copying", since: ago(SLOW_START_MS * 3) });
    expect(waitNote(a, "copying", now)).toBe("Started 30 minutes ago.");
  });

  it("counts down to the next try of an app that keeps stopping", () => {
    const a = app({ status: "stopped", retry_at: ahead(150_000) });
    expect(waitNote(a, "stopped", now)).toBe("Next try in about 3 minutes.");
    const soon = app({ status: "stopped", retry_at: ahead(20_000) });
    expect(waitNote(soon, "stopped", now)).toBe("Next try in a few seconds.");
  });

  it("says it is trying again once the next try is due", () => {
    const a = app({ status: "failed", retry_at: ago(30_000) });
    expect(waitNote(a, "failed", now)).toBe("Trying to start it again now…");
  });

  it("stays quiet when there is no time to tell", () => {
    expect(waitNote(app({ status: "starting" }), "starting", now)).toBeNull();
    expect(waitNote(app({ status: "stopped" }), "stopped", now)).toBeNull();
    expect(waitNote(app({ since: ago(60_000) }), "ready", now)).toBeNull();
    expect(
      waitNote(app({ status: "starting", since: "soon" }), "starting", now),
    ).toBeNull();
  });
});

describe("podProblem", () => {
  const container = (name: string, state: string, init = false) => ({
    name,
    init,
    ready: state === "running",
    state,
    restarts: 0,
  });

  it("names the part that holds a pod back", () => {
    expect(
      podProblem({
        name: "gateway",
        phase: "Pending",
        ready: false,
        containers: [
          container("wg-register", "Completed", true),
          container("caddy", "PodInitializing"),
          container("ollama", "ImagePullBackOff"),
        ],
      }),
    ).toBe("ollama: ImagePullBackOff");
  });

  it("says nothing for a ready pod or one that is only waiting its turn", () => {
    expect(
      podProblem({ name: "p", phase: "Running", ready: true, containers: [] }),
    ).toBeNull();
    expect(
      podProblem({
        name: "p",
        phase: "Pending",
        ready: false,
        containers: [container("app", "PodInitializing")],
      }),
    ).toBeNull();
  });
});

describe("podStatus", () => {
  it("puts every Kubernetes phase into plain words", () => {
    const pod = (phase: string, ready = false) => ({ name: "p", phase, ready });
    expect(podStatus(pod("Running", true))).toBe("Running");
    expect(podStatus(pod("Running"))).toBe("Starting");
    expect(podStatus(pod("Pending"))).toBe("Getting ready");
    expect(podStatus(pod("Succeeded"))).toBe("Finished its job");
    expect(podStatus(pod("Failed"))).toBe("Stopped");
    expect(podStatus(pod("Unknown"))).toBe("Not responding");
  });
});

describe("the running parts of a pack", () => {
  const pod = (name: string, member?: string | null) => ({
    name,
    phase: "Running",
    ready: true,
    member,
  });

  it("are grouped under the app they belong to", () => {
    const grouped = podsByMember([
      pod("sonarr-gateway-1", "sonarr"),
      pod("jellyfin-gateway-1", "jellyfin"),
      pod("sonarr-gateway-2", "sonarr"),
    ]);
    expect(grouped.map((g) => [g.member, g.pods.map((p) => p.name)])).toEqual([
      ["jellyfin", ["jellyfin-gateway-1"]],
      ["sonarr", ["sonarr-gateway-1", "sonarr-gateway-2"]],
    ]);
  });

  it("an app on its own is one group with no name", () => {
    expect(podsByMember([pod("gateway-1"), pod("gateway-2", null)])).toEqual([
      { member: null, pods: [pod("gateway-1"), pod("gateway-2", null)] },
    ]);
  });

  it("a pack names its apps from the catalog", () => {
    const app = {
      app_id: "movies-tv",
      instance_name: "media",
      chart_version: "0.2.0",
      status: "running" as const,
      detail: "",
      outputs: [],
      config: {},
      backup: {
        enabled: false,
        schedule: "",
        last_ok_at: null,
        running: false,
      },
    };
    const entry = {
      id: "movies-tv",
      repo: "official",
      chart_version: "0.2.0",
      name: "Movies & TV",
      description: "",
      home: "",
      icon: "🍿",
      category: "media",
      github: "",
      tagline: "",
      collections: [],
      stars: null,
      pushed_at: null,
      kind: "pack" as const,
      members: ["jellyfin", "sonarr"],
      schema: {},
    };
    expect(packMembers(app, [entry])).toEqual(["jellyfin", "sonarr"]);
    expect(packMembers({ ...app, app_id: "gone" }, [entry])).toEqual([]);
  });
});

describe("the home screen", () => {
  const entry = (id: string, more: Partial<CatalogApp> = {}): CatalogApp => ({
    id,
    repo: "official",
    chart_version: "1",
    name: id,
    description: "",
    home: "",
    icon: "📦",
    category: "media",
    github: "",
    tagline: "",
    collections: [],
    stars: null,
    pushed_at: null,
    schema: {},
    ...more,
  });
  const catalog = [
    entry("movies-tv", { kind: "pack", members: ["jellyfin", "bazarr"] }),
    entry("jellyfin", { name: "Jellyfin", icon: "🎬" }),
    entry("gitea"),
  ];

  it("shows a pack as its own apps, each with its own name and icon", () => {
    const media = app({ app_id: "movies-tv", instance_name: "media" });
    const git = app({ app_id: "gitea", instance_name: "gitea" });
    const layout = homeLayout([media, git], catalog);
    expect(layout.apps).toEqual([git]);
    expect(layout.packs).toEqual([
      {
        app: media,
        members: [
          { id: "jellyfin", name: "Jellyfin", icon: "🎬" },
          { id: "bazarr", name: "bazarr", icon: "📦" },
        ],
      },
    ]);
  });

  it("an app whose chart left the catalog is shown on its own", () => {
    const gone = app({ app_id: "gone", instance_name: "gone" });
    expect(homeLayout([gone], catalog)).toEqual({ apps: [gone], packs: [] });
  });
});

describe("apps edge cases", () => {
  const now = Date.parse("2026-10-01T10:00:00Z");

  it("an app with no outputs has no links", () => {
    expect(appLinks(app({ outputs: undefined }))).toEqual([]);
  });

  it("a running app without detail shows no extra label", () => {
    expect(appLabel(app({ detail: " " }), "ready")).toBe("");
  });

  it("names every busy state", () => {
    expect(appStateLabel("copying")).toBe("Copying files…");
    expect(appStateLabel("starting")).toBe("Starting up…");
    expect(appStateLabel("removing")).toBe("Removing…");
    expect(appStateLabel("ready")).toBe("");
    expect(appStatus("removing")).toEqual({
      tone: "busy",
      label: "Being removed",
    });
    expect(appStatus("copying")).toEqual({
      tone: "busy",
      label: "Copying its files",
    });
  });

  it("a lone app is named after its catalog entry with an empty list of installs", () => {
    const catalog = [{ id: "gitea", name: "Gitea" }] as CatalogApp[];
    expect(appDisplayName(app(), catalog, [])).toBe("Gitea");
  });

  it("a copy without an address or instance id still gets a suffix", () => {
    const a = app({ config: {}, instance_id: undefined });
    expect(appDisplayName(a, [], [a, app()])).toBe("gitea ()");
  });

  it("a finished restore without an end time is not shown", () => {
    const r: RestoreRecord = {
      id: "r",
      namespace: "ns",
      started_at: "2026-10-01T09:00:00Z",
      finished_at: null,
      state: "succeeded",
    };
    expect(latestRestore([r], "ns", now)).toBeNull();
  });

  it("an unreadable retry time gives no note", () => {
    expect(waitNote(app({ retry_at: "soon" }), "failed", now)).toBeNull();
  });

  it("an app that just started says so", () => {
    const since = new Date(now - 10_000).toISOString();
    expect(waitNote(app({ since }), "copying", now)).toBe(
      "Started a few seconds ago.",
    );
  });

  it("a pod without containers has no stuck part", () => {
    expect(
      podProblem({ name: "p", phase: "Pending", ready: false }),
    ).toBeNull();
  });

  it("ungrouped pods come first whichever order they arrive in", () => {
    const p = (name: string, member: string | null) => ({
      name,
      member,
      phase: "Running",
      ready: true,
    });
    const members = (pods: ReturnType<typeof p>[]) =>
      podsByMember(pods).map((g) => g.member);
    expect(members([p("a", "x"), p("b", null)])).toEqual([null, "x"]);
    expect(members([p("b", null), p("a", "x")])).toEqual([null, "x"]);
  });
});

describe("apps boundaries", () => {
  const now = Date.parse("2026-10-01T10:00:00Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const ahead = (ms: number) => new Date(now + ms).toISOString();

  it("makes no link of a text output that happens to hold an address", () => {
    expect(
      appLinks(app({ outputs: [out("note", "https://a.example", "text")] })),
    ).toEqual([]);
  });

  it("falls back to the plain label when a stopped app gives only blank space as its reason", () => {
    const stopped = app({ status: "stopped", reason: "  " });
    expect(appLabel(stopped, "stopped")).toBe("Stopped working");
  });

  it("copes with an app that reports no detail at all", () => {
    expect(appLabel(app({ detail: undefined }), "starting")).toBe(
      "Starting up…",
    );
  });

  it("has no address when the app has no settings or a subdomain that is not text", () => {
    expect(appAddress(app({ config: undefined }))).toBe("");
    expect(appAddress(app({ config: {} }))).toBe("");
    expect(appAddress(app({ config: { subdomain: 5 } }))).toBe("");
    expect(appAddress(app({ config: { subdomain: "git" } }))).toBe("git");
  });

  it("tells copies of an app without settings apart by their id", () => {
    const a = app({
      instance_name: "gitea-ab23",
      instance_id: "ab23",
      config: undefined,
    });
    const b = app({ instance_name: "gitea-cd34", instance_id: "cd34" });
    expect(appDisplayName(a, [], [a, b])).toBe("gitea (ab23)");
  });

  it("keeps the whole name when it does not end in the instance id", () => {
    expect(
      instanceStem(app({ instance_name: "gitea", instance_id: "ab" })),
    ).toBe("gitea");
    expect(
      instanceStem(app({ instance_name: "gitea-", instance_id: "" })),
    ).toBe("gitea-");
    expect(
      instanceStem(app({ instance_name: "gitea-ab", instance_id: "ab" })),
    ).toBe("gitea");
  });

  it("offers each state exactly its own actions", () => {
    const sorted = (state: Parameters<typeof availableActions>[0]) =>
      [...availableActions(state, false)].sort();
    expect(sorted("starting")).toEqual([
      "duplicate",
      "remove",
      "restore",
      "settings",
      "update",
    ]);
    expect(sorted("copying")).toEqual([
      "duplicate",
      "remove",
      "restore",
      "settings",
    ]);
    expect(sorted("stopped")).toEqual([
      "duplicate",
      "remove",
      "restore",
      "settings",
      "update",
    ]);
    expect(sorted("ready")).toEqual([
      "backup",
      "duplicate",
      "remove",
      "restore",
      "settings",
      "update",
    ]);
  });

  it("words every status in plain language", () => {
    expect(appStatus("failed")).toEqual({
      tone: "error",
      label: "Failed installation",
    });
    expect(appStatus("stopped")).toEqual({
      tone: "warn",
      label: "Stopped working",
    });
    expect(appStatus("stopped", "  ")).toEqual({
      tone: "warn",
      label: "Stopped working",
    });
    expect(appStatus("starting")).toEqual({
      tone: "busy",
      label: "Starting up",
    });
    expect(appStatus("ready")).toEqual({ tone: "live", label: "Running" });
  });

  it("still shows a restore that finished exactly as long ago as it is shown", () => {
    const r: RestoreRecord = {
      id: "r",
      namespace: "ns",
      started_at: "2026-10-01T09:00:00Z",
      finished_at: new Date(now - RESTORE_DONE_SHOWN_MS).toISOString(),
      state: "succeeded",
    };
    expect(latestRestore([r], "ns", now)?.id).toBe("r");
  });

  it("says it is trying again when the next try is exactly five seconds away", () => {
    const a = app({ status: "stopped", retry_at: ahead(5_000) });
    expect(waitNote(a, "stopped", now)).toBe("Trying to start it again now…");
  });

  it("counts the next try in minutes from exactly forty-five seconds away", () => {
    const a = app({ status: "stopped", retry_at: ahead(45_000) });
    expect(waitNote(a, "stopped", now)).toBe("Next try in about a minute.");
  });

  it("says nothing of a next try that has no time set", () => {
    expect(
      waitNote(app({ status: "failed", retry_at: null }), "failed", now),
    ).toBeNull();
    expect(
      waitNote(app({ status: "stopped", retry_at: undefined }), "stopped", now),
    ).toBeNull();
  });

  it("says nothing of a start that has no time set", () => {
    expect(
      waitNote(app({ status: "starting", since: null }), "starting", now),
    ).toBeNull();
    expect(
      waitNote(app({ status: "copying", since: undefined }), "copying", now),
    ).toBeNull();
  });

  it("calls a start slow from exactly the slow-start mark", () => {
    const a = app({ status: "starting", since: ago(SLOW_START_MS) });
    expect(waitNote(a, "starting", now)).toMatch(
      /^It has been 10 minutes, longer than usual/,
    );
  });

  it("counts a start in minutes from exactly forty-five seconds", () => {
    const a = app({ status: "starting", since: ago(45_000) });
    expect(waitNote(a, "starting", now)).toBe("Started a minute ago.");
    const b = app({ status: "starting", since: ago(44_999) });
    expect(waitNote(b, "starting", now)).toBe("Started a few seconds ago.");
  });

  it("finds no problem in a ready pod even with a part still waiting", () => {
    expect(
      podProblem({
        name: "p",
        phase: "Running",
        ready: true,
        containers: [
          {
            name: "app",
            init: false,
            ready: false,
            state: "ImagePullBackOff",
            restarts: 0,
          },
        ],
      }),
    ).toBeNull();
  });

  it("puts ungrouped pods before a member whose name sorts before null", () => {
    const p = (name: string, member: string | null) => ({
      name,
      member,
      phase: "Running",
      ready: true,
    });
    const members = (pods: ReturnType<typeof p>[]) =>
      podsByMember(pods).map((g) => g.member);
    expect(members([p("a", "alpha"), p("b", null)])).toEqual([null, "alpha"]);
    expect(members([p("b", null), p("a", "alpha")])).toEqual([null, "alpha"]);
  });
});
