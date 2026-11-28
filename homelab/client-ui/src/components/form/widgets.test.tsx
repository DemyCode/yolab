import { act, fireEvent, render, screen } from "@testing-library/react";
import type { WidgetProps } from "@rjsf/utils";
import { describe, expect, it, vi } from "vitest";
import {
  PasswordWidget,
  TextareaWidget,
  TreeFolderWidget,
  TunnelWidget,
  YolabTokenWidget,
} from "./widgets";
import { fakeServer, reply, settle } from "@/test/server";

function props(over: Partial<WidgetProps> = {}): WidgetProps {
  return {
    id: "f",
    name: "f",
    value: undefined,
    onChange: vi.fn(),
    onBlur: vi.fn(),
    onFocus: vi.fn(),
    disabled: false,
    readonly: false,
    autofocus: false,
    options: {},
    schema: {},
    label: "",
    placeholder: "",
    ...over,
  } as unknown as WidgetProps;
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}

const listing = (folders: string[]) => ({
  path: "",
  folders,
  truncated: false,
});
const q = (path: string) =>
  `GET /api/tree/folders?path=${encodeURIComponent(path)}`;

const box = () => screen.getByRole("textbox") as HTMLInputElement;
const selected = () =>
  screen
    .getAllByRole("option")
    .filter((o) => o.getAttribute("aria-selected") === "true")
    .map((o) => o.textContent);
const trail = () =>
  [...screen.getByRole("navigation").querySelectorAll("button")].map(
    (b) => b.textContent,
  );

describe("TunnelWidget", () => {
  it("can be typed in when unlocked, and keeps the dashes inside the address", () => {
    const onChange = vi.fn();
    render(<TunnelWidget {...props({ value: "", onChange })} />);
    expect(box().disabled).toBe(false);
    fireEvent.change(box(), { target: { value: "my-files" } });
    expect(onChange).toHaveBeenCalledWith("my-files");
  });
});

describe("YolabTokenWidget", () => {
  it("lets its own token be typed only while it is neither disabled nor read-only", () => {
    const { container, rerender } = render(
      <YolabTokenWidget {...props({ value: "tok" })} />,
    );
    const input = () => container.querySelector("input")!;
    expect(input().disabled).toBe(false);
    rerender(<YolabTokenWidget {...props({ value: "tok", disabled: true })} />);
    expect(input().disabled).toBe(true);
    rerender(<YolabTokenWidget {...props({ value: "tok", readonly: true })} />);
    expect(input().disabled).toBe(true);
  });
});

