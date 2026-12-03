# Custom cake pricing and builder

Status: **READY FOR MANUAL REVIEW**. Dashboard and customer website implementation is connected; manual visual acceptance has not been performed.

## Set up actual business prices

1. Enable Custom Cake Booking in the existing Feature Settings if it is disabled.
2. Open **Cake Pricing** in dashboard Configuration, or **Manage cake pricing** from Custom Cake Bookings. The direct route is `/cake-bookings/pricing`.
3. Add the sizes you offer and their full base prices, for example labels such as “1 pound” and “2 pounds”. Each active size must have a positive base price when instant estimates are enabled. Sizes have independently configured prices; no proportional scaling or weight conversion is assumed.
4. Add flavours. A zero surcharge means included; a positive value is added **once per cake**, not per pound.
5. Add optional customisation groups such as fillings, frosting or decorations. Choose whether each group is required, whether one or multiple options may be selected, and each option’s per-cake surcharge. Groups and individual options can be made unavailable or removed for future selections.
6. Enable **instant estimates** and save. Review the saved options in the customer website at `/cakes`; delivery is added for the selected existing delivery area.

Generic businesses default to disabled, empty pricing. AM Bakers now has a business-owned catalogue in `branding/am-bakers/config.json`, based on the supplied reference: four sizes with serving counts, six flavours, a required single-choice shape group and an optional multiple-choice toppings group. Prices remain centralized per business, with its existing currency and precision. Turning instant estimates off retains the existing free-text cake-request flow. Turning the custom-cake feature off hides the experience and rejects its endpoints.

## Reference page and configured catalogue (December 2026)

Cake Pricing now edits serving descriptions, option image URLs and the page hero image, alongside existing prices, availability and group requirements. Backend contracts validate descriptions, safe image URLs and optional percentage image framing; generated contracts and shared configuration validation include these fields. Pricing remains server-authoritative, and existing booking snapshots remain unchanged. No schema migration is needed.

The website follows the supplied page structure: numbered size, flavour, shape and topping photo cards, personalization, a scrolling summary, private reference upload, date/fulfilment details and the five-step request workflow. The page shares the navbar’s content edges, uses three spacious flavour/topping columns on desktop and tablet, and two on phones. Section and panel padding provide room around the choices, and the summary remains in normal document flow. The existing customer-account and quotation-acceptance rules remain in force, along with the actual 5 MiB private upload limit. Account name/phone and saved delivery addresses remain required by the existing booking contract. Existing shared site navigation/footer use the deployment's real configuration rather than copying fictional contact information from the reference.

Apply missing choices explicitly to the matching **local development deployment on port 55433**:

```sh
PYTHONPATH=apps/backend .venv/bin/python -m app.cake_catalogue_backfill branding/am-bakers/config.json
```

The command enables estimates, merges choices by ID/name, fills missing descriptions/photos and retains saved prices, availability, owner images, booking records and passwords. Reruns that make no change retain the configuration version. It refuses another business or any nonlocal/nondevelopment database. Normal dashboard changes continue through the owner-authorized, version-checked pricing API and audit workflow.

The reference's illustrated total omits its selected chocolate-flavour surcharge. The implementation includes that charge: its illustrated two-pound/chocolate/round/fruit/drip selection is PKR 7,300 for pickup at the reference prices. Existing owner prices take precedence over reference prices during catalogue setup.

Original generated illustrative image assets, exact prompts and source details are recorded in `branding/am-bakers/cake-builder-imagery.json`. These are not verified product photographs.

Validation for this reference update: frozen-lockfile installation, all 108 frontend tests, all nine workspace TypeScript checks, backend mypy (36 files), relevant ESLint/Ruff, and regenerated contract verification passed. Nine cake integration checks passed with `--require-postgres` on disposable port 55432; the final owner-image preservation check was then rerun and passed. Desktop (1440px) and mobile (390px) browser previews use an intercepted customer identity with real public pricing/estimate endpoints, create no accounts/orders, and verify every option count, the PKR 7,300 total, a normally scrolling summary and no horizontal overflow. Screenshots are in `docs/evidence/cake-builder-reference/`. The reference options were applied to local development port 55433; no public deployment or production data change was made.

## Customer and staff workflow

At `/cakes`, a customer chooses size, flavour and extras; supplies a required date, fulfilment details, design instructions and up to five private reference images; and sees a server-calculated itemised **estimated price**. Existing address, delivery area, media upload, booking lead time and account rules still apply. The estimate clearly requires design review and may change after a phone discussion.

The request stores the original option names, charges, currency, precision and total. Subsequent pricing edits cannot change it. No quotation or order is automatically accepted and no estimated amount is treated as revenue.

The dashboard request list separates original estimate and final quotation. Its detail page shows saved specifications, the original breakdown, private reference-image thumbnails, a customer telephone link and the final quotation editor. Staff can use the original cake subtotal as a starting point, enter a negotiated cake price and a customer-visible message, then **Send final quotation**. Delivery remains separately stated. A telephone link does not place a call automatically or send any message.

