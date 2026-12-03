// Browser cookies stay on the frontend host; only this server talks to Render.
const LIMIT = 4_400_000;
const requestHeaders = [
  "accept",
  "content-type",
  "authorization",
  "cookie",
  "origin",
  "x-csrf-token",
  "idempotency-key",
  "if-match",
  "if-none-match",
];
const responseHeaders = [
  "content-type",
  "etag",
  "x-request-id",
  "content-disposition",
  "x-content-type-options",
];
function failure(status: number, message: string) {
  return Response.json(
    { error: { message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
export async function proxyBackend(request: Request): Promise<Response> {
  const incoming = new URL(request.url);
  const safe = ["GET", "HEAD", "OPTIONS"].includes(request.method);
  if (!safe && request.headers.get("origin") !== incoming.origin)
    return failure(403, "Request origin is not allowed");
  const path = incoming.pathname.slice("/api/v1/".length);
  if (
    !incoming.pathname.startsWith("/api/v1/") ||
    !path.split("/").every((p) => /^[a-zA-Z0-9_-]+$/.test(p))
  )
    return failure(400, "Invalid API path");
  let target: URL;
  try {
    target = new URL(
      process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1",
    );
    if (
      target.username ||
      target.password ||
      target.search ||
      target.hash ||
      target.pathname.replace(/\/$/, "") !== "/api/v1" ||
      !(
        target.protocol === "https:" ||
        (process.env.NODE_ENV !== "production" &&
          target.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(target.hostname))
      )
    )
      return failure(503, "Backend connection is not configured");
    target.pathname = `/api/v1/${path}`;
    target.search = incoming.search;
  } catch {
    return failure(503, "Backend connection is not configured");
  }
  const headers = new Headers();
  for (const name of requestHeaders) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  let body: Uint8Array<ArrayBuffer> | undefined;
  if (!safe && request.body) {
    if (Number(request.headers.get("content-length")) > LIMIT)
      return failure(413, "Upload exceeds the hosting limit");
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > LIMIT) {
        await reader.cancel();
        return failure(413, "Upload exceeds the hosting limit");
      }
      chunks.push(value);
    }
    body = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.length;
    }
  }
  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(55_000),
    });
    // Redirects must never move browser credentials to another origin.
    if (
      upstream.status >= 300 &&
      upstream.status < 400 &&
      upstream.status !== 304
    )
      return failure(502, "Unexpected backend redirect");
    const outgoing = new Headers({ "Cache-Control": "no-store" });
    for (const name of responseHeaders) {
      const value = upstream.headers.get(name);
      if (value !== null) outgoing.set(name, value);
    }
    for (const cookie of upstream.headers.getSetCookie())
      outgoing.append("set-cookie", cookie);
    return new Response(
      request.method === "HEAD" || [204, 304].includes(upstream.status)
        ? null
        : upstream.body,
      { status: upstream.status, headers: outgoing },
    );
  } catch {
    return failure(503, "The server is temporarily unavailable. Please retry.");
  }
}
