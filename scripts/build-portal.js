'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { readCatalog } = require('./catalog');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replaceAll('\r\n', '\n');
const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => htmlEntities[char]);
const json = value => JSON.stringify(value, null, 2);

function fill(template, values) {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
    if (!Object.hasOwn(values, key)) throw new Error(`Unknown template field ${key}`);
    return values[key];
  });
}

function icon(name, className = '') {
  return `<svg${className ? ` class="${className}"` : ''} aria-hidden="true"><use href="#i-${escapeHtml(name)}"/></svg>`;
}

function external(resource, type, className, body, title) {
  const label = title ? ` title="${escapeHtml(title)}"` : '';
  if (!resource.url) return `<span class="${className}">${body}</span>`;
  return `<a class="${className}" href="${escapeHtml(resource.url)}" data-resource-id="${escapeHtml(resource.id)}" data-resource-type="${type}" target="_blank" rel="noopener noreferrer"${label}>${body}</a>`;
}

function labelOf(resource) {
  return resource.display?.label || resource.title || resource.name;
}

const folderOrder = [
  ['lectures', 'lecture', 'lectures & revision', 'lectures & summaries', 'material', 'محاضرات', 'المحاضرات'],
  ['sections', 'سكاشن', 'السكاشن'],
  ['labs', 'لابات', 'اللابات'],
  ['sheets', 'sheets & assignments', 'شيتات', 'الشيتات'],
  ['book', 'books', 'references'],
  ['exams', 'all exams'],
  ['quizzes', 'quizes', 'quiz', 'كويزات', 'الكويزات'],
  ['midterms', 'midterm', 'midterms exams', 'ميدترم', 'الميدترم', 'ميد تيرم'],
  ['finals', 'final', 'final exams', 'فاينل', 'الفاينل'],
  [], // Source-specific material goes before video links.
  ['youtube']
];

function orderedFolders(folders = []) {
  const rank = folder => {
    const label = labelOf(folder)?.trim().toLowerCase();
    const index = folderOrder.findIndex(names => names.includes(label));
    return index < 0 ? folderOrder.length - 2 : index;
  };
  return [...folders].sort((first, second) => rank(first) - rank(second));
}

function renderFolderContents(folder) {
  const description = folder.display?.description ?? folder.desc;
  const linkedFolders = new Set([...(folder.chips || []), ...(folder.subfolders || [])]
    .filter(child => child.url).map(child => child.id));
  const entries = (folder.items || [])
    .filter(item => !linkedFolders.has(item.display?.replacedBy))
    .map(item => `<li>${escapeHtml(item.title)}</li>`);
  const exams = [];
  for (const chip of orderedFolders(folder.chips)) {
    const label = labelOf(chip);
    const link = external(chip, 'chip', 'folder-chip', `<bdi>${escapeHtml(label)}</bdi>`, `فتح مجلد ${label}`);
    const detail = chip.display?.description ?? chip.desc;
    const list = folder.display?.examChipIds?.includes(chip.id) ? exams : entries;
    list.push(`<li>${link}${detail ? `<span class="chip-desc">${escapeHtml(detail)}</span>` : ''}</li>`);
  }
  const playlistLinks = (folder.playlists || []).map(playlist => external(playlist, 'playlist', 'playlist',
    `<bdi>${escapeHtml(labelOf(playlist))}</bdi>`));
  return [
    description ? `<p class="desc">${escapeHtml(description)}</p>` : '',
    entries.length ? `<ul class="items${folder.chips?.length ? ' folder-list' : ''}">${entries.join('\n')}</ul>` : '',
    exams.length ? `<div class="sub"><h4 class="folder">Exams</h4><ul class="items folder-list">${exams.join('\n')}</ul></div>` : '',
    playlistLinks.join('\n')
  ].filter(Boolean).join('\n');
}

function renderFolder(node, type) {
  const main = type === 'card';
  const label = labelOf(node);
  const heading = external(node, type, 'folder', `<bdi>${escapeHtml(label)}</bdi>`);
  const tag = main ? 'article' : 'div';
  const keywords = main ? ` data-card="${escapeHtml(node.display?.keywords || label)}"` : '';
  return `<${tag} class="${main ? 'card' : 'sub'}"${keywords}>
    <div class="card-head">${heading}</div>
    ${renderFolderContents(node)}
    ${orderedFolders(node.subfolders).map(folder => renderFolder(folder, 'subfolder')).join('\n')}
  </${tag}>`;
}

function renderSubject(subject, index) {
  const number = subject.number || index + 1;
  const display = subject.display || {};
  const keywords = display.keywords || [subject.nameAr, subject.nameEn, subject.code, subject.doctor].filter(Boolean).join(' ');
  const label = display.label || [subject.nameAr, subject.code && `(${subject.code})`].filter(Boolean).join(' ');
  return `<section class="branch" data-subject="${escapeHtml(keywords)}">
    <div class="branch-card">
      <span class="num">${escapeHtml(number)}</span>
      <div class="branch-text">
        <span class="branch-label">${escapeHtml(display.positionLabel || `المادة ${number}`)}</span>
        ${external(subject, 'subject', 'branch-name', `<bdi>${escapeHtml(label)}</bdi>`)}
        ${display.subtitle || subject.doctor ? `<p class="branch-sub">${escapeHtml(display.subtitle || subject.doctor)}</p>` : ''}
      </div>
    </div>
    <div class="branch-body"><div class="stack">${orderedFolders(subject.cards).map(card => renderFolder(card, 'card')).join('\n')}</div></div>
  </section>`;
}

