(() => {
  const apps = Array.isArray(window.PORTFOLIO_APPS) ? window.PORTFOLIO_APPS : [];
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

  for (const app of apps) {
    const card = document.querySelector(`[data-app-id="${app.id}"]`);
    if (!card) continue;
    const fields = {
      version: `v${app.version}`,
      size: sizeLabel(app.sizeBytes),
      sha: app.sha256,
      date: app.updatedAt || '',
    };
    for (const [key, value] of Object.entries(fields)) {
      card.querySelectorAll(`[data-field="${key}"]`).forEach((el) => { el.textContent = value; });
    }
    const download = card.querySelector('[data-download]');
    const release = card.querySelector('[data-release]');
    if (download) download.href = app.downloadUrl;
    if (release) release.href = app.releaseUrl;
    const copy = card.querySelector('[data-copy]');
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
})();
