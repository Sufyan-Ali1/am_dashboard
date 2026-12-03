// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Starter } from "./web";
import { createApiClient } from "@retail/api-client";
const profile = (name: string) => ({
  ...JSON.parse(
    readFileSync(
      resolve(process.cwd(), "branding", name, "config.json"),
      "utf8",
    ),
  ),
  version: 1,
});
const product = {
  id: "sample",
  created_at: "2026-01-01T00:00:00Z",
  name: "Fictional connectivity product",
  description: "Demo",
  price_minor: 12345,
  category_id: "sample-category",
  active: true,
  available: true,
  featured: false,
  images: [],
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.cookie = "csrf_token=;Max-Age=0;Path=/";
});
function mountFetch(initial: ReturnType<typeof profile>) {
  let current = initial;
  const fetcher = vi.fn(
    async (url: string) =>
      new Response(
        JSON.stringify(
          url.includes("/products")
            ? { items: [product], total: 1, page: 1, page_size: 4 }
            : current,
        ),
        { headers: { ETag: `"${current.version}"` } },
      ),
  );
  vi.stubGlobal("fetch", fetcher);
  return {
    fetcher,
    change: (next: ReturnType<typeof profile>) => {
      current = next;
    },
  };
}
describe("frontend starter integration", () => {
  it.each(["Customer website", "Management dashboard"])(
    "loads backend-shaped config and catalogue for %s",
    async (audience) => {
      const config = profile("am-bakers");
      config.identity.favicon_url = "/branding/demo.ico";
      const transport = mountFetch(config);
      render(
        <Starter apiBase="http://localhost:8000/api/v1" audience={audience} />,
      );
      expect(
        await screen.findByRole("heading", {
          name: config.identity.display_name,
        }),
      ).toBeTruthy();
      expect(
        await screen.findByRole("heading", { name: product.name }),
      ).toBeTruthy();
      expect(screen.getByText(/123.45/)).toBeTruthy();
      expect(document.documentElement.lang).toBe(config.identity.locale);
      expect(
        document
          .querySelector('meta[name="description"]')
          ?.getAttribute("content"),
      ).toBe(config.identity.seo.description);
      expect(
        document
          .querySelector('link[data-retail-branding="favicon"]')
          ?.getAttribute("href"),
      ).toBe("http://localhost:8000/branding/demo.ico");
      expect(screen.getByRole("main").style.getPropertyValue("--primary")).toBe(
        config.theme.primary,
      );
      expect(transport.fetcher).toHaveBeenCalledWith(
        "http://localhost:8000/api/v1/config",
        expect.any(Object),
      );
      expect(
        screen
          .getByAltText(`${config.identity.display_name} logo`)
          .getAttribute("src"),
      ).toBe("http://localhost:8000" + config.identity.logo_url);
    },
  );
  it("applies a second business and changed flags through runtime refetch", async () => {
    const transport = mountFetch(profile("am-bakers"));
    render(
      <Starter
        apiBase="http://localhost:8000/api/v1"
        audience="Customer website"
      />,
    );
    await screen.findByRole("heading", { name: "AM Bakers" });
    const changed = { ...profile("harbor-market"), version: 2 };
    transport.change(changed);
    fireEvent.click(screen.getByRole("button", { name: "Refresh connection" }));
    expect(
      await screen.findByRole("heading", {
        name: changed.identity.display_name,
      }),
    ).toBeTruthy();
    expect(screen.getByRole("main").style.getPropertyValue("--primary")).toBe(
      changed.theme.primary,
    );
    expect(
      screen.getByRole("heading", { name: "Custom cake booking" }).parentElement
        ?.textContent,
    ).toContain("Disabled for this business");
    await waitFor(() =>
      expect(document.title).toContain(changed.identity.display_name),
    );
  });
  it("shows an error and recovers after the backend becomes available", async () => {
    const offlineFetch = vi.fn().mockRejectedValue(new Error("Offline"));
    vi.stubGlobal("fetch", offlineFetch);
    render(
      <Starter
        apiBase="http://localhost:8000/api/v1"
        audience="Customer website"
      />,
    );
    expect(
      await screen.findByRole("alert", {}, { timeout: 3500 }),
    ).toBeTruthy();
    const config = profile("am-bakers");
    offlineFetch.mockImplementation(
      async (url: string) =>
        new Response(
          JSON.stringify(
            url.includes("/products")
              ? { items: [product], total: 1, page: 1, page_size: 4 }
              : config,
          ),
        ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh connection" }));
    expect(
      await screen.findByRole("heading", { name: "AM Bakers" }),
    ).toBeTruthy();
  });
  it("reads only CSRF cookie for browser mutation credentials", async () => {
    document.cookie = "csrf_token=double-submit;Path=/";
    const fetcher = vi.fn().mockResolvedValue(new Response("{}"));
    const api = createApiClient({
      baseUrl: "https://api.example.test/api/v1",
      fetcher,
    });
    await api.request("/auth/logout", { method: "POST", body: "{}" });
    const init = fetcher.mock.calls[0]![1];
    expect(init.headers.get("X-CSRF-Token")).toBe("double-submit");
    expect(init.headers.has("Authorization")).toBe(false);
  });
});

// H-01: use the canonical wire shape produced by backend SEO normalization.
describe("audit configuration branding regression", () => {
  it.each(["Customer website", "Management dashboard"])(
    "renders canonical optional SEO in %s",
    async (audience) => {
      const config = profile("am-bakers");
      config.identity.seo = { title: "", description: "" };
      config.identity.email = "o'hara+orders@example.test";
      mountFetch(config);
      render(
        <Starter apiBase="http://localhost:8000/api/v1" audience={audience} />,
      );
      expect(
        await screen.findByRole("heading", {
          name: config.identity.display_name,
        }),
      ).toBeTruthy();
      expect(
        await screen.findByRole("heading", { name: product.name }),
      ).toBeTruthy();
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );
  it("consumes the same normalized config through the mobile client and native theme path", async () => {
    const { nativeTokens } = await import("@retail/theme");
    const config = profile("harbor-market");
    config.identity.seo = { title: "", description: "" };
    config.identity.email = null;
    const { fetcher } = mountFetch(config);
    const mobile = createApiClient({
      baseUrl: "http://localhost:8000/api/v1",
      fetcher: (input) =>
        fetcher(input instanceof Request ? input.url : String(input)),
      credentials: "omit",
    });
    const data = await mobile.config();
    expect(data.identity.display_name).toBe(config.identity.display_name);
    expect(data.features.custom_cake_booking).toBe(false);
    expect(nativeTokens(data.theme).colors.primary).toBe(config.theme.primary);
    expect(data.identity.seo).toEqual({ title: "", description: "" });
  });
});
