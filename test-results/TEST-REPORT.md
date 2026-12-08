# Website browser test report

## Method
Playwright Core with headless Chromium, run directly against the Vite preview at port 5173. Playwright MCP was not available in this session.

Viewports: desktop 1440 × 900 and mobile 390 × 844 with touch emulation. Separate reduced-motion context.

## Results
**23 checks passed, 0 failed in the final run. No uncaught browser JavaScript errors.**

Each viewport passed:
1. Video-only opening; home copy hidden.
2. Video time follows mid-scroll positions and rewinds.
3. Completion reveals home content and navigation.
4. Returning to the top does not replay the intro.
5. Search returns results and handles an unmatched query.
6. Category preview opens and navigates to its menu route.
7. Dish details open and add an item to the cart.
8. Cart opens and increasing quantity updates persisted cart data.
9. Returning Home does not replay the intro; Contact navigation scrolls to its section.
10. No document-level horizontal overflow at the checked contact position.
11. Refresh restores the intro.

Additional check: reduced-motion preference skips the intro.

The first run used an incorrect dish-card selector and produced cascading test failures. After correcting the test selector, all 23 checks passed; no application changes were made for those failures.

## Evidence
- `browser-report.json`: final machine-readable results.
- `desktop-home.png`, `mobile-home.png`: home after intro completion.
- `desktop-contact.png`, `mobile-contact.png`: contact after navigation.

## Limits
Google Fonts and the Google Maps embed failed to load under the environment's restricted outbound networking. They require verification in a normal browser/network.

No WhatsApp orders, reservations, calls, or other external actions were submitted. This is a functional smoke test, not exhaustive coverage of every page or form. Real-device animation smoothness, accessibility, payment/order fulfillment, and cross-browser behavior were not certified.

---

## Supabase conversion validation (subsequent work)

The 23-check report above describes the storefront **before** Supabase conversion. It is not certification of the new backend.

After conversion:
- `npm run test:db` passes: applies both SQL migrations to local PGlite Postgres with test-only Supabase Auth/Storage schema stubs. Checks anonymous menu reads, private customer data across two accounts, blocked admin promotion, immutable order totals/ownership/prices, server-calculated totals, idempotent order retries, invalid quantities/missing dishes/duplicates, reservation date/party/hour validation, staff reads/status changes, and unavailable menu filtering.
- Seven Playwright integration scenarios passed with mocked Supabase HTTP responses: unconfigured preview warning, database menu loading, OTP request/verification UI, profile saving, RPC checkout/cart clearing, reservation RPC, customer denied admin access. No uncaught JavaScript errors. See `supabase-browser-report.json`.
- TypeScript and production build pass.

No real Supabase project, SMTP service, Storage upload, or deployed frontend was available. The database tests use actual Postgres semantics locally but stub platform-owned schemas; the browser integration tests mock network responses. These do **not** replace hosted-project and real-account tests described in `DEPLOYMENT.md`.
