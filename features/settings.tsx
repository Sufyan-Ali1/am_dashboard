"use client";
import { useUnsaved } from "./interactions";
import { confirmAction } from "./interactions";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { formatMoney } from "@retail/utils";
import type { BusinessConfig, components } from "@retail/types";
import { api, title, message, minor, type Mutate } from "./common";
import { State, Modal } from "./ui";
import { Icon } from "./icons";
import { FulfilmentSettings } from "./fulfilment-settings";
import { createPortal } from "react-dom";
export function Areas({
  money,
  mutate,
}: {
  money: (n: number) => string;
  mutate: Mutate;
}) {
  const config = useQuery({ queryKey: ["config"], queryFn: api.config });
  const exponent = config.data?.identity.currency_minor_unit_exponent ?? 2;
  const q = useQuery({
    queryKey: ["areas"],
    queryFn: () =>
      api.request<components["DeliveryAreaResponse"][]>("/delivery-areas"),
  });
  const [edit, setEdit] = useState<
      components["DeliveryAreaResponse"] | null | undefined
    >(undefined),
    [error, setError] = useState("");
  return (
    <section id="delivery-areas" className="delivery-areas">
      <div className="toolbar">
        <div>
          <h2>
            <Icon name="pin" />
            Delivery areas
          </h2>
          <p>Choose where you deliver and set the fee for each area.</p>
        </div>
        <button onClick={() => setEdit(null)}>Add area</button>
      </div>
      <State query={q} />
      <div className="delivery-area-list">
        {q.data?.map((a) => (
          <div className="delivery-area-row" key={a.id}>
            <span className="delivery-area-pin">
              <Icon name="pin" />
            </span>
            <div>
              <strong>{a.name}</strong>
              <small>
                {a.active ? "Active delivery area" : "Inactive delivery area"}
              </small>
            </div>
            <strong className="delivery-area-charge">
              {money(a.charge_minor)}
            </strong>
            <button
              className="quiet"
              aria-label={`Edit ${a.name}`}
              onClick={() => setEdit(a)}
            >
              <Icon name="edit" />
              <span>Edit</span>
            </button>
          </div>
        ))}
      </div>
      {q.data?.length === 0 && (
        <p className="delivery-area-empty">
          Add your first delivery area to set where you deliver and how much it
          costs.
        </p>
      )}
      {edit !== undefined && (
        <Modal title="Delivery area" close={() => setEdit(undefined)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await mutate(
                  edit ? `/delivery-areas/${edit.id}` : "/delivery-areas",
                  edit ? "PUT" : "POST",
                  {
                    name: f.get("name"),
                    charge_minor: minor(String(f.get("charge")), exponent),
                    active: f.has("active"),
                  },
                );
                setEdit(undefined);
              } catch (e) {
                setError(message(e));
              }
            }}
          >
            <label>
              Name
              <input name="name" required defaultValue={edit?.name} />
            </label>
            <label>
              Delivery charge ({config.data?.identity.currency})
              <input
                name="charge"
                inputMode="decimal"
                required
                defaultValue={(
                  (edit?.charge_minor ?? 0) /
                  10 ** exponent
                ).toFixed(exponent)}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                name="active"
                defaultChecked={edit?.active ?? true}
              />
              Active
            </label>
            {error && <p role="alert">{error}</p>}
            <button>Save area</button>
          </form>
        </Modal>
      )}
    </section>
  );
}

