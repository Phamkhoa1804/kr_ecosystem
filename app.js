const grid = document.querySelector('#plugin-grid');
const searchInput = document.querySelector('#plugin-search');
const resultCount = document.querySelector('#result-count');
const emptyState = document.querySelector('#empty-state');
const dialog = document.querySelector('#plugin-dialog');
const dialogContent = document.querySelector('#dialog-content');
const filterButtons = [...document.querySelectorAll('.filter-chip')];
const sortSelect = document.querySelector('#plugin-sort');
const viewButtons = [...document.querySelectorAll('.view-button')];
let plugins = [];
let activeFilter = 'all';
let activeView = 'grid';

const iconMarkup = {
  ai: '<span class="glyph-ai">AI<span>+</span></span>',
  architecture: '<svg viewBox="0 0 52 52" aria-hidden="true"><path d="M8 42V20L26 9l18 11v22H8Z"/><path d="M17 42V27h18v15M12 21h28M26 9v9"/></svg>',
  build: '<svg viewBox="0 0 52 52" aria-hidden="true"><path d="m10 38 12-12 8 8 12-17M33 17h9v9M9 43h34"/></svg>',
  roof: '<svg viewBox="0 0 52 52" aria-hidden="true"><path d="m7 25 19-16 19 16M12 23v20h28V23M20 43V30h12v13M7 25h38"/></svg>',
  steel: '<svg viewBox="0 0 52 52" aria-hidden="true"><path d="M10 10h32M10 42h32M16 10v32M36 10v32M16 16l20 20M36 16 16 36"/></svg>'
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function normalizeText(value) {
  return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLocaleLowerCase('vi');
}

function iconFor(symbol) {
  return Object.hasOwn(iconMarkup, symbol) ? iconMarkup[symbol] : '';
}

function render() {
  const term = normalizeText(searchInput.value.trim());
  const visible = plugins.filter((plugin) => {
    const matchesCategory = activeFilter === 'all' || plugin.category === activeFilter;
    const haystack = normalizeText([plugin.name, plugin.slug, plugin.categoryLabel, plugin.description, ...plugin.tags].join(' '));
    return matchesCategory && haystack.includes(term);
  });
  if (sortSelect.value === 'name') visible.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  grid.classList.toggle('is-list-view', activeView === 'list');

  grid.innerHTML = visible.map((plugin, index) => {
    const primaryPkg = (plugin.archive?.packages || []).find((item) => item.href);
    const hasDownload = Boolean(primaryPkg);
    const safeDownloadHref = primaryPkg && /^(https?:\/\/|\.\.?\/|\/)/i.test(String(primaryPkg.href)) ? escapeHtml(primaryPkg.href) : '';
    const downloadAttr = primaryPkg && primaryPkg.download ? (typeof primaryPkg.download === 'string' ? ` download="${escapeHtml(primaryPkg.download)}"` : ' download') : '';
    return `
    <article class="plugin-card tone-${escapeHtml(plugin.tone)}" style="--card-order:${index}" data-plugin-id="${escapeHtml(plugin.id)}">
      <div class="card-top"><div class="plugin-icon">${iconFor(plugin.symbol)}</div><span class="status-pill${hasDownload ? ' is-ready' : ''}"><i></i>${escapeHtml(plugin.status)}</span></div>
      <div class="card-body"><div class="card-category">${escapeHtml(plugin.categoryLabel)}</div><h3>${escapeHtml(plugin.name)}</h3><p>${escapeHtml(plugin.description)}</p></div>
      <div class="card-tags">${plugin.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join('')}</div>
      <div class="card-bottom">
        <span class="plugin-slug">${escapeHtml(plugin.slug)}</span>
        <div class="card-actions">
          ${safeDownloadHref ? `<a class="card-download" href="${safeDownloadHref}"${downloadAttr} aria-label="Tải ${escapeHtml(plugin.name)}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v9m-4-3 4 4 4-4M4 16h12"/></svg><span>Tải .rbz</span></a>` : ''}
          <button class="card-action" type="button" data-open-plugin="${escapeHtml(plugin.id)}" aria-label="Xem thông tin ${escapeHtml(plugin.name)}"><span>${hasDownload ? 'Hướng dẫn' : 'Thông tin'}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 15 15 5M6 5h9v9"/></svg></button>
        </div>
      </div>
    </article>`;
  }).join('');

  resultCount.textContent = `Hiển thị ${visible.length} trên ${plugins.length} plugin`;
  emptyState.hidden = visible.length > 0;
  grid.hidden = visible.length === 0;
  grid.setAttribute('aria-busy', 'false');
  document.querySelector('#all-count').textContent = String(plugins.length).padStart(2, '0');
  document.querySelector('#archive-count').textContent = String(plugins.length).padStart(2, '0');
}

function openPlugin(id) {
  const plugin = plugins.find((item) => item.id === id);
  if (!plugin) return;
  const hasDownload = Boolean((plugin.archive?.packages || []).find((item) => item.href));
  const metaParts = [plugin.version ? `Phiên bản ${plugin.version}` : '', plugin.compatibility || ''].filter(Boolean);
  dialogContent.innerHTML = `
    <div class="dialog-plugin-icon tone-${escapeHtml(plugin.tone)}">${iconFor(plugin.symbol)}</div>
    <p class="section-kicker">${escapeHtml(plugin.categoryLabel)} · KR ECOSYSTEM</p>
    <h2 id="dialog-title">${escapeHtml(plugin.name)}</h2>
    <p class="dialog-description">${escapeHtml(plugin.description)}</p>
    <div class="dialog-status"><span class="status-pill${hasDownload ? ' is-ready' : ''}"><i></i>${escapeHtml(plugin.status)}</span><span class="plugin-slug">${escapeHtml(plugin.slug)}</span></div>
    ${metaParts.length ? `<p class="dialog-meta">${escapeHtml(metaParts.join(' · '))}</p>` : ''}
    <div class="dialog-archive"><div class="dialog-archive-heading"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h6l2 2h8v9H4zM4 8V5h7l2 3M9 13h6"/></svg><b>Gói cài đặt & tài liệu</b></div>${renderArchiveItems(plugin)}</div>
    ${renderGuide(plugin)}`;
  dialog.showModal();
}

function renderArchiveItems(plugin) {
  const items = [...(plugin.archive?.packages || []), ...(plugin.archive?.documents || [])];
  if (!items.length) return '<p class="archive-empty">Chưa có tệp lưu trữ cho plugin này. Tệp cài đặt và tài liệu sẽ được bổ sung sau.</p>';
  return `<ul class="archive-files">${items.map((item) => {
    const href = String(item.href || '');
    const safeHref = /^(https?:\/\/|\.\.?\/|\/)/i.test(href) ? escapeHtml(href) : '#';
    const downloadAttr = item.download ? (typeof item.download === 'string' ? ` download="${escapeHtml(item.download)}"` : ' download') : '';
    const isPrimary = Boolean(item.primary);
    return `<li><a class="${isPrimary ? 'archive-file-primary' : ''}" href="${safeHref}"${downloadAttr}><span class="archive-file-copy"><b>${escapeHtml(item.label || 'Tệp plugin')}</b>${item.meta ? `<small>${escapeHtml(item.meta)}</small>` : ''}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v9m-4-3 4 4 4-4M4 16h12"/></svg></a></li>`;
  }).join('')}</ul>`;
}

function renderGuide(plugin) {
  const guide = plugin.guide;
  if (!guide) return '';
  const steps = Array.isArray(guide.steps) ? guide.steps : [];
  const notes = Array.isArray(guide.notes) ? guide.notes : [];
  if (!steps.length && !notes.length) return '';
  return `
    <div class="dialog-guide">
      <div class="dialog-guide-heading">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/></svg>
        <b>${escapeHtml(guide.title || 'Hướng dẫn cài đặt')}</b>
      </div>
      ${steps.length ? `<ol class="guide-steps">${steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>` : ''}
      ${notes.length ? `<div class="dialog-note"><b>Ghi chú quan trọng</b><ul class="guide-notes">${notes.map((note) => `<li>${escapeHtml(note)}</li>`).join('')}</ul></div>` : ''}
    </div>`;
}

filterButtons.forEach((button) => button.addEventListener('click', () => {
  activeFilter = button.dataset.filter;
  filterButtons.forEach((item) => {
    const selected = item === button;
    item.classList.toggle('is-active', selected);
    item.setAttribute('aria-pressed', String(selected));
  });
  render();
}));

searchInput.addEventListener('input', render);
sortSelect.addEventListener('change', render);
viewButtons.forEach((button) => button.addEventListener('click', () => {
  activeView = button.dataset.view;
  viewButtons.forEach((item) => {
    const selected = item === button;
    item.classList.toggle('is-selected', selected);
    item.setAttribute('aria-pressed', String(selected));
  });
  render();
}));
document.querySelector('#clear-search').addEventListener('click', () => {
  searchInput.value = '';
  activeFilter = 'all';
  filterButtons.forEach((button) => {
    const selected = button.dataset.filter === 'all';
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  render();
  searchInput.focus();
});

grid.addEventListener('click', (event) => {
  const button = event.target.closest('[data-open-plugin]');
  if (button) openPlugin(button.dataset.openPlugin);
});
dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});
document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !dialog.open && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

const menuToggle = document.querySelector('.menu-toggle');
const mobileNav = document.querySelector('#mobile-nav');
menuToggle.addEventListener('click', () => {
  const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
  menuToggle.setAttribute('aria-expanded', String(!isOpen));
  mobileNav.hidden = isOpen;
});
mobileNav.addEventListener('click', (event) => {
  if (event.target.closest('a')) {
    mobileNav.hidden = true;
    menuToggle.setAttribute('aria-expanded', 'false');
  }
});

fetch('./data/plugins.json')
  .then((response) => {
    if (!response.ok) throw new Error('Không tải được dữ liệu plugin');
    return response.json();
  })
  .then((data) => {
    plugins = data;
    render();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
      const revealItems = document.querySelectorAll('.workflow-intro, .workflow-step, .archive-band, .tutorial-panel, .about-section');
      revealItems.forEach((item) => item.classList.add('reveal-pending'));
      const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            observer.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -48px 0px', threshold: 0.08 });
      revealItems.forEach((item) => revealObserver.observe(item));
    }
  })
  .catch((error) => {
    resultCount.textContent = 'Chưa thể tải danh mục plugin';
    grid.setAttribute('aria-busy', 'false');
    grid.innerHTML = `<p class="load-error">${escapeHtml(error.message)}. Hãy mở trang qua máy chủ web cục bộ hoặc GitHub Pages.</p>`;
  });
