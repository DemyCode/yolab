import { describe, expect, it } from "vitest";
import {
  addressField,
  chosenBranchDefaults,
  configSchemaOf,
  generatedFields,
  NO_BRANCHES,
  revealedBy,
  uiSchemaFor,
  type ConfigSchema,
} from "./schema";

const codeServer: ConfigSchema = {
  type: "object",
  properties: {
    subdomain: { type: "string", format: "tunnel", default: "code-server" },
    password: {
      type: "string",
      title: "Access password",
      writeOnly: true,
      generate: true,
    },
    pin: { type: "string", title: "PIN", writeOnly: true },
    storage_size: { type: "string" },
  },
};

const withLogins: ConfigSchema = {
  type: "object",
  properties: {
    subdomain: { type: "string", format: "tunnel" },
    auth_enabled: { type: "boolean", default: false },
    file_explorer_enabled: { type: "boolean", default: true },
  },
  dependencies: {
    auth_enabled: {
      oneOf: [
        { properties: { auth_enabled: { type: "boolean" } } },
        {
          properties: {
            auth_enabled: { type: "boolean" },
            auth_users: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  username: { type: "string" },
                  password: { type: "string", writeOnly: true, generate: true },
                },
              },
            } as never,
          },
        },
      ],
    },
  },
};

describe("configSchemaOf", () => {
  it("takes the config part of a whole values schema", () => {
    expect(
      configSchemaOf({ properties: { config: codeServer, yolab: {} } }),
    ).toBe(codeServer);
  });

  it("takes a config schema as it is", () => {
    expect(configSchemaOf(codeServer)).toBe(codeServer);
  });

  it("gives an empty form for a chart with no schema", () => {
    expect(configSchemaOf(undefined)).toEqual({});
  });
});

describe("uiSchemaFor", () => {
  it("renders the address field with the server's domain", () => {
    expect(uiSchemaFor(codeServer, "box.yolab.io").subdomain).toEqual({
      "ui:widget": "TunnelWidget",
      "ui:options": { domain: "box.yolab.io" },
    });
  });

  it("offers to generate a credential only when the schema asks for it", () => {
    const ui = uiSchemaFor(codeServer, "");
    expect(ui.password).toEqual({
      "ui:widget": "PasswordWidget",
      "ui:options": { generate: true },
    });
    expect(ui.pin).toEqual({
      "ui:widget": "PasswordWidget",
      "ui:options": { generate: false },
    });
  });

  it("keeps the fields in the order the developer wrote them", () => {
    expect(uiSchemaFor(codeServer, "")["ui:order"]).toEqual([
      "subdomain",
      "password",
      "pin",
      "storage_size",
      "*",
    ]);
  });

  it("puts the fields a toggle reveals right under that toggle", () => {
    const ui = uiSchemaFor(withLogins, "");
    expect(ui["ui:order"]).toEqual([
      "subdomain",
      "auth_enabled",
      "auth_users",
      "file_explorer_enabled",
      "*",
    ]);
    expect(ui.auth_users).toMatchObject({ "ui:options": { attached: true } });
  });

  it("masks credentials inside a list, such as each login's password", () => {
    expect(uiSchemaFor(withLogins, "").auth_users).toMatchObject({
      items: {
        password: {
          "ui:widget": "PasswordWidget",
          "ui:options": { generate: true },
        },
      },
    });
  });
});

describe("revealedBy", () => {
  it("finds the fields each toggle brings in", () => {
    expect(revealedBy(withLogins)).toEqual(
      new Map([["auth_enabled", ["auth_users"]]]),
    );
  });

  it("finds nothing in a schema without conditions", () => {
    expect(revealedBy(codeServer).size).toBe(0);
  });
});

describe("generatedFields", () => {
  it("lists the credentials YoLab generates, not the ones you type", () => {
    expect(generatedFields(codeServer)).toEqual([
      ["password", "Access password"],
    ]);
  });
});

