// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import Dashboard from "./page";
import { focusManager } from "@tanstack/react-query";
import configuration from "../branding/am-bakers/config.json";

afterEach(() => {
  cleanup();
  focusManager.setFocused(undefined);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("renders branded login after an expired browser session", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      if (String(input).endsWith("/config"))
        return new Response(JSON.stringify({ ...configuration, version: 1 }), {
          status: 200,
        });
      return new Response(
        JSON.stringify({ error: { message: "Session expired" } }),
        { status: 401 },
      );
    }),
  );
  render(<Dashboard />);
  expect(
    await screen.findByRole("heading", {
      name: `Sign in to ${configuration.identity.display_name}`,
    }),
  ).toBeTruthy();
  expect(screen.queryByText("Review online orders")).toBeNull();
  expect(screen.getByLabelText("Password").getAttribute("type")).toBe(
    "password",
  );
});
it("does not expose management navigation to customer accounts", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async (input: string) =>
        new Response(
          JSON.stringify(
            String(input).endsWith("/config")
              ? { ...configuration, version: 1 }
              : {
                  id: "customer",
                  name: "Demo",
                  email: "fictional@example.invalid",
                  role: "customer",
                  permissions: ["account.manage"],
                },
          ),
          { status: 200 },
        ),
    ),
  );
  render(<Dashboard />);
  expect(
    await screen.findByRole("heading", {
      name: "Administrative access required",
    }),
  ).toBeTruthy();
  expect(screen.queryByRole("navigation", { name: "Catalogue" })).toBeNull();
});

it("keeps login inputs through tab, window focus and reconnect without persisting credentials", async () => {
  const store = vi.spyOn(Storage.prototype, "setItem");
  const fetcher = vi.fn(async (input: string) => {
    if (String(input).endsWith("/config"))
      return new Response(JSON.stringify({ ...configuration, version: 1 }), {
        status: 200,
      });
    await new Promise((resolve) => setTimeout(resolve, 20));
    return new Response(
      JSON.stringify({ error: { message: "Session expired" } }),
      { status: 401 },
    );
  });
  vi.stubGlobal("fetch", fetcher);
  render(<Dashboard />);
  await screen.findByRole("heading", {
    name: `Sign in to ${configuration.identity.display_name}`,
  });
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "fictional@example.invalid" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "Temporary-test-input" },
  });
  await act(async () => {
    window.dispatchEvent(new Event("blur"));
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("offline"));
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("online"));
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
  expect(
    fetcher.mock.calls.filter(([url]) => String(url).endsWith("/me")),
  ).toHaveLength(1);
  expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe(
    "fictional@example.invalid",
  );
  expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe(
    "Temporary-test-input",
  );
  expect(store).not.toHaveBeenCalled();
  cleanup();
  render(<Dashboard />);
  await screen.findByLabelText("Password");
  expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe(
    "",
  );
  expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("");
});
