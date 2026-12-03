// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { BusinessConfig } from "@retail/types";
import config from "../branding/am-bakers/config.json";
import { ProductForm, Categories } from "./catalogue";
import type { Product } from "./common";

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value() {
      this.setAttribute("open", "");
    },
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const categories = [
  { id: "cakes", name: "Cakes", slug: "cakes", active: true },
  { id: "bakery", name: "Bakery", slug: "bakery", active: true },
];
const subs = [
  {
    id: "chocolate",
    category_id: "cakes",
    name: "Chocolate cakes",
    slug: "chocolate",
  },
  { id: "bread", category_id: "bakery", name: "Breads", slug: "breads" },
];
const product: Product = {
  id: "product",
  created_at: "2026-12-02T00:00:00Z",
  name: "Test cake",
  description: "",
  category_id: "cakes",
  subcategory_id: "chocolate",
  price_minor: 12345,
  active: true,
  available: true,
  featured: false,
  archived: false,
  images: [],
  expiry_date: "2026-12-09",
};
function show(children: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(["categories"], categories);
  client.setQueryData(["subcategories"], subs);
  return render(
    <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  );
}

it("limits subcategories to the category and clears assignment when category changes", async () => {
  const mutate = vi.fn().mockResolvedValue({});
  show(
    <ProductForm
      product={product}
      data={
        {
          ...config,
          version: 1,
          features: { ...config.features, guest_checkout: true },
        } as BusinessConfig
      }
      mutate={mutate}
      done={vi.fn()}
    />,
  );
  expect(
    (screen.getByLabelText("Subcategory") as HTMLSelectElement).value,
  ).toBe("chocolate");
  expect(screen.queryByRole("option", { name: "Breads" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Category"), {
    target: { value: "bakery" },
  });
  expect(
    (screen.getByLabelText("Subcategory") as HTMLSelectElement).value,
  ).toBe("");
  expect(screen.queryByRole("option", { name: "Chocolate cakes" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Subcategory"), {
    target: { value: "bread" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save product" }));
  await waitFor(() =>
    expect(mutate).toHaveBeenCalledWith(
      "/products/product",
      "PUT",
      expect.objectContaining({
        category_id: "bakery",
        subcategory_id: "bread",
        expiry_date: "2026-12-09",
        price_minor: 12345,
      }),
    ),
  );
});

it("edits expiry dates directly", async () => {
  const mutate = vi.fn().mockResolvedValue({});
  show(
    <ProductForm
      product={product}
      data={
        {
          ...config,
          version: 1,
          features: { ...config.features, guest_checkout: true },
        } as BusinessConfig
      }
      mutate={mutate}
      done={vi.fn()}
    />,
  );
  fireEvent.change(screen.getByLabelText("Expiry date"), {
    target: { value: "2026-12-12" },
  });
  expect(screen.queryByText(/sample date/i)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save product" }));
  await waitFor(() =>
    expect(mutate).toHaveBeenCalledWith(
      "/products/product",
      "PUT",
      expect.objectContaining({
        expiry_date: "2026-12-12",
      }),
    ),
  );
});

it("creates a subcategory under the selected category", async () => {
  const mutate = vi.fn().mockResolvedValue({});
  show(<Categories mutate={mutate} />);
  fireEvent.click(screen.getByRole("button", { name: "Add category" }));
  fireEvent.change(screen.getByLabelText("Parent category"), {
    target: { value: "cakes" },
  });
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "Fruit cakes" },
  });
  fireEvent.change(screen.getByLabelText("URL slug"), {
    target: { value: "fruit-cakes" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save category" }));
  await waitFor(() =>
    expect(mutate).toHaveBeenCalledWith("/subcategories", "POST", {
      category_id: "cakes",
      name: "Fruit cakes",
      slug: "fruit-cakes",
    }),
  );
});

it("lists categories and subcategories together with their parents and one add button", () => {
  show(<Categories mutate={vi.fn()} />);
  expect(screen.getAllByRole("table")).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: "Add category" })).toHaveLength(
    1,
  );
  expect(screen.queryByRole("button", { name: "Add subcategory" })).toBeNull();
  const bread = screen.getByRole("row", {
    name: /Breads Bakery breads Active Edit/,
  });
  expect(within(bread).getByRole("cell", { name: "Bakery" })).toBeTruthy();
  expect(
    screen.getByRole("row", { name: /Cakes — cakes Active Edit/ }),
  ).toBeTruthy();
});

it("creates a top-level category when no parent is selected", async () => {
  const mutate = vi.fn().mockResolvedValue({});
  show(<Categories mutate={mutate} />);
  fireEvent.click(screen.getByRole("button", { name: "Add category" }));
  expect(
    (screen.getByLabelText("Parent category") as HTMLSelectElement).value,
  ).toBe("");
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "Beverages" },
  });
  fireEvent.change(screen.getByLabelText("URL slug"), {
    target: { value: "beverages" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save category" }));
  await waitFor(() =>
    expect(mutate).toHaveBeenCalledWith("/categories", "POST", {
      name: "Beverages",
      slug: "beverages",
      active: true,
    }),
  );
});

it("edits a subcategory from the combined table", async () => {
  const mutate = vi.fn().mockResolvedValue({});
  show(<Categories mutate={mutate} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit Chocolate cakes" }));
  expect(
    (screen.getByLabelText("Parent category") as HTMLSelectElement).value,
  ).toBe("cakes");
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "Chocolate treats" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save category" }));
  await waitFor(() =>
    expect(mutate).toHaveBeenCalledWith("/subcategories/chocolate", "PUT", {
      name: "Chocolate treats",
      slug: "chocolate",
      category_id: "cakes",
    }),
  );
});

it("searches and filters the combined category list", () => {
  show(<Categories mutate={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Filter parent category"), {
    target: { value: "bakery" },
  });
  expect(
    screen.queryByRole("button", { name: "Edit Chocolate cakes" }),
  ).toBeNull();
  expect(screen.getByRole("button", { name: "Edit Breads" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Search categories"), {
    target: { value: "bread" },
  });
  expect(screen.getAllByRole("row")).toHaveLength(2);
});
