# Supabase-only backend deployment

> **Existing target already set up:** `jqaxfarrjchibzlaaaor` has migrations 001–004 and all three functions deployed. Do not rerun initial migrations on it. See `SUPABASE-PROJECT.md` for the remote version map and remaining configuration. The migration instructions below are for fresh projects or deliberately reconciled upgrades.

## Architecture

React/Vite → Supabase Auth, PostgREST database API and Storage (RLS protected).

Sensitive operations → Supabase Edge Functions:
- `payments/checkout`: authenticated, server-priced Razorpay order initialization.
- `payments/verify`: authenticated ownership, signature, amount/currency and capture verification.
- `razorpay-webhook`: signed captured-payment recovery if the browser closes.
- `send-order-emails`: private scheduled email-outbox processor via Resend HTTPS.

No Express server, Render configuration or frontend API proxy remains. The frontend still needs a static host such as Vercel or Netlify; Supabase hosts the database/backend, not the built React site.

## 1. Apply database migrations

Create a Supabase project. From `database/` with the Supabase CLI installed:

```sh
supabase login
supabase link --project-ref jqaxfarrjchibzlaaaor
supabase db push
```

Or execute `database/supabase/migrations/*.sql` in the SQL editor in filename order:

1. `202612070001_backend.sql` — base schema, RLS, orders/reservations RPCs and image bucket.
2. `202612070002_menu_seed.sql` — original restaurant menu.
3. `202612070003_payments_email.sql` — payment mappings and durable email outbox.
4. `202612070004_supabase_only.sql` — Auth email trigger, admin payment/email reads, direct-cart validation and shared Edge payment request limits.

**Upgrading an existing installation:** back up first, and apply only unapplied migrations. If files 001–003 were previously applied, run only 004. Historical comments in 003 describe the architecture at the time; 004 is the supported upgrade path. Do not rewrite applied migrations to change prices. The upgrade resets only malformed legacy carts to `{}` before enabling the new constraint; existing valid carts/orders remain unchanged.

Identity emails are stored in managed `auth.users` and synchronized to private `customer_emails` by a trusted trigger. Clients cannot forge that email. Profiles, carts, orders, reservations and admin membership remain RLS protected. Customers cannot change order prices/totals/payment state or elevate privileges. Public menu reads expose only available dishes.

For local database development, from `database/`, use `supabase start` then `supabase db reset` (requires Docker). The menu seed is a migration; standalone seed execution is disabled in config.

## 2. Configure Supabase Auth

Enable email/password signups. Account now has Sign in (email/password), Create account (password confirmation) and Forgot password. Normal sign-in does not send an email code. Keep email confirmation enabled; this change does not alter hosted signup/security settings. Ensure Confirm Signup and Reset Password email templates include the standard `{{ .ConfirmationURL }}` link rather than a code-only template. No SQL password storage is added.

Configure production Auth SMTP/delivery, Site URL, rate limits and bot protection. Auth login email delivery is separate from the Resend order-notification function below. Do not assume the default trial email service can deliver to every customer in production.

Sign in once, then find that user's UUID in Supabase Authentication. Provision staff using the SQL editor as project owner:

```sql
insert into public.admin_users(user_id) values ('ACTUAL_AUTH_USER_UUID');
```

There is no client admin-promotion endpoint. Open Account → Restaurant admin or `/#/admin`. Staff can manage categories/dishes/images, inspect order lines and contact details, review payment/email state and change fulfillment/reservation status. Lists show the latest 200 records; older records remain in the dashboard until pagination is added.

## 3. Deploy Edge Functions

Private secret examples: `database/supabase/functions/.env.example`. Copy to a private file and fill it in. Do not put these secrets in frontend settings, chat or source control.

From `database/`:

```sh
supabase secrets set --env-file supabase/functions/.env.local
supabase functions deploy payments
supabase functions deploy razorpay-webhook
supabase functions deploy send-order-emails
```

The managed runtime supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Do not copy the service-role key into any `VITE_` variable. The frontend publishable key and database RLS are separate from those private function credentials.

Set these function secrets:

| Name | Purpose |
|---|---|
| `ALLOWED_ORIGINS` | Exact frontend origins, comma-separated, no paths/trailing slash/wildcard |
| `RAZORPAY_KEY_ID` | Start with a test-mode checkout key |
| `RAZORPAY_KEY_SECRET` | Private matching Razorpay secret |
| `RAZORPAY_WEBHOOK_SECRET` | Separate random webhook signing secret |
| `RESEND_API_KEY` | Private transactional email key |
| `MAIL_FROM` | Resend-verified sender, e.g. `Raaha Orders <orders@your-domain>` |
| `ORDER_NOTIFICATION_EMAIL` | Defaults to **sultham456@gmail.com** |
| `EMAIL_WORKER_SECRET` | Long random secret for the scheduled worker only |