The customer sees the original estimate and the final cake price, delivery fee, total and message separately. Accepting the final quotation creates the existing confirmed order with its original website/mobile source. Conversion is idempotent. Changes to delivery pricing after quotation do not silently alter a quoted delivery fee. A business currency/precision change requires a new quotation before acceptance.

## Implementation and permissions

- Owner-authorized pricing reads/updates: `GET/PUT /api/v1/admin/cake-pricing`. Updates use the existing business configuration version, a row lock, audit log and post-commit configuration event. Concurrent edits fail with a reload message.
- Public, feature-gated options and estimation: `GET /api/v1/cake-pricing`, `POST /api/v1/cake-estimate`. The public pricing endpoint filters unavailable options. Estimates validate active option IDs, required groups, single/multiple selection, duplicates, fulfilment, supported totals and configuration version. Clients cannot supply their own line prices.
- Cake creation accepts optional `selection` and `expected_total_minor`. The backend recomputes the estimate and rejects an outdated displayed price. Legacy free-text requests remain supported for existing clients, without fabricating an estimate.
- Quotation changes continue to require `bookings.manage`; pricing setup uses the existing owner/settings authorization. Quotation writes and acceptance lock the booking, and updated interfaces send quote-revision checks to reject stale prices/messages. Older clients that omit revision fields keep their existing amount-based contract.
- `Business.public.cake_pricing` holds configuration. `CakeBooking.details.estimate` stores an immutable original estimate, `quotation` stores the latest issued price/message/delivery snapshot, and `quotation_history` retains previous snapshots internally. Quotation history is not exposed through customer projections. Existing configurations default to disabled pricing; old settings clients that omit the new field do not erase saved pricing.
- No schema migration is required for this feature: it extends the existing validated configuration and booking JSON fields. No business database was reset or reseeded. No POS, stock system, real payment provider or automated calling/message service was introduced.

## Technical validation

- Frozen lockfile installation passed.
- All nine workspace TypeScript checks passed; backend mypy passed for all 34 modules.
- Relevant ESLint, Ruff and generated API contract checks passed.
- Seven focused UI tests passed across the shared selector/breakdown, dashboard price editing, booking quotation and website request/acceptance flows.
- Six focused PostgreSQL integration checks passed with `--require-postgres`, with zero skips, against disposable port **55432**. They cover configuration/permission conflicts, exact estimates, required and unavailable options, original snapshot preservation, negotiated delivery/price conversion, revised quotation checks, private image ownership, legacy requests and the existing legacy conversion lifecycle. One existing Starlette/httpx deprecation warning remains.
- Final dashboard and customer website production builds passed with Next.js Webpack. No browser automation, visual acceptance, public deployment or remote push was performed.

## Manual review

Configure your real sizes/flavours/extras and save. In the website, submit a request with several extras and a design image. Inspect the original estimate and private image in the dashboard, call the customer if needed, and send a revised final quotation/message. Accept it from the customer account and check the converted order total. Change current option prices and verify the older request keeps its original estimate. Check keyboard controls, smaller screens, unavailable options, feature-off behaviour and staff pricing restrictions.

## Admin confirmation after a phone agreement

On a sent quotation, **Manage request → Confirm order after phone agreement** lets authorized booking staff record the customer’s agreement and create the confirmed order. Unsent quotation edits must be saved first. If a different price is agreed, send that revised final quotation before confirming it. The confirmation prompt shows the saved quotation amount, including saved delivery charges where recorded.

`POST /api/v1/cake-bookings/{id}/confirm` requires `bookings.manage` and a validated `AdminCakeConfirmation`: current `amount_minor`, required `expected_revision`, and `customer_agreed: true`. It shares the existing locked conversion service with customer acceptance, including feature settings, fulfilment, currency and required-date checks. Both paths are idempotent and serialize on the same booking row. Simultaneous admin/customer actions return the same order without duplicate order lines, payment records or status history.

The booking retains confirmation method (`phone` or `customer`), time, quotation revision and the actual actor internally. An audit log and the order’s confirmed history also record that actor. Customer projections expose the method/time/revision and omit the internal actor ID. The dashboard and customer booking detail identify phone-confirmed orders. Confirmation records no payment and does not treat estimated/quoted value as completed revenue.

Validation for this addition: seven cake PostgreSQL tests passed with `--require-postgres` on disposable **55432**, including stale/altered quotations, permissions, required agreement, idempotency, simultaneous confirmation and failed socket delivery after commit. Four booking-detail UI tests, all workspace TypeScript checks, backend mypy, relevant lint and regenerated contracts passed. No database migration, seed or business-data reset was needed.

The final dashboard production build (`--webpack`) also passed for admin phone confirmation. Manual visual acceptance remains pending.
