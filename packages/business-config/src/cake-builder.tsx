"use client";
import { useQuery } from "@tanstack/react-query";
import type { components } from "@retail/types";
import type { createApiClient } from "@retail/api-client";
import { formatMoney } from "@retail/utils";

type Selection = components["CakeSelection"];
type Catalog = components["CakePricingResponse"];
type Estimate = components["CakeEstimate"];
export const emptyCakeSelection: Selection = {
  size_id: "",
  flavour_id: "",
  extras: [],
};
export function cakeSelectionComplete(catalog: Catalog, selection: Selection) {
  return (
    !!selection.size_id &&
    !!selection.flavour_id &&
    (catalog.pricing.groups ?? [])
      .filter((g) => g.active && g.required)
      .every((g) => selection.extras?.some((e) => e.group_id === g.id))
  );
}
export function useCakeEstimate(
  client: ReturnType<typeof createApiClient>,
  catalog: Catalog | undefined,
  selection: Selection,
  fulfilment: "pickup" | "delivery",
  areaId?: string,
) {
  return useQuery({
    queryKey: [
      "cake-estimate",
      catalog?.version,
      selection,
      fulfilment,
      areaId,
    ],
    queryFn: () =>
      client.cakeEstimate({
        selection: { ...selection, expected_version: catalog!.version },
        fulfilment,
        delivery_area_id: fulfilment === "delivery" ? areaId : null,
      }),
    enabled:
      !!catalog?.pricing.enabled &&
      cakeSelectionComplete(catalog, selection) &&
      (fulfilment !== "delivery" || !!areaId),
    retry: false,
  });
}
export function CakePriceBreakdown({
  estimate,
  locale = "en",
  heading = "Estimated price",
}: {
  estimate: Estimate;
  locale?: string;
  heading?: string;
}) {
  const money = (n: number) =>
    formatMoney(n, estimate.currency, locale, estimate.exponent);
  return (
    <div className="cake-price-breakdown">
      <h3>{heading}</h3>
      <dl>
        {estimate.lines.map((line, i) => (
          <div key={`${line.option_id}-${i}`}>
            <dt>
              {line.group}: {line.name}
            </dt>
            <dd>{money(line.price_minor)}</dd>
          </div>
        ))}
        <div>
          <dt>Delivery</dt>
          <dd>{money(estimate.delivery_minor)}</dd>
        </div>
        <div className="cake-estimate-total">
          <dt>Estimated total</dt>
          <dd>{money(estimate.total_minor)}</dd>
        </div>
      </dl>
      <p>
        Final price will be confirmed after reviewing your design. We may call
        you to discuss details and agree any additional charges.
      </p>
    </div>
  );
}
export function CakeBuilder({
  catalog,
  selection,
  onChange,
  estimate,
  pending,
  error,
  onRetry,
  locale = "en",
}: {
  catalog: Catalog;
  selection: Selection;
  onChange: (s: Selection) => void;
  estimate?: Estimate;
  pending: boolean;
  error?: string;
  onRetry: () => void;
  locale?: string;
}) {
  const money = (n: number) =>
    formatMoney(n, catalog.currency, locale, catalog.exponent);
  const groups = catalog.pricing.groups ?? [];
  function choose(
    group: string,
    option: string,
    multiple: boolean,
    checked: boolean,
  ) {
    const previous = selection.extras ?? [];
    const remaining = previous.filter(
      (e) => e.group_id !== group || (multiple && e.option_id !== option),
    );
    onChange({
      ...selection,
      extras: checked
        ? [...remaining, { group_id: group, option_id: option }]
        : remaining,
    });
  }
  return (
    <div className="cake-builder">
      <div className="cake-builder-fields">
        <label>
          Cake size
          <select
            required
            value={selection.size_id}
            onChange={(e) =>
              onChange({ ...selection, size_id: e.target.value })
            }
          >
            <option value="">Choose a size</option>
            {(catalog.pricing.sizes ?? [])
              .filter((o) => o.active)
              .map((o) => (
                <option value={o.id} key={o.id}>
                  {o.name} · {money(o.price_minor)}
                </option>
              ))}
          </select>
        </label>
        <label>
          Flavour
          <select
            required
            value={selection.flavour_id}
            onChange={(e) =>
              onChange({ ...selection, flavour_id: e.target.value })
            }
          >
            <option value="">Choose a flavour</option>
            {(catalog.pricing.flavours ?? [])
              .filter((o) => o.active)
              .map((o) => (
                <option value={o.id} key={o.id}>
                  {o.name} ·{" "}
                  {o.price_minor ? `+${money(o.price_minor)}` : "Included"}
                </option>
              ))}
          </select>
        </label>
      </div>
      <p className="cake-option-note">
        Flavour and extra prices are additional charges per cake.
      </p>
      {groups
        .filter((g) => g.active)
        .map((group) => (
          <fieldset className="cake-extra-group" key={group.id}>
            <legend>
              {group.name} {group.required ? "(required)" : "(optional)"}
            </legend>
            {group.selection === "single" ? (
              <select
                aria-label={group.name}
                required={group.required}
                value={
                  selection.extras?.find((e) => e.group_id === group.id)
                    ?.option_id ?? ""
                }
                onChange={(e) =>
                  choose(group.id, e.target.value, false, !!e.target.value)
                }
              >
                <option value="">
                  {group.required ? "Choose an option" : "No extra"}
                </option>
                {(group.options ?? [])
                  .filter((o) => o.active)
                  .map((o) => (
                    <option value={o.id} key={o.id}>
                      {o.name} ·{" "}
                      {o.price_minor ? `+${money(o.price_minor)}` : "Included"}
                    </option>
                  ))}
              </select>
            ) : (
              <div className="cake-extra-options">
                {(group.options ?? [])
                  .filter((o) => o.active)
                  .map((o) => (
                    <label key={o.id}>
                      <input
                        type="checkbox"
                        checked={
                          selection.extras?.some(
                            (e) =>
                              e.group_id === group.id && e.option_id === o.id,
                          ) ?? false
                        }
                        onChange={(e) =>
                          choose(group.id, o.id, true, e.target.checked)
                        }
                      />
                      <span>{o.name}</span>
                      <strong>
                        {o.price_minor
                          ? `+${money(o.price_minor)}`
                          : "Included"}
                      </strong>
                    </label>
                  ))}
              </div>
            )}
          </fieldset>
        ))}
      <div aria-live="polite" aria-busy={pending}>
        {error ? (
          <div role="alert">
            <p>{error}</p>
            <button type="button" onClick={onRetry}>
              Refresh estimate
            </button>
          </div>
        ) : pending ? (
          <p>Calculating your estimate…</p>
        ) : estimate ? (
          <CakePriceBreakdown estimate={estimate} locale={locale} />
        ) : (
          <p className="cake-option-note">
            Choose your size, flavour and required extras to see an estimate.
            For delivery, also choose your area.
          </p>
        )}
      </div>
    </div>
  );
}
