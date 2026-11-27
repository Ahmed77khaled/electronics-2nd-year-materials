const driveIdPattern = /^[A-Za-z0-9_-]{10,150}$/;
const resourceKeyPattern = /^[A-Za-z0-9_-]{1,150}$/;

type DriveEntry = {
  id?: string;
  name?: string;
  mimeType?: string;
  resourceKey?: string;
};

export type DriveFile = { id: string; name: string; resource_key?: string };

export async function listDriveFolder(
  folderId: string,
  apiKey: string,
  request: typeof fetch = fetch,
  signal: AbortSignal = AbortSignal.timeout(8_000),
): Promise<DriveFile[]> {
  if (!driveIdPattern.test(folderId)) throw new Error("Invalid Drive folder ID");
  const headers = { "x-goog-api-key": apiKey };
  const endpoint = "https://www.googleapis.com/drive/v3/files";

  const folder = new URL(`${endpoint}/${folderId}`);
  folder.search = new URLSearchParams({ fields: "id,mimeType,trashed", supportsAllDrives: "true" }).toString();
  const lookup = await request(folder, { headers, signal });
  if (!lookup.ok) throw new Error(`Drive folder lookup failed (HTTP ${lookup.status})`);
  const metadata = await lookup.json();
  if (metadata.id !== folderId || metadata.mimeType !== "application/vnd.google-apps.folder" || metadata.trashed) {
    throw new Error("The Drive folder is unavailable");
  }

  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    q: `'${folderId}' in parents and trashed = false`,
    fields: "nextPageToken,incompleteSearch,files(id,name,mimeType,resourceKey)",
    pageSize: "1000",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  }).toString();

  const files = new Map<string, DriveFile>();
  const usedPageTokens = new Set<string>();
  let nextPage = "";
  do {
    if (nextPage) {
      if (usedPageTokens.has(nextPage)) throw new Error("Drive repeated a page token");
      usedPageTokens.add(nextPage);
      url.searchParams.set("pageToken", nextPage);
    }

    const response = await request(url, { headers, signal });
    if (!response.ok) throw new Error(`Drive file listing failed (HTTP ${response.status})`);
    const page = await response.json();
    if (page.incompleteSearch || !Array.isArray(page.files)) throw new Error("Incomplete Drive file listing");

    for (const file of page.files as DriveEntry[]) {
      if (!file.id || !driveIdPattern.test(file.id) || !file.mimeType ||
        file.mimeType.startsWith("application/vnd.google-apps.")) continue;
      const name = [...(file.name?.trim() || "")].slice(0, 180).join("");
      if (!name) continue;

      const item: DriveFile = { id: file.id, name };
      if (file.resourceKey && resourceKeyPattern.test(file.resourceKey)) item.resource_key = file.resourceKey;
      files.set(item.id, item);
    }
    nextPage = typeof page.nextPageToken === "string" ? page.nextPageToken : "";
  } while (nextPage);

  return [...files.values()];
}
