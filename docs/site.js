(() => {
  const apps = Array.isArray(window.PORTFOLIO_APPS) ? window.PORTFOLIO_APPS : [];
  const appById = new Map(apps.map((app) => [app.id, app]));
  const plates = Array.from(document.querySelectorAll('.plate[data-app-id]'));
  const toast = document.querySelector('.toast');
  let toastTimer = 0;

  function sizeLabel(bytes) {
    const mb = Number(bytes || 0) / 1e6;
    return (mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)) + ' MB';
  }

  function showToast(message) {
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add('show');
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }

  // 1. 每个板块各自用水合：版本、大小、校验值、链接、更新记录
  for (const plate of plates) {
    const app = appById.get(plate.dataset.appId);
    if (!app) continue;
    const size = sizeLabel(app.sizeBytes);
    const fields = {
      version: `v${app.version}`,
      size,
      sha: app.sha256,
      date: app.updatedAt || '',
      code: `versionCode ${app.versionCode}`,
      file: app.assetName || '',
      platform: app.minAndroid || '',
      stub: `v${app.version} · ${size}`,
    };
    for (const [key, value] of Object.entries(fields)) {
      plate.querySelectorAll(`[data-field="${key}"]`).forEach((el) => { el.textContent = value; });
    }
    const download = plate.querySelector('[data-download]');
    const release = plate.querySelector('[data-release]');
    if (download) download.href = app.downloadUrl;
    if (release) release.href = app.releaseUrl;

    const notes = plate.querySelector('[data-notes]');
    if (notes) {
      const lines = Array.isArray(app.releaseNotes) ? app.releaseNotes : [];
      if (!lines.length) notes.closest('details')?.remove();
      else notes.replaceChildren(...lines.map((line) => Object.assign(document.createElement('li'), { textContent: line })));
    }

    const copy = plate.querySelector('[data-copy]');
    copy?.addEventListener('click', async () => {
      try {
        await copyText(app.downloadUrl);
        copy.textContent = '已复制';
        showToast(`${app.name} 下载链接已复制`);
        setTimeout(() => { copy.textContent = '复制链接'; }, 1800);
      } catch {
        showToast('复制失败，请长按下载按钮复制链接');
      }
    });
  }

  // 2. 目录与页眉导航按页面里的板块生成，新增板块不必改这两处
  const titleOf = (plate) => plate.querySelector('h3')?.textContent.trim() || plate.dataset.navLabel || '';
  const indexList = document.querySelector('[data-index]');
  if (indexList) {
    indexList.replaceChildren(...plates.map((plate) => {
      const app = appById.get(plate.dataset.appId);
      const link = document.createElement('a');
      link.href = `#${plate.id}`;
      const no = Object.assign(document.createElement('span'), { className: 'index-no', textContent: plate.dataset.no || '' });
      const name = Object.assign(document.createElement('span'), { className: 'index-name', textContent: titleOf(plate) });
      name.append(Object.assign(document.createElement('small'), { textContent: plate.querySelector('.app-subtitle')?.textContent.trim() || '' }));
      const meta = Object.assign(document.createElement('span'), { className: 'index-meta' });
      meta.textContent = app ? `v${app.version} · ${sizeLabel(app.sizeBytes)} · ${app.minAndroid}` : '';
      link.append(no, name, meta);
      const row = Object.assign(document.createElement('li'), { className: 'index-row' });
      row.append(link);
      return row;
    }));
  }

  const navHost = document.querySelector('[data-nav-plates]');
  if (navHost) {
    navHost.replaceChildren(...plates.map((plate) => {
      const link = Object.assign(document.createElement('a'), { href: `#${plate.id}`, textContent: plate.dataset.navLabel || titleOf(plate) });
      link.dataset.navLink = plate.id;
      return link;
    }));
  }

  // 3. 板块入场与当前板块高亮
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || !('IntersectionObserver' in window)) {
    plates.forEach((plate) => plate.classList.add('is-in'));
    return;
  }

  const reveal = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.05 });
  plates.forEach((plate) => reveal.observe(plate));

  const spy = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      document.querySelectorAll('[data-nav-link]').forEach((link) => {
        link.toggleAttribute('aria-current', link.dataset.navLink === entry.target.id);
      });
    }
  }, { rootMargin: '-45% 0px -45% 0px' });
  document.querySelectorAll('main section[id]').forEach((section) => spy.observe(section));
})();
