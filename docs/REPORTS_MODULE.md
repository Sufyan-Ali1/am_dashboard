# Dashboard Reports

Status: **READY FOR MANUAL REVIEW**. Technical validation is complete; manual UI review is required. The module extends the existing dashboard and services. No public deployment or remote push is included.

## Pages and shared behaviour

`/reports` groups thirteen independently addressable pages:

| Group | Paths under `/reports/` |
| --- | --- |
| Sales | `sales-performance`, `best-selling-products`, `low-selling-products`, `category-performance` |
| Orders and fulfilment | `orders`, `delivery-pickup`, `order-sources`, `cancelled-rejected` |
| Customers and payments | `customers`, `payments`, `custom-cakes` |
| Products | `product-expiry`, `product-availability` |

The pages share URL-preserved filters, date presets, summary cards, chart selection, sorting, responsive tables, server pagination (10/25/50/100), matching counts, reset, states and exports. Order and booking links open the existing details pages. Product/customer links open protected details and their existing management views. Category/source links drill into product/order reports.

## Backend and schema

`GET /api/v1/admin/analytics/{report}` returns the generated `ReportPage` contract. Filters are validated by `ReportFilters`; SQL identifiers are internally selected and all filter values are bound parameters. Tables are paginated in PostgreSQL. Only bounded aggregates, current pages and permitted fields reach the browser. No order history is downloaded for frontend aggregation.

`GET /api/v1/admin/analytics/{report}/export/{csv|xlsx|pdf}` uses the same filtered relation without page slicing. Exports include business identity, selected dates/filters, generation time, definitions and totals. Exports above 20,000 matching rows fail explicitly and request narrower filters. CSV escapes quotes/newlines and prefixes potentially executable cells; XLSX uses explicit string cells. PDF uses shared ReportLab layout with repeated headers and vertical records for wide reports. Financial values use exact integer/numeric database arithmetic and server formatting, never JavaScript monetary calculations. Chart geometry alone uses browser numbers.

Migration **0007** adds nullable `orders.source`, nullable `order_items.category_name`, indexed date access and `expiry_batches`. It does not infer historical values, rewrite business records, seed users or modify previous migrations. Checkout records the supplied first-party website/mobile source once; cake conversion retains the booking's source. Historical source remains unknown. Legacy checkout idempotency hashes remain replayable without relabelling historical orders. New order lines snapshot the category name.

## Definitions

- **Placement:** order creation inside the inclusive business-calendar date range. Period counts are separated by historical currency. Status counts describe current recorded status, not reconstructed status at a historical cutoff.
- **Completed sales:** current completed orders whose completion history timestamp falls inside the range; missing completion history is excluded. Product revenue is historical subtotal; delivery and total completed order value remain separate. The Overview uses the same completion-history basis.
- **Growth:** overall sales and category growth compare the immediately preceding equivalent number of business-calendar days. Sales table percentage change compares adjacent populated aggregation buckets. Undefined percentages show Not recorded/No prior sales. Sparse trends contain recorded buckets rather than synthetic historical observations.
- **Product sales:** historical descriptions (including variant descriptions), unit prices and quantities. Best-selling rows retain distinct historical descriptions/currencies. Category reports use snapshots, with older unattributed lines explicitly unrecorded. Low-selling rows use current catalogue categories and include zero sales. Units are line units and can refer to different sizes; compare labelled lines, not physical weights. SKU is unavailable.
- **Fulfilment:** table and count cards use orders placed in range. Recorded confirmation-to-completion duration is calculated only for ordered, nonnegative timestamps. Revenue comparison charts use completions in range. Delivery charges in the placed-order cohort are separately labelled.
- **Sources:** creation-time website/mobile attribution. Missing values remain Unknown, never inferred from a customer's latest login. Source table rows separate currencies; overall counts count each placement once.
- **Unsuccessful orders:** rows use cancellation/rejection event dates. Outcome rate uses current unsuccessful status among orders placed in the range. Unsuccessful order value is not realized revenue or proven financial loss. Missing reasons are Not recorded.
- **Customers:** registration comes from the user account. Active purchasers have completions in range; returning purchasers have completion history before its start. Repeat rate includes purchasers with multiple completions or earlier purchase history. Spending is completed-order value, separated by currency. Spending filters accept minor units.
- **Payments:** recorded paid amount includes only status `paid` with a non-simulated method. Outstanding is the order amount less recorded actual paid amount, floored at zero. Simulated payments remain labelled and contribute no collected money. Settlement timestamps are unavailable; payment trend is labelled by order placement date. This is not reconciliation or a gateway settlement report.
- **Cakes:** request-date cohort, with optional required-date filters. Revenue is only converted orders completed in the selected period. Quotation acceptance uses accepted/converted bookings over quoted bookings. Overall sales already includes converted orders once; never add cake-report revenue to overall sales.
- **Availability:** current activation, archive, category and online availability, with variant details. This is not physical stock. Last availability change timestamps are not recorded.
- **Expiry:** business-local date-only semantics. Expired means before today; today, 0–7 and 0–30 day summaries overlap, with expired batches separate. Active is a record status, not a sellability guarantee. Manual records may be incomplete and never allocate online orders to batches. Owners can disable the affected product/variant online without assuming valid other batches exist.

