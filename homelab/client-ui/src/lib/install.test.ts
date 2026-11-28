import { describe, expect, it } from "vitest";
import {
  changesLiveApp,
  copiesDataByDefault,
  filesFolderCopy,
  installBlocker,
  installOrigin,
  installSource,
  keepsSourceAddress,
  restoreModeFor,
  snapshotNamespace,
  snapshotOf,
  stripInstanceId,
  seedForm,
  instanceNameFor,
  restoreTargets,
  runningFromBackup,
} from "./install";
import type { AppDefinition } from "@/types/apps";
import type { ConfigSchema } from "./schema";

function definition(over: Partial<AppDefinition> = {}): AppDefinition {
  return {
    schema: 1,
    app_id: "gitea",
    chart_repo: "official",
    chart_version: "1.0.0",
    instance_name: "gitea-ab12",
    service_name: "",
    config: {},
    volumes: [],
    resources: {
      cpu_millicores: 0,
      memory_bytes: 0,
      gpu: 0,
      replicas: 1,
    },
    backup: { enabled: true, schedule: "", last_ok_at: null, running: false },
    ...over,
  };
}

const params = (q: string) => new URLSearchParams(q);

describe("installOrigin", () => {
  it("reads a plain install", () => {
    expect(installOrigin(params("")).mode).toBe("fresh");
  });

  it("reads a duplicate", () => {
    const origin = installOrigin(params("from=gitea-ab12"));
    expect(origin).toEqual({ mode: "duplicate", fromInstance: "gitea-ab12" });
  });

  it("reads a restore", () => {
    const origin = installOrigin(
      params("restore=yolab-gitea-ab12&snapshot=d1"),
    );
    expect(origin).toEqual({
      mode: "restore",
      namespace: "yolab-gitea-ab12",
      snapshot: "d1",
    });
  });

  it("is not a restore without the backup to restore from", () => {
    expect(installOrigin(params("restore=yolab-gitea-ab12")).mode).toBe(
      "fresh",
    );
  });
});

describe("copiesDataByDefault", () => {
  it("brings the files back when restoring, because that is why you restore", () => {
    expect(copiesDataByDefault("restore")).toBe(true);
  });

  it("leaves a duplicate empty until you ask for the files", () => {
    expect(copiesDataByDefault("duplicate")).toBe(false);
    expect(copiesDataByDefault("fresh")).toBe(false);
  });
});

describe("snapshotNamespace", () => {
  it("looks for a restore's backups under the namespace being restored", () => {
    expect(
      snapshotNamespace(
        installOrigin(params("restore=yolab-gitea-ab12&snapshot=d1")),
      ),
    ).toBe("yolab-gitea-ab12");
  });

  it("a duplicate copies the app's own files, not a backup, so there is nowhere to look", () => {
    expect(snapshotNamespace(installOrigin(params("from=gitea-ab12")))).toBe(
      null,
    );
  });

  it("has nowhere to look for a brand new app", () => {
    expect(snapshotNamespace(installOrigin(params("")))).toBeNull();
  });
});

describe("a copy's files folder", () => {
  it("is a new folder filled from the original unless one is picked", () => {
    expect(
      filesFolderCopy({ files_folder: "" }, { files_folder: "" })?.kind,
    ).toBe("new");
    expect(
      filesFolderCopy(
        { files_folder_existing: true, files_folder: "media" },
        { files_folder_existing: false, files_folder: "media" },
      )?.kind,
    ).toBe("new");
  });

  it("is shared when it still points where the original points", () => {
    expect(
      filesFolderCopy(
        { files_folder_existing: true, files_folder: "media" },
        { files_folder_existing: true, files_folder: "/media/" },
      ),
    ).toEqual({ kind: "shared", from: "media", to: "media" });
  });

  it("is filled in the folder picked for it, whatever the folders are called", () => {
    expect(
      filesFolderCopy(
        { files_folder_existing: true, files_folder: "jellyfin-media" },
        { files_folder_existing: true, files_folder: "media2" },
      ),
    ).toEqual({ kind: "existing", from: "jellyfin-media", to: "media2" });
  });

  it("reads a folder with any number of slashes around it, and keeps the ones inside", () => {
    expect(
      filesFolderCopy(
        { files_folder_existing: true, files_folder: "//media/films//" },
        { files_folder_existing: true, files_folder: "/media/films/" },
      ),
    ).toEqual({ kind: "shared", from: "media/films", to: "media/films" });
  });

  it("does not apply to a service without a files folder", () => {
    expect(filesFolderCopy({ title: "x" }, {})).toBeNull();
    expect(filesFolderCopy(null, {})).toBeNull();
  });
});

