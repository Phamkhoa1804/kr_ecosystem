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

/* ---------- Keys: đang hiệu lực (chưa lưu trữ) / lịch sử (đã lưu trữ) ---------- */
function activeRow(l) {
  const revoked = l.status === 'revoked';
  return `
    <tr>
      <td><code>${escapeHtml(l.license_key)}</code></td>
      <td>${escapeHtml(l.product_name || l.product_slug)}${planText(l.plan) ? ` · <span class="badge badge-plan">${escapeHtml(planText(l.plan))}</span>` : ''}</td>
      <td>${l.kr_uid ? `<code>${escapeHtml(l.kr_uid)}</code><br><small>${escapeHtml(l.user_email || '')}</small>` : '<i>Chưa gán</i>'}</td>
      <td>${l.active_devices_count}/${l.max_devices}</td>
      <td>${l.expires_at ? escapeHtml(formatDate(l.expires_at)) : '<b style="color:var(--ok)">Vĩnh viễn</b>'}</td>
      <td><span class="badge badge-${escapeHtml(l.effective_status)}">${escapeHtml(l.effective_status)}</span></td>
      <td>
        <button class="btn btn-outline btn-sm" type="button" data-extend-id="${escapeHtml(l.id)}">+30 ngày</button>
        ${l.expires_at ? `<button class="btn btn-outline btn-sm" type="button" data-lifetime-id="${escapeHtml(l.id)}">→ Không thời hạn</button>` : ''}
        ${revoked
          ? `<button class="btn btn-outline btn-sm" type="button" data-status-id="${escapeHtml(l.id)}" data-license-key="${escapeHtml(l.license_key)}" data-new-status="active">Mở khoá</button>
             <button class="btn btn-outline btn-sm" type="button" data-archive-id="${escapeHtml(l.id)}" data-license-key="${escapeHtml(l.license_key)}">Xoá</button>`
          : `<button class="btn btn-danger btn-sm" type="button" data-status-id="${escapeHtml(l.id)}" data-license-key="${escapeHtml(l.license_key)}" data-new-status="revoked">Thu hồi</button>`}
      </td>
    </tr>`;
}

function historyRow(l) {
  return `
    <tr>
      <td><code>${escapeHtml(l.license_key)}</code></td>
      <td>${escapeHtml(l.product_name || l.product_slug)}</td>
      <td>${l.kr_uid ? `<code>${escapeHtml(l.kr_uid)}</code>` : '<i>—</i>'}</td>
      <td>${escapeHtml(formatDate(l.deleted_at || l.revoked_at || l.created_at))}</td>
      <td>${l.revoke_reason ? escapeHtml(l.revoke_reason) : '<i>—</i>'}</td>
      <td><span class="badge badge-revoked">Đã lưu trữ</span></td>
      <td><i style="color:var(--muted)">Không thể xoá</i></td>
    </tr>`;
}

