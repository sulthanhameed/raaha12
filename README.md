# Raaha — React + Supabase

The React website uses Supabase Postgres, Auth and Storage directly with row-level security. Supabase Edge Functions handle Razorpay checkout verification/webhooks and paid-order emails to **sultham456@gmail.com**.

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

The frontend is configured for the authorized raaha12 Supabase project; all four migrations and three Edge Functions are deployed. Razorpay, Resend, production Auth redirects/origins and the email schedule still need configuration. See [SUPABASE-PROJECT.md](SUPABASE-PROJECT.md) for verified live status. Tests use local Postgres and mocked external services; they do not charge money or send real email. Configure cron for durable email retries and finish the live test-mode launch checklist before accepting payments.
