# Supabase-only backend deployment

> **Existing target already set up:** `jqaxfarrjchibzlaaaor` has migrations 001–007 and both payment functions deployed. Do not rerun initial migrations on it. See `SUPABASE-PROJECT.md` for project details and remaining configuration. The migration instructions below are for fresh projects or deliberately reconciled upgrades.

## Architecture

React/Vite → Supabase Auth, PostgREST database API and Storage (RLS protected).

Sensitive operations → Supabase Edge Functions:
- `payments/checkout`: authenticated, server-priced Razorpay order initialization.
- `payments/verify`: authenticated ownership, signature, amount/currency and capture verification.
- `razorpay-webhook`: signed captured-payment recovery if the browser closes.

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
3. `202612070003_payments_email.sql` — historical payment/queue schema (notifications retired by 007).
4. `202612070004_supabase_only.sql` — Auth email trigger, admin payment/email reads, direct-cart validation and shared Edge payment request limits.

5. `202612070005_restaurant_notifications.sql` — historical notification schema (disabled by 007).
6. `202612070006_customer_messages.sql` — private customer/staff conversations and website reply RPCs.
7. `202612070007_remove_email_notifications.sql` — retire notification triggers/worker; preserve verified payments and records.

**Upgrading an existing installation:** back up first, reconcile remote migration history and apply only missing migrations in order. The authorized project already has all seven applied. Do not rewrite or reapply historical migrations. Migration 007 must remain applied; earlier notification schema is retained only for history and fresh-install compatibility.

Identity emails are stored in managed `auth.users` and synchronized to private `customer_emails` by a trusted trigger. Clients cannot forge that email. Profiles, carts, orders, reservations and admin membership remain RLS protected. Customers cannot change order prices/totals/payment state or elevate privileges. Public menu reads expose only available dishes.

For local database development, from `database/`, use `supabase start` then `supabase db reset` (requires Docker). The menu seed is a migration; standalone seed execution is disabled in config.

## 2. Configure Supabase Auth

Enable email/password signups. Account now has Sign in (email/password), Create account (password confirmation) and Forgot password. Normal sign-in does not send an email code. Disable Confirm email in Supabase Auth (hosted `mailer_autoconfirm=true`; local `auth.email.enable_confirmations=false`). New signups receive a session immediately, without an email link. Email ownership is not verified, so do not treat a stored email as proof of identity or use it to grant staff access. Keep Reset Password templates using the standard `{{ .ConfirmationURL }}` link. No SQL password storage is added.

Configure production Auth SMTP/delivery, Site URL, rate limits and bot protection. Auth password-reset delivery is managed separately from the website business workflow. Do not assume the default trial email service can deliver to every customer in production.

Sign in once, then find that user's UUID in Supabase Authentication. Provision staff using the SQL editor as project owner:

```sql
insert into public.admin_users(user_id) values ('ACTUAL_AUTH_USER_UUID');
```

There is no client admin-promotion endpoint. Open Account → Restaurant admin or `/#/admin`. Staff can manage categories/dishes/images, inspect order lines and contact details, review payment state and change fulfillment/reservation status. Lists show the latest 200 records; older records remain in the dashboard until pagination is added.

## 3. Deploy Edge Functions

Private secret examples: `database/supabase/functions/.env.example`. Copy to a private file and fill it in. Do not put these secrets in frontend settings, chat or source control.

From `database/`:

```sh
supabase secrets set --env-file supabase/functions/.env.local
supabase functions deploy payments
supabase functions deploy razorpay-webhook
```

The managed runtime supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Do not copy the service-role key into any `VITE_` variable. The frontend publishable key and database RLS are separate from those private function credentials.

Set these function secrets:

| Name | Purpose |
|---|---|
| `ALLOWED_ORIGINS` | Exact frontend origins, comma-separated, no paths/trailing slash/wildcard |
| `RAZORPAY_KEY_ID` | Start with a test-mode checkout key |
| `RAZORPAY_KEY_SECRET` | Private matching Razorpay secret |
| `RAZORPAY_WEBHOOK_SECRET` | Separate random webhook signing secret |

Examples for origins: `http://localhost:5173,https://your-site.example`. Add exact approved preview origins only when needed. The payment function checks origin, validates the bearer token using `auth.getUser`, and uses that customer token for RLS-protected RPCs. Service-role operations are restricted to trusted payment tasks.

`verify_jwt=false` in the included function configuration is intentional: the payment handler validates the user explicitly (compatible with modern publishable keys), the webhook validates the raw Razorpay HMAC. Do not remove those handler-level checks. CORS is not authorization.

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
6. A service-only transaction marks paid without sending or queuing email. Duplicate proof/webhooks are idempotent. Fulfillment status remains separate.

The function has a persistent 15 requests/minute payment limit per authenticated customer; order and reservation RPCs have additional limits. Configure platform-wide abuse protection as appropriate.

If gateway creation succeeds but the response/database update is interrupted, the payment row may remain `creating` or `requires_review`. Do not automatically create another gateway order. Staff must reconcile the restaurant UUID against the Razorpay receipt and repair the trusted mapping/state using project-owner tools. After a closed/interrupted checkout, customers should check Account before starting a new order.

**Automatic refunds, partial refunds and dispute accounting are not included.** Cancelling fulfillment does not refund money. Use the merchant dashboard, confirm a successful refund and reconcile the database. Menu subtotal is the charge; add any required tax/shipping/discount rules before taking live payments.

## 5. Dashboard-only restaurant workflow

Automatic restaurant email notifications have been removed. Use Restaurant admin to view orders, bookings and customer conversations; refresh to load new activity. Staff replies stay inside the website. Supabase Auth password-reset email remains separate and must be configured for production.

Migration `202612070007_remove_email_notifications.sql` removes notification triggers and the worker RPC, while preserving historical private queue rows, customer identity emails and verified payment capture. Fresh databases must apply migrations 001–007 in order; existing databases apply only missing migrations after reconciling remote history. Never restore the retired notification worker or retry schedule.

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
- [ ] Verify password sign-in, immediate signup sign-in, recovery-link delivery and synchronized database email with two customer accounts
- [ ] Test account/cart/order isolation and admin menu/image/status actions on the deployed service
- [ ] Deploy both functions and confirm allowed origins and invalid-token/forged-proof rejection
- [ ] Complete a Razorpay **test-mode** payment, duplicate webhook and browser-close recovery
- [ ] Set reconciliation/refund/tax/shipping operating rules and merchant legal notices
- [ ] Test real mobile/cross-browser video smoothness and checkout

The authorized Supabase project is connected and its schema/functions are deployed. Razorpay credentials and production Auth redirects/origins still require verification. Complete this checklist before accepting payments.



See LIVE-SETUP-STATUS.md for current hosted removal status. Never blindly reapply historical migrations to the existing project.
