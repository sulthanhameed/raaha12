# Target Supabase project

**Project reference:** `jqaxfarrjchibzlaaaor`
**Public API URL:** `https://jqaxfarrjchibzlaaaor.supabase.co`

Connected with your authorization. The empty project was inspected before applying all six restaurant migrations. Initial live checks confirmed 8 categories, 32 dishes and 12 RLS-enabled public tables; migration 006 subsequently added the RLS-protected customer_messages table, and the menu-images storage bucket. All three Edge Functions are ACTIVE at version 2 with the current shared notification processor. No real payment or email was sent.

## Project dashboard

- [Overview](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor)
- [Table editor](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor/editor)
- [SQL editor](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor/sql)
- [Database schemas](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor/database/schemas)
- [Authentication](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor/auth/users)
- [Storage](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor/storage/files)
- [Edge Functions](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor/functions)
- [Realtime inspector](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor/realtime/inspector)
- [Security advisors](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor/advisors/security)
- [Observability](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor/observability)
- [Logs](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor/logs)
- [Integrations](https://supabase.com/dashboard/project/jqaxfarrjchibzlaaaor/integrations)

## What connects to what

| Component | Connection |
|---|---|
| React | Public project URL + publishable key in `frontend/.env.local` |
| Menu/profile/cart/admin | Supabase client → PostgREST → RLS-protected Postgres |
| Login email | Supabase Auth; trusted trigger synchronizes the database identity email |
| Menu images | Supabase Storage; admin-only upload policies |
| Payments/server secrets | Supabase Edge Functions; never browser code |
| Razorpay webhook | `https://jqaxfarrjchibzlaaaor.supabase.co/functions/v1/razorpay-webhook` |
| Email retry worker | `https://jqaxfarrjchibzlaaaor.supabase.co/functions/v1/send-order-emails` with private scheduler header |
| Developer MCP tools | Optional project-scoped authenticated connection; not a website runtime dependency |

There is no separate Express server or ORM process. Supabase's client uses the generated REST database API and Postgres RPCs. Generated database TypeScript types are supported by the helper below; they are not an ORM and do not create tables. Realtime is optional and is not enabled for private customer/order tables by default. Advisors, Logs, Observability and Integrations are administrative tools—not routes the frontend should call.

## Required access

Connect Supabase in Arena to allow authenticated project inspection and supported management tools. A dashboard link alone does not grant access. Do not share database passwords, service-role keys, Supabase personal access tokens or OAuth tokens in chat.

The URL and existing public publishable key are configured in `frontend/.env.example` and `frontend/.env.production`. Local development uses an ignored `.env.local` copy. Only public browser credentials are included. Hosting environment variables can override these values; rebuild after changes.

## Inspect before changing an existing database

Use `database/supabase/inspect-project.sql` in the SQL editor for a read-only inventory. It lists expected-table existence, policies and restaurant RPC names without selecting customer rows. Review the actual schema and migration history before applying migrations. Back up existing data.

With the official Supabase CLI installed and authenticated locally:

```sh
cd database
supabase login
supabase link --project-ref jqaxfarrjchibzlaaaor
supabase migration list
supabase db push --dry-run
# Review the plan and existing schema first. Only then:
supabase db push
```

If you previously ran migrations manually, reconcile the CLI migration history deliberately before `db push`; do not rerun CREATE TABLE migrations against existing tables. Files 001–004 are in `database/supabase/migrations/`. If 001–003 are already applied, apply only 004. This project is already migrated: do not run the initial migrations again. The connector assigned remote versions different from the local filenames; see the migration map below before any CLI db push.

## Deploy the serverless backend

After reviewing `DEPLOYMENT.md`, set the private function secrets and deploy from `database/`:

```sh
supabase secrets set --env-file supabase/functions/.env.local
supabase functions deploy payments --project-ref jqaxfarrjchibzlaaaor
supabase functions deploy razorpay-webhook --project-ref jqaxfarrjchibzlaaaor
supabase functions deploy send-order-emails --project-ref jqaxfarrjchibzlaaaor
```

Configure Razorpay's test-mode webhook URL above, a verified Resend sender, the exact frontend origins, and the Vault/Cron email retry schedule. The recipient defaults to **sultham456@gmail.com**. No real payment or email has been sent here.

## Optional generated database types

After the schema exists and the CLI is authenticated, run from repository root:

```sh
npm run supabase:types
```

This generates `frontend/src/supabase/database.types.ts` from the **actual remote schema**. It never invents schema types and leaves the existing file untouched if generation fails. Review the generated types before optionally passing `Database` to `createClient<Database>`. Current frontend code remains usable without a generated file.

## Optional MCP client setup

`mcp.example.json` is a project-scoped **read-only** remote-MCP example for compatible developer clients. It is not automatically loaded by Arena and does not connect this conversation. Sign in through your client's OAuth flow; do not put an access token in that file.

Use read-only access to inspect first. Write-enabled management access must be intentionally authorized and should be used on a development project after reviewing changes. MCP does not replace the application's public URL/key, function secrets, SQL migrations or frontend deployment.

## Remaining live verification

Still required: final hosted frontend URL, Auth Site URL/redirect allowlist, exact ALLOWED_ORIGINS, Razorpay credentials/webhook secret, verified Resend sender/API key, EMAIL_WORKER_SECRET and Vault/Cron scheduling. Auth currently retains its default localhost:3000 URL; email auth/signup and confirmation are enabled. No provider secrets existed during inspection. Complete Auth delivery, test-mode checkout/webhook replay, Storage upload, email delivery/retry and security-advisor checks after configuration. Connector ACTIVE status does not certify request-level behavior; outbound access to the public Supabase host is restricted in this workspace.

## Applied remote migration map

| Local migration | Applied remote version |
|---|---|
| 202612070001_backend.sql | 20261208054731 |
| 202612070002_menu_seed.sql | 20261208054800 |
| 202612070003_payments_email.sql | 20261208054822 |
| 202612070004_supabase_only.sql | 20261208054840 |
| 202612070005_restaurant_notifications.sql | 20261209151858 |
| 202612070006_customer_messages.sql | 20261209151917 |

Remote versions are recorded as returned by Supabase. Reconcile migration history with the CLI before future `db push`; do not reapply schema creation. All three version-2 functions were bundled from the checked-in shared source for single-file connector deployment. Normal CLI deployments use the checked-in shared sources.


## Latest authorized deployment: notifications and messages

Migrations 005/006 were missing during inspection and are now applied. Do not run them again on this target. All three functions were updated before the migrations; Supabase reports ACTIVE version 2. Verify-JWT gateway checking remains disabled intentionally; handlers authenticate customer bearer tokens, webhook signatures and the private worker header.

Read-only live checks confirmed customer_messages RLS, no anonymous read/send access, no direct authenticated INSERT, authenticated send_customer_message RPC access, and all four notification triggers. No sample customer/order/message rows or provider calls were created. The queue was empty and there were zero configured admin accounts at verification.

Only managed Supabase runtime secret names were present. Razorpay, Resend, MAIL_FROM, EMAIL_WORKER_SECRET and ALLOWED_ORIGINS were not configured. Vault exists; pg_cron and pg_net were not enabled. No scheduler was installed and no secret values were retrieved. Provider email and payments are not operational yet.

The final Vercel URL/deployment and owner Auth identity remain unverified. Ask the owner to sign in, explicitly confirm the intended admin account, then provision only that account. Do not infer admin privileges from the notification recipient. Do not enable email scheduling until real provider credentials and intended sending behavior are confirmed. A scheduled worker could send pending queued notifications once enabled.


### Subsequent scheduler setup (supersedes earlier scheduler status)

EMAIL_WORKER_SECRET is now generated and configured in Function Secrets and matching Vault storage. ORDER_NOTIFICATION_EMAIL is explicitly sultham456@gmail.com. Cron and pg_net are enabled; the raaha-order-email-retry job runs every minute only when enabled and is currently **paused** (`active=false`). No existing worker secret or Vault entry was overwritten during initial setup. RESEND_API_KEY and MAIL_FROM remain missing, so actual delivery is blocked. No secret values are stored in repository files. See LIVE-SETUP-STATUS.md for authentication probe results. Do not replace/rotate only one copy of the worker secret.


### Latest email provider status

RESEND_API_KEY is saved privately; MAIL_FROM is the test-only `Raaha Test <onboarding@resend.dev>`. One owner-approved setup-test email to the confirmed Resend account inbox was accepted by Resend (HTTP 200). Inbox receipt is not yet confirmed. Cron remains paused. See LIVE-SETUP-STATUS.md for the test ID and limitations; earlier missing-provider status is historical. No credentials were written into source files.
