create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if not exists (
    select 1 from vault.decrypted_secrets
    where name = 'drive_import_function_url'
      and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/drive-import-scan$'
  ) or not exists (
    select 1 from vault.decrypted_secrets
    where name = 'drive_import_token' and length(decrypted_secret) >= 32
  ) then
    raise exception 'Configure the Drive import function URL and token in Supabase Vault first.';
  end if;
end;
$$;

select cron.schedule('drive-import-suggestions', '*/5 * * * *', $job$
  select net.http_post(
    url := endpoint.decrypted_secret,
    headers := jsonb_build_object('Authorization', 'Bearer ' || token.decrypted_secret, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  )
  from vault.decrypted_secrets endpoint
  cross join vault.decrypted_secrets token
  where endpoint.name = 'drive_import_function_url'
    and endpoint.decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/drive-import-scan$'
    and token.name = 'drive_import_token'
    and length(token.decrypted_secret) >= 32;
$job$);
