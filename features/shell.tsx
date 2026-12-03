"use client";
import { defaultApiBase } from "@retail/business-config";
import { routeFor, orderPath, bookingPath, resolveRoute } from "./routes";
import { InteractionProvider, useGuard, hasUnsaved } from "./interactions";
import { useRef } from "react";
import { useEffect, useState, type CSSProperties } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { subscribeRealtime } from "@retail/api-client";
import { cssTokens, fallbackTheme } from "@retail/theme";
import { assetUrl, formatMoney } from "@retail/utils";

import { api, base, title, message, type Profile } from "./common";
import { Overview } from "./insights";
import { Reports } from "./reports";
import { Products, Categories } from "./catalogue";
import { Orders, Bookings } from "./commerce";
import { OrderDetails } from "./order-detail";
import { CakePricingSettings } from "./cake-pricing";
import { BookingDetails } from "./booking-detail";
import { Customers } from "./customers";
import { Areas, Settings } from "./settings";
import { Login, Notifications } from "./auth";
import { Icon, initials } from "./icons";
import { Modal } from "./ui";
export default function Dashboard({
  initialScreen = "Overview",
  initialOrderId,
  initialBookingId,
}: {
  initialScreen?: string;
  initialOrderId?: string;
  initialBookingId?: string;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            refetchInterval: 30000,
            refetchOnWindowFocus: true,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <InteractionProvider>
        <App
          initialScreen={initialScreen}
          initialOrderId={initialOrderId}
          initialBookingId={initialBookingId}
        />
      </InteractionProvider>
    </QueryClientProvider>
  );
}
function App({
  initialScreen,
  initialOrderId,
  initialBookingId,
}: {
  initialScreen: string;
  initialOrderId?: string;
  initialBookingId?: string;
}) {
  const [orderId, setOrderId] = useState(initialOrderId);
  const [bookingId, setBookingId] = useState(initialBookingId);
  const guard = useGuard();
  const seen = useRef(new Set<string>());
  const qc = useQueryClient();
  const sidebar = useRef<HTMLElement>(null);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    if (!window.matchMedia) return;
    const media = window.matchMedia("(max-width:900px)");
    const change = () => setMobile(media.matches);
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);

  const [expired, setExpired] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [feesOpen, setFeesOpen] = useState(false);
  // Keep the draft only in this mounted component; never persist credentials.
  const [loginDraft, setLoginDraft] = useState({ email: "", password: "" });
  useEffect(() => {
    const expire = () => {
      setExpired(true);
      qc.removeQueries({
        predicate: (q) =>
          !["session", "config"].includes(String(q.queryKey[0])),
      });
    };
    window.addEventListener("retail-session-expired", expire);
    return () => window.removeEventListener("retail-session-expired", expire);
  }, [qc]);
  const config = useQuery({ queryKey: ["config"], queryFn: api.config });
  const favicon =
    config.data?.identity.favicon_url ?? config.data?.identity.logo_url;
  useEffect(() => {
    const icon =
      document.querySelector<HTMLLinkElement>('link[rel="icon"]') ??
      document.createElement("link");
    icon.rel = "icon";
    icon.href = assetUrl(favicon ?? null, base) ?? "/icon.svg";
    icon.removeAttribute("type");
    icon.removeAttribute("sizes");
    if (!icon.isConnected) document.head.append(icon);
  }, [favicon]);
  const me = useQuery({
    queryKey: ["session"],
    queryFn: () => api.request<Profile>("/me"),
    refetchInterval: (query) => (query.state.data && !expired ? 60000 : false),
    refetchOnWindowFocus: (query) => Boolean(query.state.data) && !expired,
    refetchOnReconnect: (query) => Boolean(query.state.data) && !expired,
  });
  const [screen, setScreen] = useState(initialScreen),
    [menu, setMenu] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [toast, setToast] = useState(""),
    [connection, setConnection] = useState("Polling active");
  useEffect(() => {
    if (!mobile || !menu) return;
    const items = () =>
      Array.from(
        sidebar.current?.querySelectorAll<HTMLElement>("a,button") ?? [],
      ).filter((el) => el.getClientRects().length > 0);
    items()[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMenu(false);
        document.querySelector<HTMLButtonElement>(".mobile")?.focus();
      } else if (e.key === "Tab") {
        const list = items(),
          first = list[0],
          last = list.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [mobile, menu]);
  useEffect(() => {
    setScreen(initialScreen);
    setOrderId(initialOrderId);
    setBookingId(initialBookingId);
  }, [initialScreen, initialOrderId, initialBookingId]);
  const navigate = (name: string) => {
    void guard(() => {
      setScreen(name);
      setOrderId(undefined);
      setBookingId(undefined);
      setMenu(false);
      document.querySelector(".content-scroll")?.scrollTo?.(0, 0);
      window.history.pushState({}, "", routeFor(name));
    });
  };
  const openOrder = (id: string) => {
    void guard(() => {
      setScreen("Orders");
      setOrderId(id);
      setBookingId(undefined);
      setMenu(false);
      window.history.pushState({}, "", orderPath(id));
    });
  };
  const openBooking = (id: string) => {
    void guard(() => {
      setScreen("Custom Cake Bookings");
      setOrderId(undefined);
      setBookingId(id);
      setMenu(false);
      window.history.pushState({}, "", bookingPath(id));
    });
  };
  useEffect(() => {
    const pop = () => {
      const path = window.location.pathname;
      const destination = resolveRoute(path) ?? { screen: "Overview" };
      const apply = () => {
        setScreen(destination.screen);
        setOrderId(destination.orderId);
        setBookingId(destination.bookingId);
        setMenu(false);
      };
      if (hasUnsaved()) {
        window.history.pushState(
          {},
          "",
          orderId
            ? orderPath(orderId)
            : bookingId
              ? bookingPath(bookingId)
              : routeFor(screen),
        );
        void guard(() => {
          apply();
          window.history.pushState({}, "", path);
        });
      } else apply();
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [screen, orderId, bookingId, guard]);
  const notify = (s: string) => setToast(s);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 6500);
    return () => clearTimeout(id);
  }, [toast]);
  const grants = me.data?.permissions ?? [];
  const can = (p: string) => grants.includes(p);
  useEffect(() => {
    if (expired || !me.data || !grants.includes("admin.access")) return;
    return subscribeRealtime({
      client: api,
      baseUrl: base,
      realtimeBaseUrl:
        process.env.NEXT_PUBLIC_REALTIME_URL ??
        process.env.NEXT_PUBLIC_API_URL ??
        defaultApiBase,
      onStatus: (status) =>
        setConnection(
          status === "live"
            ? "Live updates connected"
            : status === "stopped"
              ? "Session unavailable"
              : status === "connecting"
                ? "Connecting live updates"
                : "Reconnecting · polling active",
        ),
      onUnauthorized: () => {
        void me.refetch();
      },
      onEvent: (e) => {
        if (e.type === "business.configuration.changed") api.invalidateConfig();
        void qc.invalidateQueries({
          predicate: (q) => q.queryKey[0] !== "session",
        });
        const eventKey = `${e.type}:${e.resource_id}`;
        if (
          e.type === "order.created" &&
          config.data?.features.order_notifications &&
          !seen.current.has(eventKey)
        ) {
          seen.current.add(eventKey);
          if (seen.current.size > 500)
            seen.current.delete(seen.current.values().next().value!);
          setToast(
            "New online order received. Check availability before accepting.",
          );
        }
      },
      onReconnect: () => {
        void qc.invalidateQueries();
      },
      onFallback: () => setConnection("Reconnecting · polling active"),
    });
  }, [expired, me.data, qc, config.data?.features.order_notifications, grants]);
  useEffect(() => {
    if (me.isError) {
      qc.removeQueries({
        predicate: (q) =>
          !["session", "config"].includes(String(q.queryKey[0])),
      });
    }
  }, [me.isError, qc]);
  const data = config.data;
  const theme = data?.theme ?? fallbackTheme;
  const money = (n: number) =>
    formatMoney(
      n,
      data?.identity.currency ?? "USD",
      data?.identity.locale ?? "en",
      data?.identity.currency_minor_unit_exponent ?? 2,
    );
  const mutate = async (path: string, method: string, body?: unknown) => {
    try {
      const r = await api.request(path, {
        method,
        body:
          body instanceof FormData
            ? body
            : body === undefined
              ? undefined
              : JSON.stringify(body),
      });
      // Uploads only stage an image; the product is saved by a separate mutation.
      if (path.startsWith("/media?")) return r;
      await qc.invalidateQueries({
        predicate: (q) => q.queryKey[0] !== "session",
      });
      notify("Changes saved");
      return r;
    } catch (e) {
      notify(message(e));
      throw e;
    }
  };
  const logout = async () => {
    try {
      await api.request("/auth/logout", { method: "POST" });
      seen.current.clear();
      qc.clear();
      await me.refetch();
    } catch (e) {
      notify(message(e));
    }
  };
  const groups: [string, [string, string, boolean?][]][] = [
    [
      "Main",
      [
        ["Overview", "orders.manage"],
        ["Orders", "orders.manage"],
        [
          "Custom Cake Bookings",
          "bookings.manage",
          data?.features.custom_cake_booking,
        ],
      ],
    ],
    [
      "Catalogue",
      [
        ["Products", "catalogue.manage"],
        ["Categories", "catalogue.manage"],
      ],
    ],
    [
      "Management",
      [
        ["Customers", "customers.view"],
        ["Delivery and Pickup", "catalogue.manage"],
        ["Reports", "reports.view"],
      ],
    ],
    [
      "Configuration",
      [
        ["Cake Pricing", "settings.manage", data?.features.custom_cake_booking],
        ["Business Settings", "settings.manage"],
        ["Feature Settings", "settings.manage"],
      ],
    ],
  ];
  const allowed = groups.flatMap(([, items]) =>
    items.filter(([, p, f]) => can(p) && f !== false).map(([name]) => name),
  );
  const logo = data ? assetUrl(data.identity.logo_url, base) : undefined;
  return (
    <div
      className="dashboard"
      style={
        { ...cssTokens(theme), fontFamily: theme.font_family } as CSSProperties
      }
    >
      {toast && (
        <div role="status" className="toast">
          {toast}
          <button
            onClick={() => setToast("")}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}
      {config.isError ? (
        <main className="login">
          <h1>Store connection unavailable</h1>
          <p>{message(config.error)}</p>
          <button onClick={() => void config.refetch()}>
            Retry connection
          </button>
        </main>
      ) : config.isLoading || me.isPending ? (
        <main className="login" aria-busy="true">
          Connecting to your business…
        </main>
      ) : expired || !me.data ? (
        <Login
          logo={logo}
          draft={loginDraft}
          onDraftChange={setLoginDraft}
          name={data?.identity.display_name ?? "Retail dashboard"}
          onLogin={() => {
            setLoginDraft({ email: "", password: "" });
            setExpired(false);
            void me.refetch();
          }}
        />
      ) : !can("admin.access") ? (
        <main className="login">
          <h1>Administrative access required</h1>
          <p>This account cannot access the dashboard.</p>
          <button
            onClick={() =>
              void guard(() => {
                void logout();
              })
            }
          >
            Sign out
          </button>
        </main>
      ) : (
        <>
          <aside
            ref={sidebar}
            inert={mobile && !menu}
            role={mobile ? "dialog" : undefined}
            aria-modal={mobile && menu ? true : undefined}
            aria-label="Main navigation"
            className={`${menu ? "open" : ""} ${collapsed && !mobile ? "compact" : ""}`}
          >
            <a
              className="brand"
              aria-label={data?.identity.display_name ?? "Business overview"}
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate("Overview");
              }}
            >
              {logo && <img src={logo} alt="Business logo" />}
              {(!collapsed || mobile) && (
                <strong>{data?.identity.display_name}</strong>
              )}
            </a>
            <div className="nav-scroll">
              {groups
                .filter(([, items]) =>
                  items.some(
                    ([, permission, feature]) =>
                      can(permission) && feature !== false,
                  ),
                )
                .map(([group, items]) => (
                  <nav key={group} aria-label={group}>
                    <p className="nav-label">{group}</p>
                    {items
                      .filter(([, p, f]) => can(p) && f !== false)
                      .map(([name]) => (
                        <a
                          key={name}
                          title={collapsed && !mobile ? name : undefined}
                          aria-label={name}
                          href={routeFor(name)}
                          aria-current={screen === name ? "page" : undefined}
                          onClick={(e) => {
                            e.preventDefault();
                            navigate(name);
                          }}
                        >
                          <Icon name={name} />
                          {(!collapsed || mobile) && <span>{name}</span>}
                        </a>
                      ))}
                  </nav>
                ))}
            </div>
            <div className="sidebar-account">
              <button
                className="avatar"
                aria-label="My profile"
                onClick={() => {
                  setMenu(false);
                  setProfileOpen(true);
                }}
              >
                {initials(me.data.name)}
              </button>
              {(!collapsed || mobile) && (
                <div className="account-copy">
                  <strong>{me.data.name}</strong>
                  <small>{title(me.data.role)} account</small>
                </div>
              )}
              <button
                className="quiet icon-button"
                aria-label="Sign out"
                title="Sign out"
                onClick={() =>
                  void guard(() => {
                    void logout();
                  })
                }
              >
                <Icon name="logout" />
              </button>
            </div>
          </aside>
          {menu && (
            <button
              className="scrim"
              aria-label="Close navigation"
              onClick={() => setMenu(false)}
            />
          )}
          <div
            inert={mobile && menu}
            className={`workspace ${collapsed && !mobile ? "wide" : ""}`}
          >
            <header className="topbar">
              <div className="topbar-start">
                <button
                  className="mobile quiet icon-button"
                  onClick={() => setMenu(!menu)}
                  aria-expanded={menu}
                  aria-label="Menu"
                >
                  <Icon name="menu" />
                </button>
                <button
                  className="quiet icon-button nav-collapse"
                  aria-label={
                    collapsed ? "Expand navigation" : "Collapse navigation"
                  }
                  title={
                    collapsed ? "Expand navigation" : "Collapse navigation"
                  }
                  onClick={() => setCollapsed(!collapsed)}
                >
                  <Icon name={collapsed ? "expand" : "collapse"} />
                </button>
                <div className="breadcrumb">
                  <span>Workspace</span>
                  <span aria-hidden="true">/</span>
                  <strong>
                    {screen}
                    {orderId || bookingId ? " / Details" : ""}
                  </strong>
                </div>
              </div>
              <div className="profile">
                <span
                  className="connection"
                  data-live={connection === "Live updates connected"}
                >
                  {connection}
                </span>
                {data?.features.order_notifications && (
                  <Notifications
                    ordersEnabled={can("orders.manage")}
                    onOrders={() => navigate("Orders")}
                    bookingsEnabled={
                      Boolean(data?.features.custom_cake_booking) &&
                      can("bookings.manage")
                    }
                    onBookings={() => navigate("Custom Cake Bookings")}
                    onBooking={openBooking}
                  />
                )}
                <button
                  className="avatar"
                  aria-label="My profile"
                  title={`${me.data.name} · ${title(me.data.role)}`}
                  onClick={() => setProfileOpen(true)}
                >
                  {initials(me.data.name)}
                </button>
              </div>
            </header>
            <div
              className={`content-scroll ${["Orders", "Products", "Custom Cake Bookings", "Categories", "Customers"].includes(screen) && !orderId && !bookingId ? "table-page" : ""}`}
              key={`${screen}:${orderId ?? bookingId ?? "list"}`}
            >
              <main id="main-content">
                <div
                  className={`page-heading ${screen === "Delivery and Pickup" ? "has-page-actions" : ""}`}
                >
                  <p className="eyebrow">
                    {data?.identity.display_name} / Administration
                  </p>
                  <h1>
                    {orderId
                      ? "Order details"
                      : bookingId
                        ? "Cake booking details"
                        : screen}
                  </h1>
                  <p>
                    {orderId
                      ? "Review the order, customer details and fulfilment progress."
                      : bookingId
                        ? "Review the cake request, quotation and fulfilment details."
                        : (
                            {
                              Overview:
                                "A clear view of your business, all in one place.",
                              Orders:
                                "Review, confirm and manage your online orders.",
                              Products:
                                "Manage your catalogue, pricing and online availability.",
                              Categories:
                                "Keep your product catalogue beautifully organised.",
                              Customers:
                                "Your customers and their online order history.",
                              Reports:
                                "Follow sales and understand your business performance.",
                              "Cake Pricing":
                                "Manage cake sizes, flavours, extras and instant estimates.",
                              "Custom Cake Bookings":
                                "Manage custom requests from enquiry to confirmation.",
                              "Delivery and Pickup":
                                "Manage how customers receive their orders.",
                              "Business Settings":
                                "Manage your business details and preferences.",
                              "Feature Settings":
                                "Choose the experiences available to your customers.",
                            } as Record<string, string>
                          )[screen]}
                  </p>
                  {screen === "Delivery and Pickup" && (
                    <div
                      id="fulfilment-page-actions"
                      className="page-heading-actions"
                    />
                  )}
                </div>
                <div className="page-content">
                  {!allowed.includes(screen) ? (
                    <p role="alert">You do not have access to this page.</p>
                  ) : screen === "Overview" ? (
                    <Overview
                      owner={can("settings.manage")}
                      money={money}
                      navigate={navigate}
                    />
                  ) : screen === "Products" ? (
                    <Products data={data!} money={money} mutate={mutate} />
                  ) : screen === "Categories" ? (
                    <Categories mutate={mutate} />
                  ) : screen === "Orders" ? (
                    orderId ? (
                      <OrderDetails
                        key={orderId}
                        id={orderId}
                        mutate={mutate}
                        back={() => navigate("Orders")}
                        locale={data?.identity.locale ?? "en"}
                        timezone={data?.identity.timezone ?? "UTC"}
                        storeAddress={data?.identity.address ?? ""}
                      />
                    ) : (
                      <Orders onViewOrder={openOrder} />
                    )
                  ) : screen === "Custom Cake Bookings" ? (
                    bookingId ? (
                      <BookingDetails
                        key={bookingId}
                        id={bookingId}
                        mutate={mutate}
                        back={() => navigate("Custom Cake Bookings")}
                        openOrder={openOrder}
                        config={data!}
                      />
                    ) : (
                      <Bookings
                        money={money}
                        onViewRequest={openBooking}
                        canManagePricing={can("settings.manage")}
                      />
                    )
                  ) : screen === "Cake Pricing" ? (
                    <CakePricingSettings />
                  ) : screen === "Customers" ? (
                    <Customers />
                  ) : screen === "Reports" ? (
                    <Reports config={data!} />
                  ) : screen === "Delivery and Pickup" ? (
                    <>
                      {can("settings.manage") && (
                        <Settings
                          key={screen}
                          section={screen}
                          saved={() => {
                            api.invalidateConfig();
                            void qc.invalidateQueries();
                          }}
                        />
                      )}
                      {!can("settings.manage") && (
                        <section>
                          <h2>Delivery fees</h2>
                          <p>
                            Manage the delivery rates for the areas you serve.
                          </p>
                          <button onClick={() => setFeesOpen(true)}>
                            Edit delivery fees
                          </button>
                        </section>
                      )}
                      {!can("settings.manage") && feesOpen && (
                        <Modal
                          title="Delivery fees"
                          close={() => setFeesOpen(false)}
                        >
                          <Areas money={money} mutate={mutate} />
                        </Modal>
                      )}
                    </>
                  ) : (
                    <Settings
                      key={screen}
                      section={screen}
                      saved={() => {
                        api.invalidateConfig();
                        void qc.invalidateQueries();
                      }}
                    />
                  )}
                </div>
              </main>
              <footer>
                <span>{data?.identity.display_name} · Business workspace</span>
                <span>Signed in as {me.data.name}</span>
              </footer>
            </div>
          </div>
          {profileOpen && (
            <Modal title="My profile" close={() => setProfileOpen(false)}>
              <div className="profile-card">
                <span className="avatar">{initials(me.data.name)}</span>
                <h3>{me.data.name}</h3>
                <p>{title(me.data.role)} account</p>
              </div>
              <dl>
                <dt>Email address</dt>
                <dd>{me.data.email}</dd>
                <dt>Role</dt>
                <dd>{title(me.data.role)}</dd>
              </dl>
              <div className="actions">
                <button
                  className="quiet"
                  onClick={() =>
                    void guard(() => {
                      setProfileOpen(false);
                      void logout();
                    })
                  }
                >
                  <Icon name="logout" /> Sign out
                </button>
              </div>
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