async function loadLicenses() {
  const qa = document.querySelector('#search-licenses').value.trim();
  const qh = document.querySelector('#search-history').value.trim();
  const all = (await apiFetch('/api/admin/licenses')).licenses;
  const match = (l, q) => {
    if (!q) return true;
    const t = q.toLowerCase();
    return [l.license_key, l.kr_uid, l.user_email, l.product_slug].some((v) => String(v || '').toLowerCase().includes(t));
  };
  const live = all.filter((l) => !l.deleted_at);
  const hist = all.filter((l) => l.deleted_at);
  licensesBody.innerHTML = live.filter((l) => match(l, qa)).map(activeRow).join('') || '<tr><td colspan="7">Chưa có key nào.</td></tr>';
  const histBody = document.querySelector('#admin-history-body');
  if (histBody) histBody.innerHTML = hist.filter((l) => match(l, qh)).map(historyRow).join('') || '<tr><td colspan="7">Chưa có key nào trong lịch sử.</td></tr>';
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
  const body = document.querySelector('#admin-resets-body');
  if (!body) return;
  const { codes } = await apiFetch('/api/admin/email-codes');
  const labels = { register: 'Đăng ký', change_email: 'Đổi Email', reset_password: 'Quên mật khẩu' };
  body.innerHTML = (codes || []).map((r) => `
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
    loadLicenses(),
    loadAdminUsers(document.querySelector('#search-users').value.trim()),
    loadAdminResets()
  ]);
}

/* ---------- Tạo key combo ---------- */
const PRODUCT_OPTIONS = [
  ['all', 'Toàn bộ hệ sinh thái KR'],
  ['kr_ai_mcp', 'KR AI MCP'],
  ['kr_center', 'KR Center'],
  ['kr_layout', 'KR Layout'],
  ['kr_architect', 'KR Architect'],
  ['kr_build', 'KR Build'],
  ['kr_smartroof', 'KR SmartRoof'],
  ['kr_steel_estimator', 'KR Steel Estimator']
];

function renderProductPicker() {
  const box = document.querySelector('#gen-products');
  if (!box) return;
  box.innerHTML = PRODUCT_OPTIONS.map(([slug, name]) => `
    <label class="prodChip${slug === 'all' ? ' is-on' : ''}"><input type="checkbox" value="${escapeHtml(slug)}"${slug === 'all' ? ' checked' : ''}><span>${escapeHtml(name)}</span></label>`).join('');
  box.addEventListener('change', (ev) => {
    const changed = ev.target;
    if (!changed || changed.type !== 'checkbox') return;
    const all = box.querySelector('input[value="all"]');
    const others = [...box.querySelectorAll('input:not([value="all"])')];

    if (changed === all) {
      // Chọn "Toàn bộ" -> bỏ các mục lẻ
      if (all.checked) others.forEach((i) => { i.checked = false; });
    } else if (changed.checked) {
      // Chọn sản phẩm lẻ -> bỏ "Toàn bộ"
      all.checked = false;
    }

    // Tối thiểu phải chọn 1
    if (!all.checked && !others.some((i) => i.checked)) changed.checked = true;

    // Đồng bộ màu cam cho chip
    [...box.querySelectorAll('input')].forEach((inp) => {
      inp.closest('.prodChip').classList.toggle('is-on', inp.checked);
    });
  });
}

const PLAN_PRESETS = {
  lifetime_1: { plan: 'lifetime', devices: 1, days: '' },
  lifetime_2: { plan: 'lifetime', devices: 2, days: '' },
  lifetime_5: { plan: 'studio', devices: 5, days: '' },
  trial: { plan: 'trial', devices: 1, days: '3' }
};
const genPlan = document.querySelector('#gen-plan');
const genDays = document.querySelector('#gen-days');
const genDevices = document.querySelector('#gen-devices');
function applyPreset() {
  const p = PLAN_PRESETS[genPlan.value] || PLAN_PRESETS.lifetime_1;
  genDevices.value = String(p.devices);
  genDays.value = p.days;
}
genPlan.addEventListener('change', applyPreset);

document.querySelector('#gen-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  genMsg.hidden = true;
  generatedBox.hidden = true;
  const preset = PLAN_PRESETS[genPlan.value] || PLAN_PRESETS.lifetime_1;
  const picked = [...document.querySelectorAll('#gen-products input:checked')].map((i) => i.value);
  const daysRaw = genDays.value.trim();
  try {
    const data = await apiFetch('/api/admin/licenses/generate', {
      method: 'POST',
      body: JSON.stringify({
        product_slugs: picked.length ? picked : ['all'],
        plan: preset.plan,
        duration_days: daysRaw === '' ? null : Number(daysRaw),
        max_devices: Number(genDevices.value || preset.devices),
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

/* ---------- Sao chép key vừa tạo ---------- */
document.querySelector('#btn-copy-generated').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const text = generatedText.textContent || '';
  if (!text.trim()) return;
  try { await navigator.clipboard.writeText(text); } catch {}
  const label = btn.textContent;
  btn.textContent = '✓ Đã chép';
  btn.disabled = true;
  setTimeout(() => { btn.textContent = label; btn.disabled = false; }, 1600);
});

/* ---------- Thu hồi: hộp thoại lý do ---------- */
const revokeDialog = document.querySelector('#revoke-dialog');
let revokeResolve = null;
function askRevokeReason(key) {
  document.querySelector('#revoke-key-label').textContent = key || '';
  document.querySelector('#revoke-reason').value = '';
  revokeDialog.showModal();
  document.querySelector('#revoke-reason').focus();
  return new Promise((resolve) => { revokeResolve = resolve; });
}
document.querySelector('#revoke-confirm').addEventListener('click', () => {
  const reason = document.querySelector('#revoke-reason').value.trim();
  const r = revokeResolve; revokeResolve = null;
  revokeDialog.close();
  if (r) r({ reason });
});
document.querySelectorAll('[data-close-revoke]').forEach((b) => b.addEventListener('click', () => {
  const r = revokeResolve; revokeResolve = null;
  revokeDialog.close();
  if (r) r(null);
}));

/* ---------- Thao tác trên bảng key ---------- */
licensesBody.addEventListener('click', async (e) => {
  const archive = e.target.closest('[data-archive-id]');
  if (archive) {
    if (!confirm(`Chuyển key ${archive.dataset.licenseKey} vào Lịch sử key?\nKey đã lưu trữ sẽ được ẩn khỏi danh sách hiệu lực và không thể xoá lại.`)) return;
    archive.disabled = true;
    try {
      await apiFetch(`/api/admin/licenses/${encodeURIComponent(archive.dataset.archiveId)}`, { method: 'DELETE' });
      await reloadAll();
    } catch (err) { alert(err.message); archive.disabled = false; }
    return;
  }

  const life = e.target.closest('[data-lifetime-id]');
  if (life) {
    if (!confirm('Bỏ thời hạn của key này?')) return;
    life.disabled = true;
    try {
      await apiFetch(`/api/admin/licenses/${encodeURIComponent(life.dataset.lifetimeId)}`, {
        method: 'PATCH', body: JSON.stringify({ set_lifetime: true })
      });
      await reloadAll();
    } catch (err) { alert(err.message); life.disabled = false; }
    return;
  }

  const ext = e.target.closest('[data-extend-id]');
  if (ext) {
    ext.disabled = true;
    try {
      await apiFetch(`/api/admin/licenses/${encodeURIComponent(ext.dataset.extendId)}`, {
        method: 'PATCH', body: JSON.stringify({ extend_days: 30 })
      });
      await reloadAll();
    } catch (err) { alert(err.message); ext.disabled = false; }
    return;
  }

  const st = e.target.closest('[data-status-id]');
  if (st) {
    const next = st.dataset.newStatus;
    let reason = '';
    if (next === 'revoked') {
      const ans = await askRevokeReason(st.dataset.licenseKey || '');
      if (!ans) return;
      reason = ans.reason || '';
    }
    st.disabled = true;
    try {
      await apiFetch(`/api/admin/licenses/${encodeURIComponent(st.dataset.statusId)}`, {
        method: 'PATCH', body: JSON.stringify({ status: next, revoke_reason: reason })
      });
      await reloadAll();
    } catch (err) { alert(err.message); st.disabled = false; }
  }
});

/* ---------- Tìm kiếm ---------- */
document.querySelector('#btn-search-licenses').addEventListener('click', loadLicenses);
document.querySelector('#search-licenses').addEventListener('input', () => { clearTimeout(window.__sq1); window.__sq1 = setTimeout(loadLicenses, 220); });
document.querySelector('#search-history').addEventListener('input', () => { clearTimeout(window.__sq2); window.__sq2 = setTimeout(loadLicenses, 220); });
document.querySelector('#btn-search-users').addEventListener('click', () => loadAdminUsers(document.querySelector('#search-users').value.trim()));
document.querySelector('#btn-admin-reload').addEventListener('click', reloadAll);

/* ---------- Lucian #417: tab quản trị ---------- */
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
    items.forEach((b) => {
      if (b.dataset.adminPage === page) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    document.querySelectorAll('.adm-page').forEach((p) => p.classList.toggle('on', p.id === `pg-${page}`));
    slide();
  }
  items.forEach((b) => {
    b.setAttribute('title', b.querySelector('.u417-lb').textContent);
    b.addEventListener('click', () => go(b.dataset.adminPage));
    b.addEventListener('keydown', (e) => {
      const i = items.indexOf(b);
      const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : null;
      if (to === null || !items[to]) return;
      e.preventDefault(); items[to].focus();
    });
  });
  const tg = document.querySelector('#adm-rail-toggle');
  if (tg) tg.addEventListener('click', function () {
    const on = root.classList.toggle('is-rail');
    this.setAttribute('aria-expanded', String(!on));
    this.setAttribute('aria-label', on ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên');
    setTimeout(slide, 320);
  });
  window.addEventListener('resize', slide);
  requestAnimationFrame(slide);
})();

/* ---------- Khởi động ---------- */
(async function init() {
  renderProductPicker();
  applyPreset();
  if (!localStorage.getItem(TOKEN_KEY)) { location.replace('login.html'); return; }
  try {
    const { user } = await apiFetch('/api/me');
    if (user.role !== 'admin') { location.replace('index.html'); return; }
    adminApp.hidden = false;
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    await reloadAll();
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    location.replace('login.html');
  }
})();
