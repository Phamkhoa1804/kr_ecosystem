const grid = document.querySelector('#plugin-grid');
const searchInput = document.querySelector('#plugin-search');
const resultCount = document.querySelector('#result-count');
const emptyState = document.querySelector('#empty-state');
const filterWrap = document.querySelector('#filters');
const sortSelect = document.querySelector('#plugin-sort');
const viewButtons = [...document.querySelectorAll('.view-button')];
const applicationTabs = document.querySelector('#application-tabs');
const accountDialog = document.querySelector('#account-dialog');
let applications = [];
let plugins = [];
let activeApplication = null;
let activeFilter = 'all';
let activeView = 'grid';

const iconMarkup = {
  ai: '<span class="glyph-ai">AI<span>+</span></span>',
  architecture: '<svg viewBox="0 0 52 52" aria-hidden="true"><path d="M8 42V20L26 9l18 11v22H8Z"/><path d="M17 42V27h18v15M12 21h28M26 9v9"/></svg>',
  build: '<svg viewBox="0 0 52 52" aria-hidden="true"><path d="m10 38 12-12 8 8 12-17M33 17h9v9M9 43h34"/></svg>',
  roof: '<svg viewBox="0 0 52 52" aria-hidden="true"><path d="m7 25 19-16 19 16M12 23v20h28V23M20 43V30h12v13M7 25h38"/></svg>',
  steel: '<svg viewBox="0 0 52 52" aria-hidden="true"><path d="M10 10h32M10 42h32M16 10v32M36 10v32M16 16l20 20M36 16 16 36"/></svg>',
  generic: '<svg viewBox="0 0 52 52" aria-hidden="true"><rect x="10" y="10" width="32" height="32" rx="5"/><path d="M18 20h16M18 26h16M18 32h10"/></svg>'
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function normalizeText(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLocaleLowerCase('vi');
}

function iconFor(pluginOrSymbol) {
  if (pluginOrSymbol && typeof pluginOrSymbol === 'object') {
    const iconHref = safeHref(pluginOrSymbol.icon);
    if (iconHref) {
      return `<img class="plugin-icon-img" src="${escapeHtml(iconHref)}" alt="${escapeHtml(pluginOrSymbol.name || '')}" loading="lazy">`;
    }
    const sym = pluginOrSymbol.symbol;
    return Object.hasOwn(iconMarkup, sym) ? iconMarkup[sym] : iconMarkup.generic;
  }
  return Object.hasOwn(iconMarkup, pluginOrSymbol) ? iconMarkup[pluginOrSymbol] : iconMarkup.generic;
}

function safeHref(value) {
  const href = String(value || '').trim();
  return /^(https?:\/\/|\.\.?\/|\/)/i.test(href) ? href : '';
}

function compareVersions(left, right) {
  const parse = (version) => {
    const [main, prerelease = ''] = String(version || '').replace(/^v/i, '').split('-', 2);
    return { numbers: main.split('.').map((part) => /^\d+$/.test(part) ? Number(part) : 0), prerelease };
  };
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < Math.max(a.numbers.length, b.numbers.length); index += 1) {
    const difference = (a.numbers[index] || 0) - (b.numbers[index] || 0);
    if (difference) return difference;
  }
  if (a.prerelease && !b.prerelease) return -1;
  if (!a.prerelease && b.prerelease) return 1;
  return a.prerelease.localeCompare(b.prerelease, 'en', { numeric: true });
}

function releasesFor(plugin) {
  const releases = Array.isArray(plugin.releases) ? [...plugin.releases] : [];
  if (!releases.length && plugin.archive?.packages?.length) {
    releases.push({ version: plugin.version || 'Bản lưu trữ', packages: plugin.archive.packages });
  }
  return releases.sort((a, b) => compareVersions(b.version, a.version));
}

function packageFor(release) {
  return (release?.packages || []).find((item) => safeHref(item.href)) || null;
}

