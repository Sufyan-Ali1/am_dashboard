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
import type { BusinessConfig, components } from "@retail/types";
import config from "../branding/am-bakers/config.json";
import { BookingDetails } from "./booking-detail";
import * as interactions from "./interactions";
import { bookingPath, resolveRoute } from "./routes";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const booking: components["BookingResponse"] = {
  id: "booking-1",
  created_at: "2026-12-01T05:00:00Z",
  status: "submitted",
  required_at: "2026-12-08T10:00:00Z",
  quote_minor: null,
  order_id: null,
  details: {
    customer_name: "Cake customer",
    customer_phone: "000000",
    flavour: "Vanilla",
    weight: "1 kg",
    design: "Flowers",
    fulfilment: "pickup",
    message: "Happy birthday",
    instructions: "No nuts",
    reference_media_ids: ["reference-id"],
  },
};
function show(value = booking) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(["booking", "booking-1"], value);
  const mutate = vi.fn().mockResolvedValue({});
  const openOrder = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <BookingDetails
        id="booking-1"
        config={
          {
            ...config,
            features: { ...config.features, guest_checkout: true },
            version: 1,
          } as BusinessConfig
        }
        mutate={mutate}
        back={vi.fn()}
        openOrder={openOrder}
      />
    </QueryClientProvider>,
  );
  return { mutate, openOrder };
}
it("shows request details and submits quotation prices in exact minor units", async () => {
  const { mutate } = show();
  expect(screen.getByText("Cake customer")).toBeTruthy();
  expect(screen.getByText("No nuts")).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: /Reference image 1/ })
      .getAttribute("href"),
  ).toContain("/media/reference-id/private");
  fireEvent.change(screen.getByLabelText(/Quotation price/), {
    target: { value: "850.01" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send final quotation" }));
  expect(mutate).toHaveBeenCalledWith(
    "/cake-bookings/booking-1/quote",
    "POST",
    {
      amount_minor: 85001,
      note: "",
      expected_quote_minor: null,
      expected_revision: 0,
    },
  );
});
it("shows converted order links and prevents editing final requests", () => {
  const { openOrder } = show({
    ...booking,
    status: "accepted",
    order_id: "order-1",
    quote_minor: 85000,
  });
  expect(
    screen.queryByRole("button", { name: "Send final quotation" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: /View converted order/ }));
  expect(openOrder).toHaveBeenCalledWith("order-1");
  expect(resolveRoute(bookingPath("booking-1"))).toEqual({
    screen: "Custom Cake Bookings",
    bookingId: "booking-1",
  });
});

const quotedBooking: components["BookingResponse"] = {
  ...booking,
  status: "quoted",
  quote_minor: 85000,
  details: {
    ...booking.details,
    quotation: {
      currency: "PKR",
      exponent: 2,
      amount_minor: 85000,
      delivery_minor: 0,
      total_minor: 85000,
      note: "Agreed design",
      issued_at: "2026-12-01T06:00:00Z",
      revision: 2,
    },
  },
};
it("confirms the reviewed quotation after recording phone agreement and opens the order", async () => {
  const agreement = vi
    .spyOn(interactions, "confirmAction")
    .mockResolvedValue(true);
  const { mutate, openOrder } = show(quotedBooking);
  mutate.mockResolvedValue({ id: "confirmed-order" });
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm order after phone agreement" }),
  );
  await waitFor(() =>
    expect(mutate).toHaveBeenCalledWith(
      "/cake-bookings/booking-1/confirm",
      "POST",
      { amount_minor: 85000, expected_revision: 2, customer_agreed: true },
    ),
  );
  expect(agreement).toHaveBeenCalledWith(expect.stringContaining("PKR 850.00"));
  await waitFor(() =>
    expect(openOrder).toHaveBeenCalledWith("confirmed-order"),
  );
});
it("does not confirm before a quotation, with unsent edits, or when agreement is cancelled", async () => {
  const { mutate } = show();
  expect(
    screen.queryByRole("button", {
      name: "Confirm order after phone agreement",
    }),
  ).toBeNull();
  cleanup();
  const quoted = show(quotedBooking);
  const agreement = vi
    .spyOn(interactions, "confirmAction")
    .mockResolvedValue(false);
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm order after phone agreement" }),
  );
  await waitFor(() => expect(agreement).toHaveBeenCalled());
  expect(quoted.mutate).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText(/Quotation price/), {
    target: { value: "900" },
  });
  expect(
    (
      screen.getByRole("button", {
        name: "Confirm order after phone agreement",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(mutate).not.toHaveBeenCalled();
});
