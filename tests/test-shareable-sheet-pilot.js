'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.join(__dirname, '..');
const script = fs.readFileSync(path.join(root, 'js/portal-terms.js'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/018_shareable_sheet_pilot.sql'), 'utf8');
const home = 'https://example.test/electronics-2nd-year-materials/';
const key = 'SUB_04_CIRCUITS_SHEETS_FILE_1gGRpCDSC7ZkdwVnTfJi93gLxG9LqDSS2';
const link = home + '?material=' + key;
const terms = { 'year-2-t1': { key: 'year-2-t1', route: '' }, 'year-3-t1': { key: 'year-3-t1', route: 'year-3/term-1/' } };
const user = { id: 'student', user_metadata: { portal_preferred_term: 'year-3-t1' } };

function portal(href, storage, term = 'year-2-t1') {
  let redirected;
  const window = {
    location: { href, replace(url) { redirected = url; } },
    ResourceRegistry: { getTerm(id) { return terms[id]; }, metadata: { defaultTermKey: 'year-2-t1' } },
    sessionStorage: { setItem: (k, v) => storage.set(k, v), getItem: k => storage.get(k), removeItem: k => storage.delete(k) }
  };
  vm.runInNewContext(script, { window, URL, document: { documentElement: { dataset: { portalTerm: term, portalBase: home } } } });
  return { terms: window.PortalTerms, redirect: () => redirected };
}

const browser = new Map();
const shared = portal(link, browser);
assert.equal(shared.terms.sharedMaterialUrl(key), link);
assert.equal(shared.terms.sharedMaterialUrl('../invalid'), null);
assert.equal(shared.terms.sharedMaterialUrl('another-file'), home + '?material=another-file');
assert.equal(portal(home + '?material=' + 'x'.repeat(151), new Map()).terms.sharedMaterialKey(), null);
assert.equal(shared.terms.routeAccount(user), false);
assert.equal(shared.redirect(), undefined);
shared.terms.rememberOAuthTerm();

const callback = portal(home, browser);
assert.equal(callback.terms.routeAccount(user), true);
assert.equal(callback.redirect(), link);
assert.equal(browser.size, 0);

const otherLink = home + 'year-3/term-1/?material=another-file';
const other = portal(otherLink, browser, 'year-3-t1');
assert.equal(other.terms.sharedMaterialKey(), 'another-file');
assert.equal(other.terms.sharedMaterialUrl('another-file'), otherLink);
other.terms.rememberOAuthTerm();
const otherCallback = portal(home, browser);
assert.equal(otherCallback.terms.routeAccount(user), true);
assert.equal(otherCallback.redirect(), otherLink);

const regularVisit = portal(home, new Map());
assert.equal(regularVisit.terms.routeAccount(user), true);
assert.equal(regularVisit.redirect(), home + 'year-3/term-1/');

assert.ok(migration.includes(key));
assert.ok(migration.includes('on conflict (resource_key) do nothing'));
console.log('Shareable sheet: exact stable URL, OAuth restoration, saved-term precedence and pilot migration passed.');
