// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { calendarBuckets, SalesTrendCharts } from "./sales-trend-charts";

afterEach(cleanup);
it("plots sparse backend observations without dropping single-point or zero-sales periods", () => {
  const { container } = render(
    <SalesTrendCharts
      start="2026-12-01"
      end="2026-12-03"
      aggregation="day"
      currency="PKR"
      charts={[
        {
          title: "Completed revenue · PKR",
          kind: "line",
          labels: ["2026-12-02"],
          values: ["12345"],
          unit: "PKR minor units",
        },
        {
          title: "Orders placed by period",
          kind: "bar",
          labels: ["2026-12-02"],
          values: ["3"],
          unit: "Orders placed",
        },
      ]}
    />,
  );
  expect(container.querySelectorAll("circle")).toHaveLength(3);
  expect(container.querySelector("polyline")?.getAttribute("points")).toContain(
    ",44",
  );
  expect(container.querySelectorAll("rect")).toHaveLength(3);
  expect(screen.getByText("2026-12-02: 12345 PKR minor units")).toBeTruthy();
  expect(screen.getByText("2026-12-01: 0 orders")).toBeTruthy();
});
it("keeps both plots visible when no activity is recorded", () => {
  render(
    <SalesTrendCharts
      charts={[]}
      start="2026-12-01"
      end="2026-12-01"
      aggregation="day"
      currency="PKR"
    />,
  );
  expect(screen.getAllByRole("img")).toHaveLength(2);
  expect(
    screen.getByText("No completed sales in this date range."),
  ).toBeTruthy();
  expect(screen.getByText("No orders placed in this date range.")).toBeTruthy();
  expect(calendarBuckets("2026-12-01", "2026-12-31", "week")[0]).toBe(
    "2026-11-30",
  );
});
