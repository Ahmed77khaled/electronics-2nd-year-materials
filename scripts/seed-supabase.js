/**
 * Administrative Supabase Resource Importer & Upsert CLI
 * Electronics 2nd Year Materials Portal
 * 
 * Strict Security & Data Integrity Protocol:
 * 1. Accepts only sb_secret_* or a legacy service_role JWT; rejects publishable/anon keys.
 * 2. Reads secrets only from environment variables; never accepts secret values as CLI args.
 * 3. NEVER reads or inspects frontend config files (js/config.js).
 * 4. NEVER logs, masks, or exposes any part of an API secret.
 * 5. Requires HTTPS for remote Supabase endpoints and supports --validate-only.
 * 6. Preserves parent_resource_id relationships via topological tiered batches.
 * 7. Fully idempotent: retains existing UUIDs on re-run via ON CONFLICT (resource_key).
 */

const https = require('https');
const { readCatalog, seedRows } = require('./catalog');

// Read secrets only from environment variables. Do not accept keys as CLI
// arguments because command history and process listings can expose them.
const args = process.argv.slice(2);
let supabaseUrl = (process.env.SUPABASE_URL || '').trim();
let adminApiKey = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const validateOnly = args.includes('--validate-only');

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--url' && args[i + 1]) supabaseUrl = args[i + 1].trim();
  if (args[i] === '--secret-key' || args[i] === '--service-key') {
    console.error('[SECURITY ERROR] Do not pass API keys as command-line arguments.');
    console.error('Set SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY in the process environment.');
    process.exit(1);
  }
}

// Current Supabase keys are opaque strings. Legacy service_role keys are JWTs.
// Accept only an elevated secret; never infer that an unknown key is privileged.
function classifyAdminKey(key) {
  if (typeof key !== 'string' || !key) return 'missing';
  if (/^sb_secret_[A-Za-z0-9_-]+$/.test(key)) return 'secret';
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return 'publishable';

  try {
    const parts = key.split('.');
    if (parts.length !== 3) return 'invalid';
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));
    if (payload.role === 'service_role') return 'legacy_service_role';
    if (payload.role === 'anon') return 'anon';
    return 'non_elevated_jwt';
  } catch (e) {
    return 'invalid';
  }
}

const adminKeyType = classifyAdminKey(adminApiKey);
if (!supabaseUrl || !adminApiKey) {
  console.error('[SECURITY ERROR] Missing Supabase URL or server-side API key.');
  console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY (preferred) or SUPABASE_SERVICE_ROLE_KEY (legacy).');
  process.exit(1);
}

let parsedSupabaseUrl;
try {
  parsedSupabaseUrl = new URL(supabaseUrl);
} catch (e) {
  console.error('[SECURITY ERROR] SUPABASE_URL is not a valid URL.');
  process.exit(1);
}
const isLocalLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(parsedSupabaseUrl.hostname);
if (parsedSupabaseUrl.protocol !== 'https:' && !(parsedSupabaseUrl.protocol === 'http:' && isLocalLoopback)) {
  console.error('[SECURITY ERROR] HTTPS is required when sending an elevated API key.');
  process.exit(1);
}

if (adminKeyType !== 'secret' && adminKeyType !== 'legacy_service_role') {
  console.error('[SECURITY REJECTION] The supplied key is not an elevated Supabase secret/service_role key.');
  console.error('Accepted formats: sb_secret_* or a legacy JWT with role="service_role".');
  process.exit(1);
}

console.log('============================================================');
console.log('SUPABASE RESOURCE IMPORT & UPSERT CLI');
console.log('============================================================');
console.log('Target URL :', supabaseUrl);
console.log('Admin key  :', adminKeyType === 'secret' ? 'Secret API key [value hidden]' : 'Legacy service_role JWT [value hidden]');
const catalog = seedRows(readCatalog());
console.log('Total Items:', catalog.tiers.flat().length);
console.log('============================================================');

