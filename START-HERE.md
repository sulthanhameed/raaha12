# Start the Supabase version

1. Open `SUPABASE-PROJECT.md` for your target project `jqaxfarrjchibzlaaaor`, then review database migrations as described in `DEPLOYMENT.md`. For an existing project apply **only missing migrations**, not all files again.
2. Copy `frontend/.env.example` to `frontend/.env.local` and set the public Supabase project URL and publishable key.
3. Configure email/password Auth with signup-confirmation/reset links, production redirect URLs, and provision a staff user.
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

For Vercel, leave Root Directory empty: the root `vercel.json` publishes `frontend/dist`. If Root Directory is `frontend` instead, its local config publishes `dist`. Reset any dashboard output override that conflicts with the selected layout.

## Frontend/backend environment connection

- Local frontend configuration: `frontend/.env` (ignored by Git). Copy `frontend/.env.example` there in a fresh checkout. Production defaults remain in `frontend/.env.production`.
- The public Supabase URL/key connect React to the same project's database, Auth, Storage and Edge Functions. The SDK derives `/functions/v1/payments/checkout` and `/functions/v1/payments/verify` automatically; no separate Express backend URL is needed.
- Private backend configuration: `database/supabase/functions/.env.local` (ignored by Git). Add real Razorpay/Resend/worker credentials privately; blank values do not enable those services. Replace/add `ALLOWED_ORIGINS` with the exact final frontend origin before deploying.
- Deployed Supabase functions receive their own Supabase URL and service credentials from the managed runtime. Do not copy service-role credentials into frontend files.
- Local files do not update hosted secrets. After filling the private file, upload with `supabase secrets set --project-ref jqaxfarrjchibzlaaaor --env-file database/supabase/functions/.env.local`, or use the Supabase dashboard. Never upload empty credentials over existing working secrets.
- Restart Vite after changing `.env`; rebuild/redeploy after changing production public variables. `.env.local` and hosting environment variables can override the defaults.
