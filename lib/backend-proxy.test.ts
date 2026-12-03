import { afterEach, describe, expect, it, vi } from "vitest";
import { proxyBackend } from "./backend-proxy";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const origin = "https://store.vercel.app";
function request(path = "auth/login", init: RequestInit = {}) {
  return new Request(`${origin}/api/v1/${path}`, init);
}
describe("same-origin backend proxy", () => {
  it("preserves separate cookies, CSRF, idempotency and JSON without exposing backend headers", async () => {
    vi.stubEnv("BACKEND_API_URL", "https://backend.onrender.com/api/v1");
    const cookies = new Headers({
      "Content-Type": "application/json",
      "X-Internal-Secret": "hidden",
    });
    cookies.append(
      "Set-Cookie",
      "retail_access=abc; HttpOnly; Secure; SameSite=Strict; Path=/",
    );
    cookies.append(
      "Set-Cookie",
      "retail_csrf=token; Secure; SameSite=Strict; Path=/",
    );
    const upstream = vi
      .fn()
      .mockResolvedValue(new Response('{"ok":true}', { headers: cookies }));
    vi.stubGlobal("fetch", upstream);
    const response = await proxyBackend(
      request("auth/login?test=1", {
        method: "POST",
        headers: {
          Origin: origin,
          Cookie: "retail_csrf=token",
          "X-CSRF-Token": "token",
          "Idempotency-Key": "one",
          "Content-Type": "application/json",
        },
        body: '{"platform":"browser"}',
      }),
    );
    expect(response.status).toBe(200);
    const [url, options] = upstream.mock.calls[0]!;
    expect(url.toString()).toBe(
      "https://backend.onrender.com/api/v1/auth/login?test=1",
    );
    expect(options.headers.get("cookie")).toBe("retail_csrf=token");
    expect(options.headers.get("origin")).toBe(origin);
    expect(options.headers.get("x-csrf-token")).toBe("token");
    expect(options.headers.get("idempotency-key")).toBe("one");
    expect(new TextDecoder().decode(options.body)).toBe(
      '{"platform":"browser"}',
    );
    expect(response.headers.getSetCookie()).toHaveLength(2);
    expect(response.headers.getSetCookie()[0]).toContain("HttpOnly");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.has("x-internal-secret")).toBe(false);
  });
  it.each([undefined, "https://evil.invalid"])(
    "rejects mutation origins %s before forwarding",
    async (value) => {
      const upstream = vi.fn();
      vi.stubGlobal("fetch", upstream);
      expect(
        (
          await proxyBackend(
            request("auth/refresh", {
              method: "POST",
              headers: value ? { Origin: value } : {},
            }),
          )
        ).status,
      ).toBe(403);
      expect(upstream).not.toHaveBeenCalled();
    },
  );
  it("forwards multipart data and returns private image bytes without caching", async () => {
    vi.stubEnv("BACKEND_API_URL", "https://backend.onrender.com/api/v1");
    const upstream = vi
      .fn()
      .mockResolvedValue(
        new Response(new Uint8Array([1, 2]), {
          headers: { "Content-Type": "image/jpeg" },
        }),
      );
    vi.stubGlobal("fetch", upstream);
    const body = new FormData();
    body.set("file", new Blob(["png"]), "cake.png");
    const response = await proxyBackend(
      request("media?public=true", {
        method: "POST",
        headers: { Origin: origin },
        body,
      }),
    );
    const [, options] = upstream.mock.calls[0]!;
    expect(options.headers.get("content-type")).toContain(
      "multipart/form-data; boundary=",
    );
    expect(new TextDecoder().decode(options.body)).toContain(
      'filename="cake.png"',
    );
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2]);
  });
  it("does not follow upstream redirects or leak failures", async () => {
    vi.stubEnv("BACKEND_API_URL", "https://backend.onrender.com/api/v1");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(null, {
            status: 307,
            headers: { Location: "https://other.invalid" },
          }),
        ),
    );
    expect((await proxyBackend(request("profile"))).status).toBe(502);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("sensitive backend details")),
    );
    const response = await proxyBackend(request("profile"));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("sensitive");
  });
  it("rejects oversized uploads without forwarding", async () => {
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    const response = await proxyBackend(
      request("media", {
        method: "POST",
        headers: { Origin: origin },
        body: new Uint8Array(4_400_001),
      }),
    );
    expect(response.status).toBe(413);
    expect(upstream).not.toHaveBeenCalled();
  });
  it("rejects unsafe backend configuration and path injection", async () => {
    vi.stubEnv(
      "BACKEND_API_URL",
      "https://user:secret@backend.onrender.com/api/v1",
    );
    expect((await proxyBackend(request("profile"))).status).toBe(503);
    vi.stubEnv("BACKEND_API_URL", "https://backend.onrender.com/api/v1");
    expect((await proxyBackend(request("media/%2fsecret"))).status).toBe(400);
  });
});
