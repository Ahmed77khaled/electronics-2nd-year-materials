import { timingSafeEqual } from "node:crypto";
import { createClient } from "npm:@supabase/supabase-js@2";
import { listDriveFolder } from "./drive.ts";

function serviceKey(): string | undefined {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const secret = Deno.env.get("DRIVE_IMPORT_TOKEN");
  if (!secret) return new Response("Drive import is not configured", { status: 503 });

  const encode = new TextEncoder();
  const actual = encode.encode(request.headers.get("Authorization") || "");
  const expected = encode.encode(`Bearer ${secret}`);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return new Response(null, { status: 401 });
  }

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const roleKey = serviceKey();
    const googleKey = Deno.env.get("GOOGLE_DRIVE_API_KEY");
    if (!url || !roleKey || !googleKey) {
      return new Response("Drive import is not configured", { status: 503 });
    }
    const client = createClient(url, roleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const scannedAt = new Date().toISOString();
    const deadline = AbortSignal.timeout(48_000);
    const { data: sources, error } = await client.rpc("get_drive_import_sources").abortSignal(deadline);
    if (error) throw new Error(`Could not load Drive import sources (${error.code})`);

    const folders = sources || [];
    const queue = folders.values();
    let attempted = 0;
    let scanned = 0;
    let failed = 0;

    async function scanFolders(apiKey: string) {
      for (const source of queue) {
        if (deadline.aborted) return;
        attempted++;
        try {
          const signal = AbortSignal.any([deadline, AbortSignal.timeout(8_000)]);
          const files = await listDriveFolder(source.drive_folder_id, apiKey, fetch, signal);
          const { data: applied, error: saveError } = await client.rpc("record_drive_import_scan", {
            p_folder_key: source.folder_key,
            p_drive_folder_id: source.drive_folder_id,
            p_scanned_at: scannedAt,
            p_files: files,
          }).abortSignal(deadline);
          if (saveError) throw new Error(`Could not record Drive scan (${saveError.code})`);
          if (applied) scanned++;
        } catch (error) {
          failed++;
          console.error(source.folder_key, error instanceof Error ? error.message : "Drive import failed");
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(folders.length, 8) }, () => scanFolders(googleKey)));
    return Response.json(
      { scanned, failed, pending: folders.length - attempted },
      { status: failed && !scanned ? 502 : 200 },
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Drive import failed");
    return new Response("Drive import failed", { status: 502 });
  }
});
