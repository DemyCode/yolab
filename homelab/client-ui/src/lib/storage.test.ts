import { describe, expect, it } from "vitest";
import {
  diskState,
  estimateChange,
  fillTone,
  formatCephBytes,
  pickBanner,
  placesFor,
  protectionLine,
  rawPercent,
  statusLine,
  switchNeedsConfirm,
  usageRows,
  vdiskPrice,
  vdiskSizeLabel,
  virtualDiskState,
} from "./storage";
import type { AppInfo, CatalogApp } from "@/types/apps";
import type {
  DiskInfo,
  VdiskInfo,
  Osd,
  Space,
  StorageOverview,
  StorageTarget,
} from "@/types/storage";

const GiB = 1024 ** 3;

function osd(over: Partial<Osd> = {}): Osd {
  return {
    id: 0,
    name: "osd.0",
    host: "node1",
    class: "ssd",
    size_bytes: 100 * GiB,
    used_bytes: 10 * GiB,
    avail_bytes: 90 * GiB,
    utilization: 10,
    var: 1,
    pgs: 32,
    up: true,
    weight: 1,
    reweight: 1,
    ...over,
  };
}

function space(over: Partial<Space> = {}): Space {
  return {
    free_bytes: 100 * GiB,
    apps_bytes: 40 * GiB,
    images_bytes: 10 * GiB,
    other_bytes: 0,
    copies: 2,
    fullest_disk_percent: 30,
    ...over,
  };
}

function overview(over: Partial<StorageOverview> = {}): StorageOverview {
  return {
    health: "HEALTH_OK",
    space: space(),
    raw: {
      total_bytes: 400 * GiB,
      used_bytes: 100 * GiB,
      avail_bytes: 300 * GiB,
      data_bytes: 50 * GiB,
    },
    osds: [osd({ id: 0 }), osd({ id: 1, host: "node2" })],
    pools: [],
    ...over,
  };
}

function target(over: Partial<StorageTarget> = {}): StorageTarget {
  return {
    size: 2,
    min_size: 1,
    failure_domain: "host",
    mon: 1,
    mgr: 1,
    ...over,
  };
}

function disk(over: Partial<DiskInfo> = {}): DiskInfo {
  return {
    id: "d1",
    device: "/dev/sda",
    model: "Disk",
    size_bytes: 1e12,
    is_loop: false,
    is_our_osd: false,
    foreign_ceph: false,
    ownership: "blank",
    osd_id: null,
    desired: "OFF",
    connected: true,
    has_partitions: false,
    mounted: false,
    phase: "",
    message: "",
    attempts: 0,
    ...over,
  };
}

function app(over: Partial<AppInfo> = {}): AppInfo {
  return {
    app_id: "immich",
    instance_name: "immich",
    chart_version: "1.0.0",
    status: "running",
    detail: "",
    outputs: [],
    config: {},
    backup: { enabled: false, schedule: "", last_ok_at: null, running: false },
    ...over,
  };
}

const catalog: CatalogApp[] = [
  {
    id: "immich",
    repo: "yolab",
    chart_version: "1.0.0",
    name: "Immich",
    description: "",
    home: "",
    icon: "immich.svg",
    category: "media",
    github: "immich-app/immich",
    tagline: "Your own Google Photos",
    collections: [],
    stars: null,
    pushed_at: null,
    schema: {},
  },
];

describe("formatCephBytes", () => {
  it("uses binary units so figures read the same as `ceph status`", () => {
    expect(formatCephBytes(1024)).toBe("1 KiB");
    expect(formatCephBytes(404 * GiB)).toBe("404 GiB");
    expect(formatCephBytes(1.5 * 1024 * GiB)).toBe("1.5 TiB");
  });

  it("never renders a non-number as a size", () => {
    expect(formatCephBytes(Number.NaN)).toBe("0 B");
    expect(formatCephBytes(-5)).toBe("0 B");
  });
});

describe("rawPercent", () => {
  it("is ceph's used over ceph's total", () => {
    expect(rawPercent(overview().raw)).toBe(25);
  });

  it("is zero, not NaN, before there is any capacity", () => {
    expect(
      rawPercent({
        total_bytes: 0,
        used_bytes: 0,
        avail_bytes: 0,
        data_bytes: 0,
      }),
    ).toBe(0);
  });
});

describe("fillTone", () => {
  it("warns at 70% and turns bad at 85%", () => {
    expect([69, 70, 84, 85].map(fillTone)).toEqual([
      "ok",
      "warn",
      "warn",
      "bad",
    ]);
  });
});