function renderCategories() {
  const categories = [...new Map(plugins
    .filter((plugin) => plugin.category && plugin.categoryLabel)
    .map((plugin) => [plugin.category, plugin.categoryLabel])).entries()];
  const controls = [['all', 'Tất cả'], ...categories];
  filterWrap.innerHTML = controls.map(([id, label], index) => `
    <button class="filter-chip${index === 0 ? ' is-active' : ''}" type="button" data-filter="${escapeHtml(id)}" aria-pressed="${index === 0}">
      ${escapeHtml(label)}${index === 0 ? ` <span>${String(plugins.length).padStart(2, '0')}</span>` : ''}
    </button>`).join('');
  filterWrap.querySelectorAll('.filter-chip').forEach((button) => button.addEventListener('click', () => {
    activeFilter = button.dataset.filter;
    filterWrap.querySelectorAll('.filter-chip').forEach((item) => {
      const selected = item === button;
      item.classList.toggle('is-active', selected);
      item.setAttribute('aria-pressed', String(selected));
    });
    render();
  }));
}

function render() {
  const term = normalizeText(searchInput.value.trim());
  const visible = plugins.filter((plugin) => {
    const matchesCategory = activeFilter === 'all' || plugin.category === activeFilter;
    const haystack = normalizeText([plugin.name, plugin.slug, plugin.categoryLabel, plugin.description, ...(plugin.tags || [])].join(' '));
    return matchesCategory && haystack.includes(term);
  });
  if (sortSelect.value === 'name') visible.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  grid.classList.toggle('is-list-view', activeView === 'list');
  grid.classList.toggle('betagon-grid', activeView !== 'list');

  grid.innerHTML = visible.map((plugin, index) => {
    const latest = releasesFor(plugin)[0];
    const primaryPackage = packageFor(latest);
    const href = safeHref(primaryPackage?.href);
    const downloadAttr = primaryPackage?.download ? (typeof primaryPackage.download === 'string' ? ` download="${escapeHtml(primaryPackage.download)}"` : ' download') : '';
    const pricing = plugin.pricing || { isFree: false, label: 'Trả phí' };
    const isFree = Boolean(pricing.isFree);
    const versionText = latest?.version ? `v${escapeHtml(latest.version)}` : 'Sắp ra mắt';

    const pillsHtml = isFree
      ? '<span class="pill-trial">Miễn phí</span>'
      : `<span class="pill-trial">Dùng thử 3 ngày</span><span class="pill-paid">${escapeHtml(pricing.label)}</span>`;

    const isCenter = String(plugin.slug) === 'kr_center';
    const buttonsHtml = isCenter
      ? `${href ? `<a class="btn-dl-orange" href="${escapeHtml(href)}"${downloadAttr} data-track-dl="${escapeHtml(plugin.id)}">Tải KR Center (.rbz)</a>` : ''}
         <button class="btn-guide-sub" type="button" data-open-popup="${escapeHtml(plugin.id)}">Hướng dẫn</button>`
      : (isFree
        ? `<button class="btn-dl-orange" type="button" data-install-center="${escapeHtml(plugin.id)}">Cài qua KR Center</button>
           <button class="btn-guide-sub" type="button" data-open-popup="${escapeHtml(plugin.id)}">Hướng dẫn</button>`
        : `<button class="btn-buy-green" type="button" data-buy-plugin-id="${escapeHtml(plugin.id)}">Mua ngay</button>
           <button class="btn-dl-orange" type="button" data-install-center="${escapeHtml(plugin.id)}">Cài qua Center</button>`);

    return `
    <article class="betagon-card tone-${escapeHtml(plugin.tone || 'charcoal')}" style="--card-order:${index}" data-plugin-id="${escapeHtml(plugin.id)}">
      <div class="betagon-card-head">
        <div class="plugin-icon">${iconFor(plugin)}</div>
        <div>
          <h3>${escapeHtml(plugin.name)}</h3>
          <div class="betagon-card-sub">${escapeHtml(plugin.categoryLabel || activeApplication.shortName || '')} · ${versionText}</div>
        </div>
      </div>
      <p class="betagon-card-desc">${escapeHtml(plugin.description)}</p>
      <div class="betagon-card-pills">${pillsHtml}</div>
      <div class="betagon-card-btns">${buttonsHtml}</div>
    </article>`;
  }).join('');

  resultCount.textContent = `Hiển thị ${visible.length} trên ${plugins.length} plugin ${activeApplication.shortName}`;
  emptyState.hidden = visible.length > 0;
  grid.hidden = visible.length === 0;
  grid.setAttribute('aria-busy', 'false');
  document.querySelector('#product-total').textContent = String(plugins.length).padStart(2, '0');
  const packageCount = plugins.reduce((total, plugin) => total + releasesFor(plugin).reduce((count, release) => count + (release.packages || []).filter((item) => safeHref(item.href)).length, 0), 0);
  document.querySelector('#archive-count').textContent = String(packageCount).padStart(2, '0');
  const allChip = filterWrap.querySelector('[data-filter="all"] span');
  if (allChip) allChip.textContent = String(plugins.length).padStart(2, '0');
}

