"use client";

import { useId, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, exactMoney, message, title, type Mutate } from "./common";
import { confirmAction } from "./interactions";
import { Icon } from "./icons";
import { Badge, State } from "./ui";

export function OrderCard({
  heading,
  icon,
  caption,
  children,
}: {
  heading: string;
  icon: string;
  caption?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="order-card" aria-labelledby={id}>
      <div className="order-card-heading">
        <h2 id={id}>
          <Icon name={icon} />
          {heading}
        </h2>
        {caption && <span>{caption}</span>}
      </div>
      {children}
    </section>
  );
}

export function OrderDetails({
  id,
  mutate,
  back,
  locale = "en",
  timezone = "UTC",
  storeAddress = "",
}: {
  id: string;
  mutate: Mutate;
  back: () => void;
  locale?: string;
  timezone?: string;
  storeAddress?: string;
}) {
  const q = useQuery({
    queryKey: ["admin-order", id],
    queryFn: () => api.adminOrder(id),
  });
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const backLink = (
    <a
      href="/orders"
      className="order-back-link"
      onClick={(event) => {
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        )
          return;
        event.preventDefault();
        back();
      }}
    >
      <span aria-hidden="true">←</span> Back to orders
    </a>
  );
  if (!q.data)
    return (
      <div className="order-detail">
        {backLink}
        <div className="order-loading">
          {q.isError && <h2>Order unavailable</h2>}
          <State query={q} />
        </div>
      </div>
    );
  const { order, items, history, payment } = q.data;
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  const money = (amount: string) =>
    exactMoney(amount, order.currency, order.currency_minor_unit_exponent);
  const date = (stamp: string) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timezone,
    }).format(new Date(stamp));
  const lifecycle = [
    "pending_confirmation",
    "confirmed",
    "preparing",
    order.fulfilment === "pickup" ? "ready_for_pickup" : "out_for_delivery",
    "completed",
  ];
  const stageNames: Record<string, string> = {
    pending_confirmation: "Received",
    confirmed: "Confirmed",
    preparing: "Preparing",
    ready_for_pickup: "Ready for pickup",
    out_for_delivery: "Out for delivery",
    completed: "Completed",
  };
  const paymentStatus =
    payment?.status === "simulated_paid"
      ? "Advance recorded"
      : payment
        ? title(payment.status)
        : "No payment record";
  return (
    <div className="order-detail">
      {backLink}
      <State query={q} />
      <div className="order-hero">
        <div className="order-hero-identity">
          <span className="order-hero-icon">
            <Icon name="Orders" />
          </span>
          <div>
            <p className="eyebrow">Online order</p>
            <h2>{order.display_reference ?? order.reference}</h2>
            <p className="order-placed">
              Placed{" "}
              <time dateTime={order.created_at}>{date(order.created_at)}</time>{" "}
              · {timezone}
            </p>
          </div>
        </div>
        <div className="order-hero-status">
          <Badge value={order.status} />
          <span className="order-fulfilment-tag">
            <Icon
              name={
                order.fulfilment === "delivery"
                  ? "Delivery and Pickup"
                  : "store"
              }
            />
            {order.fulfilment === "delivery" ? "Home delivery" : "Store pickup"}
          </span>
        </div>
      </div>
      {lifecycle.includes(order.status) && (
        <ol className="order-progress" aria-label="Order progress">
          {lifecycle.map((stage, index) => {
            const current = stage === order.status;
            const reached =
              current || history.some((event) => event.status === stage);
            return (
              <li
                key={stage}
                aria-current={current ? "step" : undefined}
                data-reached={reached}
              >
                <span className="order-progress-marker" aria-hidden="true">
                  {reached && !current ? "✓" : index + 1}
                </span>
                <span>{stageNames[stage]}</span>
              </li>
            );
          })}
        </ol>
      )}
      <div className="order-detail-grid">
        <div className="order-detail-primary">
          <OrderCard
            heading="Order items"
            icon="Products"
            caption={`${units} ${units === 1 ? "unit" : "units"} · ${items.length} ${items.length === 1 ? "line item" : "line items"}`}
          >
            <div
              className="order-items-table"
              role="region"
              aria-label="Order items list"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Unit price</th>
                    <th>Quantity</th>
                    <th>Line total</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const [name, ...description] =
                      item.description.split(" — ");
                    return (
                      <tr key={item.id}>
                        <td data-label="Product">
                          <div>
                            <strong>{name}</strong>
                            {description.length > 0 && (
                              <p className="order-item-description">
                                {description.join(" — ")}
                              </p>
                            )}
                          </div>
                        </td>
                        <td data-label="Unit price">
                          {money(item.unit_price_minor)}
                        </td>
                        <td data-label="Quantity">
                          <span className="order-quantity">
                            {item.quantity}
                          </span>
                        </td>
                        <td data-label="Line total">
                          <strong>{money(item.line_total_minor)}</strong>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {items.length === 0 && (
                <p className="order-empty-note">
                  No line items were recorded for this order.
                </p>
              )}
            </div>
          </OrderCard>
          <div className="order-contact-grid">
            <OrderCard heading="Customer" icon="Customers">
              <dl className="order-facts">
                <div>
                  <dt>Name</dt>
                  <dd>
                    {order.customer.name}
                    {order.customer.is_guest ? " · Guest checkout" : ""}
                  </dd>
                </div>
                {order.customer.email && (
                  <div>
                    <dt>Email address</dt>
                    <dd>
                      <a href={`mailto:${order.customer.email}`}>
                        {order.customer.email}
                      </a>
                    </dd>
                  </div>
                )}
                {(order.address.phone || order.customer.phone) && (
                  <div>
                    <dt>Phone on this order</dt>
                    <dd>{order.address.phone || order.customer.phone}</dd>
                  </div>
                )}
              </dl>
            </OrderCard>
            <OrderCard
              heading={
                order.fulfilment === "delivery"
                  ? "Delivery details"
                  : "Pickup details"
              }
              icon={
                order.fulfilment === "delivery"
                  ? "Delivery and Pickup"
                  : "store"
              }
            >
              <dl className="order-facts">
                <div>
                  <dt>Fulfilment</dt>
                  <dd>
                    {order.fulfilment === "delivery"
                      ? "Home delivery"
                      : "Store pickup"}
                  </dd>
                </div>
                {order.fulfilment === "delivery" ? (
                  <>
                    <div>
                      <dt>Delivery address</dt>
                      <dd>{order.address.line || "Not recorded"}</dd>
                    </div>
                    {order.address.city && (
                      <div>
                        <dt>City</dt>
                        <dd>{order.address.city}</dd>
                      </div>
                    )}
                  </>
                ) : storeAddress ? (
                  <div>
                    <dt>Current store address</dt>
                    <dd>{storeAddress}</dd>
                  </div>
                ) : (
                  <div>
                    <dt>Collection</dt>
                    <dd>Collect from the store.</dd>
                  </div>
                )}
              </dl>
            </OrderCard>
          </div>
          <OrderCard
            heading="Status history"
            icon="clock"
            caption={`Most recent first · ${timezone}`}
          >
            {history.length ? (
              <ol className="order-timeline">
                {[...history].reverse().map((event, index) => (
                  <li key={event.id} data-latest={index === 0}>
                    <span className="order-timeline-dot" aria-hidden="true" />
                    <div>
                      <strong>{title(event.status)}</strong>
                      <time dateTime={event.created_at}>
                        {date(event.created_at)}
                      </time>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="order-empty-note">
                No status changes have been recorded.
              </p>
            )}
          </OrderCard>
        </div>
        <div className="order-detail-secondary">
          <OrderCard heading="Order summary" icon="Reports">
            <dl className="order-totals">
              <div>
                <dt>Items subtotal</dt>
                <dd>{money(order.subtotal_minor)}</dd>
              </div>
              <div>
                <dt>Delivery fee</dt>
                <dd>{money(order.delivery_minor)}</dd>
              </div>
              <div className="order-grand-total">
                <dt>Order total</dt>
                <dd>{money(order.total_minor)}</dd>
              </div>
            </dl>
            <p className="order-money-note">
              {order.currency} · Prices recorded at checkout
            </p>
          </OrderCard>
          <OrderCard heading="Payment" icon="coins">
            {payment ? (
              <>
                <div className="order-payment-status">
                  <span
                    className="order-payment-dot"
                    data-recorded={["paid", "simulated_paid"].includes(
                      payment.status,
                    )}
                  />
                  <strong>{paymentStatus}</strong>
                </div>
                <dl className="order-facts">
                  <div>
                    <dt>Method</dt>
                    <dd>{title(payment.method)}</dd>
                  </div>
                  <div>
                    <dt>Payment amount</dt>
                    <dd>{money(payment.amount_minor)}</dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="order-empty-note">
                No payment record is available for this order.
              </p>
            )}
          </OrderCard>
          <OrderCard heading="Manage order" icon="Feature Settings">
            <div className="order-manage-context">
              <span>Current status</span>
              <Badge value={order.status} />
            </div>
            {order.allowed_statuses.length ? (
              <>
                <p className="order-action-help">
                  {order.status === "pending_confirmation"
                    ? "Confirm product availability with staff before accepting this order."
                    : "Choose the next step in this order’s fulfilment."}
                </p>
                <form
                  className="order-status-form"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (
                      !target ||
                      !order.allowed_statuses.includes(target) ||
                      busy
                    )
                      return;
                    setBusy(true);
                    setError("");
                    try {
                      if (
                        !(await confirmAction(
                          target === "confirmed"
                            ? "Have staff checked and confirmed product availability?"
                            : `Change order to ${title(target)}?`,
                        ))
                      )
                        return;
                      await mutate(
                        `/orders/${encodeURIComponent(id)}/status`,
                        "PATCH",
                        { status: target },
                      );
                      setTarget("");
                    } catch (failure) {
                      setError(message(failure));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <label>
                    Next status
                    <select
                      aria-label="New order status"
                      value={target}
                      disabled={busy || q.isError}
                      onChange={(event) => {
                        setTarget(event.target.value);
                        setError("");
                      }}
                    >
                      <option value="">Choose next status</option>
                      {order.allowed_statuses.map((status) => (
                        <option key={status} value={status}>
                          {title(status)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="order-status-submit">
                    <button
                      disabled={
                        busy ||
                        q.isError ||
                        !order.allowed_statuses.includes(target)
                      }
                    >
                      {busy ? "Updating…" : "Update status"}
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="order-closed-note">
                <Icon name="info" />
                <p>
                  This order is closed. No further status changes are available.
                </p>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
          </OrderCard>
        </div>
      </div>
    </div>
  );
}