describe("placesFor", () => {
  const osds = [
    osd({ id: 0, host: "a" }),
    osd({ id: 1, host: "a" }),
    osd({ id: 2, host: "b" }),
    osd({ id: 3, host: "c", weight: 0 }),
  ];

  it("counts only disks that are holding data", () => {
    expect(placesFor(osds, "osd")).toBe(3);
  });

  it("counts machines with at least one such disk", () => {
    expect(placesFor(osds, "host")).toBe(2);
  });
});

describe("statusLine", () => {
  it("summarises a healthy cluster from ceph's own figures", () => {
    expect(statusLine(overview(), target())).toEqual({
      tone: "ok",
      text: "Healthy · 2 copies of everything · 2 disks · 2 machines",
    });
  });

  it("leaves the machine count out on a single machine", () => {
    const o = overview({ osds: [osd()] });
    expect(statusLine(o, target())?.text).toBe(
      "Healthy · 2 copies of everything · 1 disk",
    );
  });

  it("maps ceph's warning and error health to their tones", () => {
    const warn = statusLine(overview({ health: "HEALTH_WARN" }), null);
    const err = statusLine(overview({ health: "HEALTH_ERR" }), null);
    expect([warn?.tone, err?.tone]).toEqual(["warn", "bad"]);
  });

  it("names the job behind a warning instead of asking for attention", () => {
    const line = statusLine(
      overview({ health: "HEALTH_WARN" }),
      target(),
      "Adding a third copy of every file",
    );
    expect(line).toEqual({
      tone: "warn",
      text: "Adding a third copy of every file · 2 copies of everything · 2 disks · 2 machines",
    });
  });

  it("asks for attention when no job explains the warning", () => {
    expect(
      statusLine(overview({ health: "HEALTH_WARN" }), target(), null)?.text,
    ).toMatch(/^Needs attention · /);
  });

  it("keeps ceph's own word when it is healthy or in error", () => {
    const busy = "Adding a third copy of every file";
    expect(statusLine(overview(), target(), busy)?.text).toMatch(/^Healthy · /);
    expect(
      statusLine(overview({ health: "HEALTH_ERR" }), target(), busy)?.text,
    ).toMatch(/^Needs you now · /);
  });

  it("says nothing before the first answer", () => {
    expect(statusLine(undefined, target())).toBeNull();
  });
});

describe("pickBanner", () => {
  const base = {
    error: null,
    movementBlocked: false,
    overview: overview(),
    copies: 2,
  };

  it("shows nothing when nothing needs attention", () => {
    expect(pickBanner(base)).toBeNull();
  });

  it("puts an unanswering cluster above everything else", () => {
    const b = pickBanner({
      ...base,
      error: "timed out.",
      movementBlocked: true,
    });
    expect(b).toMatchObject({
      tone: "error",
      title: "Storage is not answering",
    });
  });

  it("puts blocked data movement above an offline disk", () => {
    const o = overview({ osds: [osd(), osd({ id: 1, up: false })] });
    expect(pickBanner({ ...base, overview: o, movementBlocked: true })).toBe(
      "movement",
    );
  });

  it("an offline disk with a second copy is a warning", () => {
    const o = overview({ osds: [osd(), osd({ id: 1, up: false })] });
    expect(pickBanner({ ...base, overview: o })).toMatchObject({
      tone: "warning",
      title: "A disk is offline",
    });
  });

  it("an offline disk with only one copy is an error", () => {
    const o = overview({ osds: [osd(), osd({ id: 1, up: false })] });
    expect(pickBanner({ ...base, overview: o, copies: 1 })).toMatchObject({
      tone: "error",
    });
  });

  it("a disk ceph never placed on a machine reads as unfinished setup", () => {
    const o = overview({ osds: [osd(), osd({ id: 1, up: false, host: "" })] });
    expect(pickBanner({ ...base, overview: o })).toMatchObject({
      title: "A disk did not finish being set up",
    });
  });
});

describe("protectionLine", () => {
  it("one copy is called out as unprotected", () => {
    expect(protectionLine(target({ size: 1 }))).toMatchObject({
      tone: "bad",
      text: expect.stringContaining("If a machine fails"),
    });
  });

  it("says nothing once there is more than one copy", () => {
    expect(protectionLine(target({ size: 2 }))).toBeNull();
    expect(
      protectionLine(target({ size: 3, failure_domain: "osd" })),
    ).toBeNull();
  });
});