Examples for origins: `http://localhost:5173,https://your-site.example`. Add exact approved preview origins only when needed. The payment function checks origin, validates the bearer token using `auth.getUser`, and uses that customer token for RLS-protected RPCs. Service-role operations are restricted to trusted payment/outbox tasks.

`verify_jwt=false` in the included function configuration is intentional: the payment handler validates the user explicitly (compatible with modern publishable keys), the webhook validates the raw Razorpay HMAC, and the worker validates `x-worker-secret`. Do not remove those handler-level checks. CORS is not authorization.

For local functions, from `database/`:

```sh
supabase functions serve --env-file supabase/functions/.env.local
```

Point the frontend public URL/key at the same local Supabase instance. The local API URL and anon key are printed by the CLI. No separate Express port is used.

## 4. Razorpay setup

Use a verified merchant account and **test-mode** keys initially. Configure automatic capture. Authorized-only payments are deliberately not marked paid.

Webhook URL:

```text
https://jqaxfarrjchibzlaaaor.supabase.co/functions/v1/razorpay-webhook
```

Subscribe to `payment.captured`, using the same separate webhook secret as the deployed function. Ensure gateway and backend keys/webhook use the same mode. No arbitrary frontend success message can mark an order paid.

Flow:
1. React submits dish IDs/quantities and a request UUID to `payments/checkout`.
2. Postgres validates availability/quantities, snapshots prices/names and calculates the total. Browser prices are rejected, not trusted.
3. The Edge Function creates/reuses a Razorpay order in INR paise and returns public checkout fields.
4. The hosted Razorpay widget collects payment. Card details never pass through React's database calls or your functions.
5. `payments/verify` verifies ownership, HMAC and the fetched provider record's captured state/amount/currency/order binding.
6. A service-only transaction marks paid and queues one outbox event. Duplicate proof/webhooks reuse that event. Fulfillment status remains separate.

The function has a persistent 15 requests/minute payment limit per authenticated customer; order and reservation RPCs have additional limits. Configure platform-wide abuse protection as appropriate.

If gateway creation succeeds but the response/database update is interrupted, the payment row may remain `creating` or `requires_review`. Do not automatically create another gateway order. Staff must reconcile the restaurant UUID against the Razorpay receipt and repair the trusted mapping/state using project-owner tools. After a closed/interrupted checkout, customers should check Account before starting a new order.

**Automatic refunds, partial refunds and dispute accounting are not included.** Cancelling fulfillment does not refund money. Use the merchant dashboard, confirm a successful refund and reconcile the database. Menu subtotal is the charge; add any required tax/shipping/discount rules before taking live payments.

## 5. Order emails and durable scheduling

After a verified captured payment, the function queues a notification to **sultham456@gmail.com** containing customer contact, items and total. Payment receipt does not imply that staff accepted fulfillment. No paid-order notification is sent for an unpaid checkout. With migration 005, a separate new-order alert is queued and explicitly marked as NOT proof of payment.

Verify `MAIL_FROM` and the sender domain in Resend; sandbox recipient restrictions may apply. The destination Gmail address is not an authorized sender unless your provider has verified it. The function uses HTTPS, not SMTP ports.

A best-effort background task attempts delivery after capture. **Scheduled retries are mandatory** for reliability: serverless functions do not run a persistent timer.

In Supabase Dashboard enable Cron (`pg_cron`), `pg_net` and Vault. Create two Vault secrets (use the dashboard so values are not committed):
- `raaha_functions_url`: `https://jqaxfarrjchibzlaaaor.supabase.co/functions/v1`
- `raaha_email_worker_secret`: exactly the private `EMAIL_WORKER_SECRET` function value

Then run `database/supabase/email-schedule.sql` as project owner. It replaces only the job named `raaha-order-email-retry` and invokes the email function every minute. Inspect Cron/pg_net history for execution status. Do not store plaintext secret values in cron source.

Worker calls must send `x-worker-secret`. The function leases up to three jobs at a time, persists failures with exponential backoff, and stops automatic retry after ten attempts. Stale leases can be reclaimed after five minutes. Payment success is not rolled back by email failure. View email attempts/state in admin order details.

After fixing delivery, a project owner can reset an exhausted job:

```sql
update public.email_outbox
set state='pending',attempts=0,next_attempt=now(),locked_at=null
where id='ACTUAL_FAILED_JOB_UUID' and state<>'sent';
```

Delivery is at least once. Stable Resend idempotency keys help prevent duplicates within the provider's retention window, but do not prove exactly-once delivery. Verify actual inbox arrival and provider bounce/delivery logs.

