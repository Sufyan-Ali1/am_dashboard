import { businessConfigSchema } from "@retail/validation";
import type { components, BusinessConfig, ProductPage } from "@retail/types";
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: unknown,
  ) {
    super(`API request failed (${status})`);
  }
}
export interface ClientOptions {
  baseUrl: string;
  channel?: "website" | "mobile";
  fetcher?: typeof fetch;
  accessToken?: () => string | undefined;
  csrfToken?: () => string | undefined;
  credentials?: RequestCredentials;
  refreshSession?: () => Promise<void>;
}
/** Read only the non-secret CSRF cookie; auth credentials remain HttpOnly. */
export function browserCsrfToken(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const cookie = document.cookie
    .split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith("csrf_token="));
  if (!cookie) return undefined;
  try {
    return decodeURIComponent(cookie.slice("csrf_token=".length));
  } catch {
    return undefined;
  }
}
export function createApiClient(options: ClientOptions) {
  const base = options.baseUrl.replace(/\/$/, "");
  const fetcher = options.fetcher ?? fetch;
  let cached: BusinessConfig | undefined;
  let etag: string | undefined;
  async function request<T>(
    path: string,
    init: RequestInit = {},
    retried = false,
    binary = false,
  ): Promise<T> {
    if (
      options.channel &&
      init.method === "POST" &&
      ["/checkout", "/guest/checkout", "/cake-bookings"].includes(path) &&
      typeof init.body === "string"
    ) {
      init = {
        ...init,
        body: JSON.stringify({
          ...JSON.parse(init.body),
          source: options.channel,
        }),
      };
    }
    const headers = new Headers(init.headers);
    if (
      init.body &&
      !(init.body instanceof FormData) &&
      !headers.has("Content-Type")
    )
      headers.set("Content-Type", "application/json");
    const token = options.accessToken?.();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (!["GET", "HEAD"].includes(init.method ?? "GET")) {
      const csrf =
        options.csrfToken?.() ??
        (options.credentials === "omit" ? undefined : browserCsrfToken());
      if (csrf) headers.set("X-CSRF-Token", csrf);
    }
    const response = await fetcher(`${base}${path}`, {
      cache: "no-store",
      ...init,
      credentials: options.credentials ?? "include",
      headers,
    });
    if (
      response.status === 401 &&
      !retried &&
      options.refreshSession &&
      !path.startsWith("/auth/") &&
      !path.startsWith("/guest/")
    ) {
      await options.refreshSession();
      return request<T>(path, init, true, binary);
    }
    if (!response.ok) {
      let detail: unknown;
      try {
        detail = await response.json();
      } catch {
        detail = null;
      }
      throw new ApiError(response.status, detail);
    }
    if (binary) return (await response.blob()) as T;
    return response.status === 204
      ? (undefined as T)
      : ((await response.json()) as T);
  }
  async function config(): Promise<BusinessConfig> {
    const headers = new Headers();
    if (etag) headers.set("If-None-Match", etag);
    const response = await fetcher(`${base}/config`, {
      credentials: options.credentials ?? "include",
      // Always revalidate HTTP cache so an invalidation observes committed updates.
      cache: "no-cache",
      headers,
    });
    if (response.status === 304 && cached) return cached;
    if (!response.ok) throw new ApiError(response.status, null);
    const value = businessConfigSchema.parse(await response.json());
    etag = response.headers.get("ETag") ?? undefined;
    cached = value;
    return value;
  }
  return {
    request,
    config,
    adminOrders: (params = "") =>
      request<components["AdminOrderPage"]>("/admin/orders?" + params),
    adminOrder: (id: string) =>
      request<components["AdminOrderDetailResponse"]>(
        `/admin/orders/${encodeURIComponent(id)}`,
        { cache: "no-store" },
      ),
    adminProducts: (params = "") =>
      request<components["AdminProductPage"]>("/admin/catalogue?" + params),
    adminBookings: (params = "") =>
      request<components["AdminBookingPage"]>("/admin/bookings?" + params),
    adminCustomers: (params = "") =>
      request<components["AdminCustomerPage"]>("/admin/customers?" + params),
    adminCustomer: (id: string) =>
      request<components["AdminCustomerDetail"]>(
        `/admin/customers/${encodeURIComponent(id)}`,
      ),
    adminVariants: (id: string) =>
      request<components["AdminVariant"][]>(
        `/admin/products/${encodeURIComponent(id)}/variants`,
      ),
    adminCategories: () =>
      request<components["CategoryResponse"][]>("/admin/categories"),
    adminSubcategories: () =>
      request<components["SubcategoryResponse"][]>("/admin/subcategories"),
    subcategories: (categoryId?: string) =>
      request<components["SubcategoryResponse"][]>(
        `/subcategories${categoryId ? `?category_id=${encodeURIComponent(categoryId)}` : ""}`,
      ),
    cakePricing: (admin = false) =>
      request<components["CakePricingResponse"]>(
        admin ? "/admin/cake-pricing" : "/cake-pricing",
      ),
    cakeEstimate: (data: components["CakeEstimateRequest"]) =>
      request<components["CakeEstimate"]>("/cake-estimate", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    analyticsReport: (name: string, params = "") =>
      request<components["ReportPage"]>(
        `/admin/analytics/${encodeURIComponent(name)}${params}`,
      ),
    exportReport: (name: string, format: "csv" | "xlsx" | "pdf", params = "") =>
      request<Blob>(
        `/admin/analytics/${encodeURIComponent(name)}/export/${format}${params}`,
        {},
        false,
        true,
      ),
    overview: () => request<components["OverviewResponse"]>("/admin/overview"),
    reports: (params = "") =>
      request<components["SalesReport"]>("/admin/reports?" + params),
    products: () => request<ProductPage>("/products?page=1&page_size=4"),
    catalogue: (params: URLSearchParams | string = "") =>
      request<ProductPage>(`/products?${params}`),
    product: (id: string) =>
      request<components["ProductResponse"]>(
        `/products/${encodeURIComponent(id)}`,
      ),
    categories: () => request<components["CategoryResponse"][]>("/categories"),
    variants: (id: string) =>
      request<components["VariantResponse"][]>(
        `/products/${encodeURIComponent(id)}/variants`,
      ),
    profile: () => request<components["ProfileResponse"]>("/me"),
    updateProfile: (data: components["ProfileInput"]) =>
      request<{ id: string; name: string; email: string }>("/me", {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    addresses: () => request<components["AddressResponse"][]>("/me/addresses"),
    saveAddress: (data: components["AddressInput"], id?: string) =>
      request<components["AddressResponse"]>(
        `/me/addresses${id ? "/" + encodeURIComponent(id) : ""}`,
        { method: id ? "PUT" : "POST", body: JSON.stringify(data) },
      ),
    deleteAddress: (id: string) =>
      request<{ ok: boolean }>(`/me/addresses/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
    cart: () =>
      request<components["CartItemResponse"][]>("/cart", { cache: "no-store" }),
    putCart: (data: components["CartInput"]) =>
      request<components["CartItemResponse"]>("/cart", {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    removeCart: (id: string) =>
      request<{ ok: boolean }>(`/cart/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
    deliveryAreas: () =>
      request<components["DeliveryAreaResponse"][]>("/delivery-areas"),
    checkout: (data: components["Checkout"], key: string) =>
      request<components["OrderResponse"]>("/checkout", {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: JSON.stringify(data),
      }),
    orders: () =>
      request<components["OrderResponse"][]>("/orders", { cache: "no-store" }),
    order: (id: string) =>
      request<components["OrderDetailResponse"]>(
        `/orders/${encodeURIComponent(id)}`,
        { cache: "no-store" },
      ),
    bookings: () =>
      request<components["BookingResponse"][]>("/cake-bookings", {
        cache: "no-store",
      }),
    booking: (id: string) =>
      request<components["BookingResponse"]>(
        `/cake-bookings/${encodeURIComponent(id)}`,
        { cache: "no-store" },
      ),
    createBooking: (data: components["CakeInput"]) =>
      request<components["BookingResponse"]>("/cake-bookings", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    acceptBooking: (id: string, amount_minor: number) =>
      request<components["OrderResponse"]>(
        `/cake-bookings/${encodeURIComponent(id)}/accept`,
        { method: "POST", body: JSON.stringify({ amount_minor }) },
      ),
    uploadReference: (file: File) => {
      const body = new FormData();
      body.set("file", file);
      return request<components["UploadResponse"]>("/media", {
        method: "POST",
        body,
      });
    },
    invalidateConfig: () => {
      etag = undefined;
      cached = undefined;
    },
  };
}

export { eventSchema } from "@retail/validation";
export interface RealtimeOptions {
  realtimeBaseUrl?: string;
  client: ReturnType<typeof createApiClient>;
  baseUrl: string;
  onEvent: (event: import("@retail/types").RetailEvent) => void;
  onReconnect: () => void;
  onFallback: () => void;
  onStatus?: (
    status: "connecting" | "live" | "reconnecting" | "stopped",
  ) => void;
  onUnauthorized?: () => void;
  socketFactory?: (url: string) => WebSocket;
}
/** Authenticated best-effort events. Keep HTTP polling active to recover missed updates. */
export function subscribeRealtime(options: RealtimeOptions): () => void {
  let stopped = false;
  let socket: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let connected = false;
  const connect = async () => {
    if (stopped) return;
    options.onStatus?.(connected ? "reconnecting" : "connecting");
    try {
      const { ticket } = await options.client.request<{ ticket: string }>(
        "/realtime/ticket",
        { method: "POST", body: "{}" },
      );
      if (stopped) return;
      const url = new URL(
        (options.realtimeBaseUrl ?? options.baseUrl).replace(/\/$/, "") +
          "/realtime",
      );
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      url.searchParams.set("ticket", ticket);
      socket = (options.socketFactory ?? ((value) => new WebSocket(value)))(
        url.toString(),
      );
      socket.onopen = () => {
        if (stopped) return;
        options.onStatus?.("live");
        if (connected) options.onReconnect();
        connected = true;
      };
      socket.onmessage = async (message) => {
        try {
          const parsed = (
            await import("@retail/validation")
          ).eventSchema.safeParse(JSON.parse(String(message.data)));
          if (parsed.success) options.onEvent(parsed.data);
        } catch {
          /* A malformed message cannot change authoritative HTTP state. */
        }
      };
      socket.onclose = () => {
        if (!stopped) {
          options.onStatus?.("reconnecting");
          options.onFallback();
          retry = setTimeout(() => {
            void connect();
          }, 5000);
        }
      };
      socket.onerror = () => socket?.close();
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        stopped = true;
        options.onStatus?.("stopped");
        options.onUnauthorized?.();
        return;
      }
      if (!stopped) {
        options.onStatus?.("reconnecting");
        options.onFallback();
        retry = setTimeout(() => {
          void connect();
        }, 5000);
      }
    }
  };
  void connect();
  return () => {
    stopped = true;
    options.onStatus?.("stopped");
    if (retry) clearTimeout(retry);
    socket?.close();
  };
}
