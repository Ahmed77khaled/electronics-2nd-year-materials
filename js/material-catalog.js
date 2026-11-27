(function (root) {
  'use strict';

  const drive = 'https://drive.google.com';
  const folderTypes = ['subject', 'card', 'subfolder', 'chip'];
  const driveId = /^[\w-]{10,150}$/;

  function driveFileUrl(value) {
    let url;
    try {
      url = new URL(String(value).trim());
    } catch (error) {
      return null;
    }
    if (url.origin !== drive || url.username || url.password) return null;

    const filePath = url.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/(?:view|preview|edit))?\/?$/);
    const id = filePath ? filePath[1] : ['/open', '/uc'].includes(url.pathname) && url.searchParams.get('id');
    if (!id || !driveId.test(id)) return null;

    const resourceKey = url.searchParams.get('resourcekey');
    if (resourceKey && !/^[\w-]{1,150}$/.test(resourceKey)) return null;
    return `${drive}/file/d/${id}/view${resourceKey ? `?resourcekey=${resourceKey}` : ''}`;
  }

  function folders(termKey) {
    const registry = root.ResourceRegistry;
    return registry.getAllResources()
      .filter(resource => (!termKey || resource.termKey === termKey) && folderTypes.includes(resource.type) && resource.url &&
        /^https:\/\/drive\.google\.com\/drive\/folders\/[\w-]+$/.test(resource.url))
      .map(resource => {
        const subject = registry.getResourceById(resource.subject);
        const parent = registry.getResourceById(resource.parentSubfolder);
        const name = resource.name || resource.title;
        return {
          id: resource.id,
          type: resource.type,
          url: resource.url,
          termKey: resource.termKey,
          subject,
          label: resource.type === 'subject' ? 'مجلد المادة' : parent ? `${parent.name || parent.title} › ${name}` : name
        };
      })
      .filter(folder => folder.subject);
  }

  const termFields = `
    <label class="fld material-field">الفرقة<select name="level" required></select></label>
    <label class="fld material-field">الترم<select name="term" required></select></label>`;

  function mountTermFields(form, onChange) {
    const registry = root.ResourceRegistry;
    const { level, term } = form.elements;
    const terms = registry.getTerms().filter(item => item.status === 'published');
    const original = registry.getTerm(registry.metadata.defaultTermKey);
    registry.getLevels().filter(item => terms.some(entry => entry.levelKey === item.key)).forEach(item => {
      level.add(new Option(item.name, item.key));
    });

    function changeLevel(preferred) {
      const matches = terms.filter(item => item.levelKey === level.value);
      term.replaceChildren(...matches.map(item => new Option(item.name, item.key)));
      if (matches.some(item => item.key === preferred)) term.value = preferred;
      onChange(term.value);
    }

    level.value = original.levelKey;
    changeLevel(original.key);
    level.addEventListener('change', () => changeLevel());
    term.addEventListener('change', () => onChange(term.value));
  }

  root.MaterialCatalog = { driveFileUrl, folders, termFields, mountTermFields };
})(window);
