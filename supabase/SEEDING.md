# Supabase Resource Seeding

The importer reads `data/catalog.json` and `data/terms/`. It registers every configured
level and term, then imports the courses and resource hierarchy for published terms.
Course slugs and resource keys are the upsert identifiers, so existing UUIDs and published
files are retained.

## Required migrations

Apply the repository migrations through `014_catalog_terms.sql` in order. Migration 003 supplies
the original second-year catalog and 014 assigns it to `year-2-t1`. When a level or term is
added or published, run the importer before publishing the freshly generated site pages.

## Credentials

Use a server-side **Secret API key** (`sb_secret_...`) from Supabase. The CLI also supports the
legacy JWT-based `service_role` key for compatibility. It explicitly rejects publishable keys,
legacy `anon` keys, and other non-elevated credentials.

New API keys are preferred:

- `SUPABASE_URL`: project URL.
- `SUPABASE_SECRET_KEY`: server-side Secret API key.

Legacy compatibility:

- `SUPABASE_SERVICE_ROLE_KEY`: legacy elevated key (use only while migrating to the new API keys).

Never use `SUPABASE_ANON_KEY` or a publishable key for the importer. Never store a secret key in
Git, `js/config.js`, HTML, or browser JavaScript. Do not pass secrets in command-line arguments;
the importer reads them only from environment variables.

## PowerShell example

```powershell
$env:SUPABASE_URL = "https://YOUR_PROJECT_REF.supabase.co"
$env:SUPABASE_SECRET_KEY = "sb_secret_..."

# Validate the URL and key format without contacting Supabase or changing data.
node scripts/seed-supabase.js --validate-only

# Run the import.
node scripts/seed-supabase.js

# Remove the secret from this PowerShell process when finished.
Remove-Item Env:SUPABASE_SECRET_KEY
Remove-Item Env:SUPABASE_URL
```

## Google Drive suggestions

The scanner follows the catalog's existing publication folders across all published
terms and suggests newly uploaded files to admins. Enable Google Drive API in Google Cloud
and create a standard API key restricted to that API. Each watched Drive folder must be
readable by anyone with its link.

1. Apply migration `015_drive_import_suggestions.sql` after the catalog migrations.
2. Set `GOOGLE_DRIVE_API_KEY` and a random `DRIVE_IMPORT_TOKEN` of at least 32 characters
   in the project's Edge Function secrets. Deploy `drive-import-scan` using the repository's
   function configuration.
3. In Supabase Vault, create `drive_import_function_url` with the deployed function's
   full URL and `drive_import_token` with the same token as `DRIVE_IMPORT_TOKEN`.
   Run `supabase/drive-import-cron.sql` in the SQL editor to schedule the scan every five minutes.
4. In the admin's Publish File page, wait for the first successful scan of the test folder.
   Upload a new PDF to a catalog folder, then refresh the suggestions after
   the next scan. Confirm the proposed destination, link, and optional notification
   in the existing publication form.

The first successful scan of each Drive folder establishes its baseline. Published catalog
updates add their folders automatically. Duplicate links are scanned once. The scanner reads file metadata.
Publication and student notifications require an administrator's action in the form.

For the legacy key, set `SUPABASE_SERVICE_ROLE_KEY` instead of
`SUPABASE_SECRET_KEY`.

The importer sends opaque `sb_secret_...` values in the `apikey` header only. It sends a Bearer
header only for legacy JWT `service_role` keys. Remote endpoints must use HTTPS; HTTP is permitted
only for localhost loopback development.

The CLI performs privileged writes and bypasses RLS. Run it only from a trusted developer machine
or controlled backend environment after verifying the target project URL.
