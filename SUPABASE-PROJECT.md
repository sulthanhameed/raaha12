# Target Supabase project

**Project reference:** `jqaxfarrjchibzlaaaor`
**Public API URL:** `https://jqaxfarrjchibzlaaaor.supabase.co`

Connected with your authorization. The empty project was inspected before applying all four restaurant migrations. Live checks confirm 8 categories, 32 dishes, 12 RLS-enabled public tables, and the menu-images storage bucket. All three Edge Functions are ACTIVE. No real payment or email was sent.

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

Remote versions are recorded as returned by Supabase. Reconcile migration history with the CLI before future `db push`; do not reapply schema creation. Payment and webhook functions were bundled from the shared source for single-file connector deployment; the email worker uses an equivalent standalone implementation. Normal CLI deployments use the checked-in shared sources.
