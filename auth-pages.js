/*
 * Lucian UX/UI Prompt #403 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#403
 * Lucian UX/UI Prompt #404 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#404
 * Controller for dedicated Guest Auth pages: login.html, register.html, forgot-password.html
 */
(function () {
  const TOKEN_KEY = 'kr_auth_token';
  const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const page = document.body.dataset.authPage;

  function getApiBase() {
    return String(window.KR_API_BASE || '').replace(/\/+$/, '');
  }

  async function apiFetch(path, options = {}) {
    const res = await fetch(`${getApiBase()}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
    return data;
  }

  // If already logged in with a valid token, redirect straight to account.html
  (async function redirectIfAuthenticated() {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return;
    try {
      const res = await fetch(`${getApiBase()}/api/me`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) location.replace('account.html');
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      // Ignore network errors while checking
    }
  })();

  function bindFloatingFields(container, fieldSelector, inputSelector) {
    const fs = [...container.querySelectorAll(fieldSelector)];
    const ins = [...container.querySelectorAll(inputSelector)];
    function sync() {
      fs.forEach((f, k) => f.classList.toggle('is-up', f.classList.contains('is-f') || !!ins[k]?.value));
    }
    ins.forEach((inp, k) => {
      inp.addEventListener('focus', () => { fs[k].classList.add('is-f'); sync(); });
      inp.addEventListener('blur', () => { fs[k].classList.remove('is-f'); sync(); });
      inp.addEventListener('input', () => { fs[k].classList.remove('is-err'); inp.removeAttribute('aria-invalid'); sync(); });
    });
    sync();
    return { fs, ins, sync };
  }

  function bindEyeToggles(container) {
    container.querySelectorAll('.u403-eye, .u404-eye').forEach((eye) => {
      const input = eye.parentElement.querySelector('input');
      if (!input) return;
      eye.addEventListener('click', () => {
        const show = eye.getAttribute('aria-pressed') !== 'true';
        eye.setAttribute('aria-pressed', String(show));
        input.type = show ? 'text' : 'password';
      });
    });
  }

  function showInlineMsg(el, text, isOk = false) {
    el.textContent = text;
    el.style.color = isOk ? 'var(--ux-mint)' : 'var(--ux-danger)';
    el.classList.add('is-on');
  }

  /* ======================== LOGIN (#403) ======================== */
  if (page === 'login') {
    const root = document.querySelector('#u403-login');
    const form = document.querySelector('#login-form');
    const em = document.querySelector('#login-identifier');
    const pw = document.querySelector('#login-password');
    const go = document.querySelector('#login-submit');
    const msg = document.querySelector('#login-msg');
    const live = root.querySelector('.u403-live');
    const { fs, sync } = bindFloatingFields(root, '.u403-f', '.u403-in');
    bindEyeToggles(root);

    function showErr(idx, text) {
      const f = fs[idx];
      const inp = idx === 0 ? em : pw;
      f.classList.remove('is-shake');
      void f.offsetWidth;
      f.classList.add('is-err', 'is-shake');
      inp.setAttribute('aria-invalid', 'true');
      showInlineMsg(msg, text, false);
      inp.focus({ preventScroll: true });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (go.classList.contains('is-busy') || go.classList.contains('is-ok')) return;
      fs.forEach((f) => f.classList.remove('is-f', 'is-err'));
      msg.classList.remove('is-on');
      sync();

      if (!em.value.trim()) { showErr(0, 'Vui lòng nhập Email hoặc mã KR-XXXXXX.'); return; }
      if (!pw.value) { showErr(1, 'Vui lòng nhập mật khẩu.'); return; }

      go.classList.add('is-busy');
      live.textContent = 'Đang kiểm tra';
      try {
        const data = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier: em.value.trim(), password: pw.value })
        });
        localStorage.setItem(TOKEN_KEY, data.token);
        go.classList.remove('is-busy');
        go.classList.add('is-ok');
        live.textContent = 'Đăng nhập thành công';
        setTimeout(() => { location.href = 'account.html'; }, rm ? 150 : 650);
      } catch (err) {
        go.classList.remove('is-busy');
        showErr(1, err.message || 'Thông tin đăng nhập không chính xác.');
      }
    });
  }

  /* ======================== REGISTER (#404 + Email Code) ======================== */
  if (page === 'register') {
    const root = document.querySelector('#u404-register');
    const form = document.querySelector('#register-form');
    const nameIn = document.querySelector('#reg-name');
    const emailIn = document.querySelector('#reg-email');
    const codeIn = document.querySelector('#reg-email-code');
    const phoneIn = document.querySelector('#reg-phone');
    const pwIn = document.querySelector('#reg-password');
    const sendCodeBtn = document.querySelector('#btn-send-reg-code');
    const codeStatus = document.querySelector('#reg-code-status');
    const bars = [...root.querySelectorAll('.u404-bars i')];
    const meter = root.querySelector('.u404-bars');
    const lvl = root.querySelector('.u404-st em');
    const rules = [...root.querySelectorAll('.u404-rules li')];
    const go = document.querySelector('#register-submit');
    const msg = document.querySelector('#register-msg');
    const live = root.querySelector('.u404-live');

    bindFloatingFields(root, '.u404-f', '.u404-in');
    bindEyeToggles(root);

    const LV = ['', 'Yếu', 'Trung bình', 'Mạnh', 'Rất mạnh'];
    const CHECK = [
      (v) => v.length >= 8,
      (v) => /\d/.test(v),
      (v) => /[^A-Za-z0-9\s]/.test(v)
    ];

    function score(v) {
      return v ? Math.max(1, Number(v.length >= 8) + Number(/\d/.test(v)) + Number(/[^A-Za-z0-9\s]/.test(v)) + Number(v.length >= 12 || (/[a-z]/.test(v) && /[A-Z]/.test(v)))) : 0;
    }

    function syncStrength() {
      const v = pwIn.value;
      const lv = score(v);
      let pwOk = true;
      rules.forEach((r, k) => {
        const ok = CHECK[k](v);
        r.classList.toggle('is-ok', ok);
        pwOk = pwOk && ok;
      });
      root.setAttribute('data-lv', String(lv));
      bars.forEach((b, k) => b.classList.toggle('is-on', k < lv));
      meter.setAttribute('aria-valuenow', String(lv));
      lvl.textContent = LV[lv];

      const canSubmit = pwOk && /\S+@\S+\.\S+/.test(emailIn.value.trim()) && /^\d{6}$/.test(codeIn.value.trim());
      go.classList.toggle('is-awake', canSubmit);
      go.setAttribute('aria-disabled', String(!canSubmit));
      if (canSubmit) live.textContent = 'Sẵn sàng tạo tài khoản';
    }

    [emailIn, codeIn, pwIn].forEach((el) => el.addEventListener('input', () => {
      msg.classList.remove('is-on');
      syncStrength();
    }));

    sendCodeBtn.addEventListener('click', async () => {
      const email = emailIn.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showInlineMsg(codeStatus, 'Vui lòng nhập Email hợp lệ trước khi gửi mã.', false);
        emailIn.focus();
        return;
      }
      sendCodeBtn.disabled = true;
      sendCodeBtn.textContent = 'Đang gửi...';
      try {
        const data = await apiFetch('/api/auth/send-register-code', {
          method: 'POST',
          body: JSON.stringify({ email })
        });
        showInlineMsg(codeStatus, data.message, true);
        let left = 60;
        const timer = setInterval(() => {
          left -= 1;
          if (left <= 0) {
            clearInterval(timer);
            sendCodeBtn.disabled = false;
            sendCodeBtn.textContent = 'Gửi lại mã';
          } else {
            sendCodeBtn.textContent = `${left}s`;
          }
        }, 1000);
      } catch (err) {
        showInlineMsg(codeStatus, err.message, false);
        sendCodeBtn.disabled = false;
        sendCodeBtn.textContent = 'Gửi mã';
      }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (go.classList.contains('is-busy') || go.classList.contains('is-ok')) return;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailIn.value.trim())) {
        showInlineMsg(msg, 'Vui lòng nhập địa chỉ Email hợp lệ.', false);
        return;
      }
      if (!/^\d{6}$/.test(codeIn.value.trim())) {
        showInlineMsg(msg, 'Vui lòng bấm "Gửi mã" và nhập mã xác nhận 6 số gửi về Email.', false);
        codeIn.focus();
        return;
      }
      if (!CHECK.every((fn) => fn(pwIn.value))) {
        showInlineMsg(msg, 'Mật khẩu cần đủ 8 ký tự, có chữ số và ký tự đặc biệt.', false);
        return;
      }
      go.classList.add('is-busy');
      try {
        const data = await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            full_name: nameIn.value.trim(),
            email: emailIn.value.trim(),
            email_code: codeIn.value.trim(),
            phone: phoneIn.value.trim(),
            password: pwIn.value
          })
        });
        localStorage.setItem(TOKEN_KEY, data.token);
        go.classList.remove('is-busy');
        go.classList.add('is-ok');
        setTimeout(() => { location.href = 'account.html'; }, rm ? 150 : 650);
      } catch (err) {
        go.classList.remove('is-busy');
        showInlineMsg(msg, err.message || 'Không thể tạo tài khoản.', false);
      }
    });
    syncStrength();
  }

  /* ======================== FORGOT PASSWORD (Email ONLY) ======================== */
  if (page === 'forgot') {
    const root = document.querySelector('#forgot-root');
    const reqForm = document.querySelector('#forgot-request-form');
    const resetForm = document.querySelector('#forgot-reset-form');
    const emailIn = document.querySelector('#forgot-email');
    const codeIn = document.querySelector('#reset-code');
    const newPwIn = document.querySelector('#reset-new-pw');
    const sendBtn = document.querySelector('#forgot-send-btn');
    const resetBtn = document.querySelector('#forgot-reset-btn');
    const fMsg = document.querySelector('#forgot-msg');
    const rMsg = document.querySelector('#reset-msg');

    const { sync } = bindFloatingFields(root, '.u403-f', '.u403-in');
    bindEyeToggles(root);

    reqForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = emailIn.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showInlineMsg(fMsg, 'Vui lòng nhập địa chỉ Email hợp lệ đã đăng ký.', false);
        emailIn.focus();
        return;
      }
      sendBtn.classList.add('is-busy');
      try {
        const data = await apiFetch('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email })
        });
        sendBtn.classList.remove('is-busy');
        showInlineMsg(fMsg, data.message, true);
        resetForm.hidden = false;
        sync();
      } catch (err) {
        sendBtn.classList.remove('is-busy');
        showInlineMsg(fMsg, err.message, false);
      }
    });

    resetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!/^\d{6}$/.test(codeIn.value.trim())) {
        showInlineMsg(rMsg, 'Vui lòng nhập đúng mã xác nhận 6 số từ Email.', false);
        codeIn.focus();
        return;
      }
      if (newPwIn.value.length < 8) {
        showInlineMsg(rMsg, 'Mật khẩu mới cần tối thiểu 8 ký tự.', false);
        newPwIn.focus();
        return;
      }
      resetBtn.classList.add('is-busy');
      try {
        const data = await apiFetch('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({
            email: emailIn.value.trim(),
            code: codeIn.value.trim(),
            new_password: newPwIn.value
          })
        });
        resetBtn.classList.remove('is-busy');
        resetBtn.classList.add('is-ok');
        showInlineMsg(rMsg, data.message, true);
        setTimeout(() => { location.href = 'login.html'; }, rm ? 400 : 1200);
      } catch (err) {
        resetBtn.classList.remove('is-busy');
        showInlineMsg(rMsg, err.message, false);
      }
    });
  }
})();
