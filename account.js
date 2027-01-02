/*
 * Lucian UX/UI Prompt #417 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#417
 * Lucian UX/UI Prompt #424 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#424
 * Lucian UX/UI Prompt #008 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#008
 * Authenticated User Account Page (Strictly redirects Guests to login.html)
 */
(function () {
  const TOKEN_KEY = 'kr_auth_token';
  const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mainEl = document.querySelector('#account-main');
  const licenseList = document.querySelector('#license-list');
  const u008Root = document.querySelector('#u008-copy');
  const u417Root = document.querySelector('#u417-sidebar');
  const u424Root = document.querySelector('#u424-profile-rows');
  const claimMsg = document.querySelector('#claim-msg');

  let currentUser = null;
  let latestLicenseKey = '';
  let u008Mode = 'uid';

  function getApiBase() {
    return String(window.KR_API_BASE || '').replace(/\/+$/, '');
  }

  function escapeHtml(val) {
    return String(val ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  function formatDate(iso) {
    if (!iso) return 'Vĩnh viễn';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
  }

  function remainingText(iso) {
    if (!iso) return 'Vĩnh viễn';
    const diff = new Date(iso).getTime() - Date.now();
    if (Number.isNaN(diff)) return '—';
    if (diff <= 0) return 'Đã hết hạn';
    const h = Math.floor(diff / 3600000);
    const d = Math.floor(h / 24);
    return d > 0 ? `${d} ngày ${h % 24} giờ` : `${Math.max(1, h)} giờ`;
  }

  function showMsg(el, text, isOk = false) {
    el.textContent = text;
    el.className = `form-msg ${isOk ? 'is-ok' : 'is-error'}`;
    el.hidden = false;
  }

  async function apiFetch(path, options = {}) {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      location.replace('login.html');
      throw new Error('Chưa đăng nhập.');
    }
    const res = await fetch(`${getApiBase()}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      location.replace('login.html');
      throw new Error('Phiên đăng nhập đã hết hạn.');
    }
    if (!res.ok) throw new Error(data.error || `Lỗi API (${res.status})`);
    return data;
  }

  /* --- #417 Collapsible Sidebar Navigation --- */
  const PANEL_TITLES = {
    profile: 'Thông tin tài khoản',
    keys: 'Quản lý Key kích hoạt',
    plugins: 'Quản lý Plugin & Lịch sử tải'
  };
  (function initU417() {
    const pl = u417Root.querySelector('.u417-pl');
    const tg = u417Root.querySelector('.u417-tg');
    const its = [...u417Root.querySelectorAll('.u417-it')];
    let rail = false;
    let act = its[0];

    function slide() {
      pl.style.setProperty('--py', `${act.parentNode.offsetTop}px`);
    }

    function selectPanel(btn) {
      act.removeAttribute('aria-current');
      act = btn;
      btn.setAttribute('aria-current', 'page');
      slide();
      const target = btn.dataset.accountPanel;
      document.querySelector('#account-page-heading').textContent = PANEL_TITLES[target] || 'Tài khoản';
      ['profile', 'keys', 'plugins'].forEach((id) => {
        document.querySelector(`#panel-${id}`).hidden = id !== target;
      });
      if (target === 'plugins') loadPluginsAndDownloads();
    }

    its.forEach((btn, i) => {
      btn.setAttribute('title', btn.querySelector('.u417-lb').textContent);
      btn.addEventListener('click', () => selectPanel(btn));
      btn.addEventListener('keydown', (e) => {
        const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : null;
        if (to === null || !its[to]) return;
        e.preventDefault();
        its[to].focus();
      });
    });

    tg.addEventListener('click', () => {
      rail = !rail;
      u417Root.classList.toggle('is-rail', rail);
      tg.setAttribute('aria-expanded', String(!rail));
      tg.setAttribute('aria-label', rail ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên');
    });

    pl.style.transition = 'none';
    slide();
    void pl.offsetWidth;
    pl.style.transition = '';
    if (window.ResizeObserver) new ResizeObserver(slide).observe(u417Root);
  })();

  /* --- #424 Smooth Unfolding Inline Pencil-Edit Rows --- */
  (function initU424() {
    const items = [...u424Root.querySelectorAll('.u424-it')];
    const btns = items.map((it) => it.querySelector('.u424-edit-btn'));

    function toggle(i) {
      items.forEach((it, k) => {
        const open = k === i && !it.classList.contains('open');
        it.classList.toggle('open', open);
        btns[k].setAttribute('aria-expanded', String(open));
        it.querySelector('.u424-a').inert = !open;
        if (open) {
          const firstInput = it.querySelector('input');
          if (firstInput) setTimeout(() => firstInput.focus({ preventScroll: true }), 180);
        }
      });
    }

    btns.forEach((btn, i) => btn.addEventListener('click', () => toggle(i)));
  })();

  /* --- #008 Copy KR UID / Key --- */
  function syncU008Value() {
    const valEl = document.querySelector('#u008-value');
    if (!valEl) return;
    valEl.textContent = u008Mode === 'uid'
      ? (currentUser?.kr_uid || 'KR-XXXXXX')
      : (latestLicenseKey || 'Chưa có key kích hoạt');
  }

  (function initU008() {
    const btn = u008Root.querySelector('.u008-btn');
    const cmd = u008Root.querySelector('.u008-cmd');
    const tip = u008Root.querySelector('.u008-tip');
    const tabs = [...u008Root.querySelectorAll('.u008-tab')];
    let t = 0;

    btn.addEventListener('click', () => {
      const txt = cmd.textContent.trim();
      if (!txt || txt.startsWith('Chưa có')) return;
      navigator.clipboard?.writeText(txt).catch(() => {});
      clearTimeout(t);
      u008Root.classList.remove('is-copied');
      void u008Root.offsetWidth;
      u008Root.classList.add('is-copied');
      tip.textContent = 'Đã sao chép';
      t = setTimeout(() => { u008Root.classList.remove('is-copied'); tip.textContent = ''; }, 1800);
    });

    function select(i) {
      tabs.forEach((tb, k) => {
        tb.setAttribute('aria-selected', String(k === i));
        tb.tabIndex = k === i ? 0 : -1;
      });
      u008Mode = tabs[i].dataset.copyKind;
      syncU008Value();
      if (cmd.animate && !rm) cmd.animate([{ transform: 'translateY(-60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.34,1.45,.64,1)' });
    }

    tabs.forEach((tab, i) => {
      tab.tabIndex = i === 0 ? 0 : -1;
      tab.addEventListener('click', () => select(i));
      tab.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { e.preventDefault(); const n = (i + d + tabs.length) % tabs.length; select(n); tabs[n].focus(); }
      });
    });
  })();

  /* --- Inline Edit Form Handlers --- */
  document.querySelector('#form-edit-name').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.querySelector('#msg-edit-name');
    msg.hidden = true;
    try {
      const fullName = document.querySelector('#edit-full-name').value.trim();
      const data = await apiFetch('/api/me', { method: 'PATCH', body: JSON.stringify({ full_name: fullName }) });
      currentUser = data.user;
      document.querySelector('#val-full-name').textContent = currentUser.full_name || 'Chưa cập nhật';
      showMsg(msg, 'Đã lưu họ và tên.', true);
      window.KRHeader?.refresh();
    } catch (err) {
      showMsg(msg, err.message, false);
    }
  });

  document.querySelector('#form-edit-phone').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.querySelector('#msg-edit-phone');
    msg.hidden = true;
    try {
      const phone = document.querySelector('#edit-phone').value.trim();
      const data = await apiFetch('/api/me', { method: 'PATCH', body: JSON.stringify({ phone }) });
      currentUser = data.user;
      document.querySelector('#val-phone').textContent = currentUser.phone || 'Chưa cập nhật';
      showMsg(msg, 'Đã lưu số điện thoại.', true);
    } catch (err) {
      showMsg(msg, err.message, false);
    }
  });

  const sendEmailCodeBtn = document.querySelector('#btn-send-email-code');
  sendEmailCodeBtn.addEventListener('click', async () => {
    const msg = document.querySelector('#msg-edit-email');
    msg.hidden = true;
    const newEmail = document.querySelector('#new-email-input').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      showMsg(msg, 'Vui lòng nhập địa chỉ Email mới hợp lệ.', false);
      return;
    }
    sendEmailCodeBtn.disabled = true;
    sendEmailCodeBtn.textContent = 'Đang gửi...';
    try {
      const data = await apiFetch('/api/me/email-code', { method: 'POST', body: JSON.stringify({ new_email: newEmail }) });
      showMsg(msg, data.message, true);
      let left = 60;
      const timer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(timer);
          sendEmailCodeBtn.disabled = false;
          sendEmailCodeBtn.textContent = 'Gửi lại';
        } else {
          sendEmailCodeBtn.textContent = `${left}s`;
        }
      }, 1000);
    } catch (err) {
      showMsg(msg, err.message, false);
      sendEmailCodeBtn.disabled = false;
      sendEmailCodeBtn.textContent = 'Gửi mã 6 số';
    }
  });

  document.querySelector('#form-edit-email').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.querySelector('#msg-edit-email');
    msg.hidden = true;
    try {
      const data = await apiFetch('/api/me/change-email', {
        method: 'POST',
        body: JSON.stringify({
          new_email: document.querySelector('#new-email-input').value.trim(),
          code: document.querySelector('#new-email-code').value.trim()
        })
      });
      currentUser = data.user;
      document.querySelector('#val-email').textContent = currentUser.email;
      document.querySelector('#form-edit-email').reset();
      showMsg(msg, data.message, true);
      window.KRHeader?.refresh();
    } catch (err) {
      showMsg(msg, err.message, false);
    }
  });

  document.querySelector('#form-edit-password').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.querySelector('#msg-edit-password');
    msg.hidden = true;
    const curPw = document.querySelector('#cur-password').value;
    const newPw = document.querySelector('#new-password').value;
    const confirmPw = document.querySelector('#confirm-new-password').value;
    if (newPw !== confirmPw) {
      showMsg(msg, 'Mật khẩu mới nhập lại không khớp.', false);
      return;
    }
    try {
      const data = await apiFetch('/api/me/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: curPw, new_password: newPw })
      });
      document.querySelector('#form-edit-password').reset();
      showMsg(msg, data.message, true);
    } catch (err) {
      showMsg(msg, err.message, false);
    }
  });

  /* --- Claim Key & Licenses --- */
  document.querySelector('#claim-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    claimMsg.hidden = true;
    const input = document.querySelector('#claim-key-input');
    try {
      const data = await apiFetch('/api/licenses/claim', {
        method: 'POST',
        body: JSON.stringify({ license_key: input.value.trim() })
      });
      input.value = '';
      showMsg(claimMsg, data.message || 'Đã gắn key thành công.', true);
      await loadLicenses();
    } catch (err) {
      showMsg(claimMsg, err.message, false);
    }
  });

  document.querySelector('#btn-refresh-licenses').addEventListener('click', loadLicenses);

  licenseList.addEventListener('click', async (e) => {
    const copyBtn = e.target.closest('[data-copy-key]');
    if (copyBtn) {
      await navigator.clipboard.writeText(copyBtn.dataset.copyKey).catch(() => {});
      copyBtn.textContent = 'Đã chép';
      setTimeout(() => { copyBtn.textContent = 'Sao chép key'; }, 1500);
      return;
    }
    const deactBtn = e.target.closest('[data-deactivate-device]');
    if (deactBtn) {
      if (!confirm('Gỡ thiết bị này khỏi key kích hoạt?')) return;
      deactBtn.disabled = true;
      try {
        await apiFetch(`/api/licenses/${encodeURIComponent(deactBtn.dataset.licenseId)}/deactivate-device`, {
          method: 'POST',
          body: JSON.stringify({ activation_id: deactBtn.dataset.deactivateDevice })
        });
        await loadLicenses();
      } catch (err) {
        alert(err.message);
        deactBtn.disabled = false;
      }
    }
  });

  function statusBadge(status) {
    if (status === 'active') return '<span class="badge badge-active">Đang hoạt động</span>';
    if (status === 'revoked') return '<span class="badge badge-revoked">Đã thu hồi</span>';
    return '<span class="badge badge-expired">Hết hạn</span>';
  }

  function planLabel(plan) {
    const map = { trial: 'Dùng thử 3 ngày', pro: 'Pro', lifetime: '', studio: 'Studio' };
    return Object.prototype.hasOwnProperty.call(map, plan) ? map[plan] : (plan || '');
  }

  async function loadLicenses() {
    licenseList.innerHTML = '<p class="archive-empty">Đang tải danh sách key...</p>';
    try {
      const { licenses } = await apiFetch('/api/licenses');
      latestLicenseKey = licenses?.[0]?.license_key || '';
      syncU008Value();
      const badge = document.querySelector('#u417-keys-badge');
      if (badge) {
        badge.textContent = String(licenses.length);
        badge.hidden = licenses.length === 0;
      }
      if (!licenses.length) {
        licenseList.innerHTML = '<p class="archive-empty">Tài khoản chưa có key kích hoạt nào.</p>';
        return;
      }
      licenseList.innerHTML = licenses.map((lic) => {
        const activeDevices = (lic.devices || []).filter((d) => d.is_active === 1);
        const devicesHtml = activeDevices.length
          ? `<div class="device-list">${activeDevices.map((d) => `
              <div class="device-row">
                <div><b>${escapeHtml(d.machine_name || 'Thiết bị SketchUp')}</b> <code>${escapeHtml(d.machine_id.slice(0, 14))}…</code></div>
                ${lic.plan !== 'trial' ? `<button class="btn btn-danger btn-sm" type="button" data-license-id="${escapeHtml(lic.id)}" data-deactivate-device="${escapeHtml(d.id)}">Gỡ máy</button>` : '<span>Khóa theo máy</span>'}
              </div>`).join('')}</div>`
          : '<div class="device-list"><div class="device-row"><span>Chưa kích hoạt trên máy SketchUp nào.</span></div></div>';

        return `
          <article class="license-card">
            <div class="license-top">
              <div class="license-key-row">
                <span class="license-key">${escapeHtml(lic.license_key)}</span>
                <button class="btn btn-outline btn-sm" type="button" data-copy-key="${escapeHtml(lic.license_key)}">Sao chép key</button>
              </div>
              <div>
                ${planLabel(lic.plan) ? `<span class="badge badge-plan">${escapeHtml(planLabel(lic.plan))}</span>` : ''}
                ${statusBadge(lic.effective_status)}
              </div>
            </div>
            <div class="license-meta">
              <span>Sản phẩm: <b>${escapeHtml(lic.product_name || lic.product_slug)}</b></span>
              <span>Ngày mua: <b>${escapeHtml(formatDate(lic.created_at))}</b></span>
              <span>Thiết bị: <b>${lic.active_devices_count}/${lic.max_devices} máy</b></span>
              <span>Hạn dùng: <b${lic.expires_at ? '' : ' style="color:var(--ok)"'}>${escapeHtml(formatDate(lic.expires_at))}</b></span>
              ${lic.expires_at ? `<span>Còn lại: <b style="color:var(--ok)">${escapeHtml(remainingText(lic.expires_at))}</b></span>` : ''}
            </div>
            ${lic.revoke_reason ? `<p class="archive-empty" style="margin-top:8px;color:#b42318">Lý do thu hồi: ${escapeHtml(lic.revoke_reason)}</p>` : ''}
            ${lic.note ? `<p class="archive-empty" style="margin-top:8px">${escapeHtml(lic.note)}</p>` : ''}
            ${devicesHtml}
          </article>`;
      }).join('');
    } catch (err) {
      licenseList.innerHTML = `<div class="form-msg is-error">${escapeHtml(err.message)}</div>`;
    }
  }

  /* --- Panel 3: Quản lý Plugin & Lịch sử tải --- */
  async function loadPluginsAndDownloads() {
    const pluginsBody = document.querySelector('#account-plugins-body');
    const downloadsBody = document.querySelector('#account-downloads-body');
    try {
      const [pluginsRes, dlRes] = await Promise.all([
        fetch('./data/plugins.json').then((r) => r.json()),
        apiFetch('/api/downloads')
      ]);
      pluginsBody.innerHTML = (pluginsRes || []).map((p) => {
        const latest = p.releases?.[0];
        const pkg = latest?.packages?.[0];
        const isFree = Boolean(p.pricing?.isFree);
        return `
          <tr>
            <td><b>${escapeHtml(p.name)}</b><br><small style="color:var(--muted)">${escapeHtml(p.categoryLabel || '')}</small></td>
            <td><code>${latest?.version ? 'v' + escapeHtml(latest.version) : 'Sắp ra mắt'}</code></td>
            <td><span class="price-pill${isFree ? ' is-free' : ''}">${escapeHtml(p.pricing?.label || 'Đang cập nhật')}</span></td>
            <td>
              ${pkg?.href ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(pkg.href)}" download>Tải .rbz</a>` : `<button class="btn btn-outline btn-sm" type="button" data-buy-plugin="${escapeHtml(p.name)}" data-buy-tiers='${escapeHtml(JSON.stringify(p.pricing?.tiers || {}))}'>Mua ngay</button>`}
            </td>
          </tr>`;
      }).join('');
      pluginsBody.querySelectorAll('[data-buy-plugin]').forEach((btn) => {
        btn.addEventListener('click', () => {
          let tiers = null;
          try { tiers = JSON.parse(btn.dataset.buyTiers || '{}'); } catch {}
          window.KROpenBuyModal?.({ name: btn.dataset.buyPlugin, tiers: tiers && Object.keys(tiers).length ? tiers : undefined });
        });
      });

      const dls = dlRes.downloads || [];
      downloadsBody.innerHTML = dls.length
        ? dls.map((d) => `
            <tr>
              <td><b>${escapeHtml(d.plugin_id)}</b></td>
              <td>${escapeHtml(d.application_id)}</td>
              <td><code>${escapeHtml(d.version || '—')}</code></td>
              <td>${escapeHtml(formatDate(d.downloaded_at))}</td>
            </tr>`).join('')
        : '<tr><td colspan="4">Chưa có lượt tải nào được ghi nhận.</td></tr>';
    } catch (err) {
      pluginsBody.innerHTML = `<tr><td colspan="4">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  /* --- Strict Auth Guard on load --- */
  (async function init() {
    if (!localStorage.getItem(TOKEN_KEY)) {
      location.replace('login.html');
      return;
    }
    try {
      const { user } = await apiFetch('/api/me');
      currentUser = user;
      document.querySelector('#u417-uid-label').textContent = user.kr_uid;
      document.querySelector('#val-full-name').textContent = user.full_name || 'Chưa cập nhật';
      document.querySelector('#val-email').textContent = user.email;
      document.querySelector('#val-phone').textContent = user.phone || 'Chưa cập nhật';
      document.querySelector('#edit-full-name').value = user.full_name || '';
      document.querySelector('#edit-phone').value = user.phone || '';
      syncU008Value();
      mainEl.hidden = false;
      await loadLicenses();
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      location.replace('login.html');
    }
  })();
})();
