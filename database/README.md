# Supabase backend and database

- `supabase/migrations/`: apply in filename order; existing projects apply only missing migrations. Migration 007 retires notification triggers/worker without deleting historical records.
- `supabase/functions/`: deploy payment and webhook handlers to Supabase Edge Functions.
- `supabase/functions/.env.example`: private function-secret names; never frontend configuration.
- `tests/`: local Postgres/RLS/security tests, run from repo root using `npm run test:db`.

See `../DEPLOYMENT.md` for setup, upgrade, Auth, payment verification, dashboard workflow, frontend hosting and live test requirements.