describe("installSource", () => {
  it("sends nothing for a plain install", () => {
    expect(installSource(installOrigin(params("")), false)).toBeUndefined();
  });

  it("duplicates without data", () => {
    const source = installSource(
      installOrigin(params("from=gitea-ab12")),
      false,
    );
    expect(source).toEqual({
      kind: "duplicate",
      from_instance: "gitea-ab12",
      with_data: false,
    });
  });

  it("duplicates with data without naming any backup — the copy is direct", () => {
    const source = installSource(
      installOrigin(params("from=gitea-ab12")),
      true,
    );
    expect(source).toEqual({
      kind: "duplicate",
      from_instance: "gitea-ab12",
      with_data: true,
    });
  });

  it("restores with data", () => {
    const source = installSource(
      installOrigin(params("restore=yolab-gitea-ab12&snapshot=d1")),
      true,
    );
    expect(source).toEqual({
      kind: "backup",
      namespace: "yolab-gitea-ab12",
      snapshot_id: "d1",
      with_data: true,
    });
  });

  it("restores without data but still names the backup its settings come from", () => {
    const source = installSource(
      installOrigin(params("restore=yolab-gitea-ab12&snapshot=d1")),
      false,
    );
    expect(source).toEqual({
      kind: "backup",
      namespace: "yolab-gitea-ab12",
      snapshot_id: "d1",
      with_data: false,
    });
  });

  it("restores with what to do with each volume", () => {
    const choices = {
      data: { "gitea-data": "use" as const },
    };
    expect(
      installSource(
        installOrigin(params("restore=yolab-gitea-ab12&snapshot=d1")),
        true,
        choices,
      ),
    ).toEqual({
      kind: "backup",
      namespace: "yolab-gitea-ab12",
      snapshot_id: "d1",
      with_data: true,
      choices,
    });
  });

  it("restores from the backup the restore was started from", () => {
    const source = installSource(
      installOrigin(params("restore=yolab-gitea-ab12&snapshot=d1")),
      false,
    );
    expect(source).toMatchObject({ snapshot_id: "d1" });
  });
});

describe("keepsSourceAddress", () => {
  it("gives a restored app its old web address back", () => {
    expect(keepsSourceAddress("restore")).toBe(true);
  });

  it("never lets a duplicate take the address its original is still using", () => {
    expect(keepsSourceAddress("duplicate")).toBe(false);
  });

  it("never lets a backup brought back as a new service take the address of the one still running", () => {
    expect(keepsSourceAddress("restore", true)).toBe(false);
  });
});

describe("instanceNameFor", () => {
  it("uses the chart's own id for a new app — nobody is asked to invent one", () => {
    expect(instanceNameFor("fresh", "gitea", null)).toBe("gitea");
  });

  it("uses the chart id for a duplicate too; the server adds the unique part", () => {
    expect(
      instanceNameFor(
        "duplicate",
        "gitea",
        definition({ instance_name: "gitea-ab12" }),
      ),
    ).toBe("gitea");
  });

  it("gives a restored app its own name back, without its generated id", () => {
    expect(
      instanceNameFor(
        "restore",
        "gitea",
        definition({ instance_name: "my-code-x7k2" }),
      ),
    ).toBe("my-code");
  });

  it("falls back to the chart id when the backup never recorded a name", () => {
    expect(
      instanceNameFor("restore", "gitea", definition({ instance_name: "" })),
    ).toBe("gitea");
  });
});
describe("stripInstanceId", () => {
  it("removes a generated id", () => {
    expect(stripInstanceId("gitea-ab23")).toBe("gitea");
  });

  it("leaves a name the user chose alone", () => {
    expect(stripInstanceId("gitea")).toBe("gitea");
    expect(stripInstanceId("gitea-staging")).toBe("gitea-staging");
  });

  it("does not mistake a letter excluded from ids for one", () => {
    expect(stripInstanceId("build-loop")).toBe("build-loop");
  });
});

