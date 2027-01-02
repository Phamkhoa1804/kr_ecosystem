const TOKEN_KEY = 'kr_auth_token';
const gateMsg = document.querySelector('#admin-gate-msg');
const adminApp = document.querySelector('#admin-app');
const genMsg = document.querySelector('#gen-msg');
const generatedBox = document.querySelector('#generated-keys-box');
const generatedText = document.querySelector('#generated-keys-text');
const licensesBody = document.querySelector('#admin-licenses-body');
const usersBody = document.querySelector('#admin-users-body');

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

// Nhãn loại gói: không dùng chữ "Vĩnh viễn"/"lifetime" (để trống).
function planText(plan) {
  const map = { trial: 'Dùng thử', pro: 'Pro', studio: 'Studio', lifetime: '' };
  return Object.prototype.hasOwnProperty.call(map, plan) ? map[plan] : (plan || '');
}

async function apiFetch(path, options = {}) {
  const base = getApiBase();
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${base}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Lỗi API (${res.status})`);
  return data;
}

async function loadOverview() {
  const stats = await apiFetch('/api/admin/overview');
  document.querySelector('#stat-users').textContent = stats.users;
  document.querySelector('#stat-licenses').textContent = stats.licenses;
  document.querySelector('#stat-active').textContent = stats.active_licenses;
  document.querySelector('#stat-devices').textContent = stats.active_devices;
}

async function loadAdminLicenses(q = '') {
  const query = q ? `?q=${encodeURIComponent(q)}` : '';
  const { licenses } = await apiFetch(`/api/admin/licenses${query}`);
  licensesBody.innerHTML = licenses.map((l) => `
    <tr>
      <td><code>${escapeHtml(l.license_key)}</code></td>
      <td>${escapeHtml(l.product_name || l.product_slug)}${planText(l.plan) ? ` · <span class="badge badge-plan">${escapeHtml(planText(l.plan))}</span>` : ''}</td>
      <td>${l.kr_uid ? `<code>${escapeHtml(l.kr_uid)}</code><br><small>${escapeHtml(l.user_email || '')}</small>` : '<i>Chưa gán</i>'}</td>
      <td>${l.active_devices_count}/${l.max_devices}</td>
      <td>${l.expires_at ? escapeHtml(formatDate(l.expires_at)) : '<b style="color:var(--ok)">Vĩnh viễn</b>'}</td>
      <td><span class="badge badge-${escapeHtml(l.effective_status)}">${escapeHtml(l.effective_status)}</span>${l.status === 'revoked' && l.revoke_reason ? `<br><small style="color:var(--muted);line-height:1.4">Lý do: ${escapeHtml(l.revoke_reason)}</small>` : ''}</td>
      <td>
        <button class="btn btn-outline btn-sm" type="button" data-extend-id="${escapeHtml(l.id)}">+30 ngày</button>
        ${l.expires_at ? `<button class="btn btn-outline btn-sm" type="button" data-lifetime-id="${escapeHtml(l.id)}" title="Bỏ thời hạn của key">→ Không thời hạn</button>` : ''}
        ${l.status === 'revoked'
          ? `<button class="btn btn-outline btn-sm" type="button" data-status-id="${escapeHtml(l.id)}" data-license-key="${escapeHtml(l.license_key)}" data-new-status="active">Mở khóa</button>`
          : `<button class="btn btn-danger btn-sm" type="button" data-status-id="${escapeHtml(l.id)}" data-license-key="${escapeHtml(l.license_key)}" data-new-status="revoked">Thu hồi</button>`}
      </td>
    </tr>`).join('') || '<tr><td colspan="7">Chưa có key nào.</td></tr>';
}

async function loadAdminUsers(q = '') {
  const query = q ? `?q=${encodeURIComponent(q)}` : '';
  const { users } = await apiFetch(`/api/admin/users${query}`);
  usersBody.innerHTML = users.map((u) => `
    <tr>
      <td><code>${escapeHtml(u.kr_uid)}</code></td>
      <td>${escapeHtml(u.email)}</td>
      <td>${escapeHtml(u.full_name || '—')}${u.phone ? `<br><small>${escapeHtml(u.phone)}</small>` : ''}</td>
      <td>${u.license_count}</td>
      <td><span class="badge badge-plan">${escapeHtml(u.role)}</span></td>
      <td>${escapeHtml(formatDate(u.created_at))}</td>
    </tr>`).join('') || '<tr><td colspan="6">Chưa có tài khoản nào.</td></tr>';
}

async function loadAdminResets() {
  const resetsBody = document.querySelector('#admin-resets-body');
  if (!resetsBody) return;
  const { codes } = await apiFetch('/api/admin/email-codes');
  const labels = { register: 'Đăng ký', change_email: 'Đổi Email', reset_password: 'Quên mật khẩu' };
  resetsBody.innerHTML = (codes || []).map((r) => `
    <tr>
      <td><code>${escapeHtml(r.kr_uid || 'Mới')}</code></td>
      <td>${escapeHtml(r.email)}</td>
      <td><span class="badge badge-plan">${escapeHtml(labels[r.purpose] || r.purpose)}</span></td>
      <td><code><b>${escapeHtml(r.code)}</b></code></td>
      <td><span class="badge ${r.used ? 'badge-expired' : 'badge-active'}">${r.used ? 'Đã dùng' : 'Chờ nhập'}</span></td>
      <td>${escapeHtml(formatDate(r.expires_at))}</td>
    </tr>`).join('') || '<tr><td colspan="6">Chưa có mã xác nhận nào.</td></tr>';
}

async function reloadAll() {
  await Promise.all([
    loadOverview(),
    loadAdminLicenses(document.querySelector('#search-licenses').value.trim()),
    loadAdminUsers(document.querySelector('#search-users').value.trim()),
    loadAdminResets()
  ]);
  await loadAdminHistory(document.querySelector('#search-licenses').value.trim());
}

// Lịch sử: key đã thu hồi hoặc hết hạn. Có thể xoá khỏi hệ thống.
async function loadAdminHistory(q = '') {
  const body = document.querySelector('#admin-history-body');
  if (!body) return;
  const query = q ? `?q=${encodeURIComponent(q)}` : '';
  try {
    const { licenses } = await apiFetch(`/api/admin/licenses${query}`);
    const now = Date.now();
    const hist = licenses.filter((l) => l.status === 'revoked' || (l.expires_at && new Date(l.expires_at).getTime() <= now));
    const keys = new Set(hist.map((l) => l.license_key));

    // Ẩn các key này khỏi bảng “đang hiệu lực” để không trùng lặp
    [].forEach.call(document.querySelectorAll('#admin-licenses-body tr'), (tr) => {
      const code = tr.querySelector('code');
      if (code && keys.has(code.textContent.trim())) tr.hidden = true;
    });

    body.innerHTML = hist.map((l) => `
      <tr>
        <td><code>${escapeHtml(l.license_key)}</code></td>
        <td>${escapeHtml(l.product_name || l.product_slug)}</td>
        <td>${l.kr_uid ? `<code>${escapeHtml(l.kr_uid)}</code>` : '<i>—</i>'}</td>
        <td>${escapeHtml(formatDate(l.revoked_at || l.expires_at))}</td>
        <td>${l.revoke_reason ? escapeHtml(l.revoke_reason) : '<i>—</i>'}</td>
        <td><span class="badge badge-${l.status === 'revoked' ? 'revoked' : 'expired'}">${l.status === 'revoked' ? 'Đã thu hồi' : 'Hết hạn'}</span></td>
        <td>
          <button class="btn btn-outline btn-sm" type="button" data-status-id="${escapeHtml(l.id)}" data-license-key="${escapeHtml(l.license_key)}" data-new-status="active">Mở khoá</button>
          <button class="btn btn-danger btn-sm" type="button" data-delete-id="${escapeHtml(l.id)}" data-license-key="${escapeHtml(l.license_key)}">Xoá</button>
        </td>
      </tr>`).join('') || '<tr><td colspan="7">Chưa có key nào trong lịch sử.</td></tr>';
  } catch (err) {
    body.innerHTML = `<tr><td colspan="7">${escapeHtml(err.message)}</td></tr>`;
  }
}

document.addEventListener('click', async (e) => {
  const del = e.target.closest('[data-delete-id]');
  if (!del) return;
  if (!confirm(`Xoá vĩnh viễn key ${del.dataset.licenseKey}?\nHành động này không thể hoàn tác.`)) return;
  del.disabled = true;
  try {
    await apiFetch(`/api/admin/licenses/${encodeURIComponent(del.dataset.deleteId)}`, { method: 'DELETE' });
    await reloadAll();
  } catch (err) {
    alert(err.message);
    del.disabled = false;
  }
});

const PLAN_PRESETS = {
  lifetime_1: { plan: 'lifetime', devices: 1, days: '' },
  lifetime_2: { plan: 'lifetime', devices: 2, days: '' },
  lifetime_5: { plan: 'studio', devices: 5, days: '' },
  trial: { plan: 'trial', devices: 1, days: '3' }
};

const genPlanSelect = document.querySelector('#gen-plan');
const genDaysInput = document.querySelector('#gen-days');
const genDevicesInput = document.querySelector('#gen-devices');

function applyPlanPreset() {
  const preset = PLAN_PRESETS[genPlanSelect.value] || PLAN_PRESETS.lifetime_1;
  genDevicesInput.value = String(preset.devices);
  genDaysInput.value = preset.days;
}
genPlanSelect.addEventListener('change', applyPlanPreset);
applyPlanPreset();

document.querySelector('#gen-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  genMsg.hidden = true;
  generatedBox.hidden = true;
  const preset = PLAN_PRESETS[genPlanSelect.value] || PLAN_PRESETS.lifetime_1;
  const daysRaw = genDaysInput.value.trim();
  try {
    const data = await apiFetch('/api/admin/licenses/generate', {
      method: 'POST',
      body: JSON.stringify({
        product_slug: document.querySelector('#gen-product').value,
        plan: preset.plan,
        duration_days: daysRaw === '' ? null : Number(daysRaw),
        max_devices: Number(genDevicesInput.value || preset.devices),
        quantity: Number(document.querySelector('#gen-qty').value || 1),
        assign_kr_uid: document.querySelector('#gen-assign').value.trim(),
        note: document.querySelector('#gen-note').value.trim()
      })
    });
    generatedText.textContent = data.licenses.map((l) => l.license_key).join('\n');
    generatedBox.hidden = false;
    await reloadAll();
  } catch (err) {
    genMsg.textContent = err.message;
    genMsg.className = 'form-msg is-error';
    genMsg.hidden = false;
  }
});

/* ---------- Hộp thoại lý do thu hồi ---------- */
const revokeDialog = document.querySelector('#revoke-dialog');
let revokeResolve = null;

function askRevokeReason(licenseKey) {
  document.querySelector('#revoke-key-label').textContent = licenseKey || '';
  document.querySelector('#revoke-reason').value = '';
  revokeDialog.showModal();
  document.querySelector('#revoke-reason').focus();
  return new Promise((resolve) => { revokeResolve = resolve; });
}

document.querySelector('#revoke-confirm').addEventListener('click', () => {
  const reason = document.querySelector('#revoke-reason').value.trim();
  const resolve = revokeResolve;
  revokeResolve = null;
  revokeDialog.close();
  if (resolve) resolve({ reason });
});

document.querySelectorAll('[data-close-revoke]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const resolve = revokeResolve;
    revokeResolve = null;
    revokeDialog.close();
    if (resolve) resolve(null);
  });
});

revokeDialog.addEventListener('close', () => {
  if (revokeResolve) {
    const resolve = revokeResolve;
    revokeResolve = null;
    resolve(null);
  }
});

licensesBody.addEventListener('click', async (e) => {
  const lifeBtn = e.target.closest('[data-lifetime-id]');
  if (lifeBtn) {
    if (!confirm('Bỏ thời hạn của key này? Sau đó hạn dùng sẽ là không thời hạn.')) return;
    lifeBtn.disabled = true;
    try {
      await apiFetch(`/api/admin/licenses/${encodeURIComponent(lifeBtn.dataset.lifetimeId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ set_lifetime: true })
      });
      await reloadAll();
    } catch (err) {
      alert(err.message);
      lifeBtn.disabled = false;
    }
    return;
  }

  const extendBtn = e.target.closest('[data-extend-id]');
  if (extendBtn) {
    extendBtn.disabled = true;
    try {
      await apiFetch(`/api/admin/licenses/${encodeURIComponent(extendBtn.dataset.extendId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ extend_days: 30 })
      });
      await reloadAll();
    } catch (err) {
      alert(err.message);
      extendBtn.disabled = false;
    }
    return;
  }
  const statusBtn = e.target.closest('[data-status-id]');
  if (statusBtn) {
    const newStatus = statusBtn.dataset.newStatus;
    let reason = '';

    if (newStatus === 'revoked') {
      const answer = await askRevokeReason(statusBtn.dataset.licenseKey || '');
      if (!answer) return;            // người dùng bấm Hủy
      reason = answer.reason || '';   // có thể bỏ trống
    }

    statusBtn.disabled = true;
    try {
      await apiFetch(`/api/admin/licenses/${encodeURIComponent(statusBtn.dataset.statusId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus, revoke_reason: reason })
      });
      await reloadAll();
    } catch (err) {
      alert(err.message);
      statusBtn.disabled = false;
    }
  }
});

