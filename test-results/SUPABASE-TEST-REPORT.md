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


## Restaurant notification extension (local only)

Migration 005 and worker support table requests, new orders, signup and first email verification in addition to captured-payment receipts. Database tests cover no historical backfill, unique signup/verification events, booking/order enqueue, customer insert denial and invalid target rejection. Mock email tests cover recipient, event idempotency, booking details, unpaid-order warning and no verification URLs. Database suite, 11 Edge tests, three Deno entrypoint checks, frontend typecheck and production build passed. No hosted migration/function deployment, scheduler configuration or real delivery was performed for this extension.


## Owner/customer messaging (local only)

Added Account messaging and admin inbox/replies with on-page owner instructions and status refresh. Migration 006 tests cover cross-customer read/write denial, forged staff insert denial, legitimate staff replies, immutable messages, anonymous denial, message rate limits, and staff-only email queue generation for customer messages. Mock worker tests cover customer-message rendering/recipient. Frontend typecheck, Deno checks, database suite, 11 Edge tests, production build and 2 hosting tests passed. No live migration/deployment, real email, browser interaction or hosted admin provisioning verified for this feature.

## Dashboard presentation upgrade

Added responsive dashboard navigation, overview counts (pending orders/bookings, active paid orders, available dishes), latest-five-orders table, local search/status filters and an on-page daily checklist. Frontend typecheck, production build, 2 hosting tests, database suite and 11 Edge tests passed. No authenticated browser or hosted deployment verification performed for the upgraded presentation.


## Authorized hosted notification/messaging rollout

The current authorized target jqaxfarrjchibzlaaaor was inspected before writes: migrations 001–004 only, no customer_messages, three version-1 functions and managed runtime secrets only. Re-ran clean npm install (0 reported vulnerabilities), frontend typecheck, three Deno entrypoint checks, PGlite suite, 11 Edge tests, production build and two hosting tests: all passed.

Updated all three functions with single-file bundles of the checked-in shared source; connector reports ACTIVE version 2. Applied migration 005 as remote 20261209151858 and 006 as remote 20261209151917. Read-only hosted checks: messages RLS true; anonymous SELECT false; anonymous RPC execute false; authenticated direct INSERT false; authenticated RPC execute true; all four notification triggers present; zero admin accounts; empty queue. Source hashes are recorded in LIVE-SETUP-STATUS.md. No live customers/test rows created, no payments/emails sent, no admin rights granted. Email scheduling remains unconfigured because real provider/worker credentials are absent. Metadata and local tests do not certify public-host HTTP behavior, Vercel deployment, live Auth delivery, or real customer/staff flows.


## Worker authentication and paused schedule (live)

Verified no prior worker/provider secrets, Vault entries or Cron table before setup. Generated a random worker secret, configured Function Secrets and Vault, set the requested notification recipient, enabled Cron/pg_net, and created the named one-minute job paused within one transaction. Read-only checks confirm nonempty Vault entries and active=false. An unauthenticated HTTP probe returned 401; a Vault-authenticated HTTP probe returned 500 after authentication, consistent with the missing provider credentials. No delivery was tested or certified, and the queue was empty. No customer data or test emails were created. See LIVE-SETUP-STATUS.md for remaining gates. The schedule SQL now defaults fresh installs to paused and rejects replacement of an existing job.


## Subsequent Resend test-sender verification

The owner confirmed sultham456@gmail.com is the Resend account email and approved one test. RESEND_API_KEY was saved privately (never written into the repository). MAIL_FROM is now `Raaha Test <onboarding@resend.dev>`, a test-only sender restricted by Resend's test-domain rules; this does not establish ownership of a custom domain.

A temporary worker-secret-protected, fixed-recipient Edge Function sent one idempotent setup-test request to Resend. Supabase pg_net request 3 returned HTTP 200 with accepted=true, providerStatus=200 and email ID `01a27810-3e03-7870-8f9e-7b4783bbb6bf`. This confirms provider acceptance, not inbox delivery. The subject is “Raaha website — email connection test”. No order, booking, Auth account or outbox test record was created. The temporary test function was deleted after the response. The production outbox worker was not invoked, and the named Cron job remains active=false as verified after the test.

Ask the owner to confirm receipt (including spam folder) before any automatic schedule activation. A verified custom sending domain is required before unrestricted production use. The API key shared in chat should be rotated in Resend, then replaced privately in Supabase. Auth login-code delivery remains a separate configuration.


## Password sign-in restoration (local)

Replaced Account email-code form with email/password Sign in, Create account, password confirmation, Forgot password and PKCE password-recovery handling. Auth listener opens the recovery form on PASSWORD_RECOVERY. Existing UUIDs, data/RLS and admin checks are unchanged; no hosted Auth security settings were weakened. Cleared account data on identity change/sign-out. Added seven mocked auth action tests for credentials, signup confirmation/session behavior, validation, reset callbacks, updateUser and error propagation. Clean npm install (0 reported vulnerabilities), frontend typecheck, database suite, 11 Edge tests, 7 auth tests, 2 hosting tests, production build and three Deno checks passed. Historical mocked email-code browser checks above do not certify this new form. No authenticated browser test, live Auth emails or final-domain callbacks verified for this update.

## Original account presentation restored (password authentication retained)

Compared the original account popup in commit 86a2a85d87036bfa1ee9e554e51d6b5e8a0ada0a. Restored the YOUR DETAILS / Welcome to Raaha treatment, existing Material fields, restaurant button styling and warm light/dark surfaces. Removed the duplicate generic sign-in heading; code-account migration help is now a compact disclosure. This restores the visual language, not the old device-only name storage. Password Auth actions, recovery flow, account data and explicit admin access remain unchanged. No hosted Auth settings, secrets or schema changed.

Validation: clean npm install (0 reported vulnerabilities), frontend typecheck, database suite, 11 Edge tests, 7 password-auth tests, production build and 2 hosting tests passed. Direct Playwright Chromium on desktop 1440×1000 and mobile 390×844: 9 mocked checks passed covering welcome layout, no code field, password input, rejected sign-in feedback, signup mismatch validation/confirmation-required result, reset/back navigation and mobile dark-theme capture. No uncaught browser errors; intercepted Auth calls used token/signup/recover, never OTP. All Supabase browser requests were mocked and no real account or email was created. Screenshots and account-restored-browser-report.json are in this folder. Google font availability may differ from the hosted site. Real Auth delivery remains outside this visual regression test.
