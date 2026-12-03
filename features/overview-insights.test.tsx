// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OverviewInsights, StatusChart } from "./overview-insights";
import { api } from "./common";
import type { components } from "@retail/types";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const revenue = [
  { currency: "USD", exponent: 2, minor: "9007199254740993" },
  { currency: "JPY", exponent: 0, minor: "750" },
];
const report: components["SalesReport"] = {
  start: "2026-11-25",
  end: "2026-12-01",
  timezone: "Asia/Karachi",
  total: 20,
  completed_orders: 8,
  revenue,
  statuses: {
    pending_confirmation: 2,
    confirmed: 3,
    preparing: 1,
    ready_for_pickup: 1,
    out_for_delivery: 1,
    completed: 8,
    cancelled: 3,
    rejected: 1,
  },
  fulfilment: { delivery: 12, pickup: 8 },
  sources: { untracked: 20 },
  series: [
    { day: "2026-11-30", revenue, completed_orders: 8 },
    { day: "2026-12-01", revenue: [], completed_orders: 0 },
  ],
  best_sellers: [
    {
      product_id: "product",
      description: "Test product",
      quantity: 8,
      currency: "USD",
      exponent: 2,
      revenue_minor: "9007199254740993",
    },
  ],
  category_sales: [
    {
      category_id: "category",
      name: "Test category",
      currency: "USD",
      exponent: 2,
      revenue_minor: "9007199254740993",
    },
  ],
  basis: "Completed sales",
};
function show(data = report, owner = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(["overview-analytics", 7], data);
  render(
    <QueryClientProvider client={client}>
      <OverviewInsights
        owner={owner}
        statuses={report.statuses}
        fulfilment={report.fulfilment}
      />
    </QueryClientProvider>,
  );
}

it("shows every order status and accurate percentages in the doughnut legend", () => {
  render(<StatusChart statuses={report.statuses} />);
  const legend = screen.getByRole("list");
  expect(within(legend).getAllByRole("listitem")).toHaveLength(8);
  expect(within(legend).getByText("Pending")).toBeTruthy();
  expect(within(legend).getByText("(40.0%)")).toBeTruthy();
  expect(within(legend).getByText("Cancelled")).toBeTruthy();
});
it("preserves exact amounts and keeps currencies separate across the charts", () => {
  show();
  expect(
    screen.getByRole("heading", { name: "Online Sales Trend" }),
  ).toBeTruthy();
  expect(
    screen.getAllByText("USD 90,071,992,547,409.93").length,
  ).toBeGreaterThan(0);
  expect(
    screen.getByLabelText("Nov 30: USD 90,071,992,547,409.93"),
  ).toBeTruthy();
  expect(screen.getByText("Test product")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Analytics currency"), {
    target: { value: "JPY:0" },
  });
  expect(screen.getByLabelText("Nov 30: JPY 750")).toBeTruthy();
  expect(screen.queryByText("Test product")).toBeNull();
  expect(screen.getByText("Untracked")).toBeTruthy();
  expect(screen.queryByText("Website")).toBeNull();
  expect(screen.queryByText("Mobile App")).toBeNull();
});
it("requests the selected rolling period from the backend", async () => {
  const request = vi.spyOn(api, "reports").mockResolvedValue(report);
  show();
  fireEvent.click(screen.getByRole("button", { name: "30 Days" }));
  await screen.findByRole("heading", { name: "Best-Selling Products" });
  expect(request).toHaveBeenCalledWith("days=30");
});
it("shows empty states instead of invented trends or source splits", () => {
  show({
    ...report,
    revenue: [],
    statuses: {},
    fulfilment: {},
    sources: {},
    best_sellers: [],
    category_sales: [],
    series: [],
  });
  expect(screen.getByText("No completed sales in this period.")).toBeTruthy();
  expect(
    screen.queryByRole("group", { name: /Daily completed sales/ }),
  ).toBeNull();
  expect(screen.queryByText("Untracked")).toBeNull();
});
it("does not request or reveal owner-only sales reports to staff", () => {
  const request = vi.spyOn(api, "reports");
  show(report, false);
  expect(
    screen.getByRole("heading", { name: "Order Status Breakdown" }),
  ).toBeTruthy();
  expect(
    screen.queryByRole("heading", { name: "Online Sales Trend" }),
  ).toBeNull();
  expect(request).not.toHaveBeenCalled();
});
