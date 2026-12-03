"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { formatMoney } from "@retail/utils";
import { api, title, exactMoney } from "./common";
import { State, Pagination, Badge, ResultsTable } from "./ui";
import { orderPath, bookingPath } from "./routes";
export function Orders({ onViewOrder }: { onViewOrder: (id: string) => void }) {
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [fulfilment, setFulfilment] = useState(""),
    [page, setPage] = useState(1);
  const [start, setStart] = useState(""),
    [end, setEnd] = useState("");
  const q = useQuery({
    queryKey: ["orders", search, status, fulfilment, page, start, end],
    queryFn: () =>
      api.adminOrders(
        `q=${encodeURIComponent(search)}&status=${status}&fulfilment=${fulfilment}&page=${page}${start ? `&start=${start}` : ""}${end ? `&end=${end}` : ""}`,
      ),
  });
  return (
    <>
      <div className="toolbar">
        <input
          placeholder="Reference, name or email…"
          aria-label="Search orders"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Order status"
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {[
            "pending_confirmation",
            "confirmed",
            "preparing",
            "ready_for_pickup",
            "out_for_delivery",
            "completed",
            "rejected",
            "cancelled",
          ].map((s) => (
            <option key={s} value={s}>
              {title(s)}
            </option>
          ))}
        </select>
        <select
          aria-label="Fulfilment"
          onChange={(e) => {
            setFulfilment(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All fulfilment</option>
          <option value="pickup">Pickup</option>
          <option value="delivery">Delivery</option>
        </select>
        <label>
          Placed from
          <input
            type="date"
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Placed through
          <input
            type="date"
            min={start}
            value={end}
            onChange={(e) => {
              setEnd(e.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>
      <State query={q} />
      <ResultsTable>
        <table>
          <thead>
            <tr>
              <th>Reference</th>
              <th>Customer</th>
              <th>Status</th>
              <th>Fulfilment</th>
              <th>Total</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {q.data?.items.map((o) => (
              <tr key={o.id}>
                <td data-label="Reference">
                  {o.display_reference ?? o.reference}
                </td>
                <td data-label="Customer">{o.customer.name}</td>
                <td data-label="Status">
                  <Badge value={o.status} />
                </td>
                <td data-label="Fulfilment">{title(o.fulfilment)}</td>
                <td data-label="Total">
                  {formatMoney(
                    o.total_minor,
                    o.currency,
                    "en",
                    o.currency_minor_unit_exponent,
                  )}
                </td>
                <td data-label="Action">
                  <a
                    className="order-detail-link"
                    href={orderPath(o.id)}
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
                      onViewOrder(o.id);
                    }}
                  >
                    View order <span aria-hidden="true">↗</span>
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {q.data?.total === 0 && <p>No orders match these filters.</p>}
      </ResultsTable>
      <Pagination page={page} total={q.data?.total ?? 0} set={setPage} />
    </>
  );
}

export function Bookings({
  money,
  onViewRequest,
  canManagePricing = false,
}: {
  money: (n: number) => string;
  onViewRequest: (id: string) => void;
  canManagePricing?: boolean;
}) {
  const [page, setPage] = useState(1),
    [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const q = useQuery({
    queryKey: ["bookings", page, status, search],
    queryFn: () =>
      api.adminBookings(
        `page=${page}&status=${status}&q=${encodeURIComponent(search)}`,
      ),
  });
  return (
    <>
      <div className="toolbar">
        <input
          aria-label="Search cake bookings"
          placeholder="Customer name, email or phone…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Booking status"
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {[
            "submitted",
            "under_review",
            "quoted",
            "accepted",
            "rejected",
            "cancelled",
          ].map((s) => (
            <option key={s} value={s}>
              {title(s)}
            </option>
          ))}
        </select>
        {canManagePricing && (
          <a className="order-detail-link" href="/cake-bookings/pricing">
            Manage cake pricing ↗
          </a>
        )}
      </div>
      <State query={q} />
      <ResultsTable>
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Required on</th>
              <th>Status</th>
              <th>Fulfilment</th>
              <th>Original estimate</th>
              <th>Final quotation</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {q.data?.items.map((b) => (
              <tr key={b.id}>
                <td data-label="Customer">
                  <div>
                    {b.details.customer_name}
                    <small>{b.details.customer_phone}</small>
                  </div>
                </td>
                <td data-label="Required on">
                  {new Date(b.required_at).toLocaleString()}
                </td>
                <td data-label="Status">
                  <Badge value={b.status} />
                </td>
                <td data-label="Fulfilment">{title(b.details.fulfilment)}</td>
                <td data-label="Original estimate">
                  {b.details.estimate
                    ? exactMoney(
                        String(b.details.estimate.total_minor),
                        b.details.estimate.currency,
                        b.details.estimate.exponent,
                      )
                    : "Not estimated"}
                </td>
                <td data-label="Final quotation">
                  {b.details.quotation
                    ? exactMoney(
                        String(b.details.quotation.total_minor),
                        b.details.quotation.currency,
                        b.details.quotation.exponent,
                      )
                    : b.quote_minor === null
                      ? "Not quoted"
                      : money(b.quote_minor)}
                </td>
                <td data-label="Action">
                  <a
                    className="order-detail-link"
                    href={bookingPath(b.id)}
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
                      onViewRequest(b.id);
                    }}
                  >
                    View request <span aria-hidden="true">↗</span>
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {q.data?.total === 0 && <p>No booking requests found.</p>}
      </ResultsTable>
      <Pagination page={page} total={q.data?.total ?? 0} set={setPage} />
    </>
  );
}