describe("installBlocker", () => {
  const ok = {
    instanceName: "gitea",
    requiredMissing: false,
    folderProblem: null,
  };

  it("lets a complete form through", () => {
    expect(installBlocker(ok)).toBeNull();
  });

  it("will not install onto a folder that is not in the tree", () => {
    expect(
      installBlocker({
        ...ok,
        folderProblem: "There is no folder x in your file tree.",
      }),
    ).toBe("There is no folder x in your file tree.");
  });

  it("will not install something with no name", () => {
    expect(installBlocker({ ...ok, instanceName: "" })).toMatch(/name/i);
  });

  it("will not install with a required field left empty", () => {
    expect(installBlocker({ ...ok, requiredMissing: true })).toMatch(
      /required/i,
    );
  });

  it("names the missing name before the empty fields and the folder", () => {
    expect(
      installBlocker({
        instanceName: "",
        requiredMissing: true,
        folderProblem: "Pick the files folder.",
      }),
    ).toBe("This service has no name to install under.");
  });

  it("names the empty fields before the folder", () => {
    expect(
      installBlocker({
        ...ok,
        requiredMissing: true,
        folderProblem: "Pick the files folder.",
      }),
    ).toBe("Fill in everything marked required.");
  });
});

describe("the backup a restore comes from", () => {
  it("is the snapshot the restore link names", () => {
    expect(
      snapshotOf(installOrigin(params("restore=yolab-x&snapshot=s1"))),
    ).toBe("s1");
  });

  it("is none for anything that is not a restore", () => {
    expect(snapshotOf(installOrigin(params("from=gitea-ab12")))).toBe("");
    expect(snapshotOf(installOrigin(params("")))).toBe("");
  });
});

describe("how a backup's data comes back", () => {
  it("goes into the running service when it replaces it", () => {
    expect(restoreModeFor(true)).toBe("in-place");
  });

  it("goes into a new service otherwise", () => {
    expect(restoreModeFor(false)).toBe("reinstall");
  });
});

