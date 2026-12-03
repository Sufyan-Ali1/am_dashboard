// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { components } from "@retail/types";
import {
  CakeBuilder,
  cakeSelectionComplete,
  emptyCakeSelection,
  CakePriceBreakdown,
} from "./cake-builder";

afterEach(cleanup);
const catalog: components["CakePricingResponse"] = {
  version: 3,
  currency: "PKR",
  exponent: 2,
  pricing: {
    enabled: true,
    sizes: [{ id: "1lb", name: "1 pound", price_minor: 90000, active: true }],
    flavours: [
      { id: "vanilla", name: "Vanilla", price_minor: 0, active: true },
    ],
    groups: [
      {
        id: "filling",
        name: "Filling",
        active: true,
        required: true,
        selection: "single",
        options: [
          { id: "cream", name: "Cream", price_minor: 0, active: true },
          {
            id: "chocolate",
            name: "Chocolate filling",
            price_minor: 10000,
            active: true,
          },
        ],
      },
      {
        id: "decor",
        name: "Decorations",
        active: true,
        required: false,
        selection: "multiple",
        options: [
          { id: "topper", name: "Topper", price_minor: 20000, active: true },
        ],
      },
    ],
  },
};
it("requires a size, flavour and required group, replaces single choices and toggles extras", () => {
  let selected = emptyCakeSelection;
  function Form() {
    const [selection, setSelection] = useState(emptyCakeSelection);
    selected = selection;
    return (
      <CakeBuilder
        catalog={catalog}
        selection={selection}
        onChange={setSelection}
        pending={false}
        onRetry={() => {}}
      />
    );
  }
  render(<Form />);
  expect(cakeSelectionComplete(catalog, selected)).toBe(false);
  fireEvent.change(screen.getByLabelText("Cake size"), {
    target: { value: "1lb" },
  });
  fireEvent.change(screen.getByLabelText("Flavour"), {
    target: { value: "vanilla" },
  });
  expect(cakeSelectionComplete(catalog, selected)).toBe(false);
  fireEvent.change(screen.getByLabelText("Filling"), {
    target: { value: "cream" },
  });
  expect(cakeSelectionComplete(catalog, selected)).toBe(true);
  fireEvent.change(screen.getByLabelText("Filling"), {
    target: { value: "chocolate" },
  });
  expect(selected.extras).toEqual([
    { group_id: "filling", option_id: "chocolate" },
  ]);
  fireEvent.click(screen.getByRole("checkbox", { name: /Topper/ }));
  expect(selected.extras).toHaveLength(2);
  fireEvent.click(screen.getByRole("checkbox", { name: /Topper/ }));
  expect(selected.extras).toHaveLength(1);
});
it("shows the server estimate and separates it from a final quotation", () => {
  render(
    <CakePriceBreakdown
      estimate={{
        version: 3,
        currency: "KWD",
        exponent: 3,
        subtotal_minor: 900001,
        delivery_minor: 1000,
        total_minor: 901001,
        generated_at: "2026-12-01T00:00:00Z",
        lines: [
          {
            kind: "size",
            group: "Cake size",
            option_id: "1lb",
            name: "1 pound",
            price_minor: 900001,
          },
        ],
      }}
    />,
  );
  expect(screen.getByText(/901.001/)).toBeTruthy();
  expect(screen.getByText(/Final price will be confirmed/)).toBeTruthy();
});