function renderTerm(template, materials, term) {
  const base = term.route ? '../'.repeat(term.route.split('/').filter(Boolean).length) : './';
  const published = term.status === 'published';
  const description = term.description || (published
    ? `المحاضرات والشيتات والامتحانات السابقة لمواد ${term.level.name}، ${term.name}.`
    : 'مواد الترم جاري تجهيزها.');
  const headerActions = published && term.rootDrive ? `<div class="header-actions">${external(term.rootDrive, 'root', 'main-drive-btn',
    `${icon('drive', 'btn-ico')}<span>فتح مجلد الترم الكامل على Google Drive</span>${icon('external', 'ext-ico')}`)}<span class="hint-chip">⚡ اضغط على أي مجلد للانتقال للمسار الخارجي فوراً</span></div>` : '';
  return fill(template, {
    BASE: base, ASSET_BASE: term.route ? base : '',
    TERM_KEY: escapeHtml(term.key), TERM_STATUS: term.status,
    TITLE: escapeHtml(term.route ? `${term.level.heading} — ${term.name}` : term.level.heading),
    HEADING: escapeHtml(term.level.heading), SUBTITLE: escapeHtml(`${term.level.name} — هندسة إلكترونيات — ${term.name}`),
    DESCRIPTION: escapeHtml(description), HEADER_ACTIONS: headerActions,
    TERM_CONTENT: published ? fill(materials, { SUBJECT_COUNT: term.subjects.length, SUBJECTS: term.subjects.map(renderSubject).join('\n') })
      : '<section class="term-empty" aria-labelledby="term-empty-title"><span class="term-soon">قريبًا</span><h2 id="term-empty-title">مواد الترم قيد التجهيز</h2><p>هتظهر المحاضرات والشيتات والامتحانات هنا بعد تجهيزها.</p></section>'
  }).replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
}

function renderRegistry(catalog) {
  const terms = catalog.terms.map(({ key, levelKey, number, name, route, status }) => ({ key, levelKey, number, name, route, status }));
  const metadata = {
    version: '2.0.0', department: 'Electronics Engineering',
    defaultTermKey: catalog.defaultTerm.key, totalIndexedEntities: Object.keys(catalog.resources).length,
    totalSubjects: Object.values(catalog.resources).filter(item => item.type === 'subject').length
  };
  return {
    metadata,
    browser: `/* Generated by scripts/build-portal.js. Edit the term data in data/terms. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ResourceRegistry = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const resources = ${json(catalog.resources)};
  const metadata = ${json(metadata)};
  const terms = ${json(terms)};
  const levels = ${json(catalog.levels)};
  return {
    metadata, resources,
    getResourceById: id => Object.prototype.hasOwnProperty.call(resources, id) ? resources[id] : null,
    getAllResources: () => Object.values(resources),
    getResourcesBySubject: id => Object.values(resources).filter(item => item.subject === id),
    getTerm: key => terms.find(term => term.key === key) || null,
    getTerms: () => terms.slice(),
    getLevels: () => levels.slice()
  };
});
`
  };
}

function renderSite(catalog = readCatalog()) {
  const template = read('templates/term-page.html');
  const materials = read('templates/term-materials.html');
  const registry = renderRegistry(catalog);
  const initial = catalog.defaultTerm;
  const pages = new Map(catalog.terms.map(term => [`${term.route}index.html`, renderTerm(template, materials, term)]));
  pages.set('data/resourceRegistry.js', registry.browser);
  pages.set('data/resource-registry.json', `${json({ version: '2.0.0', department: registry.metadata.department,
    academicYear: `${initial.level.name} — ${initial.name}`, totalSubjects: initial.subjects.length,
    rootDrive: initial.rootDrive, subjects: initial.subjects,
    flatIndex: Object.fromEntries(Object.entries(catalog.resources).filter(([, item]) => item.termKey === initial.key)),
    totalIndexedEntities: Object.values(catalog.resources).filter(item => item.termKey === initial.key).length })}\n`);
  pages.set('data/resourceRegistry.ts', fill(read('templates/resource-registry.ts'), {
    METADATA: json(registry.metadata), RESOURCES: json(catalog.resources)
  }));
  return pages;
}

if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.some(arg => arg !== '--check')) throw new Error('Usage: node scripts/build-portal.js [--check]');
    const pages = renderSite();
    if (args.includes('--check')) {
      const outdated = Array.from(pages).filter(([file, expected]) => !fs.existsSync(path.join(root, file)) || read(file) !== expected);
      if (outdated.length) throw new Error(`Run node scripts/build-portal.js to update: ${outdated.map(([file]) => file).join(', ')}`);
      console.log(`Verified ${pages.size} generated catalog files.`);
    } else {
      for (const [file, content] of pages) {
        const destination = path.join(root, file);
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.writeFileSync(destination, content);
      }
      console.log(`Built ${pages.size - 3} term pages.`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { renderSite };