document.querySelector('#btn-search-licenses').addEventListener('click', () => loadAdminLicenses(document.querySelector('#search-licenses').value.trim()));

// Lucian #008 — nút sao chép đổi thành dấu tích sau khi chép
document.querySelector('#btn-copy-generated').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const text = document.querySelector('#generated-keys-text').textContent || '';
  if (!text.trim()) return;
  try { await navigator.clipboard.writeText(text); } catch { /* ignore */ }
  const original = btn.dataset.label || btn.textContent;
  btn.dataset.label = original;
  btn.textContent = '✓ Đã chép';
  btn.classList.remove('btn-primary');
  btn.classList.add('btn-dark');
  btn.disabled = true;
  setTimeout(() => {
    btn.textContent = original;
    btn.classList.remove('btn-dark');
    btn.classList.add('btn-primary');
    btn.disabled = false;
  }, 1600);
});document.querySelector('#btn-search-users').addEventListener('click', () => loadAdminUsers(document.querySelector('#search-users').value.trim()));
document.querySelector('#btn-admin-reload').addEventListener('click', reloadAll);

(async function init() {
  if (!localStorage.getItem(TOKEN_KEY)) {
    location.replace('login.html');
    return;
  }
  try {
    const { user } = await apiFetch('/api/me');
    if (user.role !== 'admin') {
      location.replace('index.html');
      return;
    }
    adminApp.hidden = false;
    await reloadAll();
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    location.replace('login.html');
  }
})();

