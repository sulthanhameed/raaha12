# Supabase backend and database

- `supabase/migrations/`: apply in filename order; existing projects apply only missing migrations.
- `supabase/functions/`: deploy payment, webhook and email handlers to Supabase Edge Functions.
- `supabase/functions/.env.example`: private function-secret names; never frontend configuration.
- `supabase/email-schedule.sql`: optional setup script for the required reliable email retry schedule after Cron/pg_net/Vault are configured.
- `tests/`: local Postgres/RLS/security tests, run from repo root using `npm run test:db`.

See `../DEPLOYMENT.md` for setup, upgrade, Auth, payment verification, merchant email, cron, frontend hosting and live test requirements.
