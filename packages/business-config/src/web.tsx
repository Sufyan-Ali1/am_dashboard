"use client";
import { useEffect, useState, type ReactNode, type CSSProperties } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { createApiClient } from "@retail/api-client";
import { cssTokens, fallbackTheme } from "@retail/theme";
import { assetUrl, formatMoney } from "@retail/utils";
import { configurationQueryKey, pollingIntervalMs } from "./index";
export function Starter({
  apiBase,
  audience,
  refreshButton,
}: {
  apiBase: string;
  audience: string;
  refreshButton?: (onClick: () => void, disabled: boolean) => ReactNode;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 15_000,
            refetchInterval: pollingIntervalMs,
            refetchOnWindowFocus: true,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <Content
        apiBase={apiBase}
        audience={audience}
        refreshButton={refreshButton}
      />
    </QueryClientProvider>
  );
}
function Content({
  apiBase,
  audience,
  refreshButton,
}: {
  apiBase: string;
  audience: string;
  refreshButton?: Parameters<typeof Starter>[0]["refreshButton"];
}) {
  const [api] = useState(() => createApiClient({ baseUrl: apiBase }));
  const config = useQuery({
    queryKey: configurationQueryKey,
    queryFn: api.config,
  });
  const products = useQuery({
    queryKey: ["products"],
    queryFn: api.products,
    enabled: config.isSuccess,
  });
  const data = config.data;
  const theme = data?.theme ?? fallbackTheme;
  useEffect(() => {
    if (!data) return;
    document.title = `${data.identity.seo.title || data.identity.display_name} · ${audience}`;
    document.documentElement.lang = data.identity.locale;
    let description = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]',
    );
    if (!description) {
      description = document.createElement("meta");
      description.name = "description";
      document.head.append(description);
    }
    description.content = data.identity.seo.description;
    let favicon = document.querySelector<HTMLLinkElement>(
      'link[data-retail-branding="favicon"]',
    );
    const faviconUrl = assetUrl(data.identity.favicon_url, apiBase);
    if (faviconUrl) {
      if (!favicon) {
        favicon = document.createElement("link");
        favicon.rel = "icon";
        favicon.dataset.retailBranding = "favicon";
        document.head.append(favicon);
      }
      favicon.href = faviconUrl;
    } else {
      favicon?.remove();
    }
  }, [data, audience, apiBase]);
  const refresh = () => {
    api.invalidateConfig();
    void config.refetch();
    void products.refetch();
  };
  const logo = data ? assetUrl(data.identity.logo_url, apiBase) : undefined;
  return (
    <main
      style={
        {
          ...cssTokens(theme),
          background: theme.background,
          color: theme.text_primary,
          minHeight: "100vh",
          padding: "clamp(24px,5vw,72px)",
          fontFamily: theme.font_family,
        } as CSSProperties
      }
    >
      <div style={{ maxWidth: 1040, margin: "0 auto" }}>
        <header
          className="flex flex-wrap items-center justify-between gap-6 border-b pb-8"
          style={{ borderColor: theme.border }}
        >
          <div className="flex items-center gap-5">
            {logo ? (
              <img
                src={logo}
                alt={`${data?.identity.display_name} logo`}
                width={88}
                height={88}
                style={{
                  objectFit: "contain",
                  borderRadius: theme.border_radius,
                }}
              />
            ) : null}
            <div>
              <p
                className="mb-2 text-sm uppercase tracking-widest"
                style={{ color: theme.text_secondary }}
              >
                {audience}
              </p>
              <h1 className="m-0 text-3xl font-semibold">
                {data?.identity.display_name ?? "Retail platform"}
              </h1>
            </div>
          </div>
          {refreshButton ? (
            refreshButton(refresh, config.isFetching)
          ) : (
            <button
              className="rounded-md px-5 py-3"
              style={{ background: theme.primary, color: theme.button_text }}
              onClick={refresh}
              disabled={config.isFetching}
            >
              Refresh connection
            </button>
          )}
        </header>
        <section className="py-10" aria-live="polite">
          <h2 className="text-2xl font-semibold">
            {config.isLoading
              ? "Connecting to your store…"
              : config.isError
                ? "Store connection unavailable"
                : "Your store foundation is connected"}
          </h2>
          <p
            className="mt-3 max-w-2xl text-base leading-7"
            style={{ color: theme.text_secondary }}
          >
            {data?.identity.description ??
              "Connect the backend and seed a business configuration to preview runtime branding."}
          </p>
          {config.isError ? (
            <p role="alert">
              Unable to load configuration. Check the backend URL and retry with
              Refresh connection.
            </p>
          ) : null}
          {data ? (
            <p className="mt-4 text-sm" style={{ color: theme.text_secondary }}>
              Configuration v{data.version} · {data.identity.currency} ·{" "}
              {data.identity.timezone}
              {data.settings.demonstration
                ? " · Fictional demonstration data"
                : ""}
            </p>
          ) : null}
        </section>
        {data ? (
          <>
            <section
              aria-label="Business capabilities"
              className="grid gap-4 sm:grid-cols-3"
            >
              {[
                ["Delivery", data.features.home_delivery],
                ["Store pickup", data.features.store_pickup],
                ["Custom cake booking", data.features.custom_cake_booking],
              ].map(([name, enabled]) => (
                <div
                  className="border p-5"
                  key={String(name)}
                  style={{
                    background: theme.surface,
                    borderColor: theme.border,
                    borderRadius: theme.border_radius,
                  }}
                >
                  <h3 className="font-semibold">{name}</h3>
                  <p className="mt-2" style={{ color: theme.text_secondary }}>
                    {enabled ? "Enabled" : "Disabled for this business"}
                  </p>
                </div>
              ))}
            </section>
            <section className="mt-10">
              <h2 className="text-xl font-semibold">Catalogue connection</h2>
              {products.isError ? (
                <p role="alert">Catalogue unavailable. Refresh to retry.</p>
              ) : null}
              {products.isLoading ? (
                <p>Loading demonstration catalogue…</p>
              ) : null}
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {products.data?.items.map((product) => (
                  <article
                    key={product.id}
                    className="border p-5"
                    style={{
                      background: theme.surface,
                      borderColor: theme.border,
                      borderRadius: theme.border_radius,
                    }}
                  >
                    <h3 className="font-semibold">{product.name}</h3>
                    <p className="mt-3">
                      {formatMoney(
                        product.price_minor,
                        data.identity.currency,
                        data.identity.locale,
                        data.identity.currency_minor_unit_exponent,
                      )}
                    </p>
                    <p
                      className="mt-2 text-sm"
                      style={{ color: theme.text_secondary }}
                    >
                      {product.available
                        ? "Subject to staff confirmation"
                        : "Currently unavailable"}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          </>
        ) : null}
        <footer
          className="mt-12 border-t pt-6 text-sm"
          style={{ borderColor: theme.border, color: theme.text_secondary }}
        >
          Phase 1 connectivity preview · Configuration refreshes automatically
          every 30 seconds.
        </footer>
      </div>
    </main>
  );
}
