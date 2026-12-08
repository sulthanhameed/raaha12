-- Optional scheduling setup: run as project owner AFTER deploying functions.
-- First create two Vault secrets in Supabase Dashboard (not in source control):
-- raaha_functions_url = https://ACTUAL_PROJECT_REF.supabase.co/functions/v1
-- raaha_email_worker_secret = exactly the EMAIL_WORKER_SECRET function secret
-- Enable Supabase Cron / pg_cron, pg_net and Vault in your project first.
-- Replaces only this application's schedule; no other jobs are touched.
select cron.unschedule(jobid) from cron.job where jobname='raaha-order-email-retry';
select cron.schedule(
 'raaha-order-email-retry', '* * * * *',
 $job$
 select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name='raaha_functions_url') || '/send-order-emails',
  headers := jsonb_build_object('Content-Type','application/json','x-worker-secret',
   (select decrypted_secret from vault.decrypted_secrets where name='raaha_email_worker_secret')),
  body := '{}'::jsonb,
  timeout_milliseconds := 90000
 );
 $job$
);
