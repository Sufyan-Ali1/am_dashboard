// @vitest-environment jsdom
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { components } from "@retail/types";
import { api } from "./common";
import { CakePricingSettings } from "./cake-pricing";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("saves edited prices and availability with the original configuration version", async () => {
  const catalog: components["CakePricingResponse"] = {
    version: 12,
    currency: "PKR",
    exponent: 2,
    pricing: {
      enabled: false,
      sizes: [{ id: "1lb", name: "1 pound", price_minor: 90000, active: true }],
      flavours: [
        { id: "vanilla", name: "Vanilla", price_minor: 0, active: true },
      ],
      groups: [],
    },
  };
  const q = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  q.setQueryData(["cake-pricing-admin"], catalog);
  q.setQueryData(["cake-pricing-public"], catalog);
  const request = vi
    .spyOn(api, "request")
    .mockResolvedValue({ ...catalog, version: 13 });
  vi.spyOn(api, "cakePricing").mockResolvedValue(catalog);
  render(
    <QueryClientProvider client={q}>
      <CakePricingSettings />
    </QueryClientProvider>,
  );
  const prices = screen.getAllByLabelText("Price (PKR)");
  fireEvent.change(prices[0]!, { target: { value: "950" } });
  fireEvent.change(screen.getAllByLabelText("Description / servings")[0]!, {
    target: { value: "Serves 6–8" },
  });
  fireEvent.change(screen.getAllByLabelText("Option image URL")[0]!, {
    target: { value: "/branding/am-bakers/cake-shapes.png" },
  });
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Enable instant estimates" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save cake pricing" }));
  await waitFor(() => expect(request).toHaveBeenCalled());
  const [path, init] = request.mock.calls[0]!;
  expect(path).toBe("/admin/cake-pricing");
  const body = JSON.parse(String(init!.body));
  expect(body.expected_version).toBe(12);
  expect(body.pricing.sizes[0].price_minor).toBe(95000);
  expect(body.pricing.enabled).toBe(true);
  expect(body.pricing.sizes[0].description).toBe("Serves 6–8");
  expect(body.pricing.sizes[0].image_url).toBe(
    "/branding/am-bakers/cake-shapes.png",
  );
  expect(await screen.findByText(/Cake pricing saved/)).toBeTruthy();
});
