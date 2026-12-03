# Guest checkout

Regular website orders support guest checkout by default. Customers enter a name and phone number, plus a delivery address for delivery orders. Pickup and cash-on-delivery use the existing configured fulfilment settings, delivery charges, payment methods and minimum order. No account, invented customer identity or simulated payment is created for a guest.

`features.guest_checkout` is a centralized owner-managed switch, independent of `customer_accounts`. Older business profiles default to enabled; older settings clients preserve an explicitly configured value. Custom cake requests retain the existing signed-in booking and quotation workflow.

## Ownership and security

`POST /api/v1/guest/session` creates or reuses a 30-day guest session. Its random credential is kept only in an HttpOnly, SameSite Strict cookie (Secure in production); only a hash is stored in PostgreSQL. Mutations require the matching CSRF header and reject unapproved browser origins. Guest routes do not trigger account-token refresh.

Guest cart endpoints mirror `/cart` under `/guest/cart`. `POST /guest/checkout` requires an idempotency key, contact information and an inline address for delivery. It reuses the same pricing, deterministic product locks, historical order-line snapshots and commit-before-event logic as registered checkout. Cart changes and checkout serialize on the guest session row.

`GET /guest/orders/{id}` returns a receipt only to its owning guest cookie, with staff actor identifiers removed. The website receipt is `/guest/orders/{id}`. Use My orders or keep the receipt link in the same browser: access lasts up to the session's 30-day expiry, and clearing cookies removes access. Customers can call the configured store phone with their order reference for assistance; there is no public phone/reference lookup. Guest status updates use authenticated receipt polling; private guest order events never broadcast to registered customers.

The shared `/orders` page and navigation link show account history when signed in, and guest history when signed out. Signed-in customers can switch to Guest orders in this browser. Paginated `GET /me/orders` and `GET /guest/orders` return only the owning identity’s records (10 per page by default, up to 50). Both disable HTTP caching; no phone/reference lookup is introduced.

Guest and account carts and order histories remain separate. Signing in does not claim previous guest orders or merge carts by phone number. Guest orders can be managed through the existing staff order workflow. Registered account checkout, mobile authentication and cake conversion remain supported.

## Database and reporting

Migration `0009` adds guest sessions, optional guest ownership on carts/orders and an order contact snapshot; existing account ownership is retained. Exactly one account or guest must own each cart/order. Per-guest idempotency is unique. Guest-created history has no account actor. A downgrade refuses to discard existing guest carts/orders. No existing business records are reset or seeded.

Admin orders display the guest name and phone, including pickup orders. Sales, orders, payments and fulfilment reports include guest orders. Registered-customer metrics exclude guests. Actual payment collection semantics are unchanged: an unpaid cash order is not collected money. Existing configured currencies, historical amounts and completion timestamps remain authoritative.

## Manual review

1. Open the website signed out, add a product and continue to checkout without signing in.
2. Place a pickup order with a name, phone and pay-at-pickup payment method. Return to My orders from the navigation and open the receipt.
3. In the dashboard, find the order marked Guest checkout; confirm it and advance its existing fulfilment statuses. Refresh the guest receipt to view updates.
4. Try a delivery order with an inline address and a configured delivery area; review the charge and total.
5. Open a receipt in a separate private browser session: it must not reveal the order.
6. Disable Guest checkout in dashboard Feature Settings and verify signed-out shopping requires an account. Re-enable afterward if desired.
7. Check the signed-in cart and saved-address flow independently. Guest carts are separate.

## Technical validation

- Frozen lockfile installation passed using the existing offline pnpm cache.
- TypeScript passed for all nine workspace packages; backend mypy passed for all 34 source files.
- Relevant ESLint and Ruff checks passed. Generated OpenAPI/shared types match the backend.
- 35 focused frontend/shared-client tests passed.
- The initial PostgreSQL run passed 22 integration checks for guest privacy/concurrency and existing checkout, payment, realtime and cake flows. The final guest/migration/reporting run passed 26 checks with `--require-postgres` (43 distinct integration checks across both runs). All used disposable PostgreSQL on port 55432; none were skipped.
- Website and dashboard production builds passed with Webpack, including the guest receipt route.
- Migration 0009 was applied to retail development PostgreSQL on port 55433 without reseeding.

Browser/manual acceptance remains pending. No deployment or remote push was performed.