function renderApplicationTabs() {
  applicationTabs.innerHTML = applications.map((application) => {
    const selected = application.id === activeApplication?.id;
    const count = selected ? plugins.length : (application.available ? plugins.length : 0);
    return `<button type="button" role="tab" tabindex="${selected ? '0' : '-1'}" class="betagon-app-pill${selected ? ' is-selected' : ''}" id="app-tab-${escapeHtml(application.id)}" aria-selected="${selected}"${application.available ? '' : ' aria-disabled="true" disabled'} data-application="${escapeHtml(application.id)}"><span>${escapeHtml(application.name)}</span><em class="app-pill-count">${count}</em></button>`;
  }).join('');
}

async function selectApplication(application) {
  if (!application?.available || !application.catalog) return;
  activeApplication = application;
  activeFilter = 'all';
  searchInput.value = '';
  document.querySelector('#application-title').textContent = application.shortName || application.name;
  document.querySelector('#application-description').textContent = application.description || '';
  document.querySelector('#application-description').hidden = !application.description;
  renderApplicationTabs();
  grid.setAttribute('aria-busy', 'true');
  grid.innerHTML = '';
  resultCount.textContent = `Đang tải plugin ${application.shortName || application.name}...`;
  try {
    const response = await fetch(application.catalog);
    if (!response.ok) throw new Error('Không tải được danh mục ứng dụng');
    const data = await response.json();
    plugins = Array.isArray(data) ? data : data.plugins;
    if (!Array.isArray(plugins)) throw new Error('Định dạng danh mục không hợp lệ');
    renderCategories();
    render();
  } catch (error) {
    resultCount.textContent = 'Chưa thể tải danh mục plugin';
    grid.setAttribute('aria-busy', 'false');
    grid.innerHTML = `<p class="load-error">${escapeHtml(error.message)}. Hãy kiểm tra manifest ứng dụng và đường dẫn catalog.</p>`;
  }
}

function handleTabArrowKeys(event, tablist) {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  const tabs = [...tablist.querySelectorAll('[role="tab"]:not([disabled])')];
  const currentIndex = tabs.indexOf(event.target.closest('[role="tab"]'));
  if (currentIndex < 0 || !tabs.length) return;
  event.preventDefault();
  const offset = event.key === 'ArrowRight' ? 1 : -1;
  const next = tabs[(currentIndex + offset + tabs.length) % tabs.length];
  next.focus();
  next.click();
}

applicationTabs.addEventListener('click', (event) => {
  const button = event.target.closest('[data-application]');
  if (!button || button.disabled) return;
  selectApplication(applications.find((item) => item.id === button.dataset.application));
});
applicationTabs.addEventListener('keydown', (event) => handleTabArrowKeys(event, applicationTabs));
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
  const allButton = filterWrap.querySelector('[data-filter="all"]');
  filterWrap.querySelectorAll('.filter-chip').forEach((button) => {
    const selected = button === allButton;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  render();
  searchInput.focus();
});

document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

/* --- Click-Only Plugin Detail Popup & Buy Now (#056 Lifetime) handler --- */
const pluginPopup = document.querySelector('#kr-plugin-popup');
const pluginPopupBody = document.querySelector('#kr-plugin-popup-body');

function trackDownloadIfLoggedIn(plugin, fileHref) {
  const token = localStorage.getItem('kr_auth_token');
  if (!token || !plugin) return;
  const latestVer = releasesFor(plugin)[0]?.version || plugin.version || '';
  fetch('/api/downloads', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      application_id: activeApplication?.id || 'sketchup',
      plugin_id: plugin.name || plugin.id,
      version: latestVer,
      file_href: fileHref || ''
    })
  }).catch(() => {});
}