describe("estimateChange", () => {
  it("adding a copy costs one more copy of everything stored", () => {
    const e = estimateChange(space(), 3, 3);
    expect(e.extraNeeded).toBe(50 * GiB);
    expect(e.freeAfter).toBeCloseTo(((200 - 50) * GiB) / 3);
    expect(e.fit).toBe("ok");
  });

  it("removing a copy frees room and needs nothing", () => {
    const e = estimateChange(space(), 1, 3);
    expect(e.extraNeeded).toBe(0);
    expect(e.freeAfter).toBe(200 * GiB);
  });

  it("copies beyond the places available are not counted", () => {
    expect(estimateChange(space(), 5, 2)).toEqual(
      estimateChange(space(), 2, 2),
    );
  });

  it("refuses when there is not enough raw room", () => {
    const e = estimateChange(space({ free_bytes: 20 * GiB }), 3, 3);
    expect(e.fit).toBe("impossible");
    expect(e.freeAfter).toBe(0);
  });

  it("flags a tight fit inside 30% headroom", () => {
    expect(estimateChange(space({ free_bytes: 30 * GiB }), 3, 3).fit).toBe(
      "tight",
    );
  });
});

describe("usageRows", () => {
  it("names an app's volumes after the app and links its instance", () => {
    const rows = usageRows(
      {
        apps: [{ namespace: "yolab-immich", instance: "immich", bytes: 5 }],
        unreadable: 0,
      },
      [app()],
      catalog,
      0,
    );
    expect(rows).toEqual([
      {
        key: "yolab-immich",
        label: "Immich",
        bytes: 5,
        instance: "immich",
        appId: "immich",
        icon: "immich.svg",
      },
    ]);
  });

  it("gathers volumes of no installed app into one row", () => {
    const rows = usageRows(
      {
        apps: [
          { namespace: "yolab-gone", instance: "gone", bytes: 3 },
          { namespace: "kube-system", instance: null, bytes: 4 },
        ],
        unreadable: 0,
      },
      [app()],
      catalog,
      0,
    );
    expect(rows).toEqual([
      { key: "other", label: "Removed or system volumes", bytes: 7 },
    ]);
  });

  it("lists container images as their own row and sorts largest first", () => {
    const rows = usageRows(
      {
        apps: [{ namespace: "yolab-immich", instance: "immich", bytes: 5 }],
        unreadable: 0,
      },
      [app()],
      catalog,
      9,
    );
    expect(rows.map((r) => r.key)).toEqual(["images", "yolab-immich"]);
  });
});

describe("diskState", () => {
  it("a connected disk switched on with its OSD running is in use", () => {
    expect(
      diskState(disk({ desired: "ON", is_our_osd: true, phase: "active" })),
    ).toBe("active");
  });

  it("a disk switched on but not connected is missing", () => {
    expect(diskState(disk({ desired: "ON", connected: false }))).toBe(
      "missing",
    );
  });

  it("a disk the machine cannot identify says so before anything else", () => {
    expect(diskState(disk({ ownership: "unknown", foreign_ceph: true }))).toBe(
      "unidentified",
    );
  });
});

function vdisk(over: Partial<VdiskInfo> = {}): VdiskInfo {
  return {
    id: 4,
    disk_id: "vdisk-4",
    node: "node1",
    box_type: "bx11",
    size_gb: 900,
    ready: true,
    state: "connected",
    status: "Connected",
    ...over,
  };
}

describe("virtualDiskState", () => {
  it("a box Hetzner is still preparing shows as being prepared, not missing", () => {
    expect(
      virtualDiskState(
        disk({ id: "vdisk-4", desired: "ON", connected: false }),
        vdisk({ ready: false, state: "provisioning" }),
      ),
    ).toBe("provisioning");
  });

  it("an unreachable box is offline rather than an unplugged disk", () => {
    expect(
      virtualDiskState(
        disk({ id: "vdisk-4", desired: "ON", connected: false }),
        vdisk({ state: "offline" }),
      ),
    ).toBe("offline");
  });

  it("a connected virtual disk reads like any other disk", () => {
    expect(
      virtualDiskState(
        disk({ desired: "ON", is_our_osd: true, phase: "active" }),
        vdisk(),
      ),
    ).toBe("active");
  });

  it("a virtual disk switched off shows its data moving off, then finishing", () => {
    expect(
      virtualDiskState(
        disk({ desired: "OFF", is_our_osd: true, phase: "draining" }),
        vdisk({ state: "removing" }),
      ),
    ).toBe("draining");
    expect(
      virtualDiskState(
        disk({ desired: "OFF", connected: false }),
        vdisk({ state: "removing" }),
      ),
    ).toBe("removing");
  });

  it("sizes are named by their capacity", () => {
    expect(vdiskSizeLabel("bx21")).toBe("5 TB");
    expect(vdiskSizeLabel("bx99")).toBe("bx99");
  });

  it("a price is the one the platform sent, in euros a month", () => {
    const offers = [{ box_type: "bx11", size_gb: 900, monthly_cents: 640 }];
    expect(vdiskPrice(offers, "bx11")).toBe("€6.40/mo");
  });

  it("no price is shown before the platform has sent one", () => {
    expect(vdiskPrice(undefined, "bx11")).toBeNull();
    expect(vdiskPrice([], "bx11")).toBeNull();
  });
});

