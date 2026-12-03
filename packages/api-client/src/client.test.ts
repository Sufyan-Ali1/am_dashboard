import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createApiClient, ApiError } from "./index";
import { businessConfigSchema } from "@retail/validation";
import { contrastRatio, cssTokens } from "@retail/theme";
import { assetUrl, formatMoney } from "@retail/utils";
const fixture = JSON.parse(
  readFileSync(
    new URL("../../../branding/am-bakers/config.json", import.meta.url),
    "utf8",
  ),
);
const config = businessConfigSchema.parse({ ...fixture, version: 1 });
describe("configuration contracts", () => {
  it("validates both independent business profiles", () => {
    for (const profile of ["am-bakers", "harbor-market"])
      expect(
        businessConfigSchema.safeParse({
          ...JSON.parse(
            readFileSync(
              new URL(
                `../../../branding/${profile}/config.json`,
                import.meta.url,
              ),
              "utf8",
            ),
          ),
          version: 1,
        }).success,
      ).toBe(true);
  });
  it("rejects unsupported production features", () => {
    expect(
      businessConfigSchema.safeParse({
        ...config,
        features: { ...config.features, pos_integration: true },
      }).success,
    ).toBe(false);
  });
  it("rejects executable asset URLs", () => {
    expect(
      businessConfigSchema.safeParse({
        ...config,
        identity: { ...config.identity, logo_url: "javascript:alert(1)" },
      }).success,
    ).toBe(false);
  });
  it("rejects CSS injection in theme colors", () => {
    expect(
      businessConfigSchema.safeParse({
        ...config,
        theme: { ...config.theme, primary: "red;display:none" },
      }).success,
    ).toBe(false);
  });
  it("meets text and button WCAG AA contrast", () => {
    expect(
      contrastRatio(fixture.theme.text_primary, fixture.theme.background),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(fixture.theme.text_secondary, fixture.theme.surface),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(fixture.theme.button_text, fixture.theme.primary),
    ).toBeGreaterThanOrEqual(4.5);
  });
  it("maps semantic theme values without business-specific colors", () => {
    expect(cssTokens(fixture.theme)["--primary"]).toBe(fixture.theme.primary);
    expect(cssTokens(fixture.theme)["--border-radius"]).toBe("12px");
  });
});
describe("typed API transport", () => {
  it("loads runtime configuration and uses ETag revalidation", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(config), { headers: { ETag: '"1"' } }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 304 }));
    const api = createApiClient({
      baseUrl: "http://localhost:8000/api/v1/",
      fetcher,
    });
    expect(await api.config()).toEqual(config);
    expect(await api.config()).toEqual(config);
    expect(fetcher.mock.calls[1]![1].headers.get("If-None-Match")).toBe('"1"');
  });
  it("invalidates its cached configuration version", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify(config), { headers: { ETag: '"1"' } }),
      );
    const api = createApiClient({
      baseUrl: "http://localhost:8000/api/v1",
      fetcher,
    });
    await api.config();
    api.invalidateConfig();
    fetcher.mockResolvedValueOnce(
      new Response(JSON.stringify({ ...config, version: 2 })),
    );
    expect((await api.config()).version).toBe(2);
    expect(fetcher.mock.calls[1]![1].headers.has("If-None-Match")).toBe(false);
    expect(fetcher.mock.calls[1]![1].cache).toBe("no-cache");
  });
  it("rejects malformed server configuration", async () => {
    const api = createApiClient({
      baseUrl: "http://test/api/v1",
      fetcher: vi.fn().mockResolvedValue(new Response("{}")),
    });
    await expect(api.config()).rejects.toThrow();
  });
  it("surfaces HTTP failures", async () => {
    const api = createApiClient({
      baseUrl: "http://test/api/v1",
      fetcher: vi.fn().mockResolvedValue(new Response("{}", { status: 403 })),
    });
    await expect(api.products()).rejects.toBeInstanceOf(ApiError);
  });
  it("sends cookie/CSRF or mobile bearer credentials without persistence", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("{}"));
    const api = createApiClient({
      baseUrl: "http://test/api/v1",
      fetcher,
      accessToken: () => "memory-only",
      csrfToken: () => "csrf",
    });
    await api.request("/orders", { method: "POST", body: "{}" });
    const init = fetcher.mock.calls[0]![1];
    expect(init.headers.get("Authorization")).toBe("Bearer memory-only");
    expect(init.headers.get("X-CSRF-Token")).toBe("csrf");
    expect(init.credentials).toBe("include");
  });
});
describe("display helpers", () => {
  it("formats integer money", () =>
    expect(formatMoney(12345, "PKR", "en-PK")).toContain("123.45"));
  it("refuses floating minor units", () =>
    expect(() => formatMoney(0.5, "PKR", "en-PK")).toThrow());
  it("resolves branding assets against backend origin", () =>
    expect(assetUrl("/branding/logo.jpg", "http://localhost:8000/api/v1")).toBe(
      "http://localhost:8000/branding/logo.jpg",
    ));
  it("rejects dangerous asset protocols", () =>
    expect(() =>
      assetUrl("javascript:alert(1)", "http://localhost:8000/api/v1"),
    ).toThrow());
});