describe("addressField", () => {
  it("is the field whose format is tunnel", () => {
    expect(addressField(codeServer)).toBe("subdomain");
    expect(addressField({ properties: {} })).toBeUndefined();
  });
});

const switched: ConfigSchema = {
  type: "object",
  properties: {
    yolab_enabled: { type: "boolean", default: true },
    storage_size: { type: "string" },
  },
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

describe("the YoLab address switch", () => {
  it("finds the subdomain behind the switch", () => {
    expect(addressField(switched)).toBe("subdomain");
  });

  it("shows the subdomain and token right under the switch", () => {
    const order = uiSchemaFor(switched, "6.yolab.io")["ui:order"] as string[];
    expect(order.slice(0, 3)).toEqual([
      "yolab_enabled",
      "subdomain",
      "yolab_token",
    ]);
  });

  it("gives the token the box-fills-it-in widget, not a password box", () => {
    const ui = uiSchemaFor(switched, "6.yolab.io") as Record<
      string,
      Record<string, unknown>
    >;
    expect(ui.yolab_token["ui:widget"]).toBe("YolabTokenWidget");
    expect(ui.subdomain["ui:widget"]).toBe("TunnelWidget");
  });

  it("prefills the branch the switch selects, without touching what is set", () => {
    expect(chosenBranchDefaults(switched, { yolab_enabled: true })).toEqual({
      subdomain: "jellyfin",
    });
    expect(
      chosenBranchDefaults(switched, {
        yolab_enabled: true,
        subdomain: "films",
      }),
    ).toEqual({});
    expect(chosenBranchDefaults(switched, { yolab_enabled: false })).toEqual(
      {},
    );
  });
});

const explorer: ConfigSchema = {
  type: "object",
  properties: {
    file_explorer_enabled: { type: "boolean", default: true },
    storage_size: { type: "string" },
  },
  dependencies: {
    file_explorer_enabled: {
      oneOf: [
        { properties: { file_explorer_enabled: { const: false } } },
        {
          properties: {
            file_explorer_enabled: { const: true },
            file_explorer_yolab_enabled: { type: "boolean", default: true },
            file_explorer_tailscale_enabled: {
              type: "boolean",
              default: false,
            },
            file_explorer_password: {
              type: "string",
              writeOnly: true,
              generate: true,
            },
          },
          dependencies: {
            file_explorer_yolab_enabled: {
              oneOf: [
                {
                  properties: { file_explorer_yolab_enabled: { const: false } },
                },
                {
                  properties: {
                    file_explorer_yolab_enabled: { const: true },
                    file_explorer_subdomain: {
                      type: "string",
                      format: "tunnel",
                      default: "app-files",
                    },
                  },
                },
              ],
            },
            file_explorer_tailscale_enabled: {
              oneOf: [
                {
                  properties: {
                    file_explorer_tailscale_enabled: { const: false },
                  },
                },
                {
                  properties: {
                    file_explorer_tailscale_enabled: { const: true },
                    file_explorer_tailscale_auth_key: {
                      type: "string",
                      writeOnly: true,
                    },
                  },
                },
              ],
            },
          },
        },
      ],
    },
  },
};

describe("the file explorer's own ways in", () => {
  it("places each nested switch's fields right under it, inside the explorer", () => {
    const order = uiSchemaFor(explorer, "6.yolab.io")["ui:order"] as string[];
    expect(order).toEqual([
      "file_explorer_enabled",
      "file_explorer_yolab_enabled",
      "file_explorer_subdomain",
      "file_explorer_tailscale_enabled",
      "file_explorer_tailscale_auth_key",
      "file_explorer_password",
      "storage_size",
      "*",
    ]);
  });

  it("gives nested fields their widgets and attaches them", () => {
    const ui = uiSchemaFor(explorer, "6.yolab.io") as Record<
      string,
      Record<string, unknown>
    >;
    expect(ui.file_explorer_subdomain["ui:widget"]).toBe("TunnelWidget");
    expect(ui.file_explorer_tailscale_auth_key["ui:widget"]).toBe(
      "PasswordWidget",
    );
    expect(ui.file_explorer_tailscale_auth_key["ui:options"]).toMatchObject({
      attached: true,
    });
  });

  it("prefills the explorer's switches and then the branches they select", () => {
    expect(
      chosenBranchDefaults(explorer, { file_explorer_enabled: true }),
    ).toEqual({
      file_explorer_yolab_enabled: true,
      file_explorer_tailscale_enabled: false,
      file_explorer_subdomain: "app-files",
    });
  });

  it("prefills nothing of the explorer while it is off", () => {
    expect(
      chosenBranchDefaults(explorer, { file_explorer_enabled: false }),
    ).toEqual({});
  });

  it("does not take the explorer's address for the app's own", () => {
    expect(addressField(explorer)).toBeUndefined();
  });
});

describe("an address of another app", () => {
  it("is typed in its own boxes, with the password hidden", () => {
    const ui = uiSchemaFor(
      {
        properties: {
          download_client: {
            type: "object",
            properties: {
              internal_url: { type: "string" },
              password: { type: "string", writeOnly: true },
            },
          },
        },
      },
      "6.yolab.io",
    ) as Record<string, Record<string, Record<string, unknown>>>;
    expect(ui.download_client["ui:field"]).toBeUndefined();
    expect(ui.download_client.password["ui:widget"]).toBe("PasswordWidget");
  });
});

describe("a folder path", () => {
  it("is a plain text field", () => {
    const ui = uiSchemaFor(
      {
        properties: {
          downloads_path: { type: "string" },
        },
      },
      "6.yolab.io",
    ) as Record<string, Record<string, unknown>>;
    expect(ui.downloads_path?.["ui:widget"]).toBeUndefined();
  });
});

describe("a setting made of settings", () => {
  it("gets the same widgets and order as the form around it", () => {
    const ui = uiSchemaFor(
      {
        properties: {
          jellyfin: {
            type: "object",
            title: "Jellyfin",
            properties: {
              yolab_enabled: { type: "boolean" },
              admin_password: { type: "string", writeOnly: true },
            },
          },
        },
      },
      "6.yolab.io",
    ) as Record<string, Record<string, unknown>>;
    const jellyfin = ui.jellyfin as Record<string, Record<string, unknown>>;
    expect(jellyfin.admin_password["ui:widget"]).toBe("PasswordWidget");
    expect(jellyfin["ui:order"]).toEqual([
      "yolab_enabled",
      "admin_password",
      "*",
    ]);
  });
});

describe("sparse schemas", () => {
  const sparse: ConfigSchema = {
    dependencies: {
      empty: {},
      bare: { oneOf: [{}] },
      yolab_enabled: { oneOf: [{}] },
    },
  };

  it("a schema without fields is empty", () => {
    expect(configSchemaOf({ title: "x" })).toEqual({});
    expect(revealedBy(sparse).size).toBe(0);
    expect(uiSchemaFor(sparse, "d")).toEqual({ "ui:order": ["*"] });
    expect(generatedFields(sparse)).toEqual([]);
    expect(addressField(sparse)).toBeUndefined();
    expect(chosenBranchDefaults(sparse, {})).toEqual({});
  });

  it("a generated field without a title is listed by its name", () => {
    expect(
      generatedFields({
        properties: {
          key: { type: "string", writeOnly: true, generate: true },
        },
      }),
    ).toEqual([["key", "key"]]);
  });

  it("a field revealed by two switches is placed once, after the first", () => {
    const branches = (toggle: string) => ({
      oneOf: [
        { properties: { [toggle]: { const: false } } },
        {
          properties: { [toggle]: { const: true }, shared: { type: "string" } },
        },
      ],
    });
    const ui = uiSchemaFor(
      {
        properties: {
          a: { type: "boolean" },
          b: { type: "boolean" },
        },
        dependencies: { a: branches("a"), b: branches("b") },
      } as ConfigSchema,
      "d",
    );
    expect(ui["ui:order"]).toEqual(["a", "shared", "b", "*"]);
  });
});

describe("a switch with no fields of its own", () => {
  it("still reveals what its branches add", () => {
    expect(
      revealedBy({
        dependencies: {
          t: { oneOf: [{ properties: { x: { type: "string" } } }] },
        },
      }),
    ).toEqual(new Map([["t", ["x"]]]));
  });
});

describe("a config part that is not a schema", () => {
  it("is ignored, and the schema is taken as it is", () => {
    const text = { properties: { config: "x" } } as unknown as ConfigSchema;
    expect(configSchemaOf(text)).toBe(text);
    const empty = { properties: { config: null } } as unknown as ConfigSchema;
    expect(configSchemaOf(empty)).toBe(empty);
  });
});

describe("a switch without branches", () => {
  it("offers no branches", () => {
    expect(NO_BRANCHES).toEqual([]);
  });
});

describe("what a switch reveals", () => {
  it("is never the switch itself, even one the form does not list", () => {
    expect(
      revealedBy({
        dependencies: {
          t: {
            oneOf: [
              {
                properties: { t: { const: true }, x: { type: "string" } },
              },
            ],
          },
        },
      }),
    ).toEqual(new Map([["t", ["x"]]]));
  });

  it("is never a field the form already has", () => {
    expect(
      revealedBy({
        properties: { a: { type: "boolean" }, x: { type: "string" } },
        dependencies: {
          a: {
            oneOf: [
              {
                properties: {
                  a: { const: true },
                  x: { type: "string" },
                  y: { type: "string" },
                },
              },
            ],
          },
        },
      }),
    ).toEqual(new Map([["a", ["y"]]]));
  });
});

describe("fields that need no widget of their own", () => {
  it("get only their place in the order", () => {
    expect(
      uiSchemaFor(
        {
          properties: {
            site: { type: "string" },
            extra: { type: "object" },
            odd: {
              type: "string",
              properties: { a: { type: "string", format: "tunnel" } },
            },
            logins: {
              type: "array",
              items: {
                type: "object",
                properties: { user: { type: "string" } },
              },
            },
          },
        } as ConfigSchema,
        "me.yolab.io",
      ),
    ).toEqual({ "ui:order": ["site", "extra", "odd", "logins", "*"] });
  });
});

describe("an address revealed by a switch", () => {
  it("keeps the server's domain and is attached to the switch", () => {
    const ui = uiSchemaFor(
      {
        properties: { yolab_enabled: { type: "boolean" } },
        dependencies: {
          yolab_enabled: {
            oneOf: [
              {
                properties: {
                  yolab_enabled: { const: true },
                  subdomain: { type: "string", format: "tunnel" },
                },
              },
            ],
          },
        },
      },
      "me.yolab.io",
    );
    expect(ui.subdomain).toEqual({
      "ui:widget": "TunnelWidget",
      "ui:options": { domain: "me.yolab.io", attached: true },
    });
  });
});

describe("a field that asks to be generated", () => {
  it("is not generated unless it is a credential", () => {
    expect(
      generatedFields({
        properties: { token: { type: "string", generate: true } },
      }),
    ).toEqual([]);
  });
});

describe("prefilling the branch a switch selects", () => {
  it("skips a branch that does not name the switch", () => {
    expect(
      chosenBranchDefaults(
        {
          dependencies: {
            on: {
              oneOf: [
                { properties: { other: { default: 1 } } },
                {
                  properties: {
                    on: { const: true },
                    extra: { default: "e" },
                  },
                },
              ],
            },
          },
        },
        { on: true },
      ),
    ).toStrictEqual({ extra: "e" });
  });

  it("fills only defaults, never the switch or a credential", () => {
    expect(
      chosenBranchDefaults(
        {
          dependencies: {
            on: {
              oneOf: [
                {
                  properties: {
                    on: { default: true },
                    secret: { writeOnly: true, default: "s" },
                    plain: { type: "string" },
                    size: { default: "1Gi" },
                  },
                },
              ],
            },
          },
        },
        {},
      ),
    ).toStrictEqual({ size: "1Gi" });
  });
});
