import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoginPage } from "./LoginPage";
import { fakeServer, never, reply } from "@/test/server";

function type(password: string) {
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
}

describe("LoginPage sending", () => {
  it("starts without an error", () => {
    const { container } = render(<LoginPage onLogin={() => {}} />);
    expect(container.querySelector(".text-danger")).toBeNull();
  });

  it("signs in without leaving the page", () => {
    fakeServer({ "POST /api/login": never() });
    const { container } = render(<LoginPage onLogin={() => {}} />);
    type("hunter2");
    expect(fireEvent.submit(container.querySelector("form")!)).toBe(false);
  });

  it("waits on the button while signing in", () => {
    fakeServer({ "POST /api/login": never() });
    render(<LoginPage onLogin={() => {}} />);
    type("hunter2");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      screen.getByRole("button", { name: "Sign in" }).getAttribute("aria-busy"),
    ).toBe("true");
  });

  it("clears the old error when trying again", async () => {
    const server = fakeServer({ "POST /api/login": reply(401) });
    const { container } = render(<LoginPage onLogin={() => {}} />);
    type("bad");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByText("That password does not match.");
    server.routes["POST /api/login"] = never();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(container.querySelector(".text-danger")).toBeNull();
  });
});
