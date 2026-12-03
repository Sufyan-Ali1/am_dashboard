// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Notifications } from "./auth";
import { api } from "./common";
vi.mock("./common", () => ({
  api: { request: vi.fn(), adminOrders: vi.fn() },
  message: (error: Error) => error.message,
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function mount(
  options: {
    enabled?: boolean;
    alerts?: unknown[];
    count?: number;
    fail?: boolean;
  } = {},
) {
  const onBookings = vi.fn(),
    onBooking = vi.fn();
  vi.mocked(api.adminOrders).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 20,
  });
  vi.mocked(api.request).mockImplementation(async (path) => {
    if (path === "/notifications") return options.alerts ?? [];
    if (String(path).startsWith("/admin/bookings")) {
      if (options.fail) throw new Error("Unavailable");
      return {
        items: options.count ? [{ id: "cake-1", status: "submitted" }] : [],
        total: options.count ?? 0,
      };
    }
    return { read: true };
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <QueryClientProvider client={client}>
      <Notifications
        ordersEnabled={false}
        onOrders={vi.fn()}
        bookingsEnabled={options.enabled ?? true}
        onBookings={onBookings}
        onBooking={onBooking}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /Notifications \(/ }));
  return { onBookings, onBooking };
}
it("shows existing submitted cake requests even without a stored notification", async () => {
  const { onBookings } = mount({ count: 2 });
  const review = await screen.findByRole("button", {
    name: /2 custom cake requests await review/,
    hidden: true,
  });
  expect(
    screen.getByRole("button", { name: "Notifications (2 updates)" }),
  ).toBeTruthy();
  expect(screen.queryByText("You’re all caught up")).toBeNull();
  fireEvent.click(review);
  expect(onBookings).toHaveBeenCalledOnce();
});
it("opens the cake detail and marks its alert as read without double-counting the pending request", async () => {
  const { onBooking } = mount({
    count: 1,
    alerts: [
      {
        id: "alert-1",
        read: false,
        payload: { type: "cake.requested", resource_id: "cake-1" },
      },
    ],
  });
  const alert = await screen.findByRole("button", {
    hidden: true,
    name: /New custom cake request received/,
  });
  expect(
    screen.getByRole("button", { name: "Notifications (1 updates)" }),
  ).toBeTruthy();
  fireEvent.click(alert);
  await waitFor(() => expect(onBooking).toHaveBeenCalledWith("cake-1"));
  expect(api.request).toHaveBeenCalledWith("/notifications/alert-1/read", {
    method: "PATCH",
  });
});
it("keeps read cake notifications usable for navigation", async () => {
  const { onBooking } = mount({
    alerts: [
      {
        id: "read-1",
        read: true,
        payload: { type: "cake.requested", resource_id: "cake-1" },
      },
    ],
  });
  fireEvent.click(
    await screen.findByRole("button", {
      hidden: true,
      name: /New custom cake request received/,
    }),
  );
  await waitFor(() => expect(onBooking).toHaveBeenCalledWith("cake-1"));
  expect(api.request).not.toHaveBeenCalledWith(
    "/notifications/read-1/read",
    expect.anything(),
  );
});
it("does not query or display cake requests without booking access", async () => {
  mount({
    enabled: false,
    count: 1,
    alerts: [
      {
        id: "alert-1",
        read: false,
        payload: { type: "cake.requested", resource_id: "cake-1" },
      },
    ],
  });
  await screen.findByText("You’re all caught up");
  expect(api.request).not.toHaveBeenCalledWith(
    expect.stringContaining("/admin/bookings"),
  );
  expect(screen.queryByText(/New custom cake request received/)).toBeNull();
});
it("shows a retry when the pending cake check fails instead of claiming all caught up", async () => {
  mount({ fail: true });
  expect(
    await screen.findByText("Unable to check custom cake requests."),
  ).toBeTruthy();
  expect(screen.queryByText("You’re all caught up")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { hidden: true, name: "Retry cake requests" }),
  );
  await waitFor(() =>
    expect(
      vi
        .mocked(api.request)
        .mock.calls.filter(([path]) =>
          String(path).startsWith("/admin/bookings"),
        ),
    ).toHaveLength(2),
  );
});