describe("seedForm", () => {
  const schema = {
    properties: {
      subdomain: { type: "string", format: "tunnel", default: "files" },
      password: {
        type: "string",
        writeOnly: true,
        generate: true,
        minLength: 32,
      },
      pin: { type: "string", writeOnly: true },
      storage_size: { type: "string", default: "50Gi" },
    },
  };
  const counter = () => {
    const lengths: number[] = [];
    const generate = (n: number) => {
      lengths.push(n);
      return "x".repeat(n);
    };
    return { lengths, generate };
  };

  it("fills defaults and generates the credentials that ask for it", () => {
    const { lengths, generate } = counter();
    const seed = seedForm(schema, null, "fresh", generate);
    expect(seed).toEqual({
      subdomain: "files",
      password: "x".repeat(32),
      storage_size: "50Gi",
    });
    expect(lengths).toEqual([32]);
  });

  it("never invents a credential the person is meant to type", () => {
    const seed = seedForm(schema, null, "fresh", counter().generate);
    expect(seed.pin).toBeUndefined();
  });

  it("generates at least 24 characters even when the schema allows fewer", () => {
    const { lengths, generate } = counter();
    seedForm(
      { properties: { key: { writeOnly: true, generate: true } } },
      null,
      "fresh",
      generate,
    );
    expect(lengths).toEqual([24]);
  });

  it("leaves a field without a default out of the form", () => {
    const seed = seedForm(
      { properties: { site: { type: "string" } } },
      null,
      "fresh",
      counter().generate,
    );
    expect(Object.keys(seed)).toEqual([]);
  });

  it("gives a restored service its address back unless told its source still runs", () => {
    const seed = seedForm(
      schema,
      { subdomain: "old-files" },
      "restore",
      counter().generate,
    );
    expect(seed.subdomain).toBe("old-files");
  });

  const explorer: ConfigSchema = {
    properties: {
      file_explorer_enabled: { type: "boolean", default: true },
    },
    dependencies: {
      file_explorer_enabled: {
        oneOf: [
          { properties: { file_explorer_enabled: { const: false } } },
          {
            properties: {
              file_explorer_enabled: { const: true },
              file_explorer_password: {
                type: "string",
                writeOnly: true,
                generate: true,
                minLength: 12,
              },
            },
          },
        ],
      },
    },
  };

  it("generates a credential that only appears once its toggle is on", () => {
    const { lengths, generate } = counter();
    const seed = seedForm(explorer, null, "fresh", generate);
    expect(seed.file_explorer_password).toBe("x".repeat(24));
    expect(lengths).toEqual([24]);
  });

  it("keeps a copied app's revealed credential instead of generating a new one", () => {
    const { lengths, generate } = counter();
    const seed = seedForm(
      explorer,
      { file_explorer_enabled: true, file_explorer_password: "__redacted__" },
      "duplicate",
      generate,
    );
    expect(seed.file_explorer_password).toBe("__redacted__");
    expect(lengths).toEqual([]);
  });

  it("keeps a copied app's settings, credentials included, instead of generating new ones", () => {
    const { lengths, generate } = counter();
    const seed = seedForm(
      schema,
      {
        subdomain: "files",
        password: "__redacted__",
        storage_size: "500Gi",
      },
      "restore",
      generate,
    );
    expect(seed.password).toBe("__redacted__");
    expect(seed.storage_size).toBe("500Gi");
    expect(lengths).toEqual([]);
  });

  it("gives a duplicate its own address rather than the original's", () => {
    const seed = seedForm(
      schema,
      { subdomain: "files", storage_size: "500Gi" },
      "duplicate",
      counter().generate,
    );
    expect(seed.subdomain).toBeUndefined();
  });

  it("clears the address of a backup restored next to the service it came from", () => {
    const seed = seedForm(
      schema,
      { subdomain: "files" },
      "restore",
      counter().generate,
      true,
    );
    expect(seed.subdomain).toBeUndefined();
  });

  it("fills in defaults for settings the copied app never had", () => {
    const seed = seedForm(
      schema,
      { subdomain: "files" },
      "restore",
      counter().generate,
    );
    expect(seed.storage_size).toBe("50Gi");
  });
});

describe("seedForm with the YoLab address switch", () => {
  const schema: ConfigSchema = {
    properties: { yolab_enabled: { type: "boolean", default: true } },
    dependencies: {
      yolab_enabled: {
        oneOf: [
          { properties: { yolab_enabled: { const: false } } },
          {
            properties: {
              yolab_enabled: { const: true },
              subdomain: {
                type: "string",
                format: "tunnel",
                default: "jellyfin",
              },
              yolab_token: {
                type: "string",
                format: "yolab-token",
                writeOnly: true,
              },
            },
          },
        ],
      },
    },
  };

  it("starts a new install on, with the app's subdomain and no token", () => {
    const seed = seedForm(schema, null, "fresh", () => "x");
    expect(seed).toEqual({ yolab_enabled: true, subdomain: "jellyfin" });
  });
});

describe("changing the settings of an installed app", () => {
  it("reads an edit from the address", () => {
    const origin = installOrigin(params("edit=gitea-ab12"));
    expect(origin).toEqual({ mode: "edit", fromInstance: "gitea-ab12" });
  });

  it("keeps the app's own name and address", () => {
    expect(instanceNameFor("edit", "gitea", definition())).toBe("gitea-ab12");
    expect(keepsSourceAddress("edit")).toBe(true);
  });

  it("never copies files or names a source to install from", () => {
    expect(copiesDataByDefault("edit")).toBe(false);
    expect(
      installSource(installOrigin(params("edit=gitea-ab12")), false),
    ).toBeUndefined();
  });
});

