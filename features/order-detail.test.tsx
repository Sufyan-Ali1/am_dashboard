// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  act,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { components } from "@retail/types";
import { OrderDetails } from "./order-detail";
import { api } from "./common";
import { resolveRoute, orderPath } from "./routes";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const detail: components["AdminOrderDetailResponse"] = {
  order: {
    id: "order-1",
    created_at: "2026-02-01T20:00:00Z",
    reference: "REFERENCE-ORDER-1",
    status: "preparing",
    fulfilment: "pickup",
    currency: "KWD",
    currency_minor_unit_exponent: 3,
    subtotal_minor: "9007199254740993",
    delivery_minor: "0",
    total_minor: "9007199254740993",
    address: {},
    customer: {
      id: "customer",
      name: "Test customer",
      email: "customer@example.invalid",
    },
    allowed_statuses: ["ready_for_pickup"],
  },
  items: [
    {
      id: "line",
      created_at: "2026-02-01T20:00:00Z",
      product_id: null,
      description: "Recorded product — Historical description",
      quantity: 3,
      unit_price_minor: "3002399751580331",
      line_total_minor: "9007199254740993",
    },
  ],
  history: [
    {
      id: "event",
      created_at: "2026-02-01T20:00:00Z",
      status: "preparing",
      actor_id: "staff",
    },
  ],
  payment: {
    id: "payment",
    created_at: "2026-02-01T20:00:00Z",
    method: "pay_at_pickup",
    status: "unpaid",
    amount_minor: "9007199254740993",
  },
};
function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(["admin-order", "order-1"], detail);
  const mutate = vi.fn();
  const back = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <OrderDetails
        id="order-1"
        mutate={mutate}
        back={back}
        locale="en-US"
        timezone="Asia/Karachi"
        storeAddress="Current store"
      />
    </QueryClientProvider>,
  );
  return { client, mutate, back };
}
it("shows exact recorded prices, customer details and business-local timestamps", () => {
  show();
  const summary = screen.getByRole("region", { name: "Order summary" });
  expect(
    within(summary).getAllByText("KWD 9,007,199,254,740.993"),
  ).toHaveLength(2);
  expect(
    screen.getByRole("cell", { name: "KWD 3,002,399,751,580.331" }),
  ).toBeTruthy();
  expect(screen.getByText("Historical description")).toBeTruthy();
  expect(screen.getByText("customer@example.invalid")).toBeTruthy();
  expect(screen.getByText("Current store address")).toBeTruthy();
  expect(screen.getAllByText(/Feb 2, 2026/).length).toBeGreaterThan(0);
  expect(screen.queryByRole("option", { name: "Out for delivery" })).toBeNull();
});
it("prevents submitting a stale transition after a fresh status update", async () => {
  const { client, mutate, back } = show();
  fireEvent.change(screen.getByLabelText("New order status"), {
    target: { value: "ready_for_pickup" },
  });
  expect(
    (screen.getByRole("button", { name: "Update status" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
  await act(async () => {
    client.setQueryData(["admin-order", "order-1"], {
      ...detail,
      order: {
        ...detail.order,
        status: "ready_for_pickup",
        allowed_statuses: ["completed"],
      },
    });
  });
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "Update status",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true),
  );
  expect(mutate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("link", { name: "Back to orders" }));
  expect(back).toHaveBeenCalledOnce();
});
it("handles unavailable order links and resolves deep routes without losing the order ID", async () => {
  vi.spyOn(api, "adminOrder").mockRejectedValue(new Error("Order not found"));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <OrderDetails id="missing-order" mutate={vi.fn()} back={vi.fn()} />
    </QueryClientProvider>,
  );
  expect(
    await screen.findByRole("heading", { name: "Order unavailable" }),
  ).toBeTruthy();
  expect(screen.getByText("Order not found")).toBeTruthy();
  expect(resolveRoute(orderPath("order-1"))).toEqual({
    screen: "Orders",
    orderId: "order-1",
  });
  expect(resolveRoute("/orders")).toEqual({ screen: "Orders" });
  expect(resolveRoute("/orders/order-1/unknown")).toBeUndefined();
});
