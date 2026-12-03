"use client";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { BusinessConfig, components } from "@retail/types";
import { api, message, title } from "./common";
import { Icon } from "./icons";
import { State, Modal } from "./ui";
import { SalesTrendCharts } from "./sales-trend-charts";
import { reportDefinitions, reportGroups } from "./report-definitions";

type Batch = components["ExpiryInput"];
const presets = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["last7", "Last 7 days"],
  ["last30", "Last 30 days"],
  ["week", "This week"],
  ["last_week", "Last week"],
  ["month", "This month"],
  ["last_month", "Last month"],
  ["year", "This year"],
  ["custom", "Custom dates"],
];
const statusOptions = [
  "pending_confirmation",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "out_for_delivery",
  "completed",
  "cancelled",
  "rejected",
];

export function Reports({ config }: { config: BusinessConfig }) {
  const [path, setPath] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const read = () => {
      setPath(window.location.pathname.split("/")[2] ?? "");
      setSearch(window.location.search);
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  const visible = reportDefinitions.filter(
    (r) =>
      (r[0] !== "custom-cakes" || config.features.custom_cake_booking) &&
      (r[0] !== "product-expiry" || config.features.expiry_tracking),
  );
  const definition = visible.find((r) => r[0] === path);
  if (path && !definition)
    return (
      <p role="alert">
        This report is unavailable. <a href="/reports">Back to reports</a>
      </p>
    );
  if (definition)
    return (
      <ReportDetail
        key={path}
        id={path}
        definition={definition}
        search={search}
        config={config}
        onSearch={setSearch}
      />
    );
  return (
    <div className="reports-landing">
      {reportGroups.map((group, i) => (
        <section key={group} className="report-group">
          <h2>{group}</h2>
          <div className="report-cards">
            {visible
              .filter((r) => r[4] === i)
              .map((r) => (
                <a className="report-card" href={`/reports/${r[0]}`} key={r[0]}>
                  <span className="report-card-icon">
                    <Icon name={r[3]} />
                  </span>
                  <div>
                    <h3>{r[1]}</h3>
                    <p>{r[2]}</p>
                  </div>
                  <span aria-hidden="true" className="report-arrow">
                    →
                  </span>
                </a>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ReportDetail({
  id,
  definition,
  search,
  config,
  onSearch,
}: {
  id: string;
  definition: (typeof reportDefinitions)[number];
  search: string;
  config: BusinessConfig;
  onSearch: (s: string) => void;
}) {
  const params = new URLSearchParams(search);
  const requestParams = new URLSearchParams(search);
  if (id === "sales-performance") {
    for (const key of ["q", "sort", "direction", "page", "page_size"])
      requestParams.delete(key);
  }
  const requestSearch = requestParams.size ? `?${requestParams}` : "";
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [batch, setBatch] = useState<Record<string, string | null> | null>(
    null,
  );
  const [chartIndex, setChartIndex] = useState(0);
  const [record, setRecord] = useState<{
    kind: "product" | "customer";
    id: string;
  } | null>(null);
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["analytics", id, search],
    queryFn: () => api.analyticsReport(id, requestSearch),
  });
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: api.adminCategories,
    enabled: [
      "best-selling-products",
      "low-selling-products",
      "category-performance",
      "product-expiry",
      "product-availability",
    ].includes(id),
  });
  function change(values: Record<string, string>) {
    const next = new URLSearchParams(search);
    next.set("page", "1");
    for (const [k, v] of Object.entries(values)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const value = next.size ? "?" + next.toString() : "";
    window.history.pushState({}, "", `/reports/${id}${value}`);
    onSearch(value);
  }
  const value = (k: string) => params.get(k) ?? "";
  const select = (
    key: string,
    label: string,
    options: readonly string[] | string[][],
  ) => (
    <label key={key}>
      {label}
      <select
        value={value(key)}
        onChange={(e) => change({ [key]: e.target.value })}
      >
        <option value="">
          {key === "aggregation" ? "Daily (default)" : "All"}
        </option>
        {options.map((o) => {
          const [v, l] = typeof o === "string" ? [o, title(o)] : o;
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
    </label>
  );
  const input = (key: string, label: string, type = "text") => (
    <label key={key}>
      {label}
      <input
        type={type}
        value={value(key)}
        onChange={(e) =>
          change({
            [key]: e.target.value,
            ...(["start", "end"].includes(key) ? { preset: "custom" } : {}),
          })
        }
      />
    </label>
  );
  const orderReport = [
    "sales-performance",
    "best-selling-products",
    "orders",
    "delivery-pickup",
    "order-sources",
    "cancelled-rejected",
    "payments",
  ].includes(id);
  const productReport = [
    "best-selling-products",
    "low-selling-products",
    "product-expiry",
    "product-availability",
  ].includes(id);
  const dateReport = !["product-availability", "product-expiry"].includes(id);
  async function download(format: "csv" | "xlsx" | "pdf") {
    setError("");
    setExporting(true);
    try {
      const blob = await api.exportReport(id, format, requestSearch);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${id}.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(message(e));
    } finally {
      setExporting(false);
    }
  }
  const data = q.data;
  return (
    <div className="report-detail">
      <div className="report-back">
        <a href="/reports">← Back to reports</a>
      </div>
      <div className="report-detail-heading">
        <div>
          <h1>{definition[1]}</h1>
        </div>
        <div className="actions" aria-label="Export report">
          {(["csv", "xlsx", "pdf"] as const).map((f) => (
            <button
              className="quiet"
              key={f}
              disabled={exporting || !data}
              onClick={() => void download(f)}
            >
              Export {f.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {id !== "sales-performance" && (
        <div className="report-search" role="search">
          {input("q", "Search records")}
        </div>
      )}
      <section className="report-filters" aria-label="Report filters">
        {dateReport && (
          <label>
            Date range
            <select
              value={value("preset") || "last30"}
              onChange={(e) =>
                change({ preset: e.target.value, start: "", end: "" })
              }
            >
              {presets.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        )}
        {((dateReport && value("preset") === "custom") ||
          id === "product-expiry") && (
          <>
            {input(
              "start",
              id === "product-expiry" ? "Expiry from" : "From",
              "date",
            )}
            {input(
              "end",
              id === "product-expiry" ? "Expiry through" : "Through",
              "date",
            )}
          </>
        )}
        {dateReport &&
          select("aggregation", "Group by", ["day", "week", "month", "year"])}
        {orderReport && (
          <>
            {select("source", "Order source", [
              ["website", "Website"],
              ["mobile", "Mobile application"],
              ["unknown", "Unrecorded"],
            ])}
            {select("fulfilment", "Fulfilment", ["delivery", "pickup"])}
          </>
        )}
        {[
          "orders",
          "delivery-pickup",
          "order-sources",
          "cancelled-rejected",
        ].includes(id) &&
          select(
            "status",
            "Order status",
            id === "cancelled-rejected"
              ? ["cancelled", "rejected"]
              : statusOptions,
          )}
        {["orders", "payments"].includes(id) && (
          <>
            {select("payment_status", "Payment status", [
              "unpaid",
              "paid",
              "simulated_paid",
              "failed",
              "refunded",
            ])}
            {select("payment_method", "Payment method", [
              "cash_on_delivery",
              "pay_at_pickup",
              "simulated_advance",
            ])}
          </>
        )}
        {(productReport || id === "category-performance") &&
          select(
            "category",
            "Category",
            (categories.data ?? []).map((c) => [c.name, c.name]),
          )}
        {productReport && (
          <>
            {input("product", "Product name or ID")}
            {id !== "product-expiry" &&
              select("availability", "Online availability", [
                "available",
                "unavailable",
                "inactive",
                "archived",
              ])}
          </>
        )}
        {id === "product-availability" &&
          select("variant_availability", "Variant availability", [
            ["all", "All available"],
            ["some", "Some available"],
            ["none", "None available"],
            ["no_variants", "No variants"],
          ])}
        {["low-selling-products", "customers"].includes(id) && (
          <>
            {input(
              "minimum",
              id === "customers" ? "Minimum orders" : "Minimum units",
              "number",
            )}
            {input(
              "maximum",
              id === "customers" ? "Maximum orders" : "Maximum units",
              "number",
            )}
          </>
        )}
        {id === "low-selling-products" &&
          input("threshold", "Low sales threshold (default 5)", "number")}
        {id === "customers" && (
          <>
            {select("customer_type", "Purchasing customer type", [
              "new",
              "returning",
            ])}
            {input("min_spending", "Minimum spending (minor units)", "number")}
            {input("max_spending", "Maximum spending (minor units)", "number")}
          </>
        )}
        {id === "orders" && input("customer", "Customer name or ID")}
        {id === "cancelled-rejected" &&
          select("reason", "Recorded reason", [
            ["Not recorded", "Not recorded"],
          ])}
        {id === "custom-cakes" && (
          <>
            {input("required_start", "Required from", "date")}
            {input("required_end", "Required through", "date")}
            {select("status", "Booking status", [
              "submitted",
              "under_review",
              "quoted",
              "accepted",
              "rejected",
              "cancelled",
            ])}
            {select("quotation", "Quotation", [
              "not_quoted",
              "sent",
              "accepted",
            ])}
            {input("flavour", "Flavour")}
            {select("fulfilment", "Fulfilment", ["delivery", "pickup"])}
          </>
        )}
        {id === "product-expiry" && (
          <>
            {select("expiry_window", "Expiry window", [
              ["expired", "Expired"],
              ["today", "Today"],
              ...[3, 7, 15, 30, 90].map((n) => [String(n), `Next ${n} days`]),
            ])}
            {select("batch_status", "Batch status", [
              "active",
              "sold_out",
              "removed",
              "resolved",
            ])}
          </>
        )}
        <button
          className="quiet"
          onClick={() => {
            window.history.pushState({}, "", `/reports/${id}`);
            onSearch("");
          }}
        >
          Reset filters
        </button>
      </section>
      <State query={q} />
      {data && (
        <>
          <p className="hint">
            {data.start} – {data.end} · {data.timezone}
            {id !== "sales-performance" &&
              ` · ${data.total.toLocaleString()} matching records`}
          </p>
          <div className="metrics report-metrics">
            {data.summary
              .filter(
                (s) =>
                  id !== "sales-performance" ||
                  s.label !== "Average completed order value",
              )
              .map((s) => (
                <div key={s.label}>
                  <p>{s.label}</p>
                  <strong>{s.value}</strong>
                </div>
              ))}
          </div>
          {id === "sales-performance" && (
            <SalesTrendCharts
              charts={data.charts}
              start={data.start}
              end={data.end}
              aggregation={value("aggregation") || "day"}
              currency={config.identity.currency}
            />
          )}
          {id !== "sales-performance" && data.charts.length > 0 && (
            <section className="report-chart-panel">
              <div className="toolbar">
                <h3>Report charts</h3>
                <label>
                  Chart
                  <select
                    value={Math.min(chartIndex, data.charts.length - 1)}
                    onChange={(e) => setChartIndex(Number(e.target.value))}
                  >
                    {data.charts.map((c, i) => (
                      <option value={i} key={i}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <ReportChart
                chart={
                  data.charts[Math.min(chartIndex, data.charts.length - 1)]!
                }
              />
            </section>
          )}
          {id === "product-expiry" && (
            <button onClick={() => setBatch({})}>Add expiry batch</button>
          )}
          {id !== "sales-performance" && (
            <>
              <div
                className="table-wrap report-table"
                role="region"
                aria-label={`${definition[1]} records`}
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      {data.columns.map((c) => (
                        <th
                          key={c.key}
                          aria-sort={
                            value("sort") === c.key
                              ? value("direction") === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            className="report-sort"
                            onClick={() =>
                              change({
                                sort: c.key,
                                direction:
                                  value("sort") === c.key &&
                                  value("direction") === "asc"
                                    ? "desc"
                                    : "asc",
                              })
                            }
                          >
                            {c.label}{" "}
                            <span aria-hidden="true">
                              {value("sort") === c.key
                                ? value("direction") === "asc"
                                  ? "↑"
                                  : "↓"
                                : "↕"}
                            </span>
                          </button>
                        </th>
                      ))}
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row, i) => (
                      <tr
                        key={
                          row.id ??
                          `${row.period ?? row.product ?? row.category ?? row.source}-${i}`
                        }
                      >
                        {data.columns.map((c) => (
                          <td data-label={c.label} key={c.key}>
                            <span
                              className={
                                c.key === "expiry_status"
                                  ? row.expiry_status === "Expired"
                                    ? "report-expired"
                                    : row.expiry_status?.includes("Expiring")
                                      ? "report-soon"
                                      : ""
                                  : ""
                              }
                            >
                              {row[c.key] === "unknown"
                                ? "Unrecorded"
                                : (row[c.key] ?? "Not recorded")}
                              {c.kind === "percent" && row[c.key] ? "%" : ""}
                            </span>
                          </td>
                        ))}
                        <td data-label="Action">
                          {row.href ? (
                            <a href={row.href}>
                              View{" "}
                              {id === "category-performance"
                                ? "products"
                                : "details"}
                            </a>
                          ) : id === "order-sources" ? (
                            <a
                              href={`/reports/orders?source=${row.source}&start=${data.start}&end=${data.end}&preset=custom`}
                            >
                              View orders
                            </a>
                          ) : id === "product-expiry" ? (
                            <div className="actions">
                              <button
                                className="quiet"
                                onClick={() => setBatch(row)}
                              >
                                Edit / resolve
                              </button>
                              {row.batch_status === "active" &&
                                Number(row.days_remaining) < 0 && (
                                  <button
                                    className="quiet"
                                    onClick={() => {
                                      void api
                                        .request(
                                          `/admin/analytics/batches/${row.id}/disable-online`,
                                          { method: "POST" },
                                        )
                                        .then(() => {
                                          void qc.invalidateQueries({
                                            queryKey: ["analytics"],
                                          });
                                        })
                                        .catch((e) => setError(message(e)));
                                    }}
                                  >
                                    Disable online availability
                                  </button>
                                )}
                            </div>
                          ) : row.id &&
                            [
                              "product-availability",
                              "low-selling-products",
                              "best-selling-products",
                              "customers",
                            ].includes(id) ? (
                            <button
                              className="quiet"
                              onClick={() =>
                                setRecord({
                                  kind:
                                    id === "customers" ? "customer" : "product",
                                  id: row.id!,
                                })
                              }
                            >
                              View details
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.rows.length && (
                  <p className="empty">
                    No matching records. Adjust or reset the filters.
                  </p>
                )}
              </div>
              <div className="report-pagination">
                <span>
                  {data.total.toLocaleString()} records · Page {data.page} of{" "}
                  {Math.max(1, Math.ceil(data.total / data.page_size))}
                </span>
                <label>
                  Rows per page
                  <select
                    value={data.page_size}
                    onChange={(e) => change({ page_size: e.target.value })}
                  >
                    {[10, 25, 50, 100].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <button
                  className="quiet"
                  disabled={data.page <= 1}
                  onClick={() => change({ page: String(data.page - 1) })}
                >
                  Previous
                </button>
                <button
                  className="quiet"
                  disabled={data.page * data.page_size >= data.total}
                  onClick={() => change({ page: String(data.page + 1) })}
                >
                  Next
                </button>
              </div>
            </>
          )}
        </>
      )}
      {batch && (
        <BatchEditor
          row={batch}
          close={() => setBatch(null)}
          saved={() => {
            setBatch(null);
            void qc.invalidateQueries({ queryKey: ["analytics"] });
          }}
        />
      )}
      {record && (
        <RecordDetails
          record={record}
          close={() => setRecord(null)}
          config={config}
        />
      )}
    </div>
  );
}

function ReportChart({ chart }: { chart: components["ReportChart"] }) {
  const values = chart.values.map((v) => Number(v) || 0),
    max = Math.max(...values, 1);
  if (!values.some((v) => v > 0))
    return <p>No chart data for the selected filters.</p>;
  const total = values.reduce((sum, v) => sum + Math.max(v, 0), 0);
  let offset = 0;
  const palette = values.map((_, i) =>
    i === 0
      ? "var(--primary)"
      : i === 1
        ? "var(--secondary)"
        : `color-mix(in srgb, var(--primary) ${Math.max(15, 90 - i * 12)}%, var(--surface))`,
  );
  const gradient = values
    .map((v, i) => {
      const from = offset;
      offset += (Math.max(v, 0) / total) * 100;
      return `${palette[i]} ${from}% ${offset}%`;
    })
    .join(",");
  // Geometry only; monetary calculations and labels are supplied by the backend.
  return (
    <figure className="report-chart">
      <figcaption>
        {chart.title}
        {chart.unit ? ` (${chart.unit})` : ""}
      </figcaption>
      {chart.kind === "donut" && (
        <div className="status-chart-layout">
          <div
            className="status-doughnut"
            style={{ background: `conic-gradient(${gradient})` }}
            role="img"
            aria-label={chart.title}
          >
            <div>
              <strong>{total.toLocaleString()}</strong>
              <span>Total records</span>
            </div>
          </div>
          <ul className="analytics-legend">
            {chart.labels.map((label, i) => (
              <li key={i}>
                <span
                  className="analytics-dot"
                  style={{ background: palette[i] }}
                />
                <span>{title(label)}</span>
                <strong>
                  {chart.values[i]}{" "}
                  <small>
                    ({(((values[i] ?? 0) / total) * 100).toFixed(1)}%)
                  </small>
                </strong>
              </li>
            ))}
          </ul>
        </div>
      )}
      {chart.kind === "line" ? (
        <svg viewBox="0 0 800 180" role="img" aria-label={chart.title}>
          <polyline
            fill="none"
            stroke="var(--primary)"
            strokeWidth="3"
            points={values
              .map(
                (v, i) =>
                  `${20 + (i * 760) / Math.max(values.length - 1, 1)},${160 - (v / max) * 140}`,
              )
              .join(" ")}
          />
          {values.map((v, i) => (
            <circle
              key={i}
              cx={20 + (i * 760) / Math.max(values.length - 1, 1)}
              cy={160 - (v / max) * 140}
              r="3"
              fill="var(--primary)"
            >
              <title>
                {chart.labels[i]}: {chart.values[i]} {chart.unit}
              </title>
            </circle>
          ))}
        </svg>
      ) : null}
      <div
        className={`report-chart-data ${chart.kind === "donut" ? "report-chart-data-hidden" : ""}`}
      >
        {chart.labels.map((label, i) => (
          <div className="chart-row" key={i}>
            <span>{title(label)}</span>
            <meter
              aria-label={label}
              min={0}
              max={max}
              value={Math.max(values[i] ?? 0, 0)}
            />
            <strong title={chart.unit}>{chart.values[i]}</strong>
          </div>
        ))}
      </div>
    </figure>
  );
}

function BatchEditor({
  row,
  close,
  saved,
}: {
  row: Record<string, string | null>;
  close: () => void;
  saved: () => void;
}) {
  const [draft, setDraft] = useState<Batch>({
    product_id: row.product_id ?? "",
    variant_id: row.variant_id ?? null,
    batch_identifier: row.batch_identifier ?? "",
    manufacture_date: row.manufacture_date ?? null,
    expiry_date: row.expiry_date ?? "",
    status: (row.batch_status as Batch["status"]) ?? "active",
    notes: row.notes ?? "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const products = useQuery({
    queryKey: ["expiry-products"],
    queryFn: () => api.adminProducts("page_size=100"),
  });
  const variants = useQuery({
    queryKey: ["expiry-variants", draft.product_id],
    queryFn: () => api.adminVariants(draft.product_id),
    enabled: !!draft.product_id,
  });
  return (
    <Modal
      title={row.id ? "Edit expiry batch" : "Add expiry batch"}
      close={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          void api
            .request(`/admin/analytics/batches/${row.id ?? "create"}`, {
              method: row.id ? "PUT" : "POST",
              body: JSON.stringify(draft),
            })
            .then(saved)
            .catch((e) => setError(message(e)))
            .finally(() => setBusy(false));
        }}
      >
        <p className="hint">
          Manually maintained physical batches. Active batches are not a
          guarantee of sellable stock. Resolve a batch or disable online
          availability when expired.
        </p>
        <label>
          Product
          <select
            required
            value={draft.product_id}
            onChange={(e) =>
              setDraft({
                ...draft,
                product_id: e.target.value,
                variant_id: null,
              })
            }
          >
            <option value="">Select product</option>
            {products.data?.items.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Product ID (for products outside the first 100)
          <input
            required
            value={draft.product_id}
            onChange={(e) =>
              setDraft({
                ...draft,
                product_id: e.target.value,
                variant_id: null,
              })
            }
          />
        </label>
        <label>
          Variant (optional)
          <select
            value={draft.variant_id ?? ""}
            onChange={(e) =>
              setDraft({ ...draft, variant_id: e.target.value || null })
            }
          >
            <option value="">Whole product</option>
            {variants.data?.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Batch identifier
          <input
            required
            maxLength={120}
            value={draft.batch_identifier}
            onChange={(e) =>
              setDraft({ ...draft, batch_identifier: e.target.value })
            }
          />
        </label>
        <label>
          Manufacture date
          <input
            type="date"
            value={draft.manufacture_date ?? ""}
            onChange={(e) =>
              setDraft({ ...draft, manufacture_date: e.target.value || null })
            }
          />
        </label>
        <label>
          Expiry date
          <input
            required
            type="date"
            value={draft.expiry_date}
            onChange={(e) =>
              setDraft({ ...draft, expiry_date: e.target.value })
            }
          />
        </label>
        <label>
          Batch status
          <select
            value={draft.status}
            onChange={(e) =>
              setDraft({ ...draft, status: e.target.value as Batch["status"] })
            }
          >
            {["active", "sold_out", "removed", "resolved"].map((s) => (
              <option key={s} value={s}>
                {title(s)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Notes
          <textarea
            maxLength={2000}
            value={draft.notes}
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>Save batch</button>
      </form>
    </Modal>
  );
}

function RecordDetails({
  record,
  close,
  config,
}: {
  record: { kind: "product" | "customer"; id: string };
  close: () => void;
  config: BusinessConfig;
}) {
  const q = useQuery<
    components["AdminCustomerDetail"] | components["ProductResponse"]
  >({
    queryKey: ["report-record", record],
    queryFn: () =>
      record.kind === "customer"
        ? api.adminCustomer(record.id)
        : api.request<components["ProductResponse"]>(
            `/admin/products/${record.id}`,
          ),
  });
  return (
    <Modal
      title={
        record.kind === "customer" ? "Customer details" : "Product details"
      }
      close={close}
    >
      <State query={q} />
      {q.data && (
        <>
          <dl>
            {Object.entries(q.data)
              .filter(
                ([k, v]) =>
                  [
                    "name",
                    "email",
                    "phone",
                    "price_minor",
                    "active",
                    "available",
                    "description",
                  ].includes(k) && typeof v !== "object",
              )
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{title(k)}</dt>
                  <dd>
                    {k === "price_minor"
                      ? `${config.identity.currency} minor units: ${v}`
                      : String(v)}
                  </dd>
                </div>
              ))}
          </dl>
          <a
            href={
              record.kind === "customer"
                ? `/customers?customer=${record.id}`
                : `/products?product=${record.id}`
            }
          >
            Open {record.kind} management
          </a>
        </>
      )}
    </Modal>
  );
}
