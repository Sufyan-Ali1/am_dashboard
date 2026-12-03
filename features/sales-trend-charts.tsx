"use client";

import type { components } from "@retail/types";

type Chart = components["ReportChart"];

// Date-only calendar buckets: missing observations mean zero recorded activity,
// not invented sales. Monetary strings are copied unchanged from the API.
export function calendarBuckets(
  start: string,
  end: string,
  aggregation: string,
) {
  const day = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  if (aggregation === "week")
    day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  if (aggregation === "month" || aggregation === "year") day.setUTCDate(1);
  if (aggregation === "year") day.setUTCMonth(0);
  const buckets: string[] = [];
  while (day <= last && buckets.length < 3661) {
    buckets.push(day.toISOString().slice(0, 10));
    if (aggregation === "year") day.setUTCFullYear(day.getUTCFullYear() + 1);
    else if (aggregation === "month") day.setUTCMonth(day.getUTCMonth() + 1);
    else day.setUTCDate(day.getUTCDate() + (aggregation === "week" ? 7 : 1));
  }
  return buckets;
}

export function SalesTrendCharts({
  charts,
  start,
  end,
  aggregation,
  currency,
}: {
  charts: Chart[];
  start: string;
  end: string;
  aggregation: string;
  currency: string;
}) {
  const labels = calendarBuckets(start, end, aggregation);
  const revenue = charts.filter((c) => c.kind === "line");
  const orders = charts.find((c) => c.title === "Orders placed by period");
  const series: Chart[] = [
    ...(revenue.length
      ? revenue
      : [
          {
            title: `Completed revenue · ${currency}`,
            kind: "line" as const,
            labels: [],
            values: [],
            unit: `${currency} minor units`,
          },
        ]),
    orders ?? {
      title: "Orders placed by period",
      kind: "bar",
      labels: [],
      values: [],
      unit: "Orders placed",
    },
  ];
  return (
    <div className="sales-trend-grid">
      {series.map((chart, i) => {
        const observations = new Map(
          chart.labels.map((label, index) => [
            label,
            chart.values[index] ?? "0",
          ]),
        );
        return (
          <Trend
            key={`${chart.title}-${i}`}
            chart={chart}
            labels={labels}
            values={labels.map((label) => observations.get(label) ?? "0")}
          />
        );
      })}
    </div>
  );
}

function Trend({
  chart,
  labels,
  values,
}: {
  chart: Chart;
  labels: string[];
  values: string[];
}) {
  const numbers = values.map((value) => Number(value) || 0);
  const max = Math.max(...numbers, 2);
  const x = (i: number) => 60 + ((i + 0.5) * 700) / Math.max(labels.length, 1);
  const y = (value: number) => 224 - (value / max) * 180;
  const dateLabel = (date: string) =>
    new Intl.DateTimeFormat("en", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`));
  return (
    <section className="report-chart-panel sales-trend-panel">
      <h2>{chart.title}</h2>
      <p className="sales-chart-unit">{chart.unit}</p>
      <svg
        className="sales-trend-svg"
        viewBox="0 0 800 275"
        role="img"
        aria-label={`${chart.title}, ${startLabel(labels)}. ${numbers.some((n) => n > 0) ? "Recorded activity" : "Zero recorded activity"}.`}
      >
        {[0, 0.5, 1].map((ratio) => (
          <g key={ratio}>
            <line
              x1="60"
              x2="760"
              y1={y(max * ratio)}
              y2={y(max * ratio)}
              className="sales-grid-line"
            />
            <text x="49" y={y(max * ratio) + 4} textAnchor="end">
              {Math.round(max * ratio).toLocaleString()}
            </text>
          </g>
        ))}
        {chart.kind === "line" ? (
          <>
            <polyline
              points={numbers.map((n, i) => `${x(i)},${y(n)}`).join(" ")}
              className="sales-revenue-line"
            />
            {numbers.map((n, i) => (
              <circle
                key={labels[i]}
                cx={x(i)}
                cy={y(n)}
                r={labels.length > 90 ? 2 : 3.5}
                className="sales-revenue-point"
              >
                <title>
                  {labels[i]}: {values[i]} {chart.unit}
                </title>
              </circle>
            ))}
          </>
        ) : (
          numbers.map((n, i) => (
            <rect
              key={labels[i]}
              x={x(i) - Math.min(24, 500 / labels.length) / 2}
              y={y(n)}
              width={Math.min(24, 500 / labels.length)}
              height={Math.max(n > 0 ? 2 : 0, 224 - y(n))}
              rx="2"
              className="sales-order-bar"
            >
              <title>
                {labels[i]}: {values[i]} orders
              </title>
            </rect>
          ))
        )}
        {labels.map((label, i) =>
          i === 0 ||
          i === labels.length - 1 ||
          i === Math.floor(labels.length / 2) ? (
            <text key={label} x={x(i)} y="252" textAnchor="middle">
              {dateLabel(label)}
            </text>
          ) : null,
        )}
      </svg>
      {!numbers.some((n) => n > 0) && (
        <p className="sales-chart-empty">
          {chart.kind === "line"
            ? "No completed sales in this date range."
            : "No orders placed in this date range."}
        </p>
      )}
    </section>
  );
}

function startLabel(labels: string[]) {
  return labels.length
    ? `${labels[0]} to ${labels.at(-1)}`
    : "Selected date range";
}