## Configuration and authorization

All analytics, customer contact fields and exports require the existing owner authorization plus `reports.view`. Batch changes require owner authorization. Permissions are enforced server-side. Exports and batch mutations are audited. Read responses and export files use `no-store`.

`features.expiry_tracking` defaults to false and is editable through existing Feature Settings; existing configurations receive the default when read. `features.custom_cake_booking` continues to gate the cake report. Both flags hide cards and enforce backend access. Business identity, timezone, currency and semantic theme tokens remain centralized; no business-specific branding enters report components.

Batch endpoints: `POST /admin/analytics/batches/create`, `PUT /admin/analytics/batches/{id}`, `POST /admin/analytics/batches/{id}/disable-online`. Multiple batches per product and optional associated variants are supported. Manufacture date cannot follow expiry, variants must belong to the product, and batches may be active, sold out, removed or resolved. Disabling availability acquires the same product lock used by checkout. Mutations run in synchronous FastAPI workers; no new event is dispatched before commit.

## Manual review

1. Start the backend and dashboard normally. Sign in as owner and visit `/reports`; verify desktop/tablet/mobile grids, keyboard focus and configured branding.
2. Open every enabled card directly. Exercise presets/custom dates, aggregation, search, filters, sorting, all page sizes, reset, refresh and browser back/forward. Empty businesses should show truthful empty states.
3. Compare sales with completion history and historical line amounts; inspect mixed currencies and a period with placements completed later. Confirm simulated payments are excluded from collected money.
4. Export each format with a page size smaller than the matching count. Compare all exported rows, selected filters, identity and totals; try text containing commas, quotes and leading formula characters.
5. Enable expiry tracking in Feature Settings. Create several batches for one product, including a variant and an overdue batch; edit/resolve them and disable online availability. Check customer-facing availability through the usual product workflow. Disable the feature again if unused.
6. Check cake-feature gating and booking/order navigation. Verify customers/staff cannot access report endpoints or exports. Review current record links and category/source drill-downs.

No browser workflow or final visual/functional acceptance is claimed by technical validation.

## Technical validation (2026-12-01)

- Frozen lockfile installation: `bash scripts/pnpm.sh install --frozen-lockfile` passed.
- TypeScript: `bash scripts/pnpm.sh exec turbo typecheck` passed for all nine workspaces.
- Relevant ESLint checks and Ruff checks of changed backend modules, migration and focused tests passed. `mypy apps/backend/app` passed for all 31 source files.
- Generated backend contracts were regenerated and `scripts/generate-contracts.py --check` passed.
- `pytest tests/integration/test_reporting.py apps/backend/tests/test_reporting_exports.py --require-postgres -q --tb=short`: **18 passed**, zero failed/skipped, one existing Starlette/httpx deprecation warning. Disposable PostgreSQL on **55432** only. This includes all thirteen SQL reports, search/export matching, pagination sizes, permissions, expiry dates/lifecycle/availability action, historical price/currency/completion calculations, simulated payments, source retention and legacy idempotency.
- The additive migration ran successfully on the disposable database and retail development on **55433**. No seed was run against development. The unrelated **5432** database was not accessed.
- A shared PDF export fixture was generated, rendered with PDFKit and inspected once. This is export-layout QA, not dashboard UI acceptance.
- Final dashboard production build: `bash scripts/pnpm.sh --filter @retail/dashboard build --webpack` passed, including compilation, TypeScript and page generation. The default Turbopack attempt was blocked by host process-port binding even after escalation; the supported Webpack compiler completed successfully.
- No website/mobile builds, repeated phase suites, browser automation, deployment or remote push were performed.

Existing uncommitted dashboard/backend work was preserved separately from the Reports commit. Technical checks describe the resulting shared working tree, which includes that existing work.

## Manual-review refinements

The detail view now uses a single report title and a top-left back link. Record search sits outside the filter panel. Sales Performance is a chart-focused page: its average completed order value card, record search, table and pagination are removed. Revenue and placement-volume plots are visible together, with labelled axes and zero-activity buckets between real backend observations; a period without completions is labelled explicitly. The on-page metric definitions panel is removed; definitions remain in this document and exports. No report values are fabricated.

Refinement validation: two focused chart regression tests, dashboard TypeScript, relevant ESLint and the dashboard production build (`--webpack`) passed. Browser/manual visual acceptance remains with the user.

## Readable order references

Migration 0008 adds an indexed, database-generated order number. Customers and staff see stable references such as `ORD-000123`; existing orders receive numbers in creation-date/ID order. Original UUIDs and reference strings remain unchanged and searchable. Numbers may have gaps after rolled-back transactions and expand beyond six digits. Customer views, dashboard details/lists/history and report exports use the same display reference. No order amounts or lifecycle history are rewritten.

The Manage order card now separates current status, guidance and the status update form. The order items grid has a 24px gap above it. Validation: 20 focused PostgreSQL reporting/reference/migration tests and three existing order-detail tests passed; API contracts were regenerated. Manual visual acceptance is still required.
