"use client";

import { CakePriceBreakdown } from "@retail/business-config/cake-builder";
import "@retail/business-config/cake-builder.css";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BusinessConfig, components } from "@retail/types";
import {
  api,
  base,
  exactMoney,
  message,
  minor,
  title,
  type Mutate,
} from "./common";
import { confirmAction, useUnsaved } from "./interactions";
import { OrderCard } from "./order-detail";
import { orderPath } from "./routes";
import { Badge, State } from "./ui";
import { Icon } from "./icons";

export function BookingDetails({
  id,
  config,
  mutate,
  back,
  openOrder,
}: {
  id: string;
  config: BusinessConfig;
  mutate: Mutate;
  back: () => void;
  openOrder: (id: string) => void;
}) {
  const q = useQuery({
    queryKey: ["booking", id],
    queryFn: () => api.booking(id),
  });
  const [draft, setDraft] = useState<string | null>(null);
  const [quoteNote, setQuoteNote] = useState<string | null>(null);
  const [editRevision, setEditRevision] = useState<number | null>(null);
  const [editOriginalAmount, setEditOriginalAmount] = useState<
    number | null | undefined
  >(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const booking = q.data;
  const exponent = config.identity.currency_minor_unit_exponent;
  const savedQuote =
    booking?.quote_minor == null
      ? ""
      : (booking.quote_minor / 10 ** exponent).toFixed(exponent);
  const editable =
    !!booking &&
    !booking.order_id &&
    !["accepted", "rejected", "cancelled"].includes(booking.status);
  const hasQuoteChanges =
    (draft !== null && draft !== savedQuote) ||
    (quoteNote !== null &&
      quoteNote !== (booking?.details.quotation?.note ?? ""));
  useUnsaved(editable && hasQuoteChanges);
  const beginQuoteEdit = () => {
    setEditRevision((v) => v ?? booking?.details.quotation?.revision ?? 0);
    setEditOriginalAmount((v) =>
      v === undefined ? (booking?.quote_minor ?? null) : v,
    );
  };
  const date = (stamp: string) =>
    new Intl.DateTimeFormat(config.identity.locale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: config.identity.timezone,
    }).format(new Date(stamp));
  const backLink = (
    <a
      className="order-back-link"
      href="/cake-bookings"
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
      <span aria-hidden="true">←</span> Back to cake bookings
    </a>
  );
  if (!booking)
    return (
      <div className="order-detail">
        {backLink}
        <div className="order-loading">
          {q.isError && <h2>Booking unavailable</h2>}
          <State query={q} />
        </div>
      </div>
    );
  const details = booking.details;
  const quote =
    booking.quote_minor === null
      ? "Not quoted"
      : exactMoney(
          String(booking.quote_minor),
          details.quotation?.currency ?? config.identity.currency,
          details.quotation?.exponent ?? exponent,
        );
  return (
    <div className="order-detail booking-detail">
      {backLink}
      <State query={q} />
      <div className="order-hero">
        <div className="order-hero-identity">
          <span className="order-hero-icon">
            <Icon name="Custom Cake Bookings" />
          </span>
          <div>
            <p className="eyebrow">Custom cake request</p>
            <h2>Booking #{id.slice(0, 8).toUpperCase()}</h2>
            <p className="order-placed">
              Requested{" "}
              <time dateTime={booking.created_at}>
                {date(booking.created_at)}
              </time>{" "}
              · {config.identity.timezone}
            </p>
          </div>
        </div>
        <div className="order-hero-status">
          <Badge value={booking.status} />
          <span className="order-fulfilment-tag">
            <Icon
              name={
                details.fulfilment === "delivery"
                  ? "Delivery and Pickup"
                  : "store"
              }
            />
            {details.fulfilment === "delivery"
              ? "Home delivery"
              : "Store pickup"}
          </span>
        </div>
        <p className="order-reference">
          Request reference <span>{id.slice(0, 8).toUpperCase()}</span>
        </p>
      </div>
      <div className="order-detail-grid booking-detail-grid">
        <div className="order-detail-primary">
          <OrderCard heading="Cake specifications" icon="Custom Cake Bookings">
            <dl className="order-facts booking-specifications">
              <div>
                <dt>Flavour</dt>
                <dd>{details.flavour}</dd>
              </div>
              <div>
                <dt>Weight</dt>
                <dd>{details.weight}</dd>
              </div>
              <div className="booking-wide-field">
                <dt>Design</dt>
                <dd>{details.design || "No design instructions provided."}</dd>
              </div>
              <div className="booking-wide-field">
                <dt>Message on cake</dt>
                <dd>{details.message || "No message requested."}</dd>
              </div>
              <div className="booking-wide-field">
                <dt>Additional instructions</dt>
                <dd>{details.instructions || "No additional instructions."}</dd>
              </div>
            </dl>
          </OrderCard>
          <div className="order-contact-grid">
            <OrderCard heading="Customer" icon="Customers">
              <dl className="order-facts">
                <div>
                  <dt>Name on request</dt>
                  <dd>{details.customer_name}</dd>
                </div>
                <div>
                  <dt>Phone on request</dt>
                  <dd>{details.customer_phone}</dd>
                </div>
              </dl>
            </OrderCard>
            <OrderCard heading="Schedule and fulfilment" icon="clock">
              <dl className="order-facts">
                <div>
                  <dt>Required on</dt>
                  <dd>
                    <time dateTime={booking.required_at}>
                      {date(booking.required_at)}
                    </time>
                  </dd>
                </div>
                <div>
                  <dt>Timezone</dt>
                  <dd>{config.identity.timezone}</dd>
                </div>
                <div>
                  <dt>Fulfilment</dt>
                  <dd>
                    {details.fulfilment === "delivery"
                      ? "Home delivery"
                      : "Store pickup"}
                  </dd>
                </div>
              </dl>
            </OrderCard>
          </div>
          <OrderCard heading="Reference images" icon="Branding and Appearance">
            {details.reference_media_ids?.length ? (
              <div className="booking-reference-list">
                {details.reference_media_ids.map((media, index) => (
                  <a
                    key={media}
                    href={`${base}/media/${encodeURIComponent(media)}/private`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img
                      src={`${base}/media/${encodeURIComponent(media)}/private`}
                      alt={`Customer design reference ${index + 1}`}
                      loading="lazy"
                    />
                    <span>Reference image {index + 1} ↗</span>
                  </a>
                ))}
              </div>
            ) : (
              <p className="order-empty-note">
                No reference images were attached.
              </p>
            )}
          </OrderCard>
        </div>
        <div className="order-detail-secondary">
          {details.estimate && (
            <CakePriceBreakdown
              estimate={details.estimate}
              locale={config.identity.locale}
              heading="Original customer estimate"
            />
          )}
          <OrderCard heading="Final quotation" icon="coins">
            <p className="booking-quote-label">
              Cake price · delivery separate
            </p>
            <strong className="booking-quote-total">{quote}</strong>
            {details.quotation && (
              <div className="booking-final-details">
                <dl>
                  <div>
                    <dt>Delivery charge</dt>
                    <dd>
                      {exactMoney(
                        String(details.quotation.delivery_minor),
                        details.quotation.currency,
                        details.quotation.exponent,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Final order total</dt>
                    <dd>
                      {exactMoney(
                        String(details.quotation.total_minor),
                        details.quotation.currency,
                        details.quotation.exponent,
                      )}
                    </dd>
                  </div>
                </dl>
                <p>
                  Revision {details.quotation.revision} ·{" "}
                  {date(details.quotation.issued_at)}
                </p>
                {details.quotation.note && (
                  <p className="booking-quote-message">
                    {details.quotation.note}
                  </p>
                )}
              </div>
            )}
            {editable ? (
              <>
                {details.estimate &&
                  details.estimate.currency === config.identity.currency &&
                  details.estimate.exponent === exponent && (
                    <button
                      type="button"
                      className="quiet booking-use-estimate"
                      disabled={busy || q.isError}
                      onClick={() => {
                        beginQuoteEdit();
                        setDraft(
                          (
                            details.estimate!.subtotal_minor /
                            10 ** exponent
                          ).toFixed(exponent),
                        );
                      }}
                    >
                      Use estimated cake price
                    </button>
                  )}
                <form
                  className="order-status-form"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (busy) return;
                    setBusy(true);
                    setError("");
                    try {
                      const amount = minor(draft ?? savedQuote, exponent);
                      if (amount <= 0)
                        throw new Error("Quotation must be greater than zero.");
                      await mutate(
                        `/cake-bookings/${encodeURIComponent(id)}/quote`,
                        "POST",
                        {
                          amount_minor: amount,
                          note: quoteNote ?? details.quotation?.note ?? "",
                          expected_quote_minor:
                            editOriginalAmount === undefined
                              ? booking.quote_minor
                              : editOriginalAmount,
                          expected_revision:
                            editRevision ?? details.quotation?.revision ?? 0,
                        },
                      );
                      setDraft(null);
                      setQuoteNote(null);
                      setEditRevision(null);
                      setEditOriginalAmount(undefined);
                    } catch (failure) {
                      setError(message(failure));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <label>
                    Quotation price ({config.identity.currency})
                    <input
                      name="amount"
                      inputMode="decimal"
                      required
                      disabled={busy || q.isError}
                      value={draft ?? savedQuote}
                      onChange={(event) => {
                        beginQuoteEdit();
                        setDraft(event.target.value);
                        setError("");
                      }}
                    />
                  </label>
                  <label>
                    Message to customer (optional)
                    <textarea
                      maxLength={2000}
                      rows={3}
                      value={quoteNote ?? details.quotation?.note ?? ""}
                      disabled={busy || q.isError}
                      onChange={(e) => {
                        beginQuoteEdit();
                        setQuoteNote(e.target.value);
                      }}
                      placeholder="Summarise the agreed design or price after your call."
                    />
                  </label>
                  <div className="order-status-submit">
                    <button disabled={busy || q.isError}>
                      {busy ? "Sending…" : "Send final quotation"}
                    </button>
                  </div>
                </form>
                <p className="order-action-help booking-acceptance-note">
                  The customer can accept online, or you can confirm the latest
                  quotation after they agree by phone.
                </p>
              </>
            ) : (
              <p className="order-action-help booking-acceptance-note">
                {booking.order_id
                  ? "This request has been converted into an order."
                  : "This request is closed. Its quotation can no longer be changed."}
              </p>
            )}
          </OrderCard>
          <OrderCard heading="Manage request" icon="Feature Settings">
            {booking.order_id ? (
              <>
                <p className="order-action-help">
                  {details.confirmation?.method === "phone"
                    ? `Confirmed after a phone agreement on ${date(details.confirmation.confirmed_at)}. `
                    : ""}
                  View the linked order to manage fulfilment and payment.
                </p>
                <a
                  className="order-detail-link booking-order-link"
                  href={orderPath(booking.order_id)}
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
                    openOrder(booking.order_id!);
                  }}
                >
                  View converted order ↗
                </a>
              </>
            ) : editable ? (
              <>
                <p className="order-action-help">
                  Review the requirements and contact the customer before
                  confirming a quotation.
                </p>
                <a
                  className="booking-call-action"
                  href={`tel:${details.customer_phone}`}
                >
                  <Icon name="Customers" />
                  Call customer · {details.customer_phone}
                </a>
                {booking.status === "quoted" &&
                  booking.quote_minor !== null && (
                    <div className="booking-phone-confirm">
                      <h3>Confirm after phone agreement</h3>
                      <p>
                        Once the customer agrees to the latest quotation, create
                        their confirmed order here.
                      </p>
                      {hasQuoteChanges && (
                        <p>
                          Send your quotation changes before confirming the
                          order.
                        </p>
                      )}
                      <button
                        disabled={busy || q.isError || hasQuoteChanges}
                        onClick={async () => {
                          setBusy(true);
                          setError("");
                          try {
                            const agreedPrice = details.quotation
                              ? exactMoney(
                                  String(details.quotation.total_minor),
                                  details.quotation.currency,
                                  details.quotation.exponent,
                                )
                              : `${quote} plus any applicable delivery charge`;
                            if (
                              !(await confirmAction(
                                `Has the customer agreed by phone to the latest quotation (${agreedPrice})? Confirming will create their order.`,
                              ))
                            )
                              return;
                            const order = (await mutate(
                              `/cake-bookings/${encodeURIComponent(id)}/confirm`,
                              "POST",
                              {
                                amount_minor: booking.quote_minor,
                                expected_revision:
                                  details.quotation?.revision ?? 0,
                                customer_agreed: true,
                              },
                            )) as components["OrderResponse"];
                            openOrder(order.id);
                          } catch (failure) {
                            setError(message(failure));
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        {busy
                          ? "Confirming…"
                          : "Confirm order after phone agreement"}
                      </button>
                    </div>
                  )}
                <div className="booking-status-actions">
                  {["under_review", "rejected", "cancelled"]
                    .filter((status) => status !== booking.status)
                    .map((status) => (
                      <button
                        className="quiet"
                        key={status}
                        disabled={busy || q.isError}
                        onClick={async () => {
                          setBusy(true);
                          setError("");
                          try {
                            if (
                              !(await confirmAction(
                                `Mark booking ${title(status)}?`,
                              ))
                            )
                              return;
                            await mutate(
                              `/cake-bookings/${encodeURIComponent(id)}/status`,
                              "PATCH",
                              { status },
                            );
                          } catch (failure) {
                            setError(message(failure));
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        {title(status)}
                      </button>
                    ))}
                </div>
              </>
            ) : (
              <p className="order-empty-note">
                No further actions are available for this request.
              </p>
            )}
            {error && <p role="alert">{error}</p>}
          </OrderCard>
        </div>
      </div>
    </div>
  );
}