if (validateOnly) {
  console.log('[Validation] URL and elevated key format accepted. No network request was made.');
  process.exit(0);
}

// HTTPS Request Helper
function requestSupabase(endpoint, method, body, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    let urlObj;
    try {
      urlObj = new URL(endpoint, supabaseUrl);
    } catch (e) {
      return reject(new Error('Invalid Supabase URL: ' + supabaseUrl));
    }

    const postData = body ? JSON.stringify(body) : null;
    const headers = {
      'apikey': adminApiKey,
      'Content-Type': 'application/json',
      ...extraHeaders
    };

    // Opaque sb_secret_* keys must only be sent in apikey. Legacy service_role
    // JWTs can be sent in both headers for backwards compatibility.
    if (adminKeyType === 'legacy_service_role') {
      headers['Authorization'] = 'Bearer ' + adminApiKey;
    }

    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
      path: urlObj.pathname + urlObj.search,
      method: method,
      headers: headers
    };

    const req = (urlObj.protocol === 'https:' ? https : require('http')).request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(data ? JSON.parse(data) : null);
          } catch (e) {
            resolve(data);
          }
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        }
      });
    });

    req.on('error', (err) => reject(new Error('Network error: ' + err.message)));
    if (postData) req.write(postData);
    req.end();
  });
}

async function upsert(table, key, rows) {
  const result = [];
  for (let start = 0; start < rows.length; start += 150) {
    const page = rows.slice(start, start + 150);
    const response = await requestSupabase(`/rest/v1/${table}?on_conflict=${key}`, 'POST', page, {
      'Prefer': 'resolution=merge-duplicates,return=representation'
    });
    if (!Array.isArray(response) || response.length !== page.length) throw new Error(`Incomplete upsert for ${table}.`);
    result.push(...response);
  }
  return result;
}

async function existingResourceIds() {
  const result = new Map();
  const limit = 400;
  for (let offset = 0; ; offset += limit) {
    const rows = await requestSupabase(`/rest/v1/resources?select=id,resource_key&order=resource_key&limit=${limit}&offset=${offset}`, 'GET');
    if (!Array.isArray(rows)) throw new Error('Could not read existing resource IDs.');
    for (const row of rows) result.set(row.resource_key, row.id);
    if (rows.length < limit) return result;
  }
}

async function runSeed() {
  try {
    await upsert('study_levels', 'key', catalog.levels);
    await upsert('portal_terms', 'key', catalog.terms);
    const courses = await upsert('courses', 'slug', catalog.courses);
    const courseIds = new Map(courses.map(course => [course.slug, course.id]));
    const resourceIds = await existingResourceIds();
    let verified = 0;

    for (const tier of catalog.tiers) {
      const existing = [];
      const newResources = [];
      for (const resource of tier) {
        const { courseSlug, parentKey, tier: depth, ...record } = resource;
        const courseId = courseIds.get(courseSlug);
        const parentId = parentKey ? resourceIds.get(parentKey) : null;
        if (!courseId || (parentKey && !parentId)) throw new Error(`Missing catalog reference for ${record.resource_key}.`);

        const id = resourceIds.get(record.resource_key);
        const row = { ...record, course_id: courseId, parent_resource_id: parentId, is_active: true };
        if (id) existing.push({ ...row, id });
        else newResources.push(row);
      }
      // PostgREST requires the same set of fields for every row in a batch.
      const updated = await upsert('resources', 'resource_key', existing);
      const inserted = await upsert('resources', 'resource_key', newResources);
      for (const row of [...updated, ...inserted]) resourceIds.set(row.resource_key, row.id);
      verified += updated.length + inserted.length;
    }
    console.log(`Verified ${catalog.terms.length} terms, ${courses.length} courses and ${verified} resources.`);
  } catch (error) {
    console.error('[FATAL ERROR during seed execution]:', error.message);
    process.exitCode = 1;
  }
}

runSeed();
