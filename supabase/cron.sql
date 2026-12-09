-- Runs the reminder function every 15 minutes. Run AFTER deploying the function (SETUP-SYNC.md, Part B step 4).
-- Replace PROJECT_REF with your project's reference id and CRON_SECRET with the secret you set.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('movementor-remind') where exists (select 1 from cron.job where jobname = 'movementor-remind');
select cron.schedule(
  'movementor-remind',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://PROJECT_REF.supabase.co/functions/v1/remind',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'CRON_SECRET'),
    body := '{}'::jsonb
  );
  $$
);