describe("switchNeedsConfirm", () => {
  it("asks before switching off a virtual disk, which is deleted once empty", () => {
    expect(
      switchNeedsConfirm("OFF", disk({ is_our_osd: false }), "pending", true),
    ).toBe(true);
  });

  it("asks before switching off a disk that holds data", () => {
    expect(
      switchNeedsConfirm("OFF", disk({ is_our_osd: true }), "active", false),
    ).toBe(true);
    expect(
      switchNeedsConfirm("OFF", disk({ is_our_osd: false }), "pending", false),
    ).toBe(false);
  });

  it("switching a virtual disk back on to keep it needs no question", () => {
    expect(
      switchNeedsConfirm("ON", disk({ is_our_osd: true }), "draining", true),
    ).toBe(false);
  });

  it("asks before erasing a disk from another cluster", () => {
    expect(switchNeedsConfirm("ON", disk(), "foreign", false)).toBe(true);
  });
});

describe("diskState for every phase", () => {
  it("names what each part of the disk's life looks like", () => {
    const cases: [Partial<DiskInfo>, string][] = [
      [{ foreign_ceph: true }, "foreign"],
      [{ connected: false }, "historical"],
      [{ phase: "creating" }, "pending"],
      [{ phase: "retrying" }, "failing"],
      [{ phase: "blocked" }, "blocked"],
      [{ phase: "draining" }, "draining"],
      [{ phase: "removing" }, "removing"],
      [{ phase: "removable" }, "removable"],
      [{ phase: "unknown" }, "stale"],
      [{ desired: "ON", is_our_osd: true }, "active"],
      [{ desired: "ON" }, "pending"],
      [{ is_our_osd: true }, "draining"],
      [{}, "excluded"],
    ];
    for (const [over, state] of cases) {
      expect(diskState(disk(over)), JSON.stringify(over)).toBe(state);
    }
  });
});

describe("virtualDiskState for every box state", () => {
  const off = disk({ id: "vdisk-4", connected: false });

  it("a box being removed shows the disk's own progress until it is gone", () => {
    const removing = vdisk({ state: "removing" });
    expect(virtualDiskState(undefined, removing)).toBe("removing");
    expect(virtualDiskState(off, removing)).toBe("removing");
    expect(virtualDiskState(disk(), removing)).toBe("removing");
    expect(virtualDiskState(disk({ phase: "removable" }), removing)).toBe(
      "removing",
    );
    expect(
      virtualDiskState(disk({ desired: "ON", phase: "active" }), removing),
    ).toBe("draining");
    expect(virtualDiskState(disk({ phase: "blocked" }), removing)).toBe(
      "blocked",
    );
  });

  it("a box in error reads as its disk, or as failing without one", () => {
    const error = vdisk({ state: "error" });
    expect(virtualDiskState(off, error)).toBe("failing");
    expect(virtualDiskState(disk({ phase: "blocked" }), error)).toBe("blocked");
  });

  it("a connected box without a disk yet is pending", () => {
    expect(virtualDiskState(undefined, vdisk())).toBe("pending");
  });
});

