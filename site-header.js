/*
 * Lucian UX/UI Prompt #408 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#408
 * Lucian UX/UI Prompt #219 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#219
 * Lucian UX/UI Prompt #056 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#056
 * Unified Sticky KR Ecosystem Header + Account Menu (#408 with #219 Sun/Moon) + Buy Now (#056 Lifetime 1/2/5 devices) Modal.
 */
(function () {
  const TOKEN_KEY = 'kr_auth_token';
  const THEME_KEY = 'kr_theme';
  const mount = document.querySelector('#site-header-mount');
  if (!mount) return;

  const SUN_SVG = '<svg class="u219-sun" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3" fill="currentColor"/><g stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/></g></svg>';
  const MOON_SVG = '<svg class="u219-moon" viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 9.8A5.6 5.6 0 0 1 6.2 2.5a5.6 5.6 0 1 0 7.3 7.3z" fill="currentColor"/></svg>';

  let currentUserCache = null;

  function getApiBase() {
    return String(window.KR_API_BASE || '').replace(/\/+$/, '');
  }

  function escapeHtml(val) {
    return String(val ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  function isDarkTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function applyTheme(theme) {
    const dark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', dark ? '#0c0e11' : '#f3f5f7');
    const btn = document.querySelector('#kr-u219-theme');
    if (btn) {
      btn.setAttribute('aria-pressed', String(dark));
      btn.setAttribute('aria-label', dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối');
    }
  }

  // Lucian #219: Tối -> Sáng tỏa ra từ tâm nút; Sáng -> Tối thu lại vào tâm nút
  // Dùng @keyframes CSS trực tiếp trong #kr-vt-order (fill-mode: both) để chạy ngay từ frame 0,
  // không bị trễ microtask của vt.ready và không nháy màn hình khi bấm nhiều lần liên tiếp.
  let themeTransitioning = false;

  function applyVtKeyframes(goingDark, cx, cy, endRadius) {
    let st = document.querySelector('#kr-vt-order');
    if (!st) {
      st = document.createElement('style');
      st.id = 'kr-vt-order';
      document.head.appendChild(st);
    }
    const x = cx.toFixed(1);
    const y = cy.toFixed(1);
    const r = endRadius.toFixed(1);
    if (goingDark) {
      st.textContent =
        `@keyframes kr-vt-clip{from{clip-path:circle(${r}px at ${x}px ${y}px)}to{clip-path:circle(0px at ${x}px ${y}px)}}` +
        `::view-transition-old(root){z-index:9999;animation:kr-vt-clip 700ms cubic-bezier(.65,0,.35,1) both;mix-blend-mode:normal}` +
        `::view-transition-new(root){z-index:1;animation:none;mix-blend-mode:normal}`;
    } else {
      st.textContent =
        `@keyframes kr-vt-clip{from{clip-path:circle(0px at ${x}px ${y}px)}to{clip-path:circle(${r}px at ${x}px ${y}px)}}` +
        `::view-transition-old(root){z-index:1;animation:none;mix-blend-mode:normal}` +
        `::view-transition-new(root){z-index:9999;animation:kr-vt-clip 700ms cubic-bezier(.65,0,.35,1) both;mix-blend-mode:normal}`;
    }
  }

  function toggleThemeWithReveal(btn) {
    if (themeTransitioning) return;
    const goingDark = !isDarkTheme();
    const next = goingDark ? 'dark' : 'light';
    localStorage.setItem(THEME_KEY, next);
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof document.startViewTransition !== 'function' || !btn) {
      applyTheme(next);
      return;
    }
    themeTransitioning = true;
    const rect = btn.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(cx, window.innerWidth - cx),
      Math.max(cy, window.innerHeight - cy)
    );
    applyVtKeyframes(goingDark, cx, cy, endRadius);
    const vt = document.startViewTransition(() => {
      applyTheme(next);
    });
    vt.finished.finally(() => {
      themeTransitioning = false;
    });
  }
  applyTheme(localStorage.getItem(THEME_KEY) || 'light');

  const isHome = /(?:^|\/)(?:index\.html)?$/.test(location.pathname);
  const pfx = isHome ? '' : 'index.html';

  mount.innerHTML = `
    <header class="topbar is-sticky">
      <a class="brand" href="${pfx}#top" aria-label="KR Ecosystem, về đầu trang">
        <span class="brand-mark"><img src="assets/kr-khoareal-mark.svg" alt=""></span>
        <span class="brand-word"><span class="brand-khoareal">KHOAREAL</span><span class="brand-product">KR Ecosystem<i></i></span></span>
      </a>
      <nav class="main-nav betagon-nav" aria-label="Điều hướng chính">
        <a class="nav-link nav-pill${isHome ? ' is-current' : ''}" href="${pfx}#plugins" data-header-app="sketchup">Plugin SketchUp</a>
        <a class="nav-link nav-pill" href="${pfx}#plugins" data-header-app="autocad">AutoCAD</a>
        <a class="nav-link nav-pill" href="${pfx}#plugins" data-header-app="inventor">Inventor</a>
        <a class="nav-link" href="${pfx}#how-it-works">Cách sử dụng</a>
        <a class="nav-link" href="${pfx}#contact">Liên hệ</a>
      </nav>
      <div class="header-right-tools">
        <div class="ux u408" id="kr-u408">
          <div class="u408-w">
            <button type="button" class="u408-av" aria-label="Mở menu tài khoản" aria-haspopup="menu" aria-expanded="false" id="kr-u408-av">
              <svg viewBox="0 0 20 20" aria-hidden="true" style="width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round"><circle cx="10" cy="6.8" r="3.1"/><path d="M4.2 16.6c.5-2.9 2.6-4.4 5.8-4.4s5.3 1.5 5.8 4.4"/></svg>
            </button>
            <span class="u408-dot" id="kr-u408-dot" aria-hidden="true" hidden></span>
            <div class="u408-m" role="menu" aria-label="Menu tài khoản" id="kr-u408-menu"></div>
          </div>
        </div>
        <button class="menu-toggle" type="button" id="kr-mobile-toggle" aria-label="Mở menu" aria-expanded="false" aria-controls="kr-mobile-nav"><span></span><span></span></button>
      </div>
    </header>
    <nav class="mobile-nav is-sticky-mobile" id="kr-mobile-nav" aria-label="Điều hướng di động" hidden>
      <a href="${pfx}#plugins" data-header-app="sketchup">Plugin SketchUp</a>
      <a href="${pfx}#plugins" data-header-app="autocad">AutoCAD</a>
      <a href="${pfx}#plugins" data-header-app="inventor">Inventor</a>
      <a href="${pfx}#how-it-works">Cách sử dụng</a>
      <a href="${pfx}#contact">Liên hệ</a>
    </nav>
    <dialog class="kr-buy-dialog" id="kr-buy-dialog" aria-labelledby="kr-buy-title">
      <button class="dialog-close" type="button" data-close-buy aria-label="Đóng hộp thoại mua hàng">×</button>
      <div id="kr-buy-body"></div>
    </dialog>
  `;

  mount.addEventListener('click', (e) => {
    const appLink = e.target.closest('[data-header-app]');
    if (!appLink) return;
    const appId = appLink.dataset.headerApp;
    mount.querySelectorAll('.nav-pill[data-header-app]').forEach((el) => {
      el.classList.toggle('is-current', el.dataset.headerApp === appId);
    });
    if (isHome) {
      window.dispatchEvent(new CustomEvent('kr:select-app', { detail: appId }));
    }
  });

  const mobileToggle = document.querySelector('#kr-mobile-toggle');
  const mobileNav = document.querySelector('#kr-mobile-nav');
  mobileToggle?.addEventListener('click', () => {
    const open = mobileToggle.getAttribute('aria-expanded') === 'true';
    mobileToggle.setAttribute('aria-expanded', String(!open));
    mobileNav.hidden = open;
  });
  mobileNav?.addEventListener('click', (e) => {
    if (e.target.closest('a')) {
      mobileNav.hidden = true;
      mobileToggle.setAttribute('aria-expanded', 'false');
    }
  });

  // Lucian #408 menu controller
  const root = document.querySelector('#kr-u408');
  const av = document.querySelector('#kr-u408-av');
  const dot = document.querySelector('#kr-u408-dot');
  const menu = document.querySelector('#kr-u408-menu');
  const wrap = root.querySelector('.u408-w');

  function getItems() {
    return [...menu.querySelectorAll('.u408-it')].filter((el) => !el.hidden);
  }
  function isOpen() { return root.classList.contains('is-open'); }
  function openMenu(focusAt) {
    const its = getItems();
    root.classList.add('is-open');
    av.setAttribute('aria-expanded', 'true');
    if (focusAt != null && its.length) its[(focusAt + its.length) % its.length].focus({ preventScroll: true });
  }
  function closeMenu(back) {
    if (!isOpen()) return;
    root.classList.remove('is-open');
    av.setAttribute('aria-expanded', 'false');
    if (back) av.focus({ preventScroll: true });
  }

  av.addEventListener('click', () => (isOpen() ? closeMenu() : openMenu()));
  av.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openMenu(e.key === 'ArrowDown' ? 0 : -1); }
    else if (e.key === 'Escape' && isOpen()) { e.stopPropagation(); closeMenu(); }
  });
  menu.addEventListener('keydown', (e) => {
    const its = getItems();
    const i = its.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); its[(i + 1) % its.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); its[(i - 1 + its.length) % its.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); its[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); its[its.length - 1].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
    else if (e.key === 'Tab') closeMenu();
  });
  document.addEventListener('pointerdown', (e) => {
    if (isOpen() && !wrap.contains(e.target)) closeMenu();
  }, true);

  function themeBtnMarkup() {
    const dark = isDarkTheme();
    return `<button type="button" class="u408-theme-btn u219-tg" id="kr-u219-theme" aria-pressed="${dark}" aria-label="${dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}" title="Đổi giao diện Sáng / Tối">${SUN_SVG}${MOON_SVG}</button>`;
  }

  function renderGuest() {
    currentUserCache = null;
    av.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true" style="width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round"><circle cx="10" cy="6.8" r="3.1"/><path d="M4.2 16.6c.5-2.9 2.6-4.4 5.8-4.4s5.3 1.5 5.8 4.4"/></svg>';
    dot.hidden = true;
    menu.innerHTML = `
      <div class="u408-hd" style="--i:0"><div class="u408-hd-top"><b>Khách</b>${themeBtnMarkup()}</div><span>Đăng nhập hoặc tạo tài khoản KR</span></div>
      <a class="u408-it" href="login.html" role="menuitem" tabindex="-1" style="--i:1"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M7 3H4.5A1.5 1.5 0 0 0 3 4.5v9A1.5 1.5 0 0 0 4.5 15H7"/><path d="M11.5 12.5 15 9l-3.5-3.5M15 9H7.5"/></svg><span>Đăng nhập</span></a>
      <a class="u408-it" href="register.html" role="menuitem" tabindex="-1" style="--i:2"><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="8" cy="6" r="3"/><path d="M2.5 15.5c.6-2.9 2.7-4.5 5.5-4.5s4.9 1.6 5.5 4.5M14.5 5.5v4M12.5 7.5h4"/></svg><span>Đăng ký</span></a>
    `;
  }

  function renderUser(user) {
    currentUserCache = user;
    const initials = (user.full_name || user.email || 'KR').trim().slice(0, 2).toUpperCase();
    av.textContent = initials;
    dot.hidden = false;
    const isAdmin = user.role === 'admin';
    let idx = 0;
    const nextI = () => idx++;
    menu.innerHTML = `
      <div class="u408-hd" style="--i:${nextI()}"><div class="u408-hd-top"><b>${escapeHtml(user.full_name || user.kr_uid)}</b>${themeBtnMarkup()}</div><span>${escapeHtml(user.kr_uid)} · ${escapeHtml(user.email)}</span></div>
      <a class="u408-it" href="account.html" role="menuitem" tabindex="-1" style="--i:${nextI()}"><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="6.2" r="3.2"/><path d="M3 16c.6-3.2 3-5 6-5s5.4 1.8 6 5"/></svg><span>Hồ sơ</span></a>
      ${isAdmin ? `<a class="u408-it" href="admin.html" role="menuitem" tabindex="-1" style="--i:${nextI()}"><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="2.4"/><path d="M9 1.8v2M9 14.2v2M1.8 9h2M14.2 9h2"/></svg><span>Quản trị Admin</span></a>` : ''}
      <div class="u408-hr" role="separator" style="--i:${nextI()}"></div>
      <button type="button" class="u408-it is-out" id="kr-u408-logout" role="menuitem" tabindex="-1" style="--i:${nextI()}"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M7 3H4.5A1.5 1.5 0 0 0 3 4.5v9A1.5 1.5 0 0 0 4.5 15H7"/><path d="M11.5 12.5 15 9l-3.5-3.5M15 9H7.5"/></svg><span>Đăng xuất</span></button>
    `;
  }

  menu.addEventListener('click', (e) => {
    const themeBtn = e.target.closest('#kr-u219-theme');
    if (themeBtn) {
      toggleThemeWithReveal(themeBtn);
      return;
    }
    const logoutBtn = e.target.closest('#kr-u408-logout');
    if (logoutBtn) {
      localStorage.removeItem(TOKEN_KEY);
      closeMenu();
      if (/(?:account|admin)\.html$/i.test(location.pathname)) {
        location.replace('index.html');
      } else {
        location.reload();
      }
      return;
    }
    if (e.target.closest('.u408-it')) closeMenu();
  });

  /* --- Global "Mua ngay" Modal with Lucian #056 (1 máy / 2 máy / 5 máy) + Liên hệ Admin --- */
  const buyDialog = document.querySelector('#kr-buy-dialog');
  const buyBody = document.querySelector('#kr-buy-body');
  buyDialog.querySelector('[data-close-buy]').addEventListener('click', () => buyDialog.close());
  buyDialog.addEventListener('click', (e) => { if (e.target === buyDialog) buyDialog.close(); });

  window.KROpenBuyModal = function (opts = {}) {
    const cfg = window.KR_CONTACT_CONFIG || {};
    const product = opts.name || 'Plugin KR Ecosystem';
    const tiers = opts.tiers || { '1': 490000, '2': 790000, '5': 1490000 };
    const uid = currentUserCache?.kr_uid || '';
    const zaloText = cfg.zalo ? escapeHtml(cfg.zalo) : 'Đang cập nhật (Admin sẽ điền sau)';
    const phoneText = cfg.phone ? escapeHtml(cfg.phone) : 'Đang cập nhật (Admin sẽ điền sau)';

    const PLANS = [
      {
        seats: 1,
        label: '1 máy',
        title: 'Gói 1 máy',
        sub: 'Bản quyền cho 1 máy tính',
        price: Number(tiers['1'] || 490000),
        features: ['Bản quyền không giới hạn thời gian, thanh toán 1 lần', 'Kích hoạt 1 máy tính SketchUp', 'Cập nhật phiên bản mới miễn phí', 'Hỗ trợ kỹ thuật trực tiếp từ KR']
      },
      {
        seats: 2,
        label: '2 máy',
        title: 'Gói 2 máy',
        sub: '1 máy công ty + 1 laptop cá nhân',
        price: Number(tiers['2'] || 790000),
        badge: 'Phổ biến',
        features: ['Bản quyền không giới hạn thời gian, thanh toán 1 lần', 'Kích hoạt đồng thời tối đa 2 máy', 'Chủ động gỡ & đổi thiết bị trên web', 'Cập nhật phiên bản mới miễn phí']
      },
      {
        seats: 5,
        label: '5 máy',
        title: 'Gói 5 máy · Studio',
        sub: 'Tối ưu cho văn phòng / nhóm thiết kế',
        price: Number(tiers['5'] || 1490000),
        features: ['Bản quyền không giới hạn thời gian cho nhóm 5 máy', 'Quản lý tập trung qua 1 mã KR-XXXXXX', 'Chủ động gỡ & đổi thiết bị trên web', 'Ưu tiên hỗ trợ kỹ thuật qua Zalo']
      }
    ];

    buyBody.innerHTML = `
      <p class="section-kicker">MUA BẢN QUYỀN · LIÊN HỆ ADMIN</p>
      <h2 id="kr-buy-title" style="margin:6px 0 12px;font-size:21px">${escapeHtml(product)}</h2>

      <!-- Lucian UX/UI Prompt #056 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#056 -->
      <div class="ux u056" id="modal-u056" style="max-width:100%;margin-bottom:16px">
        <div class="u056-sw" role="radiogroup" aria-label="Chọn số lượng máy">
          <span class="u056-knob" aria-hidden="true"></span>
          <button type="button" role="radio" aria-checked="true" data-seat-idx="0">1 máy</button>
          <button type="button" role="radio" aria-checked="false" data-seat-idx="1">2 máy</button>
          <button type="button" role="radio" aria-checked="false" data-seat-idx="2">5 máy <span class="u056-badge">Studio</span></button>
        </div>
        <fieldset class="u056-plans">
          <legend class="u056-sr">Chọn gói</legend>
          <span class="u056-ring" aria-hidden="true"></span>
          <label class="u056-p">
            <input type="radio" name="modal-kr-seat" value="0" checked>
            <span class="u056-dot" aria-hidden="true"></span>
            <span class="u056-nm"><b id="m056-title">Gói 1 máy</b><small id="m056-sub">Bản quyền cho 1 máy tính</small></span>
            <span class="u056-pr"><span class="u056-od" id="m056-od"></span><small>Không thời hạn</small></span>
          </label>
        </fieldset>
        <ul class="u056-feat" id="m056-feat" aria-live="polite"></ul>
      </div>

      ${uid ? `<div class="buy-uid-chip"><span>Mã định danh của bạn:</span><code>${escapeHtml(uid)}</code><button type="button" class="btn btn-outline btn-sm" id="buy-copy-uid">Sao chép</button></div>` : `<p style="margin:0 0 12px;font-size:12px;color:var(--muted)">Chưa có tài khoản? <a href="register.html" style="color:var(--accent);font-weight:700;text-decoration:underline">Đăng ký ngay</a> để nhận mã <code>KR-XXXXXX</code> và 3 ngày dùng thử miễn phí.</p>`}

      <div class="buy-contact-list">
        <div class="buy-contact-item">
          <div><small>ZALO ADMIN</small><b>${zaloText}</b></div>
          ${cfg.zaloUrl ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(cfg.zaloUrl)}" target="_blank" rel="noopener">Nhắn Zalo</a>` : '<span class="badge badge-plan">Chờ cập nhật</span>'}
        </div>
        <div class="buy-contact-item">
          <div><small>SỐ ĐIỆN THOẠI / HOTLINE</small><b>${phoneText}</b></div>
          ${cfg.phone ? `<a class="btn btn-outline btn-sm" href="tel:${escapeHtml(cfg.phone.replace(/\s+/g, ''))}">Gọi ngay</a>` : '<span class="badge badge-plan">Chờ cập nhật</span>'}
        </div>
      </div>
      <p class="buy-contact-note">${escapeHtml(cfg.note || 'Liên hệ Admin kèm mã KR-XXXXXX và số máy cần mua để được kích hoạt bản quyền.')}</p>
    `;

    buyBody.querySelector('#buy-copy-uid')?.addEventListener('click', (e) => {
      navigator.clipboard?.writeText(uid).catch(() => {});
      e.currentTarget.textContent = 'Đã chép';
    });

    // Wire Lucian #056 inside modal (1 máy / 2 máy / 5 máy)
    const u056 = buyBody.querySelector('#modal-u056');
    const knob = u056.querySelector('.u056-knob');
    const optsBtn = [...u056.querySelectorAll('.u056-sw button')];
    const badge = u056.querySelector('.u056-badge');
    const ring = u056.querySelector('.u056-ring');
    const cardLabel = u056.querySelector('.u056-p');
    const titleEl = u056.querySelector('#m056-title');
    const subEl = u056.querySelector('#m056-sub');
    const odEl = u056.querySelector('#m056-od');
    const featEl = u056.querySelector('#m056-feat');
    let selectedIdx = 0;

    function renderOdometer(val) {
      const s = val.toLocaleString('vi-VN') + 'đ';
      if (odEl.getAttribute('data-len') !== String(s.length)) {
        odEl.setAttribute('data-len', String(s.length));
        odEl.innerHTML = s.split('').map((ch, k) => {
          if (ch < '0' || ch > '9') return `<span>${ch}</span>`;
          let c = '';
          for (let i = 0; i < 10; i++) c += `<span>${i}</span>`;
          return `<span class="u056-col" style="--d:${ch};--k:${k}">${c}</span>`;
        }).join('');
      } else {
        const cols = odEl.querySelectorAll('.u056-col');
        const dg = s.replace(/\D/g, '');
        cols.forEach((c, i) => c.style.setProperty('--d', dg[i]));
      }
    }

    function place() {
      const activeBtn = optsBtn[selectedIdx];
      if (!activeBtn) return;
      knob.style.setProperty('--x', `${activeBtn.offsetLeft - 4}px`);
      knob.style.setProperty('--w', `${activeBtn.offsetWidth}px`);
      ring.style.setProperty('--y', `${cardLabel.offsetTop}px`);
      ring.style.setProperty('--h', `${cardLabel.offsetHeight}px`);
    }

    function selectSeat(idx, focus) {
      selectedIdx = idx;
      const p = PLANS[idx];
      optsBtn.forEach((b, k) => {
        b.setAttribute('aria-checked', String(k === idx));
        b.tabIndex = k === idx ? 0 : -1;
      });
      titleEl.innerHTML = escapeHtml(p.title) + (p.badge ? ` <em>${escapeHtml(p.badge)}</em>` : '');
      subEl.textContent = p.sub;
      renderOdometer(p.price);
      featEl.innerHTML = p.features.map((t, k) => `<li style="--i:${k}"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 9.4l3.2 3.2L14 5.6"/></svg>${escapeHtml(t)}</li>`).join('');
      if (idx === 2 && badge) { badge.classList.remove('wig'); void badge.offsetWidth; badge.classList.add('wig'); }
      place();
      if (focus) optsBtn[idx].focus();
    }

    optsBtn.forEach((b, k) => {
      b.addEventListener('click', () => selectSeat(k));
      b.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); selectSeat((k + 1) % PLANS.length, true); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); selectSeat((k - 1 + PLANS.length) % PLANS.length, true); }
      });
    });

    buyDialog.showModal();
    requestAnimationFrame(() => selectSeat(0));
  };

  function loggedIn() {
    try { return !!localStorage.getItem('kr_auth_token'); } catch (e) { return false; }
  }

  window.KROpenCenterGuide = function (opts = {}) {
    const name = opts.name || 'Plugin KR';
    const base = getApiBase();

    buyBody.innerHTML = `
      <p class="section-kicker">CÀI ĐẶT QUA KR CENTER</p>
      <h2 id="kr-buy-title" style="margin:6px 0 10px;font-size:21px">${escapeHtml(name)}</h2>
      <p style="margin:0 0 14px;color:var(--muted);font-size:13px;line-height:1.65">
        Plugin KR được cài đặt và cập nhật <b>trực tiếp trong SketchUp qua KR Center</b> — không tải tệp .rbz trên web.
      </p>
      <ol style="margin:0 0 16px;padding-left:18px;font-size:12.5px;line-height:1.75;color:var(--text)">
        <li>Cài <b>KR Center</b> nếu chưa có.</li>
        <li>Mở KR Center → đăng nhập tài khoản KR.</li>
        <li>Vào mục <b>Plugin</b> → bấm <b>Cài đặt</b> cho ${escapeHtml(name)}.</li>
      </ol>
      <div class="betagon-card-btns">
        <a class="btn-dl-orange" id="kr-center-dl" href="${escapeHtml(base)}/" download>Tải KR Center (.rbz)</a>
        ${loggedIn() ? '' : '<a class="btn-guide-sub" href="register.html">Tạo tài khoản KR</a>'}
      </div>`;

    // Lấy đúng liên kết .rbz của KR Center từ danh mục
    fetch(`${base}/api/catalog`)
      .then((r) => r.json())
      .then((data) => {
        const center = (data.plugins || []).find((p) => p.slug === 'kr_center');
        const link = buyBody.querySelector('#kr-center-dl');
        if (center && center.download_url && link) link.setAttribute('href', center.download_url);
      })
      .catch(() => {});

    buyDialog.showModal();
  };

  async function refresh() {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      renderGuest();
      return null;
    }
    try {
      const res = await fetch(`${getApiBase()}/api/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('unauthorized');
      const data = await res.json();
      if (!data?.user) throw new Error('no user');
      renderUser(data.user);
      return data.user;
    } catch {
      renderGuest();
      return null;
    }
  }

  window.KRHeader = { refresh, getUser: () => currentUserCache };
  renderGuest();
  refresh();
})();