describe("shared realtime event contract", () => {
  it("accepts backend event names and rejects unknown commands", async () => {
    const { eventSchema } = await import("@retail/validation");
    for (const type of [
      "order.created",
      "order.status_updated",
      "cake.updated",
      "product.updated",
      "business.configuration.changed",
    ])
      expect(
        eventSchema.safeParse({
          type,
          resource_id: "id",
          occurred_at: new Date().toISOString(),
        }).success,
      ).toBe(true);
    expect(eventSchema.safeParse({ type: "run-script" }).success).toBe(false);
  });
  it("uses a one-time ticket and delivers validated events", async () => {
    const { subscribeRealtime } = await import("./index");
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ ticket: "one-time-ticket" })),
      );
    const api = createApiClient({
      baseUrl: "https://example.test/api/v1",
      fetcher,
      csrfToken: () => "csrf",
    });
    const fake = {
      onopen: null,
      onclose: null,
      onerror: null,
      onmessage: null,
      close: vi.fn(),
    } as unknown as WebSocket;
    const socketFactory = vi.fn(() => fake);
    const onEvent = vi.fn();
    const stop = subscribeRealtime({
      client: api,
      baseUrl: "https://example.test/api/v1",
      socketFactory,
      onEvent,
      onFallback: vi.fn(),
      onReconnect: vi.fn(),
    });
    await vi.waitFor(() => expect(socketFactory).toHaveBeenCalledOnce());
    expect(socketFactory).toHaveBeenCalledWith(
      "wss://example.test/api/v1/realtime?ticket=one-time-ticket",
    );
    fake.onmessage?.call(fake, {
      data: JSON.stringify({
        type: "business.configuration.changed",
        resource_id: "business",
      }),
    } as MessageEvent);
    await vi.waitFor(() =>
      expect(onEvent).toHaveBeenCalledWith({
        type: "business.configuration.changed",
        resource_id: "business",
      }),
    );
    stop();
    expect(fake.close).toHaveBeenCalledOnce();
  });
});

describe("currency minor-unit rendering", () => {
  it("uses zero fractional digits for JPY", () => {
    expect(formatMoney(123, "JPY", "en-US", 0)).toBe("¥123");
  });
  it("uses three fractional digits for KWD", () => {
    expect(formatMoney(1234, "KWD", "en-US", 3)).toContain("1.234");
  });
});

describe("configuration contact validation parity", () => {
  it("rejects oversized contact emails before they can reach starter rendering", () => {
    const config = {
      ...JSON.parse(readFileSync("branding/am-bakers/config.json", "utf8")),
      version: 1,
    };
    config.identity.email = "a".repeat(243) + "@example.com";
    expect(businessConfigSchema.safeParse(config).success).toBe(false);
    config.identity.email = "a".repeat(242) + "@example.com";
    expect(businessConfigSchema.safeParse(config).success).toBe(true);
  });
});

