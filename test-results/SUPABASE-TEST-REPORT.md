# Supabase-only conversion: current validation

This report supersedes the earlier Express/REST and pre-migration reports in this folder.

## Passed

- Clean `npm ci` installation after removing obsolete Express workspace/dependencies.
- `npm run typecheck`: frontend TypeScript.
- `npm run check:edge`: all three Deno Edge Function entrypoints.
- `npm run test:db`: all four migrations applied to local PGlite Postgres with test-only managed Auth/Storage schema stubs. Checks RLS/private records, blocked elevation, immutable order totals, price snapshots, idempotent orders/payment capture/outbox, reservation validation, synchronized Auth emails, constrained direct-cart writes, service-only payment limits and exclusive email claims.
- `npm run test:edge`: 10 tests covering Web Crypto signatures, worker authorization, CORS/method/token checks, shared request limits, server-priced checkout/provider order reuse, forged proof rejection, captured-vs-authorized state, ownership, raw signed webhooks, recipient/idempotency/retries and body-size bounds.
- `npm run build`: production frontend.
- `git diff --check`: no whitespace errors.
- Playwright Chromium: 13 mocked browser checks across desktop 1440×900 and mobile 390×844. Menu data, email-code login, profile writes, Edge checkout/verification, reservation RPC, paid-order history, denied customer admin, staff menu/edit UI and absence of legacy `/api` calls. No uncaught JavaScript errors. Details: `supabase-only-browser-report.json`.
- Additional unconfigured-preview browser check: warning/disabled online setup behavior and Account guidance load with no uncaught JavaScript errors.

## Fixed during conversion

Nullable data handling in Account, admin details and cart loading; obsolete API URL/proxy/Express dependencies; missing direct-write cart constraints and admin reconciliation reads; identity email persistence now handled by Auth trigger; per-user payment rate limiting now durable across Edge instances; email retry batch adjusted to serverless runtime limits. Queued cart operations bind to the original customer token.

## Not certified here

Browser API/Auth/payment checkout responses were mocked. Postgres tests use real local semantics but stub Supabase platform schemas. External services were not contacted for a real payment or message. Hosted Supabase migrations, actual Auth email delivery, Storage service upload, Razorpay test-mode capture/webhooks, Resend inbox delivery, Vault/Cron/pg_net scheduling and deployed-origin CORS require the deployment checklist in DEPLOYMENT.md.

No real payment or email was sent. Automatic refunds are not part of this version.


## Authorized live project setup

Target: `jqaxfarrjchibzlaaaor`. Four migrations applied after confirming an empty public schema. Live metadata checks: 8 categories, 32 dishes, 12 public tables with RLS enabled; anon cannot read customer_emails or execute record_captured_payment. menu-images bucket exists (5 MB limit). Three Edge Functions report ACTIVE, verify_jwt=false with handler-level authentication/signatures. No custom secrets configured. Auth email/signup enabled with confirmation; Site URL remains default localhost:3000 pending final hosting URL. Public-host HTTP/browser behavior, actual signup, provider payments/emails and scheduler are NOT certified. No payment or email sent. See SUPABASE-PROJECT.md.


## Vercel output-directory regression

The reported deployment built successfully but Vercel searched repository-root `dist`; the workspace emits `frontend/dist`. Added repository-root `vercel.json` with explicit install/build/output settings. Retained frontend-root deployment support with an explicit dev-dependency install.

Validation: clean `npm ci --include=dev` (0 reported vulnerabilities), frontend typecheck, all three Deno entrypoint checks, database isolation suite, 10 Edge tests, production build and 2 hosting-layout regression tests passed. Hosting tests check compiled HTML, public Supabase URL, video and image assets in both configured output paths. Run `npm run test:hosting` to repeat. Vercel dashboard settings and actual remote deployment were not changed or verified from this workspace.
