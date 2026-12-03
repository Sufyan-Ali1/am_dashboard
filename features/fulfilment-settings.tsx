"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatMoney } from "@retail/utils";
import type { BusinessConfig, components } from "@retail/types";
import { api, title } from "./common";
import { Icon } from "./icons";

type Update = (group: keyof BusinessConfig, key: string, next: unknown) => void;
type Field = (
  group: keyof BusinessConfig,
  key: string,
  value: unknown,
) => ReactNode;
const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const paymentNames = {
  cash_on_delivery: "Cash on delivery",
  pay_at_pickup: "Pay at pickup",
  simulated_advance: "Advance payment",
};

function openSetting(id: string) {
  const target = document.getElementById(id);
  if (target instanceof HTMLDetailsElement) target.open = true;
  target?.scrollIntoView({ block: "center", behavior: "auto" });
  target
    ?.querySelector<HTMLElement>("input,select,button")
    ?.focus({ preventScroll: true });
}
function SettingRow({
  icon,
  label,
  description,
  value,
  target,
  action,
  id,
  children,
}: {
  icon: string;
  label: string;
  description: string;
  value: string;
  target?: string;
  action?: () => void;
  id?: string;
  children?: ReactNode;
}) {
  const content = (
    <>
      <span className="fulfilment-row-icon">
        <Icon name={icon} />
      </span>
      <span className="fulfilment-row-copy">
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <span className="fulfilment-row-value">
        <span>{value}</span>
        <Icon name="edit" />
      </span>
    </>
  );
  return children ? (
    <details className="fulfilment-setting" id={id}>
      <summary>{content}</summary>
      <div className="fulfilment-inline-editor">{children}</div>
    </details>
  ) : (
    <div className="fulfilment-setting">
      <button
        type="button"
        className="fulfilment-row-link"
        aria-label={`Edit ${label}`}
        onClick={action ?? (() => openSetting(target!))}
      >
        {content}
      </button>
    </div>
  );
}
function ServiceCard({
  name,
  description,
  icon,
  checked,
  change,
}: {
  name: string;
  description: string;
  icon: string;
  checked: boolean;
  change: (enabled: boolean) => void;
}) {
  return (
    <div className="fulfilment-service" data-enabled={checked}>
      <span className="fulfilment-service-icon">
        <Icon name={icon} />
      </span>
      <div className="fulfilment-service-copy">
        <h2>{name}</h2>
        <p>{description}</p>
        <small>{checked ? "Enabled" : "Disabled"}</small>
      </div>
      <label className="service-switch">
        <input
          type="checkbox"
          role="switch"
          aria-label={name}
          checked={checked}
          onChange={(event) => change(event.target.checked)}
        />
        <span aria-hidden="true" />
      </label>
    </div>
  );
}
export function FulfilmentSettings({
  value,
  update,
  field,
  busy,
  editFees,
}: {
  value: BusinessConfig;
  update: Update;
  field: Field;
  busy: boolean;
  editFees: () => void;
}) {
  const areas = useQuery({
    queryKey: ["areas"],
    queryFn: () =>
      api.request<components["DeliveryAreaResponse"][]>("/delivery-areas"),
  });
  const activeAreas = areas.data?.filter((area) => area.active) ?? [];
  const money = (amount: number) =>
    formatMoney(
      amount,
      value.identity.currency,
      value.identity.locale,
      value.identity.currency_minor_unit_exponent,
    );
  const rates = new Set(activeAreas.map((area) => area.charge_minor));
  const fees = areas.isPending
    ? "Loading areas…"
    : areas.isError
      ? "Manage areas"
      : activeAreas.length === 0
        ? "No active areas"
        : rates.size === 1
          ? money(activeAreas[0]!.charge_minor)
          : `${activeAreas.length} area-based rates`;
  const hours = value.settings.opening_hours;
  const paymentSelect = (mode: "delivery" | "pickup") => {
    const local = mode === "delivery" ? "cash_on_delivery" : "pay_at_pickup";
    const accepted = value.settings.accepted_payment_methods;
    const cash = accepted.includes(local),
      advance = accepted.includes("simulated_advance");
    const selected =
      cash && advance ? "both" : advance ? "advance" : cash ? "cash" : "";
    return (
      <div className="fulfilment-setting fulfilment-payment-row">
        <span className="fulfilment-row-icon">
          <Icon name="coins" />
        </span>
        <label
          className="fulfilment-row-copy"
          htmlFor={`${mode}-payment-methods`}
        >
          <strong>Payment methods</strong>
          <small>
            {mode === "delivery"
              ? "Cash on delivery or advance payment."
              : "Pay at pickup or advance payment."}
          </small>
        </label>
        <select
          id={`${mode}-payment-methods`}
          aria-label={`${title(mode)} payment methods`}
          value={selected}
          onChange={(event) => {
            const next = new Set(
              accepted.filter(
                (method) => method !== local && method !== "simulated_advance",
              ),
            );
            if (["cash", "both"].includes(event.target.value)) next.add(local);
            if (["advance", "both"].includes(event.target.value))
              next.add("simulated_advance");
            update(
              "settings",
              "accepted_payment_methods",
              (
                Object.keys(paymentNames) as (keyof typeof paymentNames)[]
              ).filter((method) => next.has(method)),
            );
          }}
        >
          {!selected && (
            <option value="" hidden disabled>
              Choose payment method
            </option>
          )}
          <option value="cash">{paymentNames[local]}</option>
          <option value="advance">Advance payment</option>
          <option value="both">Both methods</option>
        </select>
      </div>
    );
  };
  return (
    <fieldset
      className="fulfilment-controls"
      disabled={busy}
      aria-label="Delivery and pickup settings"
    >
      <div className="fulfilment-services">
        <ServiceCard
          name="Home delivery"
          description="Let customers receive orders at their address."
          icon="Delivery and Pickup"
          checked={
            value.features.home_delivery && value.settings.delivery_available
          }
          change={(enabled) => {
            update("features", "home_delivery", enabled);
            update("settings", "delivery_available", enabled);
          }}
        />
        <ServiceCard
          name="Store pickup"
          description="Let customers collect orders from your store."
          icon="store"
          checked={
            value.features.store_pickup && value.settings.pickup_available
          }
          change={(enabled) => {
            update("features", "store_pickup", enabled);
            update("settings", "pickup_available", enabled);
          }}
        />
      </div>
      {!value.settings.accepting_orders && (
        <p className="fulfilment-paused" role="status">
          Online ordering is currently paused.
        </p>
      )}
      <div className="fulfilment-panels">
        <div className="fulfilment-panel">
          <h2>
            <Icon name="Delivery and Pickup" />
            Delivery Settings
          </h2>
          <SettingRow
            icon="coins"
            label="Delivery fees"
            description="Set a fee for each delivery area you serve."
            value={fees}
            action={editFees}
          />
          <SettingRow
            id="fulfilment-minimum"
            icon="Orders"
            label="Minimum order"
            description="The minimum basket amount for delivery and pickup."
            value={money(value.settings.minimum_order_minor)}
          >
            {field(
              "settings",
              "minimum_order_minor",
              value.settings.minimum_order_minor,
            )}
          </SettingRow>
          {paymentSelect("delivery")}
        </div>
        <div className="fulfilment-panel">
          <h2>
            <Icon name="store" />
            Pickup Settings
          </h2>
          <SettingRow
            icon="Orders"
            label="Minimum order"
            description="Shared with home delivery."
            value={money(value.settings.minimum_order_minor)}
            target="fulfilment-minimum"
          />
          {paymentSelect("pickup")}
        </div>
      </div>
      <p className="fulfilment-payment-note">
        Advance payment availability is shared by delivery and pickup.
      </p>
      <div className="fulfilment-shared-settings">
        <div
          className="fulfilment-shared-card fulfilment-time-card"
          id="fulfilment-hours"
        >
          <div className="fulfilment-schedule-heading">
            <span className="fulfilment-shared-title">
              <Icon name="clock" />
              <span>
                <strong>Operating hours</strong>
                <small>
                  {value.identity.timezone} · Shared by delivery and pickup
                </small>
              </span>
            </span>
          </div>
          <div className="fulfilment-schedule">
            {weekdays.map((day) => {
              const times = hours[day] ?? [];
              return (
                <div className="fulfilment-hours-row" key={day}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={times.length === 2}
                      onChange={(event) =>
                        update("settings", "opening_hours", {
                          ...hours,
                          [day]: event.target.checked ? ["09:00", "18:00"] : [],
                        })
                      }
                    />
                    {title(day)}
                  </label>
                  {[0, 1].map((index) => (
                    <label key={index}>
                      {index === 0 ? "Opens" : "Closes"}
                      <input
                        type="time"
                        aria-label={`${day} ${index === 0 ? "opens" : "closes"}`}
                        value={
                          times[index] ?? (index === 0 ? "09:00" : "18:00")
                        }
                        disabled={times.length !== 2}
                        required={times.length === 2}
                        onChange={(event) =>
                          update("settings", "opening_hours", {
                            ...hours,
                            [day]: times.map((time, item) =>
                              item === index ? event.target.value : time,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </fieldset>
  );
}