describe("PasswordWidget", () => {
  it("shows the password it holds, and nothing for a value that is not text", () => {
    const { container, rerender } = render(
      <PasswordWidget {...props({ value: "pw", options: undefined })} />,
    );
    const input = () => container.querySelector("input")!;
    expect(input().value).toBe("pw");
    expect(
      screen.queryByRole("button", { name: "Generate a new one" }),
    ).toBeNull();
    rerender(<PasswordWidget {...props({ value: 1 })} />);
    expect(input().value).toBe("");
  });

  it("is a text box while shown", () => {
    const { container } = render(
      <PasswordWidget {...props({ value: "pw" })} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(container.querySelector("input")!.getAttribute("type")).toBe("text");
  });

  it("can be typed in only while it is neither disabled nor read-only", () => {
    const { container, rerender } = render(
      <PasswordWidget {...props({ value: "pw" })} />,
    );
    const input = () => container.querySelector("input")!;
    expect(input().disabled).toBe(false);
    rerender(<PasswordWidget {...props({ value: "pw", disabled: true })} />);
    expect(input().disabled).toBe(true);
    rerender(<PasswordWidget {...props({ value: "pw", readonly: true })} />);
    expect(input().disabled).toBe(true);
  });
});

describe("TextareaWidget", () => {
  it("can be typed in when unlocked, in a monospaced box", () => {
    render(<TextareaWidget {...props({ value: "a", placeholder: "p" })} />);
    const t = screen.getByPlaceholderText("p") as HTMLTextAreaElement;
    expect(t.disabled).toBe(false);
    expect(t.className).toContain("font-mono");
    expect(t.className).toContain("focus:outline-none");
  });
});

describe("TreeFolderWidget, from the keyboard", () => {
  it("moves, enters and goes up only over folders that are listed", async () => {
    const top = deferred<unknown>();
    fakeServer({
      [q("")]: () => top.promise,
      [q("b")]: listing(["x", "y"]),
    });
    render(<TreeFolderWidget {...props({ value: "" })} />);
    expect(screen.getByText("Looking…")).toBeTruthy();
    expect(screen.getByPlaceholderText("Filter the folders in /")).toBe(box());
    expect(box().getAttribute("spellcheck")).toBe("false");
    expect(fireEvent.keyDown(box(), { key: "ArrowDown" })).toBe(true);
    expect(fireEvent.keyDown(box(), { key: "ArrowUp" })).toBe(true);
    expect(fireEvent.keyDown(box(), { key: "Enter" })).toBe(false);
    expect(trail()).toEqual(["/"]);
    await act(async () => top.resolve(listing(["a", "b", "c"])));
    expect(await screen.findByRole("listbox")).toBeTruthy();
    expect(selected()).toEqual(["a"]);

    expect(fireEvent.keyDown(box(), { key: "ArrowDown" })).toBe(false);
    expect(selected()).toEqual(["b"]);
    const options = screen.getAllByRole("option");
    expect(options[1].className).toContain("bg-surface-2");
    expect(options[0].className).not.toContain("bg-surface-2");
    expect(options[0].className).toContain("cursor-pointer");
    expect(fireEvent.keyDown(box(), { key: "ArrowUp" })).toBe(false);
    expect(selected()).toEqual(["a"]);

    fireEvent.keyDown(box(), { key: "ArrowDown" });
    expect(fireEvent.keyDown(box(), { key: "Backspace" })).toBe(true);
    expect(selected()).toEqual(["b"]);

    fireEvent.change(box(), { target: { value: "a" } });
    expect(selected()).toEqual(["a"]);
    fireEvent.change(box(), { target: { value: "" } });

    fireEvent.keyDown(box(), { key: "ArrowDown" });
    expect(fireEvent.keyDown(box(), { key: "Enter" })).toBe(false);
    expect(
      await screen.findByRole("listbox", { name: "Folders in /b" }),
    ).toBeTruthy();
    expect(selected()).toEqual(["x"]);
    expect(trail()).toEqual(["/", "b"]);
    const [up, here] = screen
      .getByRole("navigation")
      .querySelectorAll("button");
    expect(up.className).toContain("px-1.5");
    expect(up.className).toContain("text-fg-muted");
    expect(up.className).not.toContain("font-medium");
    expect(here.className).toContain("font-medium");
    expect(here.className).not.toContain("text-fg-muted");

    expect(fireEvent.keyDown(box(), { key: "Backspace" })).toBe(false);
    expect(
      await screen.findByRole("listbox", { name: "Folders in /" }),
    ).toBeTruthy();
  });

  it("keeps the click on a folder from moving the focus", async () => {
    fakeServer({ [q("")]: listing(["a"]), [q("a")]: listing([]) });
    render(<TreeFolderWidget {...props({ value: "" })} />);
    const option = await screen.findByRole("option", { name: "a" });
    expect(fireEvent.mouseDown(option)).toBe(false);
  });
});

describe("TreeFolderWidget, its Use button", () => {
  it("stands out until the folder it shows is the one in use", async () => {
    fakeServer({ [q("")]: listing([]) });
    const { rerender } = render(<TreeFolderWidget {...props({ value: "" })} />);
    const use = await screen.findByRole("button", { name: "Use /" });
    expect(use.className).toContain("bg-primary");
    rerender(<TreeFolderWidget {...props({ value: "/" })} />);
    const using = screen.getByRole("button", { name: "Using /" });
    expect(using.className).toContain("border-border-strong");
    expect(using.className).not.toContain("bg-primary");
  });
});

describe("TreeFolderWidget, when the tree cannot be read", () => {
  it("offers no folders to enter and says nothing about hidden ones", async () => {
    fakeServer({ [q("")]: reply(404, '{"error":"no such folder"}') });
    render(<TreeFolderWidget {...props({ value: "" })} />);
    expect(
      await screen.findByText("There is no folder / in your file tree."),
    ).toBeTruthy();
    expect(screen.queryByText(/Only some folders are shown/)).toBeNull();
    fireEvent.keyDown(box(), { key: "Enter" });
    await settle();
    expect(trail()).toEqual(["/"]);
    expect(
      screen.getByText("There is no folder / in your file tree."),
    ).toBeTruthy();
  });
});

describe("TreeFolderWidget, while a folder is read", () => {
  it("shows that it is looking, not the folder it came from", async () => {
    fakeServer({
      [q("")]: listing(["media"]),
      [q("media")]: () => new Promise(() => {}),
    });
    render(<TreeFolderWidget {...props({ value: "" })} />);
    fireEvent.mouseDown(await screen.findByRole("option", { name: "media" }));
    expect(screen.getByText("Looking…")).toBeTruthy();
    expect(screen.queryByRole("option")).toBeNull();
  });

  it("ignores the listing of a folder it already left", async () => {
    const media = deferred<unknown>();
    fakeServer({
      [q("")]: listing(["media"]),
      [q("media")]: () => media.promise,
    });
    render(<TreeFolderWidget {...props({ value: "" })} />);
    fireEvent.mouseDown(await screen.findByRole("option", { name: "media" }));
    fireEvent.click(screen.getByRole("button", { name: "/" }));
    expect(
      await screen.findByRole("listbox", { name: "Folders in /" }),
    ).toBeTruthy();
    await act(async () => media.resolve(listing(["films"])));
    await settle();
    expect(screen.getByRole("listbox", { name: "Folders in /" })).toBeTruthy();
    expect(screen.queryByText("Looking…")).toBeNull();
  });

  it("ignores the failure of a folder it already left", async () => {
    const media = deferred<unknown>();
    fakeServer({
      [q("")]: listing(["media"]),
      [q("media")]: () => media.promise,
    });
    render(<TreeFolderWidget {...props({ value: "" })} />);
    fireEvent.mouseDown(await screen.findByRole("option", { name: "media" }));
    fireEvent.click(screen.getByRole("button", { name: "/" }));
    expect(
      await screen.findByRole("listbox", { name: "Folders in /" }),
    ).toBeTruthy();
    await act(async () => media.reject(new Error("late")));
    await settle();
    expect(screen.getByRole("listbox", { name: "Folders in /" })).toBeTruthy();
    expect(screen.queryByText("Looking…")).toBeNull();
  });
});