export function Settings({
  section,
  saved,
}: {
  section: string;
  saved: () => void;
}) {
  const qc = useQueryClient();
  const [feesOpen, setFeesOpen] = useState(false);
  const [actionsHost, setActionsHost] = useState<HTMLElement | null>(null);
  const q = useQuery({
    queryKey: ["admin-config"],
    queryFn: () =>
      api.request<{ version: number; public: BusinessConfig }>("/admin/config"),
  });
  const [draft, setDraft] = useState<BusinessConfig | null>(null),
    [version, setVersion] = useState<number | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const value = draft ?? q.data?.public;
  function update(group: keyof BusinessConfig, key: string, next: unknown) {
    if (!value) return;
    setDraft((previous) => {
      const copy = structuredClone(previous ?? q.data!.public);
      (copy[group] as unknown as Record<string, unknown>)[key] = next;
      return copy;
    });
    setVersion((previous) => previous ?? q.data!.version);
    setError("");
  }
  const features = section === "Feature Settings",
    operating = section === "Delivery and Pickup";
  const hasChanges =
    draft !== null &&
    (!operating || JSON.stringify(draft) !== JSON.stringify(q.data?.public));
  useUnsaved(hasChanges);
  useEffect(() => {
    setActionsHost(
      operating ? document.getElementById("fulfilment-page-actions") : null,
    );
  }, [operating]);
  const nullable = new Set([
    "logo_url",
    "favicon_url",
    "tagline",
    "phone",
    "email",
    "whatsapp_url",
    "website_url",
  ]);
  const field = (group: keyof BusinessConfig, key: string, v: unknown) => (
    <label key={key}>
      {key === "minimum_order_minor"
        ? `Minimum order amount (${value?.identity.currency})`
        : key === "currency_minor_unit_exponent"
          ? "Currency decimal places"
          : title(key)}
      {key === "minimum_order_minor" && typeof v === "number" ? (
        <MoneyInput
          value={v}
          exponent={value?.identity.currency_minor_unit_exponent ?? 2}
          onValue={(next) => update(group, key, next)}
        />
      ) : typeof v === "boolean" ? (
        <input
          type="checkbox"
          checked={v}
          onChange={(e) => update(group, key, e.target.checked)}
        />
      ) : key === "font_family" ? (
        <select
          value={String(v)}
          onChange={(e) => update(group, key, e.target.value)}
        >
          {["system-ui", "sans-serif", "serif"].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      ) : (
        <div className="color-input">
          {group === "theme" && typeof v === "string" && v.startsWith("#") && (
            <input
              aria-label={`${title(key)} colour picker`}
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(v) ? v : "#000000"}
              onChange={(e) => update(group, key, e.target.value)}
            />
          )}
          <input
            aria-label={title(key)}
            value={v === null ? "" : String(v)}
            type={typeof v === "number" ? "number" : "text"}
            onChange={(e) =>
              update(
                group,
                key,
                typeof v === "number"
                  ? Number(e.target.value)
                  : nullable.has(key) && !e.target.value
                    ? null
                    : e.target.value,
              )
            }
          />
        </div>
      )}
    </label>
  );
  const actions = (
    <div
      className={
        operating ? "actions fulfilment-top-actions" : "actions sticky-actions"
      }
    >
      <button
        form={operating ? "fulfilment-settings-form" : undefined}
        type="submit"
        disabled={!hasChanges || busy}
      >
        {busy ? "Saving…" : operating ? "Save" : "Save changes"}
      </button>
      <button
        type="button"
        className="quiet"
        disabled={!draft || busy}
        onClick={async () => {
          if (await confirmAction("Discard unsaved changes?")) {
            setDraft(null);
            setVersion(null);
            setError("");
          }
        }}
      >
        {operating ? "Cancel" : "Cancel changes"}
      </button>
    </div>
  );
  return (
    <section className={operating ? "fulfilment-settings" : undefined}>
      <State query={q} />
      {value && (
        <form
          id={operating ? "fulfilment-settings-form" : undefined}
          onInvalidCapture={(event) => {
            const details = (event.target as HTMLElement).closest("details");
            if (details) details.open = true;
          }}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await api.request("/admin/config", {
                method: "PUT",
                body: JSON.stringify({
                  expected_version: version ?? q.data!.version,
                  public: value,
                }),
              });
              setDraft(null);
              setVersion(null);
              api.invalidateConfig();
              await q.refetch();
              saved();
              setError("Changes saved successfully");
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {!operating && (
            <p>
              {draft
                ? "You have unsaved changes."
                : "Central settings shared with your website and mobile application."}
            </p>
          )}
          {features ? (
            <fieldset>
              <legend>Business features</legend>
              {Object.entries(value.features)
                .filter(
                  ([k]) =>
                    ![
                      "online_payments",
                      "special_deals",
                      "discount_coupons",
                      "loyalty_programme",
                      "pos_integration",
                    ].includes(k),
                )
                .map(([k, v]) => field("features", k, v))}
            </fieldset>
          ) : operating ? (
            <FulfilmentSettings
              value={value}
              update={update}
              field={field}
              busy={busy}
              editFees={() => setFeesOpen(true)}
            />
          ) : (
            <>
              <fieldset>
                <legend>Business identity and contact</legend>
                <div className="form-grid">
                  {Object.entries(value.identity)
                    .filter(([, v]) => typeof v !== "object" || v === null)
                    .map(([k, v]) => field("identity", k, v))}
                </div>
              </fieldset>
              <fieldset>
                <legend>Search appearance</legend>
                {Object.entries(value.identity.seo).map(([k, v]) => (
                  <label key={k}>
                    {title(k)}
                    <input
                      value={v}
                      onChange={(e) =>
                        update("identity", "seo", {
                          ...value.identity.seo,
                          [k]: e.target.value,
                        })
                      }
                    />
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend>Social media links</legend>
                {Object.entries(value.identity.social_links).map(
                  ([name, url]) => (
                    <div className="actions" key={name}>
                      <label>
                        {title(name)}
                        <input
                          value={url}
                          onChange={(e) =>
                            update("identity", "social_links", {
                              ...value.identity.social_links,
                              [name]: e.target.value,
                            })
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="quiet"
                        onClick={() => {
                          const next = { ...value.identity.social_links };
                          delete next[name];
                          update("identity", "social_links", next);
                        }}
                      >
                        Remove link
                      </button>
                    </div>
                  ),
                )}
                <label>
                  New social network
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value)
                        update("identity", "social_links", {
                          ...value.identity.social_links,
                          [e.target.value]: "",
                        });
                      e.target.value = "";
                    }}
                  >
                    <option value="">Choose a network</option>
                    {[
                      "facebook",
                      "instagram",
                      "youtube",
                      "tiktok",
                      "linkedin",
                      "x",
                    ]
                      .filter(
                        (k) => !Object.hasOwn(value.identity.social_links, k),
                      )
                      .map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                  </select>
                </label>
              </fieldset>
            </>
          )}
          {error && <p role="status">{error}</p>}
          {operating
            ? hasChanges && actionsHost
              ? createPortal(actions, actionsHost)
              : null
            : actions}
        </form>
      )}
      {operating && feesOpen && value && (
        <Modal title="Delivery fees" close={() => setFeesOpen(false)}>
          <Areas
            money={(amount) =>
              formatMoney(
                amount,
                value.identity.currency,
                value.identity.locale,
                value.identity.currency_minor_unit_exponent,
              )
            }
            mutate={async (path, method, body) => {
              const result = await api.request(path, {
                method,
                body: JSON.stringify(body),
              });
              await qc.invalidateQueries({ queryKey: ["areas"] });
              return result;
            }}
          />
        </Modal>
      )}
    </section>
  );
}

export function MoneyInput({
  value,
  exponent,
  onValue,
}: {
  value: number;
  exponent: number;
  onValue: (value: number) => void;
}) {
  const [text, setText] = useState((value / 10 ** exponent).toFixed(exponent));
  useEffect(() => {
    try {
      if (minor(text, exponent) !== value)
        setText((value / 10 ** exponent).toFixed(exponent));
    } catch {
      /* Preserve invalid text for browser validity feedback. */
    }
  }, [value, exponent, text]);
  return (
    <input
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        try {
          const amount = minor(next, exponent);
          e.target.setCustomValidity("");
          onValue(amount);
        } catch (error) {
          e.target.setCustomValidity(message(error));
        }
      }}
    />
  );
}
