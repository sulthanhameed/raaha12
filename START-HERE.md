# Start the Supabase version

1. Open `SUPABASE-PROJECT.md` for your target project `jqaxfarrjchibzlaaaor`, then review database migrations as described in `DEPLOYMENT.md`. For an existing project apply **only missing migrations**, not all files again.
2. Copy `frontend/.env.example` to `frontend/.env.local` and set the public Supabase project URL and publishable key.
3. Configure email-code Auth templates and provision a staff user.
4. Set private Supabase Function secrets from `database/supabase/functions/.env.example`.
5. Deploy `payments`, `razorpay-webhook` and `send-order-emails`. Configure Razorpay's captured webhook and the scheduled email worker.
6. From the repository root:

```sh
npm ci
npm run dev
```

Open the Vite website. There is no separate Express server, local API proxy, `VITE_API_BASE_URL`, or Render service to start.

## Hosting folders

- **frontend/** → Vercel or Netlify. Public connection: `src/supabase/client.ts`.
- **database/supabase/migrations/** → Supabase Postgres.
- **database/supabase/functions/** → Supabase Edge Functions.

Build the frontend with `npm run build` (output: `frontend/dist`). Keep Razorpay, webhook, Resend and service-role keys out of the frontend. All live configuration, scheduling and test-mode payment instructions are in `DEPLOYMENT.md`.

Without Supabase public configuration, the frontend runs in marked preview mode. Online actions are not silently treated as successful. Code wiring does not mean your live database, payment account or email provider has been deployed or verified.
