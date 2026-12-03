"use client";
import { confirmAction } from "./interactions";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";

import { assetUrl } from "@retail/utils";
import type { BusinessConfig } from "@retail/types";
import {
  api,
  base,
  title,
  message,
  minor,
  type Product,
  type Mutate,
} from "./common";
import { State, Pagination, ResultsTable, Modal } from "./ui";
export function Products({
  data,
  money,
  mutate,
}: {
  data: BusinessConfig;
  money: (n: number) => string;
  mutate: Mutate;
}) {
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [edit, setEdit] = useState<Product | null | undefined>(undefined);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("product");
    if (id)
      void api
        .request<Product>(`/admin/products/${encodeURIComponent(id)}`)
        .then(setEdit);
  }, []);
  const [category, setCategory] = useState(""),
    [availability, setAvailability] = useState(""),
    [subcategory, setSubcategory] = useState("");
  const subcategories = useQuery({
    queryKey: ["subcategories"],
    queryFn: api.adminSubcategories,
  });
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: api.adminCategories,
  });
  const q = useQuery({
    queryKey: ["products", search, page, category, availability, subcategory],
    queryFn: () =>
      api.adminProducts(
        `q=${encodeURIComponent(search)}&page=${page}&category_id=${category}&subcategory_id=${subcategory}${availability ? `&available=${availability}` : ""}`,
      ),
  });
  return (
    <>
      <div className="toolbar">
        <input
          aria-label="Search products"
          placeholder="Search products…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Product category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setSubcategory("");
            setPage(1);
          }}
        >
          <option value="">All categories</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Product subcategory"
          value={subcategory}
          onChange={(e) => {
            setSubcategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All subcategories</option>
          {subcategories.data
            ?.filter((s) => !category || s.category_id === category)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
        <select
          aria-label="Product availability"
          value={availability}
          onChange={(e) => {
            setAvailability(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All availability</option>
          <option value="true">Available online</option>
          <option value="false">Unavailable online</option>
        </select>
        <button onClick={() => setEdit(null)}>Add product</button>
      </div>
      <State query={q} />
      <ResultsTable>
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Subcategory</th>
              <th>Expiry date</th>
              <th>Price</th>
              <th>Availability</th>
              <th>State</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {q.data?.items.map((p) => (
              <tr key={p.id}>
                <td data-label="Product">
                  {p.name}
                  {p.featured && <small>Featured</small>}
                </td>
                <td data-label="Subcategory">
                  {subcategories.data?.find((s) => s.id === p.subcategory_id)
                    ?.name ?? "Unassigned"}
                </td>
                <td data-label="Expiry date">{p.expiry_date ?? "Not set"}</td>
                <td data-label="Price">{money(p.price_minor)}</td>
                <td data-label="Availability">
                  {p.available ? "Available" : "Unavailable"}
                </td>
                <td data-label="State">
                  {p.archived ? "Archived" : p.active ? "Active" : "Inactive"}
                </td>
                <td data-label="Action">
                  <button className="quiet" onClick={() => setEdit(p)}>
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {q.data?.total === 0 && <p>No products found.</p>}
      </ResultsTable>
      <Pagination page={page} total={q.data?.total ?? 0} set={setPage} />
      {edit !== undefined && (
        <Modal
          title={edit ? "Edit product" : "Add product"}
          close={() => setEdit(undefined)}
        >
          <ProductForm
            product={edit}
            data={data}
            mutate={mutate}
            done={() => setEdit(undefined)}
          />
        </Modal>
      )}
    </>
  );
}

type ProductImageUpload = {
  file: File;
  status: "uploading" | "failed";
  error?: string;
};

export function ProductForm({
  product: p,
  data,
  mutate,
  done,
}: {
  product: Product | null;
  data: BusinessConfig;
  mutate: Mutate;
  done: () => void;
}) {
  const cats = useQuery({
    queryKey: ["categories"],
    queryFn: api.adminCategories,
  });
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [images, setImages] = useState(p?.images ?? []);
  const [categoryId, setCategoryId] = useState(p?.category_id ?? ""),
    [subcategoryId, setSubcategoryId] = useState(p?.subcategory_id ?? "");
  const subcategories = useQuery({
    queryKey: ["subcategories"],
    queryFn: api.adminSubcategories,
  });
  const [imageUpload, setImageUpload] = useState<ProductImageUpload | null>(
    null,
  );
  // Refs guard submissions immediately, including Enter before React rerenders.
  const uploadRef = useRef<ProductImageUpload | null>(null);
  const savePending = useRef(false);
  const uploading = imageUpload?.status === "uploading";
  function updateUpload(next: ProductImageUpload | null) {
    uploadRef.current = next;
    setImageUpload(next);
  }
  async function uploadImage(file: File) {
    if (uploadRef.current?.status === "uploading" || savePending.current)
      return;
    setError("");
    if (file.size > 4 * 1024 * 1024) {
      updateUpload({
        file,
        status: "failed",
        error: "Image must be 4 MiB or smaller",
      });
      return;
    }
    updateUpload({ file, status: "uploading" });
    const body = new FormData();
    body.set("file", file);
    try {
      const result = (await mutate("/media?public=true", "POST", body)) as {
        url?: string;
      };
      if (!result?.url)
        throw new Error(
          "The image upload did not return an image. Please retry.",
        );
      setImages((current) => [...current, result.url!]);
      updateUpload(null);
    } catch (error) {
      updateUpload({ file, status: "failed", error: message(error) });
    }
  }
  const exponent = data.identity.currency_minor_unit_exponent;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (uploadRef.current || savePending.current) return;
    savePending.current = true;
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      if (
        f.has("archived") &&
        !p?.archived &&
        !(await confirmAction(
          "Archive this product? It will no longer be purchasable online.",
        ))
      )
        return;
      await mutate(p ? `/products/${p.id}` : "/products", p ? "PUT" : "POST", {
        name: f.get("name"),
        description: f.get("description"),
        category_id: categoryId,
        subcategory_id: subcategoryId || null,
        expiry_date: f.get("expiry_date") || null,
        price_minor: minor(String(f.get("price")), exponent),
        images,
        archived: f.has("archived"),
        active: f.has("active") && !f.has("archived"),
        available: f.has("available"),
        featured: f.has("featured"),
      });
      done();
    } catch (e) {
      setError(message(e));
    } finally {
      savePending.current = false;
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} aria-busy={busy || uploading}>
      <label>
        Name
        <input name="name" required maxLength={200} defaultValue={p?.name} />
      </label>
      <label>
        Description
        <textarea
          name="description"
          maxLength={5000}
          defaultValue={p?.description}
        />
      </label>
      <label>
        Category
        <select
          aria-label="Category"
          name="category_id"
          required
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setSubcategoryId("");
          }}
        >
          <option value="">Choose category</option>
          {cats.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Subcategory
        <select
          name="subcategory_id"
          aria-label="Subcategory"
          value={subcategoryId}
          disabled={!categoryId}
          onChange={(e) => setSubcategoryId(e.target.value)}
        >
          <option value="">No subcategory</option>
          {subcategories.data
            ?.filter((s) => s.category_id === categoryId)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Expiry date
        <input
          name="expiry_date"
          type="date"
          defaultValue={p?.expiry_date ?? ""}
        />
      </label>
      <label>
        Price ({data.identity.currency})
        <input
          name="price"
          inputMode="decimal"
          required
          defaultValue={
            p ? (p.price_minor / 10 ** exponent).toFixed(exponent) : ""
          }
        />
      </label>
      {["active", "available", "featured", "archived"].map((k) => (
        <label className="check" key={k}>
          <input
            type="checkbox"
            name={k}
            defaultChecked={
              p ? p[k as "active"] : !["featured", "archived"].includes(k)
            }
          />
          {title(k)}
        </label>
      ))}
      <label>
        Product image
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={busy || uploading}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void uploadImage(file);
          }}
        />
      </label>
      {uploading && (
        <p role="status">
          Uploading {imageUpload.file.name}… Please wait before saving the
          product.
        </p>
      )}
      {imageUpload?.status === "failed" && (
        <div role="alert">
          <p>Image upload failed: {imageUpload.error}</p>
          <button
            type="button"
            className="quiet"
            onClick={() => void uploadImage(imageUpload.file)}
          >
            Retry image upload
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() => updateUpload(null)}
          >
            Discard selected image
          </button>
        </div>
      )}
      <div className="image-row">
        {images.map((url, i) => (
          <div key={url}>
            <img src={assetUrl(url, base)} alt="Product preview" />
            <button
              type="button"
              className="quiet"
              disabled={busy}
              onClick={() =>
                setImages((current) => current.filter((_, j) => j !== i))
              }
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy || imageUpload !== null}>
        {busy
          ? "Saving product…"
          : uploading
            ? "Uploading image…"
            : "Save product"}
      </button>
    </form>
  );
}

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  parentId: string;
  parentName: string;
  active: boolean;
};

export function Categories({ mutate }: { mutate: Mutate }) {
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: api.adminCategories,
  });
  const subcategories = useQuery({
    queryKey: ["subcategories"],
    queryFn: api.adminSubcategories,
  });
  const [edit, setEdit] = useState<CategoryRow | null | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [parentFilter, setParentFilter] = useState("");
  const [parentId, setParentId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const parents = [...(categories.data ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const rows: CategoryRow[] = parents.flatMap((parent) => [
    { ...parent, parentId: "", parentName: "", active: parent.active ?? true },
    ...(subcategories.data ?? [])
      .filter((sub) => sub.category_id === parent.id)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((sub) => ({
        ...sub,
        parentId: parent.id,
        parentName: parent.name,
        active: parent.active ?? true,
      })),
  ]);
  const visible = rows.filter(
    (row) =>
      `${row.name} ${row.slug} ${row.parentName}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!status || row.active === (status === "active")) &&
      (!parentFilter ||
        row.id === parentFilter ||
        row.parentId === parentFilter),
  );
  function open(row: CategoryRow | null) {
    setError("");
    setParentId(row?.parentId ?? "");
    setEdit(row);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const fields = new FormData(event.currentTarget);
    try {
      if (
        edit &&
        !edit.parentId &&
        edit.active &&
        !fields.has("active") &&
        !(await confirmAction(
          "Deactivate this category? Products in it will no longer be purchasable online.",
        ))
      )
        return;
      const path = parentId ? "/subcategories" : "/categories";
      await mutate(edit ? `${path}/${edit.id}` : path, edit ? "PUT" : "POST", {
        name: fields.get("name"),
        slug: fields.get("slug"),
        ...(parentId
          ? { category_id: parentId }
          : { active: fields.has("active") }),
      });
      setEdit(undefined);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const ready = categories.isSuccess && subcategories.isSuccess;
  return (
    <>
      <div className="toolbar">
        <input
          aria-label="Search categories"
          placeholder="Search categories…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          aria-label="Filter parent category"
          value={parentFilter}
          onChange={(event) => setParentFilter(event.target.value)}
        >
          <option value="">All parent categories</option>
          {parents.map((parent) => (
            <option key={parent.id} value={parent.id}>
              {parent.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Category status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <button onClick={() => open(null)}>Add category</button>
      </div>
      <State query={categories} />
      <State query={subcategories} />
      <ResultsTable>
        <table>
          <thead>
            <tr>
              <th>Category name</th>
              <th>Parent category</th>
              <th>URL slug</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {ready &&
              visible.map((row) => (
                <tr key={`${row.parentId ? "sub" : "category"}-${row.id}`}>
                  <td data-label="Category name">{row.name}</td>
                  <td data-label="Parent category">{row.parentName || "—"}</td>
                  <td data-label="URL slug">{row.slug}</td>
                  <td data-label="Status">
                    {row.active ? "Active" : "Inactive"}
                  </td>
                  <td data-label="Action">
                    <button
                      className="quiet"
                      aria-label={`Edit ${row.name}`}
                      onClick={() => open(row)}
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {ready && !visible.length && (
          <p>
            {rows.length
              ? "No categories match these filters."
              : "No categories yet."}
          </p>
        )}
      </ResultsTable>
      {edit !== undefined && (
        <Modal
          title={edit ? "Edit category" : "Add category"}
          close={() => setEdit(undefined)}
        >
          <form onSubmit={submit}>
            <label>
              Name
              <input
                name="name"
                required
                maxLength={120}
                defaultValue={edit?.name}
              />
            </label>
            <label>
              Parent category
              <select
                name="parent_category_id"
                value={parentId}
                onChange={(event) => setParentId(event.target.value)}
                disabled={!!edit && !edit.parentId}
              >
                {!edit?.parentId && (
                  <option value="">None (top-level category)</option>
                )}
                {parents
                  .filter((parent) => parent.id !== edit?.id)
                  .map((parent) => (
                    <option key={parent.id} value={parent.id}>
                      {parent.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              URL slug
              <input
                name="slug"
                required
                maxLength={120}
                pattern="[a-z0-9-]+"
                defaultValue={edit?.slug}
              />
            </label>
            {!parentId && (
              <label className="check">
                <input
                  name="active"
                  type="checkbox"
                  defaultChecked={edit?.active ?? true}
                />
                Active
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy}>Save category</button>
          </form>
        </Modal>
      )}
    </>
  );
}