describe("storage wording edge cases", () => {
  it("counts one copy, or leaves copies out when nothing says how many", () => {
    expect(
      statusLine(overview({ space: undefined }), target({ size: 1 }))?.text,
    ).toBe("Healthy · 1 copy of everything · 2 disks · 2 machines");
    expect(statusLine(overview({ space: undefined }), null)?.text).toBe(
      "Healthy · 2 disks · 2 machines",
    );
  });

  it("shows no banner before the overview arrives", () => {
    expect(
      pickBanner({
        error: null,
        movementBlocked: false,
        overview: undefined,
        copies: 2,
      }),
    ).toBeNull();
  });

  it("talks about several offline or unfinished disks in the plural", () => {
    const down = pickBanner({
      error: null,
      movementBlocked: false,
      overview: overview({
        osds: [osd({ id: 0, up: false }), osd({ id: 1, up: false })],
      }),
      copies: 1,
    });
    expect(down).toMatchObject({
      body: expect.stringContaining("Whatever was on those disks"),
    });
    const phantom = pickBanner({
      error: null,
      movementBlocked: false,
      overview: overview({
        osds: [
          osd({ id: 0 }),
          osd({ id: 1, up: false, host: "" }),
          osd({ id: 2, up: false, host: "" }),
        ],
      }),
      copies: 2,
    });
    expect(phantom).toMatchObject({
      body: "2 disks started being added and never finished, so nothing is stored on them yet. Switch them off and on again to retry. Nothing is at risk.",
    });
  });

  it("a single copy spread per disk warns about a disk failing", () => {
    expect(
      protectionLine(target({ size: 1, failure_domain: "osd" }))?.text,
    ).toBe(
      "Everything is stored once. If a disk fails, what was on it is gone — backups are your only copy.",
    );
  });

  it("without usage numbers only the images are listed", () => {
    expect(usageRows(undefined, [], [], 9).map((r) => r.key)).toEqual([
      "images",
    ]);
  });
});

describe("formatCephBytes at every scale", () => {
  it("shows nothing stored as zero bytes", () => {
    expect(formatCephBytes(0)).toBe("0 B");
  });

  it("shows whole bytes below a kibibyte", () => {
    expect(formatCephBytes(500)).toBe("500 B");
    expect(formatCephBytes(1.5)).toBe("2 B");
  });

  it("names mebibytes and pebibytes", () => {
    expect(formatCephBytes(5 * 1024 ** 2)).toBe("5 MiB");
    expect(formatCephBytes(2 * 1024 ** 5)).toBe("2 PiB");
  });

  it("stays in pebibytes beyond the largest unit", () => {
    expect(formatCephBytes(3 * 1024 ** 6)).toBe("3072 PiB");
  });

  it("keeps three significant figures with at most one decimal", () => {
    expect(formatCephBytes(1.375 * 1024 ** 4)).toBe("1.4 TiB");
    expect(formatCephBytes(50.5 * 1024)).toBe("50.5 KiB");
    expect(formatCephBytes(150.55 * 1024)).toBe("151 KiB");
  });
});

describe("statusLine counts only disks holding data", () => {
  it("leaves out a disk and its machine while they hold nothing", () => {
    const o = overview({
      osds: [
        osd({ id: 0 }),
        osd({ id: 1, host: "node2" }),
        osd({ id: 2, host: "node3", weight: 0 }),
      ],
    });
    expect(statusLine(o, target())?.text).toBe(
      "Healthy · 2 copies of everything · 2 disks · 2 machines",
    );
  });
});

describe("pickBanner wording", () => {
  const base = {
    error: null,
    movementBlocked: false,
    overview: overview(),
    copies: 2,
  };

  it("a single copy is no alarm while every disk answers", () => {
    expect(pickBanner({ ...base, copies: 1 })).toBeNull();
  });

  it("names one offline disk with no second copy in the singular", () => {
    const o = overview({ osds: [osd(), osd({ id: 1, up: false })] });
    expect(pickBanner({ ...base, overview: o, copies: 1 })).toMatchObject({
      body: expect.stringContaining("Whatever was on that disk is not"),
    });
  });

  it("says how many copies keep serving the files of an offline disk", () => {
    const o = overview({ osds: [osd(), osd({ id: 1, up: false })] });
    expect(pickBanner({ ...base, overview: o })).toEqual({
      tone: "warning",
      title: "A disk is offline",
      body: "Your files are still there — they are stored 2 times, so the other copies are serving them. If the disk does not come back, switch it off below and YoLab will rebuild the missing copies on the disks that remain.",
    });
  });

  it("talks about one unfinished disk in the singular", () => {
    const o = overview({ osds: [osd(), osd({ id: 1, up: false, host: "" })] });
    expect(pickBanner({ ...base, overview: o })).toMatchObject({
      body: "One disk started being added and never finished, so nothing is stored on it yet. Switch it off and on again to retry. Nothing is at risk.",
    });
  });
});

describe("estimateChange edge cases", () => {
  it("counts every kind of stored data in the cost of a copy", () => {
    const e = estimateChange(space({ other_bytes: 10 * GiB }), 3, 3);
    expect(e.extraNeeded).toBe(60 * GiB);
  });

  it("a change that needs nothing fits even on full disks", () => {
    expect(estimateChange(space({ free_bytes: 0 }), 1, 3).fit).toBe("ok");
  });
});
