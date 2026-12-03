// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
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
import type { Product, Mutate } from "./common";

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

function uploadForm(mutate: Mutate, images: string[] = []) {
  const done = vi.fn();
  const view = show(
    <ProductForm
      product={{ ...product, images }}
      data={
        {
          ...config,
          version: 1,
          features: { ...config.features, guest_checkout: true },
        } as BusinessConfig
      }
      mutate={mutate}
      done={done}
    />,
  );
  return { ...view, done, form: view.container.querySelector("form")! };
}
function selectProductImage() {
  fireEvent.change(screen.getByLabelText("Product image"), {
    target: {
      files: [new File(["image bytes"], "cake.png", { type: "image/png" })],
    },
  });
}
it("blocks immediate submission until upload completes and preserves image edits made during the upload", async () => {
  let uploaded!: (value: { url: string }) => void;
  const mutate = vi.fn().mockImplementation((path: string) =>
    path.startsWith("/media")
      ? new Promise((resolve) => {
          uploaded = resolve;
        })
      : Promise.resolve({}),
  );
  const { form, done } = uploadForm(mutate, ["/old.jpg", "/keep.jpg"]);
  selectProductImage();
  expect(
    (
      screen.getByRole("button", {
        name: "Uploading image…",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(
    (screen.getByLabelText("Product image") as HTMLInputElement).disabled,
  ).toBe(true);
  expect(screen.getByRole("status").textContent).toContain(
    "Uploading cake.png",
  );
  fireEvent.submit(form);
  expect(mutate).toHaveBeenCalledTimes(1);
  expect(done).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]!);
  await act(async () => {
    uploaded({ url: "/api/v1/media/new-image" });
  });
  expect(
    (screen.getByRole("button", { name: "Save product" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Save product" }));
  await waitFor(() =>
    expect(mutate).toHaveBeenCalledWith(
      "/products/product",
      "PUT",
      expect.objectContaining({
        images: ["/keep.jpg", "/api/v1/media/new-image"],
      }),
    ),
  );
  expect(done).toHaveBeenCalledOnce();
});
it("keeps Save blocked on upload failure and lets the same file be retried without losing the form", async () => {
  const mutate = vi
    .fn()
    .mockRejectedValueOnce(new Error("Image storage unavailable"))
    .mockResolvedValueOnce({ url: "/api/v1/media/retry-image" })
    .mockResolvedValue({});
  const { form } = uploadForm(mutate);
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: "Chocolate celebration cake" },
  });
  selectProductImage();
  await screen.findByText(/Image upload failed: Image storage unavailable/);
  expect(
    (screen.getByRole("button", { name: "Save product" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.submit(form);
  expect(mutate).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Retry image upload" }));
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "Save product",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false),
  );
  expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
    "Chocolate celebration cake",
  );
  fireEvent.click(screen.getByRole("button", { name: "Save product" }));
  await waitFor(() =>
    expect(mutate).toHaveBeenCalledWith(
      "/products/product",
      "PUT",
      expect.objectContaining({
        name: "Chocolate celebration cake",
        images: ["/api/v1/media/retry-image"],
      }),
    ),
  );
});
it("requires explicit discard before saving without a failed selected image", async () => {
  const mutate = vi
    .fn()
    .mockRejectedValueOnce(new Error("Upload failed"))
    .mockResolvedValue({});
  uploadForm(mutate, ["/existing.jpg"]);
  selectProductImage();
  await screen.findByText(/Image upload failed: Upload failed/);
  expect(
    (screen.getByRole("button", { name: "Save product" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(
    screen.getByRole("button", { name: "Discard selected image" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save product" }));
  await waitFor(() =>
    expect(mutate).toHaveBeenCalledWith(
      "/products/product",
      "PUT",
      expect.objectContaining({ images: ["/existing.jpg"] }),
    ),
  );
});
it("prevents duplicate saves and starting another upload while the product is saving", async () => {
  let saved!: (value: unknown) => void;
  const mutate = vi.fn().mockImplementation(
    () =>
      new Promise((resolve) => {
        saved = resolve;
      }),
  );
  const { form, done } = uploadForm(mutate);
  fireEvent.submit(form);
  expect(
    (
      screen.getByRole("button", {
        name: "Saving product…",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(
    (screen.getByLabelText("Product image") as HTMLInputElement).disabled,
  ).toBe(true);
  fireEvent.submit(form);
  selectProductImage();
  expect(mutate).toHaveBeenCalledTimes(1);
  await act(async () => {
    saved({});
  });
  expect(done).toHaveBeenCalledOnce();
});
it("blocks saving an oversized selected image until it is discarded", async () => {
  const mutate = vi.fn();
  uploadForm(mutate);
  fireEvent.change(screen.getByLabelText("Product image"), {
    target: {
      files: [
        new File([new Uint8Array(4 * 1024 * 1024 + 1)], "large.png", {
          type: "image/png",
        }),
      ],
    },
  });
  await screen.findByText(/Image must be 4 MiB or smaller/);
  expect(mutate).not.toHaveBeenCalled();
  expect(
    (screen.getByRole("button", { name: "Save product" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(
    screen.getByRole("button", { name: "Discard selected image" }),
  );
  expect(
    (screen.getByRole("button", { name: "Save product" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
});