function openPluginPopup(pluginId) {
  const plugin = plugins.find((p) => p.id === pluginId);
  if (!plugin || !pluginPopup) return;
  const latest = releasesFor(plugin)[0];
  const pkg = packageFor(latest);
  const href = safeHref(pkg?.href);
  const downloadAttr = pkg?.download ? (typeof pkg.download === 'string' ? ` download="${escapeHtml(pkg.download)}"` : ' download') : '';
  const pricing = plugin.pricing || { isFree: false, label: 'Trả phí' };
  const isFree = Boolean(pricing.isFree);
  const steps = Array.isArray(plugin.guide?.steps) ? plugin.guide.steps : [];
  const notes = Array.isArray(plugin.guide?.notes) ? plugin.guide.notes : [];
  const updates = Array.isArray(latest?.updates) ? latest.updates : [];
  const tiers = pricing.tiers || null;
  const seatText = tiers ? Object.keys(tiers).map((k) => k + ' máy').join(' · ') : '';
  const priceFrom = tiers
    ? 'từ ' + Math.min.apply(null, Object.values(tiers).map(Number)).toLocaleString('vi-VN') + 'đ'
    : (pricing.label || 'Liên hệ');
  const loggedIn = (() => { try { return !!localStorage.getItem('kr_auth_token'); } catch (e) { return false; } })();

  pluginPopupBody.innerHTML = `
    <div class="betagon-card-head" style="margin-bottom:12px">
      <div class="plugin-icon tone-${escapeHtml(plugin.tone || 'charcoal')}">${iconFor(plugin)}</div>
      <div>
        <p class="section-kicker" style="margin-bottom:2px">${escapeHtml(activeApplication.name)} · ${escapeHtml(plugin.categoryLabel || '')}</p>
        <h2 id="kr-popup-title" style="margin:0;font-size:20px">${escapeHtml(plugin.name)}</h2>
      </div>
    </div>
    <p style="margin:0 0 12px;color:var(--muted);font-size:12.5px;line-height:1.65">${escapeHtml(plugin.description)}</p>
    <div class="popup-meta">
      <div><span>Phiên bản</span><b>${latest?.version ? 'v' + escapeHtml(latest.version) : 'Đang phát triển'}</b></div>
      <div><span>Giá</span><b>${isFree ? 'Miễn phí' : escapeHtml(priceFrom)}</b></div>
      ${seatText ? `<div><span>Số máy</span><b>${escapeHtml(seatText)}</b></div>` : ''}
      ${plugin.compatibility ? `<div><span>Tương thích</span><b>${escapeHtml(plugin.compatibility)}</b></div>` : ''}
    </div>
    ${updates.length ? `<div class="popup-section"><b>Update</b><ul class="popup-updates">${updates.map((u) => `<li>${escapeHtml(u)}</li>`).join('')}</ul></div>` : ''}
    ${steps.length ? `<div class="dialog-note" style="margin:0 0 14px"><b>${escapeHtml(plugin.guide?.title || 'Hướng dẫn cài đặt')}</b><ol class="guide-steps" style="margin-top:6px">${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol></div>` : ''}
    ${notes.length ? `<div class="dialog-note" style="margin:0 0 14px"><b>Ghi chú</b><ul class="guide-notes">${notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul></div>` : ''}
    <div class="betagon-card-btns">
      ${isFree ? '' : `<button class="btn-buy-green" type="button" data-popup-buy-id="${escapeHtml(plugin.id)}">Mua ngay</button>`}
      ${String(plugin.slug) === 'kr_center'
        ? (href ? `<a class="btn-dl-orange" href="${escapeHtml(href)}"${downloadAttr} data-track-dl="${escapeHtml(plugin.id)}">Tải KR Center (.rbz)</a>` : '')
        : `<button class="btn-dl-orange" type="button" data-popup-center="${escapeHtml(plugin.name)}">Cài qua KR Center</button>`}
      ${!loggedIn ? '<a class="btn-guide-sub" href="register.html">Đăng ký dùng thử</a>' : ''}
    </div>
  `;
  pluginPopupBody.querySelector('[data-popup-center]')?.addEventListener('click', (e) => {
    pluginPopup.close();
    window.KROpenCenterGuide?.({ name: e.currentTarget.dataset.popupCenter });
  });
  pluginPopupBody.querySelector('[data-popup-buy-id]')?.addEventListener('click', () => {
    pluginPopup.close();
    window.KROpenBuyModal?.({ name: plugin.name, tiers: plugin.pricing?.tiers });
  });
  pluginPopupBody.querySelector('[data-track-dl]')?.addEventListener('click', (e) => {
    trackDownloadIfLoggedIn(plugin, e.currentTarget.getAttribute('href'));
  });
  if (!pluginPopup.open) pluginPopup.showModal();
}

pluginPopup?.querySelector('[data-close-popup]')?.addEventListener('click', () => pluginPopup.close());
pluginPopup?.addEventListener('click', (e) => { if (e.target === pluginPopup) pluginPopup.close(); });

grid.addEventListener('click', (e) => {
  const dlLink = e.target.closest('a[data-track-dl]');
  if (dlLink) {
    const p = plugins.find((x) => x.id === dlLink.dataset.trackDl);
    trackDownloadIfLoggedIn(p, dlLink.getAttribute('href'));
    return;
  }
  const buyBtn = e.target.closest('[data-buy-plugin-id]');
  if (buyBtn) {
    const p = plugins.find((x) => x.id === buyBtn.dataset.buyPluginId);
    if (p) window.KROpenBuyModal?.({ name: p.name, tiers: p.pricing?.tiers });
    return;
  }
  const openBtn = e.target.closest('[data-open-popup]');
  if (openBtn) {
    openPluginPopup(openBtn.dataset.openPopup);
    return;
  }
  const centerBtn = e.target.closest('[data-install-center]');
  if (centerBtn) {
    const p = plugins.find((x) => x.id === centerBtn.dataset.installCenter);
    window.KROpenCenterGuide?.({ name: p ? p.name : 'Plugin KR' });
    return;
  }
  if (e.target.closest('a, button')) return;
  const card = e.target.closest('[data-plugin-id]');
  if (card) openPluginPopup(card.dataset.pluginId);
});

// Listen to header Betagon-style app switcher pills
window.addEventListener('kr:select-app', (e) => {
  const target = applications.find((a) => a.id === e.detail);
  if (target && target.available && target.catalog) {
    selectApplication(target);
  } else if (target && !target.available) {
    resultCount.textContent = `${target.name} đang được phát triển và sẽ sớm ra mắt.`;
  }
});

fetch('./data/applications.json')
  .then((response) => {
    if (!response.ok) throw new Error('Không tải được danh sách ứng dụng');
    return response.json();
  })
  .then(async (data) => {
    applications = Array.isArray(data.applications) ? data.applications : [];
    activeApplication = applications.find((item) => item.available && item.catalog);
    if (!activeApplication) throw new Error('Chưa có ứng dụng nào được bật trong manifest');
    renderApplicationTabs();
    await selectApplication(activeApplication);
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

/* --- Lucian UX/UI #228 (Cursor-lit glowing borders) + #251 (Staggered scroll-in) for 01-02-03 steps --- */
(function initWorkflowSteps228() {
  const root = document.querySelector('#kr-u228-steps');
  if (!root) return;
  const cards = [...root.querySelectorAll('.u228-c')];
  const rm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // #251 Staggered scroll-in reveal
  if (rm || !('IntersectionObserver' in window)) {
    cards.forEach((c) => c.classList.add('is-in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.15 });
    cards.forEach((c) => io.observe(c));
  }

  // #228 Cursor-lit glowing border spotlight across all 3 cards
  let p = { x: -500, y: -500 }, o = 0, oT = 0, raf = 0, last = 0;
  function apply() {
    const rb = root.getBoundingClientRect();
    cards.forEach((el) => {
      const r = el.getBoundingClientRect();
      const lx = p.x - (r.left - rb.left);
      const ly = p.y - (r.top - rb.top);
      el.style.setProperty('--cx', `${lx.toFixed(1)}px`);
      el.style.setProperty('--cy', `${ly.toFixed(1)}px`);
      el.style.setProperty('--o', o.toFixed(3));
      if (el.firstElementChild) {
        el.firstElementChild.style.setProperty('--cx', `${(lx - 1.5).toFixed(1)}px`);
        el.firstElementChild.style.setProperty('--cy', `${(ly - 1.5).toFixed(1)}px`);
      }
    });
  }
  function frame(now) {
    raf = 0;
    if (!root.isConnected) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    o += (oT - o) * (rm ? 1 : Math.min(1, dt * (oT ? 8 : 2.5)));
    apply();
    if (Math.abs(oT - o) > 0.005) raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  root.addEventListener('pointermove', (e) => {
    const b = root.getBoundingClientRect();
    p = { x: e.clientX - b.left, y: e.clientY - b.top };
    oT = 1;
    apply();
    kick();
  });
  root.addEventListener('pointerleave', () => { oT = 0; kick(); });
  apply();
})();