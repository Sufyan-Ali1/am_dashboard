"use client";

import { useId, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { components } from "@retail/types";
import { api, exactMoney, title } from "./common";
import { Icon } from "./icons";
import { State } from "./ui";

type Report = components["SalesReport"];
type Currency = { currency: string; exponent: number };
const statusNames: Record<string, string> = {
  pending_confirmation: "Pending",
  ready_for_pickup: "Ready for pickup",
  out_for_delivery: "Out for delivery",
};
const colors = [
  "#e9b94f",
  "#cc7c7c",
  "#9256b1",
  "#5a80cf",
  "#76ab57",
  "var(--primary)",
  "#9b9da8",
  "#6e727c",
];
const statusOrder = [
  "pending_confirmation",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "out_for_delivery",
  "completed",
  "rejected",
  "cancelled",
];
const totalOf = (values: Record<string, number>) =>
  Object.values(values).reduce((sum, count) => sum + count, 0);
const percent = (value: number, total: number) =>
  total ? ((value / total) * 100).toFixed(1) : "0.0";
const ratio = (value: string, max: bigint) =>
  max > 0n ? Number((BigInt(value) * 10000n) / max) / 100 : 0;
const dayLabel = (day: string) =>
  new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T12:00:00Z`));
function compact(minor: bigint, exponent: number) {
  const base = 10n ** BigInt(exponent);
  for (const [scale, suffix] of [
    [1000000000000n, "T"],
    [1000000000n, "B"],
    [1000000n, "M"],
    [1000n, "K"],
  ] as const) {
    if (minor >= scale * base) {
      const n = (minor * 10n) / (scale * base);
      return `${n / 10n}${n % 10n ? `.${n % 10n}` : ""}${suffix}`;
    }
  }
  return (minor / base).toLocaleString();
}
function Card({
  heading,
  icon,
  children,
  className = "",
  action,
}: {
  heading: string;
  icon: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  const id = useId();
  return (
    <section className={`analytics-card ${className}`} aria-labelledby={id}>
      <div className="analytics-heading">
        <h2 id={id}>
          <Icon name={icon} />
          {heading}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
function Empty({ children }: { children: ReactNode }) {
  return <div className="analytics-empty">{children}</div>;
}

export function StatusChart({
  statuses,
}: {
  statuses: Record<string, number>;
}) {
  const total = totalOf(statuses);
  const entries = statusOrder
    .filter((key) => (statuses[key] ?? 0) > 0)
    .map((key) => [key, statuses[key]!] as const);
  let offset = 0;
  const gradient = entries
    .map(([key, count]) => {
      const from = offset;
      offset += (count / total) * 100;
      return `${colors[statusOrder.indexOf(key)]} ${from}% ${offset}%`;
    })
    .join(",");
  return (
    <Card heading="Order Status Breakdown" icon="Products">
      {total ? (
        <div className="status-chart-layout">
          <div
            className="status-doughnut"
            style={{ background: `conic-gradient(${gradient})` }}
            aria-hidden="true"
          >
            <div>
              <strong>{total.toLocaleString()}</strong>
              <span>Total orders</span>
            </div>
          </div>
          <ul className="analytics-legend">
            {entries.map(([key, count]) => (
              <li key={key}>
                <span
                  className="analytics-dot"
                  style={{ background: colors[statusOrder.indexOf(key)] }}
                />
                <span>{statusNames[key] ?? title(key)}</span>
                <strong>
                  {count.toLocaleString()}{" "}
                  <small>({percent(count, total)}%)</small>
                </strong>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <Empty>No online orders in this period.</Empty>
      )}
    </Card>
  );
}
function Distribution({
  heading,
  icon,
  values,
  labels,
  note,
}: {
  heading: string;
  icon: string;
  values: Record<string, number>;
  labels: Record<string, string>;
  note?: string;
}) {
  const total = totalOf(values);
  const entries = Object.entries(values).filter(([, count]) => count > 0);
  return (
    <Card heading={heading} icon={icon}>
      {total ? (
        <>
          <div className="distribution-bar" aria-hidden="true">
            {entries.map(([key, count], index) => (
              <span
                key={key}
                style={{
                  flex: count,
                  background: index === 0 ? "var(--primary)" : "#d6a44e",
                }}
              >
                {percent(count, total)}%
              </span>
            ))}
          </div>
          <ul className="analytics-legend distribution-legend">
            {entries.map(([key, count], index) => (
              <li key={key}>
                <span
                  className="analytics-dot"
                  style={{
                    background: index === 0 ? "var(--primary)" : "#d6a44e",
                  }}
                />
                <span>{labels[key] ?? title(key)}</span>
                <strong>
                  {count.toLocaleString()} orders{" "}
                  <small>({percent(count, total)}%)</small>
                </strong>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty>No online orders in this period.</Empty>
      )}
      {note && <p className="analytics-note">{note}</p>}
    </Card>
  );
}
function SalesTrend({
  report,
  currency,
}: {
  report: Report;
  currency: Currency | undefined;
}) {
  const gradient = useId();
  const [activeDay, setActiveDay] = useState<string | null>(null);
  if (!currency) return <Empty>No completed sales in this period.</Empty>;
  const values = report.series.map(
    (day) =>
      day.revenue.find(
        (amount) =>
          amount.currency === currency.currency &&
          amount.exponent === currency.exponent,
      )?.minor ?? "0",
  );
  const peak = values.reduce(
    (max, value) => (BigInt(value) > max ? BigInt(value) : max),
    0n,
  );
  const points = values.map((value, index) => ({
    x: 90 + (index / Math.max(values.length - 1, 1)) * 790,
    y: 210 - ratio(value, peak) * 1.7,
  }));
  const path = points
    .map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`)
    .join(" ");
  const selected = Math.max(
    0,
    report.series.findIndex((day) => day.day === activeDay),
  );
  const current = activeDay ? selected : Math.max(0, report.series.length - 1);
  return (
    <>
      <div className="trend-summary">
        <span>Completed online sales · {currency.currency}</span>
        <strong>
          {report.series[current] && dayLabel(report.series[current].day)}{" "}
          <span>
            {exactMoney(
              values[current] ?? "0",
              currency.currency,
              currency.exponent,
            )}
          </span>
        </strong>
      </div>
      <svg
        className="trend-chart"
        viewBox="0 0 920 260"
        role="group"
        aria-label={`Daily completed sales in ${currency.currency}`}
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((tick) => (
          <g key={tick}>
            <line
              x1="90"
              x2="880"
              y1={210 - tick * 42.5}
              y2={210 - tick * 42.5}
              className="chart-gridline"
            />
            <text x="78" y={214 - tick * 42.5} textAnchor="end">
              {compact((peak * BigInt(tick)) / 4n, currency.exponent)}
            </text>
          </g>
        ))}
        {points.length > 0 && (
          <>
            <path
              d={`${path} L${points.at(-1)!.x},210 L90,210 Z`}
              fill={`url(#${gradient})`}
            />
            <path
              d={path}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </>
        )}
        {points.map((point, index) => {
          const day = report.series[index]!;
          const label = exactMoney(
            values[index]!,
            currency.currency,
            currency.exponent,
          );
          const show =
            values.length <= 7 ||
            index % 5 === 0 ||
            index === values.length - 1;
          return (
            <g key={day.day}>
              {show && (
                <text x={point.x} y="242" textAnchor="middle">
                  {dayLabel(day.day)}
                </text>
              )}
              <circle
                cx={point.x}
                cy={point.y}
                r={values.length <= 7 ? 5 : 3}
                fill="var(--surface)"
                stroke="var(--primary)"
                strokeWidth="2"
                tabIndex={0}
                aria-label={`${dayLabel(day.day)}: ${label}`}
                onFocus={() => setActiveDay(day.day)}
                onMouseEnter={() => setActiveDay(day.day)}
              >
                <title>
                  {dayLabel(day.day)}: {label}
                </title>
              </circle>
              {values.length <= 7 && (
                <text
                  x={point.x}
                  y={point.y - 14}
                  textAnchor="middle"
                  className="chart-point-label"
                >
                  {compact(BigInt(values[index]!), currency.exponent)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <details className="analytics-data">
        <summary>View daily amounts</summary>
        <ul>
          {report.series.map((day, index) => (
            <li key={day.day}>
              <span>{dayLabel(day.day)}</span>
              <strong>
                {exactMoney(
                  values[index]!,
                  currency.currency,
                  currency.exponent,
                )}
              </strong>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}
function BestSellers({
  report,
  currency,
}: {
  report: Report;
  currency: Currency | undefined;
}) {
  const products = report.best_sellers
    .filter(
      (product) =>
        product.currency === currency?.currency &&
        product.exponent === currency?.exponent,
    )
    .slice(0, 5);
  const max = Math.max(1, ...products.map((product) => product.quantity));
  return (
    <Card
      heading="Best-Selling Products"
      icon="Reports"
      className="best-sellers-card"
    >
      {products.length ? (
        <>
          <p className="best-sellers-description">
            Your most popular products by units sold.
          </p>
          <div className="ranking-columns" aria-hidden="true">
            <span>Product</span>
            <span>Units sold</span>
          </div>
          <ol
            className="product-ranking"
            aria-label="Best-selling products by units sold"
          >
            {products.map((product, index) => (
              <li key={`${product.product_id}-${index}`}>
                <span className="product-rank" aria-label={`Rank ${index + 1}`}>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="ranked-product">
                  <div className="ranked-product-heading">
                    <span>{product.description}</span>
                    <strong
                      aria-label={`${product.quantity.toLocaleString()} units sold`}
                    >
                      {product.quantity.toLocaleString()}
                    </strong>
                  </div>
                  <div className="product-sales-track" aria-hidden="true">
                    <span
                      style={{ width: `${(product.quantity / max) * 100}%` }}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <div className="best-sellers-footer">
            <span>
              {products.length} {products.length === 1 ? "product" : "products"}{" "}
              ranked
            </span>
            <span>Completed orders only</span>
          </div>
        </>
      ) : (
        <Empty>No completed product sales in this period.</Empty>
      )}
    </Card>
  );
}
function CategoryChart({
  report,
  currency,
}: {
  report: Report;
  currency: Currency | undefined;
}) {
  const categories = report.category_sales
    .filter(
      (item) =>
        item.currency === currency?.currency &&
        item.exponent === currency?.exponent,
    )
    .sort((a, b) =>
      BigInt(a.revenue_minor) > BigInt(b.revenue_minor)
        ? -1
        : BigInt(a.revenue_minor) < BigInt(b.revenue_minor)
          ? 1
          : a.name.localeCompare(b.name),
    );
  const top = categories.slice(0, 4);
  if (categories.length > 4)
    top.push({
      category_id: "other",
      name: "Other categories",
      currency: currency!.currency,
      exponent: currency!.exponent,
      revenue_minor: categories
        .slice(4)
        .reduce((sum, value) => sum + BigInt(value.revenue_minor), 0n)
        .toString(),
    });
  const peak = top.reduce(
    (max, item) =>
      BigInt(item.revenue_minor) > max ? BigInt(item.revenue_minor) : max,
    0n,
  );
  return (
    <Card heading="Sales by Category" icon="Categories">
      {top.length && currency ? (
        <>
          <p className="chart-axis-caption">
            Product sales · {currency.currency}
          </p>
          <ul className="category-columns">
            {top.map((category, index) => (
              <li
                key={category.category_id ?? "uncategorised"}
                title={`${category.name}: ${exactMoney(category.revenue_minor, currency.currency, currency.exponent)}`}
              >
                <strong>
                  {exactMoney(
                    category.revenue_minor,
                    currency.currency,
                    currency.exponent,
                  )}
                </strong>
                <div>
                  <span
                    style={{
                      height: `${ratio(category.revenue_minor, peak)}%`,
                      background: index < 2 ? "var(--primary)" : "#d6a44e",
                    }}
                  />
                </div>
                <span>{category.name}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty>No completed category sales in this period.</Empty>
      )}
      <p className="analytics-note">
        Current product categories · Delivery charges excluded
      </p>
    </Card>
  );
}
export function OverviewInsights({
  statuses,
  fulfilment = {},
  owner,
}: {
  statuses: Record<string, number>;
  fulfilment?: Record<string, number>;
  owner: boolean;
}) {
  const [days, setDays] = useState<7 | 30>(7);
  const [selectedCurrency, setSelectedCurrency] = useState("");
  const q = useQuery({
    queryKey: ["overview-analytics", days],
    queryFn: () => api.reports(`days=${days}`),
    enabled: owner,
  });
  if (!owner)
    return (
      <div className="overview-analytics">
        <StatusChart statuses={statuses} />
        <Distribution
          heading="Fulfilment Breakdown"
          icon="Delivery and Pickup"
          values={fulfilment}
          labels={{ delivery: "Home delivery", pickup: "Store pickup" }}
        />
      </div>
    );
  const report = q.data;
  const currencyKey = (amount: Currency) =>
    `${amount.currency}:${amount.exponent}`;
  const currencies = report?.revenue ?? [];
  const currency =
    currencies.find((amount) => currencyKey(amount) === selectedCurrency) ??
    currencies[0];
  return (
    <div className="overview-analytics">
      <Card
        heading="Online Sales Trend"
        icon="Reports"
        className="sales-trend-card"
        action={
          <div className="trend-controls">
            {currencies.length > 1 && (
              <select
                aria-label="Analytics currency"
                value={currency ? currencyKey(currency) : ""}
                onChange={(event) => setSelectedCurrency(event.target.value)}
              >
                {currencies.map((amount) => (
                  <option key={currencyKey(amount)} value={currencyKey(amount)}>
                    {amount.currency}
                    {currencies.some(
                      (other) =>
                        other.currency === amount.currency &&
                        other.exponent !== amount.exponent,
                    )
                      ? ` (${amount.exponent} decimals)`
                      : ""}
                  </option>
                ))}
              </select>
            )}
            <div className="chart-period" aria-label="Analytics period">
              {([7, 30] as const).map((value) => (
                <button
                  key={value}
                  aria-pressed={days === value}
                  onClick={() => setDays(value)}
                >
                  {value} Days
                </button>
              ))}
            </div>
          </div>
        }
      >
        <State query={q} />
        {report && (
          <>
            <p className="analytics-period-note">
              {dayLabel(report.start)} – {dayLabel(report.end)} ·{" "}
              {report.timezone}
            </p>
            <SalesTrend report={report} currency={currency} />
          </>
        )}
      </Card>
      {report && (
        <>
          <StatusChart statuses={report.statuses} />
          <BestSellers report={report} currency={currency} />
          <CategoryChart report={report} currency={currency} />
          <div className="analytics-stack">
            <Distribution
              heading="Fulfilment Breakdown"
              icon="Delivery and Pickup"
              values={report.fulfilment}
              labels={{ delivery: "Home delivery", pickup: "Store pickup" }}
            />
            <Distribution
              heading="Order Sources"
              icon="Branding and Appearance"
              values={report.sources}
              labels={{ untracked: "Untracked" }}
              note="Order sources are not recorded for existing orders."
            />
          </div>
        </>
      )}
    </div>
  );
}