## 6. React frontend hosting

```sh
npm ci
cp frontend/.env.example frontend/.env.local
# Set your real public project URL and publishable key.
npm run dev
npm run build
```

Public variables only:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY` (or legacy `VITE_SUPABASE_ANON_KEY`)

No `VITE_API_BASE_URL`, Express proxy or separate backend URL is needed. Public connection code lives in `frontend/src/supabase/client.ts`. Database calls and payment function invocation are in `frontend/src/supabase/data.ts` and `api.ts`.

### Vercel (recommended: repository root)

Leave **Root Directory empty** (repository root). The root `vercel.json` sets:

- Install: `npm ci --include=dev`
- Build: `npm run build`
- Output: **`frontend/dist`**, not `dist`

If your project has dashboard overrides enabled, reset them to the configuration above, then deploy the latest commit. A successful Vite build followed by `STATIC_BUILD_NO_OUT_DIR` means Vercel is looking in the wrong folder; npm warnings about `cache-dir` are not the cause. Do not change Vite to emit into the repository root just to satisfy an incorrect dashboard output setting.

Alternative: if **Root Directory is `frontend`**, keep it there and use the included `frontend/vercel.json`: install `npm ci --workspaces=false --include=dev`, build `npm run build`, output **`dist`**. Do not mix the two directory layouts. Both use public configuration from the frontend environment files; never add private provider secrets to Vercel browser variables.

After deployment, open the homepage, scroll through the intro, and check the menu, Account and admin routes. Use the final domain for Supabase Auth redirects and Edge Function `ALLOWED_ORIGINS`.

Netlify: base **frontend**, install/build per included `frontend/netlify.toml`, publish `dist`.

Both use hash routes, so no SPA rewrite is needed. Rebuild after public environment changes. Photos/video remain local static assets; new menu images use Supabase's public `menu-images` bucket with admin-only uploads and type/size constraints. Never place customer documents in that public bucket.

Without public Supabase configuration the app shows a preview notice and disables online actions. With configuration, database/menu failure shows an explicit retry screen. Signed-out carts stay local; signing in loads the customer's cloud cart without silently merging guest selections. Queued saves bind to the original customer's token to avoid cross-account writes.

## 7. Tests and launch checklist

```sh
npm run typecheck
npm run check:edge
npm test
npm run build
```

`test:db` uses PGlite Postgres with test-only Auth/Storage schemas. `test:edge` uses Deno and mocked external dependencies. These validate code/SQL, not real SMTP/Auth delivery, hosted Storage, live gateway payments or deployment settings. No automated test sends an email or charges money.

Before launch:
- [ ] Apply missing migrations, provision staff, review RLS/security advisories, backups and retention/privacy policies
- [ ] Verify password sign-in, signup confirmation, recovery-link delivery and synchronized database email with two customer accounts
- [ ] Test account/cart/order isolation and admin menu/image/status actions on the deployed service
- [ ] Deploy all three functions and confirm allowed origins and invalid-token/forged-proof rejection
- [ ] Complete a Razorpay **test-mode** payment, duplicate webhook and browser-close recovery
- [ ] Verify email arrival at sultham456@gmail.com and failed-delivery retry via Cron
- [ ] Set reconciliation/refund/tax/shipping operating rules and merchant legal notices
- [ ] Test real mobile/cross-browser video smoothness and checkout

The authorized Supabase project is connected and its schema/functions are deployed. Razorpay/email credentials, production Auth redirects/origins and the scheduler remain unconfigured. Complete this checklist before accepting payments.


## Restaurant inbox notifications (migration 005)

All staff notifications default to **sultham456@gmail.com** through the private `ORDER_NOTIFICATION_EMAIL` setting:

- New table request: name, phone, email, guests, date/time and message; staff still must confirm the booking.
- New order: lines, total and payment status, explicitly not proof of payment.
- Captured payment: separate verified-payment notification using the existing idempotency key.
- New customer signup and first email verification: staff alerts only; no password, OTP or verification link is forwarded. Auth verification emails must continue going to the customer's own email address.

The public Contact email link also opens `mailto:sultham456@gmail.com`. There is no separate website enquiry-submission form; direct email is sent by the visitor's email application, not the notification worker. WhatsApp/calls are not automatically forwarded.

### Deploying this change

For the authorized target `jqaxfarrjchibzlaaaor`, migrations 005/006 are now applied and all three functions are ACTIVE at version 2; do not reapply them. See SUPABASE-PROJECT.md for the remote version map. For a fresh target, first deploy all three functions (`payments`, `razorpay-webhook`, `send-order-emails`) from `database/`, because each imports the shared email processor. Then apply only `202612070005_restaurant_notifications.sql` using the authorized project SQL editor or reconciled CLI migration history. Do not rerun migrations 001–004. The processor remains compatible with existing payment jobs while rolling out.

Set `ORDER_NOTIFICATION_EMAIL=sultham456@gmail.com`, a verified `MAIL_FROM`, `RESEND_API_KEY` and `EMAIL_WORKER_SECRET` in Supabase secrets. Enable the Vault/Cron schedule in `database/supabase/email-schedule.sql`: it is required for bookings/signup/new-order notifications, not just payment retries. These database triggers only enqueue jobs; they do not call the email provider directly. Processing claims up to three jobs per invocation, retries failures up to ten attempts, and requires monitoring under load. No historical signup/order/booking events are backfilled.

The queue remains protected by RLS and service/admin grants; customers cannot enqueue arbitrary emails. No real notification is sent by automated tests. Complete an explicitly authorized delivery test after deployment and secret/scheduler configuration before relying on inbox alerts.


## Owner dashboard and two-way messages (migration 006)

After migration 005, apply `202612070006_customer_messages.sql`. Deploy the updated frontend and all three shared-source Edge Functions. Both migrations are already applied to `jqaxfarrjchibzlaaaor`; these steps are only for other/fresh targets or deliberately reconciled deployments. Migration 006 depends on 005. Customer-message email alerts use the same Resend secrets/worker/schedule; website messages and replies do not require email delivery to work.

See `OWNER-GUIDE.md` for daily operation. A customer's message queues a staff notification to the configured restaurant inbox. Staff replies are stored in the website, not automatically emailed. Customers must reopen Account and refresh messages. There is no realtime subscription, unread tracking, attachment support, or automated email parsing. Messages are limited to 2,000 characters and 30 sends per sender per hour. The inbox shows the latest 200 messages across accessible conversations (not full paginated history); older records remain in Supabase. Account shows the latest 20 orders/requests. Do not use this interface as an unlimited historical CRM.

RLS restricts message reads to the conversation customer or authorized admins. The only browser write path is a security-definer RPC that validates authenticated identity, recipient access, length and durable rate limits. Clients cannot choose sender role or modify/delete existing messages. No automatic admin grants are made based on an email address. Project owners must provision trusted staff explicitly.


## Prepared email scheduler: activation gate

For jqaxfarrjchibzlaaaor, EMAIL_WORKER_SECRET, the matching Vault entries, Cron and pg_net are now set up. The named job exists but is PAUSED. Do not rerun email-schedule.sql on this target. The checked-in script now also prepares fresh installations paused and refuses to replace an existing named job.

Before activation, add real RESEND_API_KEY and a verified MAIL_FROM privately in Supabase, confirm the recipient and review email_outbox for pending jobs. Run an explicitly approved delivery test; authenticated configuration probes are not delivery certification. Only then enable the existing job in the SQL Editor:

```sql
select cron.alter_job(jobid, active := true)
from cron.job where jobname='raaha-order-email-retry';
```

Pause with the same query using active := false. Enabling can send notifications queued since setup. Staff replies are still website-only, and customer verification codes are never sent to the staff inbox. The worker's current 500 response after successful authentication is expected until Resend sender/API credentials are configured; do not interpret this as delivery success.


## Email/password account flow

The Account form uses Supabase signInWithPassword/signUp, not signInWithOtp/verifyOtp. New passwords must be 8–128 characters and match confirmation; existing shorter passwords can still be submitted for sign-in (server policy decides validity). Passwords are handled only by Supabase Auth, never stored in profiles, orders, messages, logs or restaurant email notifications. Admin membership/RLS are unchanged.

Existing email-code accounts: select Forgot password with the same email address, open the reset email in the same browser and set a password. Do not create a duplicate account or change user UUIDs, because ownership of orders/bookings/messages uses the existing UUID.

Set Supabase Auth Site URL and allowed Redirect URLs to the exact hosted frontend origin/path. The PKCE callback uses origin + pathname (no HashRouter fragment); the PASSWORD_RECOVERY event opens the Account dialog with the new-password form. Same-browser access is needed for the stored PKCE verifier. Expired/mismatched links should be replaced by requesting a new reset link from that browser. Confirm-signup/reset templates must contain ConfirmationURL links; if the project previously used code-only templates, update those privately in the dashboard.

Auth confirmation/recovery delivery is separate from the Resend staff-notification Edge Function. Saving RESEND_API_KEY for the worker does not configure Supabase Auth SMTP. No hosted templates, redirect allowlist, password policy or email-confirmation settings were changed by this frontend update. Final-domain configuration and real Auth delivery remain to be verified; no actual signup/reset emails were sent by local tests. Use Node 22.18+ for the TypeScript-stripping auth unit tests (`npm run test:auth`).
