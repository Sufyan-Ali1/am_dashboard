"use client";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { api, title, type Customer } from "./common";
import { State, Pagination, ResultsTable, Modal } from "./ui";
export function Customers() {
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState<Customer | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("customer");
    if (id) void api.adminCustomer(id).then(setSelected);
  }, []);
  const q = useQuery({
    queryKey: ["customers", search, page],
    queryFn: () =>
      api.adminCustomers(`q=${encodeURIComponent(search)}&page=${page}`),
  });
  const detail = useQuery({
    queryKey: ["customer", selected?.id],
    queryFn: () => api.adminCustomer(selected!.id),
    enabled: !!selected,
  });
  return (
    <>
      <div className="toolbar">
        <input
          aria-label="Search customers"
          placeholder="Name, email or phone…"
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </div>
      <State query={q} />
      <ResultsTable>
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Email address</th>
              <th>Phone</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {q.data?.items.map((c) => (
              <tr key={c.id}>
                <td data-label="Customer">{c.name}</td>
                <td data-label="Email address">{c.email}</td>
                <td data-label="Phone">
                  {c.phone || <span className="hint">Not provided</span>}
                </td>
                <td data-label="Action">
                  <button className="quiet" onClick={() => setSelected(c)}>
                    View profile
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {q.data?.total === 0 && <p>No customers found.</p>}
      </ResultsTable>
      <Pagination page={page} total={q.data?.total ?? 0} set={setPage} />
      {selected && (
        <Modal title={selected.name} close={() => setSelected(null)}>
          <dl className="order-facts">
            <div>
              <dt>Email address</dt>
              <dd>{selected.email}</dd>
            </div>
            <div>
              <dt>Phone number</dt>
              <dd>
                {(detail.data?.phone ?? selected.phone) || "Not provided"}
              </dd>
            </div>
          </dl>
          <State query={detail} />
          <h3>Addresses</h3>
          {detail.data?.addresses.map((a, i) => (
            <p key={i}>{Object.values(a).join(", ")}</p>
          ))}
          <h3>Online order history ({detail.data?.order_count ?? 0})</h3>
          {detail.data?.recent_orders.map((o) => (
            <p key={o.id}>
              {o.display_reference ?? o.reference} · {title(o.status)}
            </p>
          ))}
        </Modal>
      )}
    </>
  );
}
