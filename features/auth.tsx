"use client";
import { useId, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";

import { api, message } from "./common";
import { Icon } from "./icons";

export function Login({
  logo,
  name,
  onLogin,
  draft,
  onDraftChange,
}: {
  logo?: string;
  name: string;
  onLogin: () => void;
  draft: { email: string; password: string };
  onDraftChange: (draft: { email: string; password: string }) => void;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await api.request("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
          platform: "browser",
        }),
      });
      onLogin();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <form onSubmit={submit}>
        {logo && <img src={logo} alt={`${name} logo`} />}
        <p className="eyebrow">Business administration</p>
        <h1>Sign in to {name}</h1>
        <p>Manage your online orders and catalogue.</p>
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="username"
            required
            value={draft.email}
            onChange={(e) => onDraftChange({ ...draft, email: e.target.value })}
          />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            value={draft.password}
            onChange={(e) =>
              onDraftChange({ ...draft, password: e.target.value })
            }
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
export function Notifications({
  ordersEnabled,
  onOrders,
}: {
  ordersEnabled: boolean;
  onOrders: () => void;
}) {
  const id = useId();
  const [error, setError] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["notifications"],
    queryFn: () =>
      api.request<
        {
          id: string;
          read: boolean;
          message?: string;
          payload?: { type?: string };
        }[]
      >("/notifications"),
  });
  const orders = useQuery({
    queryKey: ["notification-orders"],
    queryFn: () => api.adminOrders("status=pending_confirmation&page=1"),
    enabled: ordersEnabled,
  });
  const unread = q.data?.filter((n) => !n.read).length ?? 0;
  const awaiting = orders.data?.total ?? 0;
  const count = unread + awaiting;
  return (
    <div className="notifications">
      <button
        className="quiet icon-button notification-trigger"
        popoverTarget={id}
        aria-label={`Notifications (${count} updates)`}
        title="Notifications"
      >
        <Icon name="bell" />
        {count > 0 && (
          <span className="notification-count">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>
      <div id={id} popover="auto" className="notification-panel">
        <div className="notification-heading">
          <strong>Notifications</strong>
          <span>
            {unread} unread
            {awaiting > 0 ? ` · ${awaiting} awaiting confirmation` : ""}
          </span>
        </div>
        <div className="notification-list">
          {ordersEnabled && orders.isPending && (
            <p role="status">Checking pending orders…</p>
          )}
          {ordersEnabled && orders.isError && (
            <div role="alert">
              <p>Unable to check pending orders.</p>
              <button className="quiet" onClick={() => void orders.refetch()}>
                Retry orders
              </button>
            </div>
          )}
          {awaiting > 0 && (
            <button
              className="quiet"
              data-unread="true"
              popoverTarget={id}
              popoverTargetAction="hide"
              onClick={onOrders}
            >
              <strong>
                {awaiting} {awaiting === 1 ? "order awaits" : "orders await"}{" "}
                confirmation
              </strong>
              <small>Review orders and confirm availability</small>
            </button>
          )}
          {q.isPending ? (
            <p role="status">Loading notifications…</p>
          ) : q.isError ? (
            <div role="alert">
              <p>{message(q.error)}</p>
              <button className="quiet" onClick={() => void q.refetch()}>
                Retry
              </button>
            </div>
          ) : null}
          {error && <p role="alert">{error}</p>}
          {q.data &&
            [...q.data]
              .sort((a, b) => Number(a.read) - Number(b.read))
              .slice(0, 8)
              .map((n) => (
                <button
                  className="quiet"
                  key={n.id}
                  data-unread={!n.read}
                  disabled={pending === n.id || n.read}
                  onClick={async () => {
                    setPending(n.id);
                    setError("");
                    try {
                      await api.request(`/notifications/${n.id}/read`, {
                        method: "PATCH",
                      });
                      await q.refetch();
                    } catch (e) {
                      setError(message(e));
                    } finally {
                      setPending(null);
                    }
                  }}
                >
                  <span>
                    {n.message ??
                      (n.payload?.type === "order.created"
                        ? "New online order received"
                        : n.payload?.type === "order.status.changed"
                          ? "Order status updated"
                          : "Online order update")}
                  </span>
                  <small>
                    {pending === n.id
                      ? "Marking as read…"
                      : n.read
                        ? "Read"
                        : "Unread · Click to mark as read"}
                  </small>
                </button>
              ))}
          {q.data?.length === 0 &&
            (!ordersEnabled || orders.isSuccess) &&
            awaiting === 0 && (
              <div className="notification-empty">
                <Icon name="bell" />
                <strong>You’re all caught up</strong>
                <p>New order updates will appear here.</p>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