describe("realtime lifecycle and session expiry", () => {
  it("reports live on open, reconnects and stops after an unauthorized ticket", async () => {
    const { subscribeRealtime } = await import("./index");
    const fake = {
      onopen: null,
      onclose: null,
      onerror: null,
      onmessage: null,
      close: vi.fn(),
    } as unknown as WebSocket;
    const status = vi.fn(),
      reconnect = vi.fn(),
      fallback = vi.fn();
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ticket: "ticket" })));
    const stop = subscribeRealtime({
      client: createApiClient({
        baseUrl: "https://example.test/api/v1",
        fetcher,
      }),
      baseUrl: "https://example.test/api/v1",
      socketFactory: () => fake,
      onStatus: status,
      onEvent: vi.fn(),
      onReconnect: reconnect,
      onFallback: fallback,
    });
    await vi.waitFor(() => expect(fake.onopen).toBeTruthy());
    fake.onopen?.call(fake, new Event("open"));
    expect(status).toHaveBeenLastCalledWith("live");
    fake.onclose?.call(fake, new Event("close") as CloseEvent);
    expect(fallback).toHaveBeenCalledOnce();
    expect(status).toHaveBeenLastCalledWith("reconnecting");
    stop();
    expect(status).toHaveBeenLastCalledWith("stopped");
    const unauthorized = vi.fn();
    const stopUnauthorized = subscribeRealtime({
      client: createApiClient({
        baseUrl: "https://example.test/api/v1",
        fetcher: async () => new Response("{}", { status: 401 }),
      }),
      baseUrl: "https://example.test/api/v1",
      socketFactory: () => fake,
      onStatus: status,
      onEvent: vi.fn(),
      onReconnect: vi.fn(),
      onFallback: vi.fn(),
      onUnauthorized: unauthorized,
    });
    await vi.waitFor(() => expect(unauthorized).toHaveBeenCalledOnce());
    expect(status).toHaveBeenLastCalledWith("stopped");
    stopUnauthorized();
  });
  it("retries authenticated HTTP only once after session refresh", async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "restored" })));
    const client = createApiClient({
      baseUrl: "https://example.test/api/v1",
      fetcher,
      refreshSession: refresh,
    });
    expect(await client.request("/me")).toEqual({ id: "restored" });
    expect(refresh).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe("customer storefront contracts", () => {
  it("normalizes legacy content and bounds animation composition", () => {
    const parsed = businessConfigSchema.parse({
      ...config,
      content: {
        banners: [{ title: "Legacy" }],
        sections: [{ title: "Story", body: "Text" }],
      },
    });
    expect(parsed.content.banners[0]).toMatchObject({
      visible: true,
      presentation: "static",
      animation_enabled: true,
      layers: [],
    });
    expect(parsed.content.sections[0]).toMatchObject({
      visible: true,
      kind: "text",
    });
    for (const layer of [
      { image_url: "/cake.webp", scale: 20 },
      { image_url: "javascript:alert(1)" },
      { image_url: "/cake.webp", delay_ms: 6000 },
    ]) {
      expect(
        businessConfigSchema.safeParse({
          ...config,
          content: {
            banners: [{ title: "Cake", layers: [layer] }],
            sections: [],
          },
        }).success,
      ).toBe(false);
    }
  });
  it("encodes resource identifiers and keeps private tracking uncached", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => new Response("{}"));
    const api = createApiClient({
      baseUrl: "https://api.example.test",
      fetcher,
    });
    await api.product("a/b");
    expect(fetcher.mock.calls[0]![0]).toBe(
      "https://api.example.test/products/a%2Fb",
    );
    await api.order("order-id");
    expect(fetcher.mock.calls[1]![1]?.cache).toBe("no-store");
    await api.booking("booking-id");
    expect(fetcher.mock.calls[2]![1]?.cache).toBe("no-store");
  });
  it("sends one caller-owned checkout idempotency key", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => new Response("{}"));
    const api = createApiClient({
      baseUrl: "https://api.example.test",
      fetcher,
    });
    await api.checkout(
      { fulfilment: "pickup", payment_method: "pay_at_pickup" },
      "attempt-key",
    );
    expect(
      new Headers(fetcher.mock.calls[0]![1]?.headers).get("Idempotency-Key"),
    ).toBe("attempt-key");
  });
});

it("preserves the website channel for guest checkout and never refreshes account auth for guest failures", async () => {
  const refreshSession = vi.fn();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "guest-order" }), { status: 201 }),
    )
    .mockResolvedValueOnce(new Response("{}", { status: 401 }));
  const client = createApiClient({
    baseUrl: "http://api.test",
    channel: "website",
    fetcher,
    refreshSession,
  });
  await client.request("/guest/checkout", {
    method: "POST",
    body: JSON.stringify({ source: "mobile", fulfilment: "pickup" }),
  });
  expect(JSON.parse(fetcher.mock.calls[0]![1].body).source).toBe("website");
  await expect(client.request("/guest/orders/receipt")).rejects.toBeInstanceOf(
    ApiError,
  );
  expect(refreshSession).not.toHaveBeenCalled();
});

it("accepts a configured 3D cake hero without changing static or layered banner support", () => {
  const hero = {
    title: "Cake",
    presentation: "3d-cake",
    animation_enabled: true,
  };
  expect(
    businessConfigSchema.parse({
      ...config,
      content: { ...config.content, banners: [hero] },
    }).content.banners[0]?.presentation,
  ).toBe("3d-cake");
});

describe("relative frontend asset paths", () => {
  it("keeps protected media on the frontend and public Cloudinary images absolute", () => {
    expect(assetUrl("/api/v1/media/example/private", "/api/v1")).toBe(
      "/api/v1/media/example/private",
    );
    expect(assetUrl("/branding/logo.png", "/api/v1")).toBe(
      "/branding/logo.png",
    );
    expect(
      assetUrl(
        "https://res.cloudinary.com/cloud/image/upload/product.png",
        "/api/v1",
      ),
    ).toBe("https://res.cloudinary.com/cloud/image/upload/product.png");
    expect(() => assetUrl("javascript:alert(1)", "/api/v1")).toThrow(
      "Unsafe asset URL",
    );
  });
});
