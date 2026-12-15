# Raaha — React + Supabase

The React website uses Supabase Postgres, Auth and Storage directly with row-level security. Supabase Edge Functions handle Razorpay checkout verification and webhooks. Orders, bookings and customer messages are managed inside the website; automatic restaurant email notifications are removed.

**No Express process, separate API host, or Render deployment is needed.**

```text
frontend/                           React/Vite website and public media
  src/supabase/client.ts            Public Supabase connection
  src/supabase/data.ts              RLS data access and payment function calls
database/supabase/migrations/       Postgres schema, menu seed and security
database/supabase/functions/        Payment, webhook and email Edge Functions
```

Target project: `jqaxfarrjchibzlaaaor`. See **[SUPABASE-PROJECT.md](SUPABASE-PROJECT.md)** for connection requirements and project-specific instructions.

Start with **[START-HERE.md](START-HERE.md)** and follow **[DEPLOYMENT.md](DEPLOYMENT.md)**. If upgrading the previously configured database, apply only migrations not already applied (migration 004 moves identity sync/validation to Supabase).

```sh
npm ci
npm run dev
npm run typecheck
npm run check:edge
npm test
npm run build
```

The frontend hosts on Vercel/Netlify; Supabase hosts the backend functions/database. Only the public project URL and publishable key belong in frontend environment variables. Payment/email/service-role secrets remain in Supabase Functions secrets.

The authorized Supabase project has migrations 001–007 applied and two payment Edge Functions deployed. Restaurant email delivery, its secrets and scheduler have been removed. Supabase Auth password/recovery flows remain separate; signup no longer requires email confirmation. See [LIVE-SETUP-STATUS.md](LIVE-SETUP-STATUS.md) for live status and [DEPLOYMENT.md](DEPLOYMENT.md) for launch checks. Tests do not charge money or send email.
