'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const resources = [
  { id: 'java', title: 'Exams', resource_type: 'folder', course_id: 'oop' },
  { id: 'logic', title: 'Exams', resource_type: 'folder', course_id: 'logic' }
];
const types = ['resource_click', 'youtube_click', 'folder_link_clicked'];
const occurred_at = '2026-11-10T12:00:00.000Z';
const rows = Array.from({ length: 14 }, (_, id) => ({
  id, occurred_at, course_id: 'oop', resource_id: 'java', user_id: id % 2 ? 'a' : 'b',
  event_name: types[id % types.length]
}));
rows.push({ ...rows[0], id: 14, resource_id: 'logic', course_id: 'logic' },
  { ...rows[0], id: 15, event_name: 'course_click' },
  { ...rows[0], id: 16, occurred_at: '2026-10-10T12:00:00.000Z' });

function query(source, denied = false) {
  let data = source.slice(), size = null, sortFields = [];
  const filter = predicate => { data = data.filter(predicate); return api; };
  const api = {
    select() { return api; },
    eq(key, value) { return filter(row => row[key] === value); },
    in(key, values) { return filter(row => values.includes(row[key])); },
    gte(key, value) { return filter(row => row[key] >= value); },
    lte(key, value) { return filter(row => row[key] <= value); },
    order(key, options) { sortFields.push([key, options.ascending ? 1 : -1]); return api; },
    range(start, end) { size = [start, end + 1]; return api; },
    then(resolve) {
      if (denied) return resolve({ error: new Error('Administrator access required') });
      data.sort((a, b) => {
        for (const [key, direction] of sortFields) {
          if (a[key] !== b[key]) return (a[key] < b[key] ? -1 : 1) * direction;
        }
        return 0;
      });
      return resolve({ data: size ? data.slice(...size) : data, count: data.length });
    }
  };
  return api;
}

let adapter, allowed = true;
const tables = { activity_events: rows, resources, courses: [{ id: 'oop', title: 'OOP Java' }, { id: 'logic', title: 'Logic' }], admin_student_summary: [] };
const client = {
  from(table) { assert.ok(tables[table], table); return query(tables[table]); },
  rpc(name, args, options) {
    assert.equal(name, 'admin_activity_for_resource');
    assert.equal(options.count, 'exact');
    return query(rows.filter(row => row.resource_id === args.p_resource_id), !allowed);
  }
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/admin/supabase-adapter.js'), 'utf8'), {
  window: { location: { search: '' }, SupabaseBridge: { getClient: () => client }, AdminData: { register(value) { adapter = value; } } }
});

(async function () {
  const period = { from: '2026-11-01T00:00:00.000Z', to: '2026-11-30T23:59:59.999Z' };
  const stats = await adapter.getResourceAnalytics(period);
  assert.equal(stats.items.find(item => item.resourceId === 'java').clicks, 14);
  const courses = await adapter.getCourseAnalytics(period);
  assert.equal(courses.items.find(item => item.courseId === 'oop').topResources[0].resourceId, 'java');
  const filters = { ...period, resourceId: 'java', courseId: 'oop', resourceType: 'folder' };
  const first = await adapter.getActivityEvents(filters, { page: 1, pageSize: 8 });
  const second = await adapter.getActivityEvents(filters, { page: 2, pageSize: 8 });
  assert.equal(first.total, 14);
  assert.equal(second.total, 14);
  assert.equal(new Set([...first.items, ...second.items].map(row => row.id)).size, 14);
  assert.equal((await adapter.getActivityEvents({ ...filters, userId: 'a' })).total, 7);
  assert.equal((await adapter.getActivityEvents({ ...filters, from: '2026-12-01T00:00:00.000Z' })).total, 0);
  allowed = false;
  await assert.rejects(adapter.getActivityEvents(filters), /Administrator access required/);
  console.log('Resource drilldown: matching click totals, same-name isolation, pagination, user scope and admin error propagation passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