describe("updating an installed app to the newest version", () => {
  it("reads an update from the address", () => {
    const origin = installOrigin(params("update=gitea-ab12"));
    expect(origin).toEqual({ mode: "update", fromInstance: "gitea-ab12" });
  });

  it("changes the running app in place, as an edit does", () => {
    expect(changesLiveApp("update")).toBe(true);
    expect(changesLiveApp("edit")).toBe(true);
    expect(changesLiveApp("duplicate")).toBe(false);
    expect(instanceNameFor("update", "gitea", definition())).toBe("gitea-ab12");
    expect(keepsSourceAddress("update")).toBe(true);
    expect(
      installSource(installOrigin(params("update=gitea-ab12")), false),
    ).toBeUndefined();
  });

  it("keeps the settings it has and fills in what the new version adds", () => {
    const schema = {
      properties: {
        subdomain: { type: "string", format: "tunnel", default: "files" },
        password: { type: "string", writeOnly: true, generate: true },
        api_key: { type: "string", writeOnly: true, generate: true },
        auth_mode: { type: "string", default: "own" },
      },
    };
    const lengths: number[] = [];
    const seed = seedForm(
      schema,
      { subdomain: "notes", password: "__redacted__" },
      "update",
      (n) => {
        lengths.push(n);
        return "x".repeat(n);
      },
    );
    expect(seed).toEqual({
      subdomain: "notes",
      password: "__redacted__",
      api_key: "x".repeat(24),
      auth_mode: "own",
    });
    expect(lengths).toEqual([24]);
  });
});

describe("where a restored backup goes", () => {
  const installed = [
    { instance_name: "nextcloud" },
    { instance_name: "gitea" },
  ];

  it("finds the running service a backup was taken from", () => {
    expect(runningFromBackup("yolab-nextcloud", installed)).toBe("nextcloud");
  });

  it("finds nothing for a service that was removed", () => {
    expect(runningFromBackup("yolab-immich", installed)).toBeNull();
    expect(runningFromBackup(null, installed)).toBeNull();
  });

  it("finds nothing while the running services are not known yet", () => {
    expect(runningFromBackup("yolab-gitea", undefined)).toBeNull();
  });

  it("offers to replace a running service first, and a new one as the other choice", () => {
    expect(restoreTargets("nextcloud")).toEqual(["replace", "new"]);
  });

  it("can only bring a removed service back as a new one", () => {
    expect(restoreTargets(null)).toEqual(["new"]);
  });
});

describe("install edge cases", () => {
  it("a folder switch on without a folder chosen copies into a new folder", () => {
    expect(filesFolderCopy({ files_folder_existing: true }, {})).toEqual({
      kind: "new",
      from: "",
      to: "",
    });
  });

  it("editing an app that is not loaded yet has no name", () => {
    expect(instanceNameFor("edit", "gitea", null)).toBe("");
  });

  it("a schema without fields seeds nothing", () => {
    expect(seedForm({}, null, "fresh", () => "x")).toEqual({});
  });

  it("a revealed credential without a minimum length gets 24 characters", () => {
    const lengths: number[] = [];
    const seed = seedForm(
      {
        properties: { on: { type: "boolean", default: true } },
        dependencies: {
          on: {
            oneOf: [
              { properties: { on: { const: false } } },
              {
                properties: {
                  on: { const: true },
                  secret: { type: "string", writeOnly: true, generate: true },
                },
              },
            ],
          },
        },
      },
      null,
      "fresh",
      (n) => {
        lengths.push(n);
        return "y".repeat(n);
      },
    );
    expect(seed.secret).toBe("y".repeat(24));
    expect(lengths).toEqual([24]);
  });
});
