'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readCatalog, seedRows } = require('../scripts/catalog');
const { renderSite } = require('../scripts/build-portal');

function fixtureCatalog() {
  const source = path.join(__dirname, '..', 'data');
  const tempRoot = fs.realpathSync(os.tmpdir());
  const directory = fs.mkdtempSync(path.join(tempRoot, 'electronics-catalog-'));
  const write = (file, data) => fs.writeFileSync(path.join(directory, file), JSON.stringify(data));
  try {
    fs.mkdirSync(path.join(directory, 'terms'));
    for (const file of fs.readdirSync(path.join(source, 'terms'))) {
      fs.copyFileSync(path.join(source, 'terms', file), path.join(directory, 'terms', file));
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(source, 'catalog.json'), 'utf8'));
    for (const level of [
      { key: 'prep', name: 'الفرقة الإعدادية', shortName: 'إعدادي', heading: 'Electronics Prep Resources', order: 0 },
      { key: 'year-4', name: 'الفرقة الرابعة', shortName: 'رابعة', heading: 'Electronics 4th Year Resources', order: 4 }
    ]) {
      if (!manifest.levels.some(item => item.key === level.key)) manifest.levels.push(level);
    }
    write('catalog.json', manifest);

    for (const [levelKey, number, label] of [['prep', 1, 'مادة إعدادي تجريبية'], ['year-4', 1, 'مادة رابعة تجريبية'], ['year-2', 2, 'مادة الترم الثاني التجريبية'], ['year-3', 1, 'مادة تالتة تجريبية']]) {
      const key = `${levelKey}-t${number}`;
      const suffix = key.toUpperCase().replaceAll('-', '_');
      write(`terms/${key}.json`, {
        key, levelKey, number, status: 'published',
        subjects: [{ id: `SUB_FIXTURE_${suffix}`, nameAr: label, doctor: 'محاضر التجربة',
          url: `https://drive.google.com/drive/folders/fixtureFolder${suffix}`,
          cards: [{ id: `SUB_SOURCE_${suffix}`, title: 'Example source', subfolders: [
            { id: `SUB_EXAMS_${suffix}`, name: 'Exams', chips: ['Quizzes', 'Finals', 'Midterms'].map(name => ({
              id: `SUB_${name.toUpperCase()}_${suffix}`, name
            })) },
            { id: `SUB_SHEETS_${suffix}`, name: 'Sheets' },
            { id: `SUB_LECTURES_${suffix}`, name: 'Lectures' }
          ] }] }]
      });
    }
    return readCatalog(directory);
  } finally {
    const resolved = fs.realpathSync(directory);
    if (path.dirname(resolved) === tempRoot && path.basename(resolved).startsWith('electronics-catalog-')) {
      fs.rmSync(resolved, { recursive: true });
    }
  }
}

if (require.main === module) {
  const live = readCatalog();
  assert.equal(live.defaultTerm.route, '');
  const output = renderSite(live);
  for (const route of ['index.html', 'year-2/term-2/index.html', 'year-3/term-1/index.html', 'year-3/term-2/index.html']) assert(output.has(route));
  for (const term of live.terms.filter(entry => entry.status === 'planned')) {
    const shell = output.get(`${term.route}index.html`);
    assert(shell.includes('قريبًا'));
    assert(!shell.includes('id="directory-search"'));
  }

  const expanded = fixtureCatalog();
  const expandedPages = renderSite(expanded);
  const seed = seedRows(expanded);
  for (const termKey of ['prep-t1', 'year-4-t1', 'year-2-t2', 'year-3-t1']) {
    const term = expanded.terms.find(entry => entry.key === termKey);
    const subject = term.subjects[0];
    const page = expandedPages.get(`${term.route}index.html`);
    assert(page.includes(`data-portal-term="${termKey}"`));
    assert(page.includes(`data-resource-id="${subject.id}"`));
    assert.deepEqual(Array.from(page.matchAll(/class="(?:folder|folder-chip)"[^>]*><bdi>([^<]+)<\/bdi>/g), match => match[1]),
      ['Example source', 'Lectures', 'Sheets', 'Exams', 'Quizzes', 'Midterms', 'Finals']);
    assert(/src="\.\.\/\.\.\/js\/portal-terms\.js(?:\?v=\d+)?"/.test(page));
    assert(!expandedPages.get('index.html').includes(subject.id));
    assert.equal(expanded.resources[subject.id].termKey, termKey);
    assert(seed.courses.some(course => course.slug === expanded.resources[subject.id].courseSlug && course.term_key === termKey));
    assert(seed.tiers.flat().some(row => row.resource_key === subject.id));
  }
  assert(expandedPages.get('data/resourceRegistry.js').includes('"levelKey": "prep"'));
  assert(expandedPages.get('data/resourceRegistry.js').includes('"levelKey": "year-4"'));
  console.log('Original routes, draft pages, and consistent folder ordering across terms passed.');
}

module.exports = { fixtureCatalog };
