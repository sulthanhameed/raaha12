-- Prepare the restaurant email schedule PAUSED. No email is sent by this script.
-- On jqaxfarrjchibzlaaaor this setup has already been applied; do not rerun it.
-- For a fresh target, enable pg_cron, pg_net and Vault as project owner first.
-- Create these two Vault entries privately (never commit actual secrets):
-- raaha_functions_url = https://ACTUAL_PROJECT_REF.supabase.co/functions/v1
-- raaha_email_worker_secret = exactly the EMAIL_WORKER_SECRET function secret
-- Configure RESEND_API_KEY, a verified MAIL_FROM, and the intended recipient
-- before testing delivery and enabling this schedule.
-- Atomic DO block prevents a job from running before it is paused.
do $$
declare job_id bigint;
begin
 if exists(select 1 from cron.job where jobname='raaha-order-email-retry') then
  raise exception 'Restaurant email schedule already exists; inspect it rather than replacing it';
 end if;
 if (select count(*) from vault.secrets where name in ('raaha_functions_url','raaha_email_worker_secret'))<>2 then
  raise exception 'Create the two restaurant Vault entries first';
 end if;
 job_id := cron.schedule(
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
 perform cron.alter_job(job_id, active := false);
end $$;

-- Inspect without displaying secrets:
select jobname,schedule,active from cron.job where jobname='raaha-order-email-retry';

-- ONLY AFTER provider configuration, delivery approval and queue review:
-- select cron.alter_job(jobid, active := true)
-- from cron.job where jobname='raaha-order-email-retry';
-- To pause again:
-- select cron.alter_job(jobid, active := false)
-- from cron.job where jobname='raaha-order-email-retry';
