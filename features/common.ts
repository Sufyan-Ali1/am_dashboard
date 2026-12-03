import { ApiError, createApiClient } from "@retail/api-client";
import type { components } from "@retail/types";
export type Profile = components["ProfileResponse"];
export type Product = components["ProductResponse"];
export type Category = components["CategoryResponse"];
export type Order = components["AdminOrder"];
export type Booking = components["AdminBooking"];
export type Customer = components["AdminCustomerSummary"];
export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  page_size: number;
};
export const base = "/api/v1";
const raw = createApiClient({
  baseUrl: base,
  fetcher: (...args) => fetch(...args),
});
let refreshing: Promise<unknown> | undefined;
export const api = createApiClient({
  baseUrl: base,
  fetcher: (...args) => fetch(...args),
  refreshSession: async () => {
    refreshing ??= raw
      .request("/auth/refresh", {
        method: "POST",
        body: JSON.stringify({ platform: "browser" }),
      })
      .finally(() => {
        refreshing = undefined;
      });
    try {
      await refreshing;
    } catch (error) {
      if (typeof window !== "undefined")
        window.dispatchEvent(new Event("retail-session-expired"));
      throw error;
    }
  },
});
export const title = (v: string) =>
  v === "simulated_advance"
    ? "Advance payment"
    : v.replaceAll("_", " ").replace(/^./, (x) => x.toUpperCase());
export function message(e: unknown) {
  if (e instanceof ApiError) {
    const d = e.detail as { error?: { message?: string } };
    return d?.error?.message ?? e.message;
  }
  return e instanceof Error ? e.message : "Operation failed";
}
export function minor(value: string, exponent: number) {
  if (
    !new RegExp(`^\\d+(?:\\.\\d{1,${exponent || 1}})?$`).test(value) ||
    (!exponent && value.includes("."))
  )
    throw new Error(
      "Enter a valid price with the configured currency precision",
    );
  const [a, b = ""] = value.split(".");
  const result =
    BigInt(a!) * 10n ** BigInt(exponent) +
    BigInt(b.padEnd(exponent, "0") || "0");
  if (result > 100000000n) throw new Error("Price exceeds the supported limit");
  return Number(result);
}

export type Mutate = (
  path: string,
  method: string,
  body?: unknown,
) => Promise<unknown>;

export function exactMoney(minor: string, currency: string, exponent: number) {
  const n = BigInt(minor);
  const base = 10n ** BigInt(exponent);
  return `${currency} ${(n / base).toLocaleString()}${exponent ? "." + (n % base).toString().padStart(exponent, "0") : ""}`;
}
