'use strict';

const fs = require('node:fs');
const path = require('node:path');

const defaultData = path.join(__dirname, '..', 'data');
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const resourceKey = /^(ROOT|SUB)_[A-Z0-9_]+$/;
const resourceHosts = new Set(['drive.google.com', 'docs.google.com', 'youtube.com', 'www.youtube.com', 'youtu.be']);

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function requireData(condition, message) {
  if (!condition) throw new Error(message);
}

function isResourceUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && resourceHosts.has(url.hostname) && !url.username && !url.password && !url.port;
  } catch {
    return false;
  }
}

function readCatalog(dataDirectory = defaultData) {
  const manifest = readJSON(path.join(dataDirectory, 'catalog.json'));
  const levelsByKey = new Map();
  for (const level of manifest.levels) {
    requireData(typeof level.key === 'string' && slug.test(level.key) && !levelsByKey.has(level.key), `Invalid or duplicate level: ${level.key}`);
    requireData(level.name && level.heading && Number.isInteger(level.order), `Incomplete level: ${level.key}`);
    levelsByKey.set(level.key, level);
  }

  const termsDirectory = path.join(dataDirectory, 'terms');
  const terms = fs.readdirSync(termsDirectory).filter(file => file.endsWith('.json')).sort().map(file => {
    const term = readJSON(path.join(termsDirectory, file));
    const level = levelsByKey.get(term.levelKey);
    requireData(level && Number.isInteger(term.number) && term.number > 0 &&
      term.key === `${level.key}-t${term.number}` && file === `${term.key}.json`, `Invalid term identity: ${file}`);
    requireData(['published', 'planned'].includes(term.status) && Array.isArray(term.subjects), `Invalid term: ${file}`);
    requireData(term.status !== 'published' || term.subjects.length > 0, `Published term has no subjects: ${file}`);
    return {
      ...term, level,
      name: term.name || ({ 1: 'الترم الأول', 2: 'الترم الثاني' })[term.number] || `الترم ${term.number}`,
      route: term.key === manifest.defaultTerm ? '' : `${level.key}/term-${term.number}/`
    };
  }).sort((a, b) => a.level.order - b.level.order || a.number - b.number || a.key.localeCompare(b.key));
  const defaultTerm = terms.find(term => term.key === manifest.defaultTerm);
  requireData(defaultTerm?.status === 'published', 'The default term must be published.');

  const resources = Object.create(null);
  const courses = [];
  const usedCourseSlugs = new Set();
  function addCourse(term, courseSlug, title, order) {
    requireData(typeof courseSlug === 'string' && slug.test(courseSlug) && !usedCourseSlugs.has(courseSlug), `Invalid or duplicate course slug: ${courseSlug}`);
    usedCourseSlugs.add(courseSlug);
    courses.push({ slug: courseSlug, title, sort_order: order, is_active: true, term_key: term.key });
  }
  function addResource(term, node, type, courseSlug, subject, parentKey) {
    const { id, title, name, desc, url, driveId, category, playlistId } = node;
    requireData(typeof id === 'string' && resourceKey.test(id) && !resources[id], `Invalid or duplicate resource key: ${id}`);
    requireData(!url || isResourceUrl(url), `Invalid resource URL: ${id}`);
    const parentType = resources[parentKey]?.type;
    resources[id] = {
      id, type, title, name, desc, url, driveId, category, playlistId, subject, parentKey,
      termKey: term.key, courseSlug,
      ...(type === 'subject' ? { doctor: node.doctor } : {}),
      ...(type === 'playlist' ? { platform: node.platform || 'YouTube' } : {}),
      ...(['chip', 'item', 'playlist'].includes(type) && parentType === 'card' ? { parentCard: parentKey } : {}),
      ...(['chip', 'item', 'playlist'].includes(type) && parentType === 'subfolder' ? { parentSubfolder: parentKey } : {})
    };
  }

  function addFolderChildren(term, folder, courseSlug, subjectId) {
    for (const item of folder.items || []) addResource(term, item, 'item', courseSlug, subjectId, folder.id);
    for (const chip of folder.chips || []) addResource(term, chip, 'chip', courseSlug, subjectId, folder.id);
    for (const playlist of folder.playlists || []) addResource(term, playlist, 'playlist', courseSlug, subjectId, folder.id);
  }

  for (const term of terms.filter(entry => entry.status === 'published')) {
    const drive = term.rootDrive;
    if (drive) {
      requireData(drive.title && isResourceUrl(drive.url), `Invalid main folder: ${term.key}`);
      const courseSlug = drive.courseSlug || `general-${term.key}`;
      addCourse(term, courseSlug, drive.courseTitle || `${term.level.name} — ${term.name} (مجلد مجمع)`, 0);
      addResource(term, drive, 'root', courseSlug, null, null);
    }
    for (const [index, subject] of term.subjects.entries()) {
      requireData(typeof subject.nameAr === 'string' && subject.nameAr.trim() && typeof subject.id === 'string' && subject.id.startsWith('SUB_'), `Invalid subject: ${term.key}`);
      requireData(subject.number === undefined || (Number.isInteger(subject.number) && subject.number > 0), `Invalid subject number: ${subject.id}`);
      const title = subject.title || [subject.nameAr, subject.code && `(${subject.code})`].filter(Boolean).join(' ');
      const courseSlug = subject.courseSlug || `${term.key}-${subject.id.toLowerCase().replaceAll('_', '-')}`;
      addCourse(term, courseSlug, subject.courseTitle || title, subject.number || index + 1);
      addResource(term, { ...subject, title }, 'subject', courseSlug, subject.id, drive?.id || null);
      for (const card of subject.cards || []) {
        addResource(term, card, 'card', courseSlug, subject.id, subject.id);
        addFolderChildren(term, card, courseSlug, subject.id);
        for (const folder of card.subfolders || []) {
          addResource(term, folder, 'subfolder', courseSlug, subject.id, card.id);
          addFolderChildren(term, folder, courseSlug, subject.id);
        }
      }
    }
  }

  const levels = Array.from(levelsByKey.values()).sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
  return { levels, terms, defaultTerm, courses, resources };
}

function seedRows(catalog) {
  const levels = catalog.levels.map(level => ({ key: level.key, name: level.name, sort_order: level.order }));
  const terms = catalog.terms.map(term => ({ key: term.key, level_key: term.levelKey, number: term.number, title: term.name, status: term.status }));
  const rows = new Map();
  const tiers = [];
  for (const resource of Object.values(catalog.resources)) {
    const parent = rows.get(resource.parentKey);
    const url = resource.url || parent?.url;
    if (!url) continue;
    const tier = parent ? parent.tier + 1 : 0;
    const type = ['root', 'subject', 'card', 'subfolder'].includes(resource.type) ? 'folder'
      : resource.type === 'playlist' ? 'youtube' : 'drive';
    const row = {
      resource_key: resource.id, title: resource.title || resource.name || resource.id,
      resource_type: type, url, courseSlug: resource.courseSlug, parentKey: parent?.resource_key || null, tier
    };
    rows.set(resource.id, row);
    (tiers[tier] ??= []).push(row);
  }
  return { levels, terms, courses: catalog.courses, tiers };
}

module.exports = { readCatalog, seedRows };
