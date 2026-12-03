"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@retail/types";
import { api, message } from "./common";
import { MoneyInput } from "./settings";
import { State } from "./ui";
import { useUnsaved } from "./interactions";

type Pricing = components["CakePricing"];
type Option = components["CakePriceOption"];
const newOption = (): Option => ({
  id: crypto.randomUUID(),
  name: "",
  price_minor: 0,
  active: true,
});

export function CakePricingSettings() {
  const q = useQuery({
    queryKey: ["cake-pricing-admin"],
    queryFn: () => api.cakePricing(true),
  });
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Pricing | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  useUnsaved(draft !== null);
  const value = draft ?? q.data?.pricing;
  function update(pricing: Pricing) {
    setDraft(pricing);
    setVersion((v) => v ?? q.data!.version);
    setSaved(false);
    setError("");
  }
  return (
    <div className="cake-pricing-page">
      <a className="order-back-link" href="/cake-bookings">
        ← Back to cake requests
      </a>
      <State query={q} />
      {q.data && value && (
        <>
          <form
            className="cake-pricing-editor"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                const result = await api.request<
                  components["CakePricingResponse"]
                >("/admin/cake-pricing", {
                  method: "PUT",
                  body: JSON.stringify({
                    expected_version: version ?? q.data!.version,
                    pricing: value,
                  }),
                });
                qc.setQueryData(["cake-pricing-admin"], result);
                setDraft(null);
                setVersion(null);
                setSaved(true);
                api.invalidateConfig();
                void qc.invalidateQueries({ queryKey: ["config"] });
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="cake-pricing-heading">
              <div>
                <h2>Prices & available options</h2>
                <p>
                  Set a base price for every size. Flavours and extras add a
                  charge per cake.
                </p>
              </div>
              <label className="cake-pricing-toggle">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={value.enabled ?? false}
                  onChange={(e) =>
                    update({ ...value, enabled: e.target.checked })
                  }
                />
                Enable instant estimates
              </label>
            </div>
            <fieldset disabled={busy} className="cake-pricing-fields">
              <label>
                Cake page hero image URL
                <input
                  type="text"
                  value={value.hero_image_url ?? ""}
                  onChange={(e) =>
                    update({ ...value, hero_image_url: e.target.value || null })
                  }
                  placeholder="/branding/your-business/cake-hero.png"
                />
              </label>
              <PriceOptions
                title="Cake sizes"
                note="For example, 1 pound, 2 pounds or 3 pounds. Set each size’s complete base cake price."
                options={value.sizes ?? []}
                exponent={q.data.exponent}
                currency={q.data.currency}
                onChange={(sizes) => update({ ...value, sizes })}
              />
              <PriceOptions
                title="Flavours"
                note="Set zero for an included flavour or enter its additional charge."
                options={value.flavours ?? []}
                exponent={q.data.exponent}
                currency={q.data.currency}
                onChange={(flavours) => update({ ...value, flavours })}
              />
              <section className="cake-price-section">
                <div className="cake-section-heading">
                  <div>
                    <h3>Extras & customisation groups</h3>
                    <p>
                      Create groups such as fillings, frosting, toppings or
                      decorations.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="quiet"
                    onClick={() =>
                      update({
                        ...value,
                        groups: [
                          ...(value.groups ?? []),
                          {
                            id: crypto.randomUUID(),
                            name: "",
                            selection: "single",
                            required: false,
                            active: true,
                            options: [],
                          },
                        ],
                      })
                    }
                  >
                    Add group
                  </button>
                </div>
                {!(value.groups ?? []).length && (
                  <p className="hint">No extras configured.</p>
                )}
                {(value.groups ?? []).map((group, index) => {
                  const change = (g: typeof group) =>
                    update({
                      ...value,
                      groups: (value.groups ?? []).map((v, i) =>
                        i === index ? g : v,
                      ),
                    });
                  return (
                    <div className="cake-price-group" key={group.id}>
                      <div className="cake-group-settings">
                        <label>
                          Group name
                          <input
                            required
                            maxLength={120}
                            value={group.name}
                            onChange={(e) =>
                              change({ ...group, name: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Customer can choose
                          <select
                            value={group.selection}
                            onChange={(e) =>
                              change({
                                ...group,
                                selection: e.target.value as
                                  "single" | "multiple",
                              })
                            }
                          >
                            <option value="single">One option</option>
                            <option value="multiple">Multiple options</option>
                          </select>
                        </label>
                        <label className="cake-pricing-toggle">
                          <input
                            type="checkbox"
                            checked={group.required ?? false}
                            onChange={(e) =>
                              change({ ...group, required: e.target.checked })
                            }
                          />
                          Required
                        </label>
                        <label className="cake-pricing-toggle">
                          <input
                            type="checkbox"
                            checked={group.active ?? true}
                            onChange={(e) =>
                              change({ ...group, active: e.target.checked })
                            }
                          />
                          Available
                        </label>
                        <button
                          type="button"
                          className="quiet"
                          onClick={() =>
                            update({
                              ...value,
                              groups: (value.groups ?? []).filter(
                                (_, i) => i !== index,
                              ),
                            })
                          }
                        >
                          Remove group
                        </button>
                      </div>
                      <PriceOptions
                        title="Group options"
                        options={group.options ?? []}
                        exponent={q.data!.exponent}
                        currency={q.data!.currency}
                        onChange={(options) => change({ ...group, options })}
                      />
                    </div>
                  );
                })}
              </section>
            </fieldset>
            {error && (
              <div role="alert">
                <p>{error}</p>
                <button
                  type="button"
                  className="quiet"
                  disabled={busy}
                  onClick={() => {
                    setDraft(null);
                    setVersion(null);
                    setError("");
                    void q.refetch();
                  }}
                >
                  Reload saved pricing
                </button>
              </div>
            )}
            {saved && (
              <p role="status">
                Cake pricing saved. Existing estimates remain unchanged.
              </p>
            )}
            <div className="cake-pricing-footer">
              <p>
                Design images still require review. These estimates are not
                final quotations.
              </p>
              <button
                className="quiet"
                type="button"
                disabled={busy || !draft}
                onClick={() => {
                  setDraft(null);
                  setVersion(null);
                  setError("");
                }}
              >
                Discard changes
              </button>
              <button disabled={busy || !draft}>
                {busy ? "Saving…" : "Save cake pricing"}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
function PriceOptions({
  title,
  note,
  options,
  currency,
  exponent,
  onChange,
}: {
  title: string;
  note?: string;
  options: Option[];
  currency: string;
  exponent: number;
  onChange: (o: Option[]) => void;
}) {
  return (
    <section className="cake-price-section">
      <div className="cake-section-heading">
        <div>
          <h3>{title}</h3>
          {note && <p>{note}</p>}
        </div>
        <button
          type="button"
          className="quiet"
          onClick={() => onChange([...options, newOption()])}
        >
          Add option
        </button>
      </div>
      {!options.length && <p className="hint">No options yet.</p>}
      <div className="cake-price-options">
        {options.map((option, index) => {
          const change = (v: Partial<Option>) =>
            onChange(options.map((o, i) => (i === index ? { ...o, ...v } : o)));
          return (
            <div key={option.id} className="cake-price-option">
              <label>
                Option name
                <input
                  required
                  maxLength={120}
                  value={option.name}
                  onChange={(e) => change({ name: e.target.value })}
                />
              </label>
              <label>
                Price ({currency})
                <MoneyInput
                  value={option.price_minor}
                  exponent={exponent}
                  onValue={(price_minor) => change({ price_minor })}
                />
              </label>
              <label>
                Description / servings
                <input
                  maxLength={200}
                  value={option.description ?? ""}
                  onChange={(e) => change({ description: e.target.value })}
                  placeholder="Serves 6–8"
                />
              </label>
              <label>
                Option image URL
                <input
                  maxLength={2000}
                  value={option.image_url ?? ""}
                  onChange={(e) =>
                    change({
                      image_url: e.target.value || null,
                      image_crop: null,
                    })
                  }
                  placeholder="/branding/your-business/vanilla.png"
                />
              </label>
              {option.image_crop && (
                <button
                  type="button"
                  className="quiet"
                  onClick={() => change({ image_crop: null })}
                >
                  Show full image
                </button>
              )}
              <label className="cake-pricing-toggle">
                <input
                  type="checkbox"
                  checked={option.active ?? true}
                  onChange={(e) => change({ active: e.target.checked })}
                />
                Available
              </label>
              <button
                type="button"
                className="quiet"
                onClick={() => onChange(options.filter((_, i) => i !== index))}
              >
                Remove
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