/* ---------- Lucian #417: sidebar tabs cho trang quản trị ---------- */
(function initAdmin417() {
  const root = document.querySelector('#adm417');
  const nav = document.querySelector('#adm-nav');
  if (!root || !nav) return;

  const rail = nav.querySelector('.u417-pl');
  const items = [...nav.querySelectorAll('.u417-it')];

  function slide() {
    const cur = nav.querySelector('[aria-current="page"]');
    if (cur && rail) rail.style.setProperty('--py', `${cur.parentNode.offsetTop}px`);
  }

  function go(page) {
    items.forEach((b) => b.setAttribute('aria-current', b.dataset.adminPage === page ? 'page' : 'false'));
    document.querySelectorAll('.adm-page').forEach((p) => {
      p.classList.toggle('on', p.id === `pg-${page}`);
    });
    slide();
  }

  items.forEach((b) => {
    b.addEventListener('click', () => go(b.dataset.adminPage));
    b.addEventListener('keydown', (e) => {
      const i = items.indexOf(b);
      const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : null;
      if (to === null || !items[to]) return;
      e.preventDefault();
      items[to].focus();
    });
  });

  const toggle = document.querySelector('#adm-rail-toggle');
  if (toggle) {
    toggle.addEventListener('click', function () {
      const on = root.classList.toggle('is-rail');
      this.setAttribute('aria-expanded', String(!on));
      setTimeout(slide, 320);
    });
  }

  window.addEventListener('resize', slide);
  requestAnimationFrame(slide);
})();

