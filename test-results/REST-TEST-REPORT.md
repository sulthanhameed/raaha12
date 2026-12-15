> Historical report: restaurant email delivery has since been removed by migration 007. See EMAIL-REMOVAL-TEST-REPORT.md and ../LIVE-SETUP-STATUS.md for current status.

# React / Express / Razorpay conversion validation

## Automated checks

- `npm run typecheck`: passed.
- `npm run build`: passed; frontend output in `frontend/dist`.
- `npm test`: passed: one local Postgres/RLS migration suite plus nine backend HTTP/security/email tests.
- Playwright Chromium: ten mocked browser integration checks passed across desktop (1440 × 900) and mobile (390 × 844); no uncaught browser JavaScript errors. Covers REST menu load, login/profile, Razorpay checkout callback + REST verification, reservation + paid-order history, and customer denied admin access. See `rest-payment-browser-report.json`.

Backend tests cover bearer authentication, disallowed origins, admin denial, server-priced paise amounts, reuse of existing gateway orders, rejected client price fields, invalid HMAC proof, captured-vs-authorized state, signed raw webhook handling, identity email persistence, and restaurant email delivery/retry behavior.

Local Postgres tests apply all three migrations with test-only Supabase-owned Auth/Storage schema stubs. They validate private customer records, blocked admin elevation, immutable order amounts/ownership, server prices, retry-safe orders, reservation validation, service-only payment writes, amount/currency checks, duplicate-capture outbox deduplication, and exclusive email-worker claims.

## Not performed

No real payment was taken, no email was sent, and no live database or hosting account was configured. Gateway, browser checkout, identity endpoints and email delivery were mocked in integration tests. Postgres/RLS semantics were tested locally in PGlite, not against a hosted Supabase project.

Real Razorpay test-mode checkout/webhooks, verified email delivery to the requested inbox,  actual Auth email delivery and deployed CORS must pass the launch checklist in DEPLOYMENT.md before production use.

Earlier reports in this folder describe previous architecture versions and should not be used as certification of this conversion.
