import {
  generateKrUid,
  generateLicenseKey,
  hashPassword,
  isValidLicenseKeyFormat,
  signJwt,
  verifyJwt,
  verifyPassword
} from './crypto.js';
import { sendVerificationEmail } from './mailer.js';
import { CATALOG } from './catalog-data.js';

const PRODUCT_PREFIXES = {
  all: 'KREC',
  kr_ai_mcp: 'KRAI',
  kr_center: 'KRCT',
  kr_layout: 'KRLO',
  kr_architect: 'KRAR',
  kr_build: 'KRBD',
  kr_smartroof: 'KRSR',
  kr_steel_estimator: 'KRSE'
};

function nowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function addDaysIso(days) {
  const d = new Date(Date.now() + Number(days) * 86400 * 1000);
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function buildCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const allowOrigin = !origin
    ? '*'
    : allowed.includes(origin) || isLocal
      ? origin
      : allowed[0] || '*';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function json(data, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders
    }
  });
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function writeAudit(env, actorUserId, action, targetType, targetId, detail = '') {
  try {
    await env.DB.prepare(
      'INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, detail) VALUES (?, ?, ?, ?, ?, ?)'
    )
      .bind(crypto.randomUUID(), actorUserId || null, action, targetType, targetId, detail)
      .run();
  } catch {
    // Audit failure should not break primary flow
  }
}

async function generateUniqueKrUid(env) {
  for (let i = 0; i < 10; i++) {
    const candidate = generateKrUid();
    const exists = await env.DB.prepare('SELECT id FROM users WHERE kr_uid = ?').bind(candidate).first();
    if (!exists) return candidate;
  }
  throw new Error('Không thể sinh mã định danh KR UID duy nhất');
}

async function generateUniqueLicenseKey(env, productSlug) {
  const prefix = PRODUCT_PREFIXES[productSlug] || 'KREC';
  for (let i = 0; i < 10; i++) {
    const candidate = generateLicenseKey(prefix);
    const exists = await env.DB.prepare('SELECT id FROM licenses WHERE license_key = ?').bind(candidate).first();
    if (!exists) return candidate;
  }
  throw new Error('Không thể sinh key kích hoạt duy nhất');
}

function computeEffectiveStatus(license) {
  if (license.status === 'revoked') return 'revoked';
  if (license.expires_at && new Date(license.expires_at).getTime() < Date.now()) return 'expired';
  return license.status;
}

function generateSixDigitCode() {
  const rand = new Uint32Array(1);
  crypto.getRandomValues(rand);
  return String(100000 + (rand[0] % 900000));
}

async function createAndSendEmailCode(env, { email, purpose, userId = null, krUid = '' }) {
  const code = generateSixDigitCode();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  await env.DB.prepare(
    'INSERT INTO email_verifications (id, email, purpose, user_id, code, expires_at, used) VALUES (?, ?, ?, ?, ?, ?, 0)'
  )
    .bind(crypto.randomUUID(), email.toLowerCase(), purpose, userId, code, expiresAt)
    .run();

  const mail = await sendVerificationEmail(env, { to: email.toLowerCase(), code, purpose, krUid });
  return { mail, expiresAt };
}

async function verifyAndConsumeEmailCode(env, { email, purpose, code, userId = null }) {
  const cleanCode = String(code || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, error: 'Mã xác nhận phải gồm đúng 6 chữ số.' };
  }
  const stmt = userId
    ? env.DB.prepare(
        `SELECT id, expires_at FROM email_verifications
         WHERE email = ? AND purpose = ? AND user_id = ? AND code = ? AND used = 0
         ORDER BY created_at DESC LIMIT 1`
      ).bind(email.toLowerCase(), purpose, userId, cleanCode)
    : env.DB.prepare(
        `SELECT id, expires_at FROM email_verifications
         WHERE email = ? AND purpose = ? AND code = ? AND used = 0
         ORDER BY created_at DESC LIMIT 1`
      ).bind(email.toLowerCase(), purpose, cleanCode);

  const row = await stmt.first();
  if (!row) return { ok: false, error: 'Mã xác nhận không đúng hoặc đã được sử dụng.' };
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, error: 'Mã xác nhận đã hết hạn. Vui lòng gửi lại mã mới.' };
  }
  await env.DB.prepare('UPDATE email_verifications SET used = 1 WHERE id = ?').bind(row.id).run();
  return { ok: true };
}

async function requireAuth(request, env, cors) {
  if (!env.JWT_SECRET) {
    return { error: json({ error: 'Thiếu cấu hình JWT_SECRET trên Cloudflare Worker.' }, 500, cors) };
  }
  const authHeader = request.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return { error: json({ error: 'Vui lòng đăng nhập.' }, 401, cors) };

  const payload = await verifyJwt(match[1], env.JWT_SECRET);
  if (!payload || !payload.sub) {
    return { error: json({ error: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.' }, 401, cors) };
  }

  const user = await env.DB.prepare(
    'SELECT id, kr_uid, email, full_name, phone, role, status, trial_claimed, created_at FROM users WHERE id = ?'
  )
    .bind(payload.sub)
    .first();

  if (!user) return { error: json({ error: 'Tài khoản không tồn tại.' }, 401, cors) };
  if (user.status !== 'active') return { error: json({ error: 'Tài khoản đang bị tạm khóa.' }, 403, cors) };

  return { user };
}

async function requireAdmin(request, env, cors) {
  const auth = await requireAuth(request, env, cors);
  if (auth.error) return auth;
  if (auth.user.role !== 'admin') {
    return { error: json({ error: 'Chỉ tài khoản quản trị mới có quyền truy cập.' }, 403, cors) };
  }
  return auth;
}

// ---------------------------------------------------------------------------
// Bảo vệ gói cài đặt plugin: chỉ KR Center (đã đăng nhập + có giấy phép + máy
// đã liên kết) mới được tải .rbz. Trả về Response nếu chặn, null nếu cho qua.
// ---------------------------------------------------------------------------
async function guardRbzDownload(request, env, path, cors) {
  // KR Center là bộ cài gốc → cho phép công khai.
  if (/\/kr_center\//i.test(path)) return null;

  const authHeader = request.headers.get('Authorization') || '';
  const bearer = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!bearer) {
    return json({ error: 'Plugin KR chỉ tải được qua KR Center.', code: 'use_center' }, 401, cors);
  }
  if (!env.JWT_SECRET) {
    return json({ error: 'Thiếu cấu hình JWT_SECRET.' }, 500, cors);
  }

  let payload = null;
  try {
    payload = await verifyJwt(bearer[1], env.JWT_SECRET);
  } catch (e) {
    payload = null;
  }
  if (!payload || !payload.sub) {
    return json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' }, 401, cors);
  }

  const user = await env.DB.prepare('SELECT id, kr_uid, status FROM users WHERE id = ?')
    .bind(payload.sub)
    .first();
  if (!user) return json({ error: 'Tài khoản không tồn tại.' }, 401, cors);
  if (user.status !== 'active') return json({ error: 'Tài khoản đang bị tạm khóa.' }, 403, cors);

  const segments = path.split('/').filter(Boolean); // files, sketchup, <slug>, <ver>, <file>
  const slug = segments[2] || '';
  if (!slug) return json({ error: 'Đường dẫn gói cài đặt không hợp lệ.' }, 400, cors);

  const machineId = String(request.headers.get('X-KR-Machine') || '').trim();
  if (!machineId) {
    return json({ error: 'Thiếu mã máy. Hãy cập nhật KR Center.', code: 'machine_required' }, 400, cors);
  }

  const { results: licenses } = await env.DB.prepare(
    `SELECT l.* FROM licenses l
     WHERE l.user_id = ?
       AND l.deleted_at IS NULL
       AND l.status = 'active'
       AND (l.product_slug = 'all' OR l.product_slug = ?
            OR instr(',' || COALESCE(l.product_slugs,'') || ',', ',' || ? || ',') > 0)
       AND (l.expires_at IS NULL OR l.expires_at > strftime('%Y-%m-%dT%H:%M:%SZ','now'))
     ORDER BY CASE WHEN l.product_slug = 'all' THEN 0 ELSE 1 END, l.created_at`
  )
    .bind(user.id, slug, slug)
    .all();

  if (!licenses || !licenses.length) {
    return json(
      { error: 'Tài khoản chưa có giấy phép còn hiệu lực cho plugin này.', code: 'no_license' },
      403,
      cors
    );
  }

  let bound = null;
  let fullLicense = null;
  const machineName = String(request.headers.get('X-KR-Machine-Name') || '').slice(0, 80);

  for (const lic of licenses) {
    const act = await env.DB.prepare(
      'SELECT id FROM license_activations WHERE license_id = ? AND machine_id = ? AND is_active = 1'
    )
      .bind(lic.id, machineId)
      .first();
    if (act) {
      bound = lic;
      break;
    }

    const used = await env.DB.prepare(
      'SELECT COUNT(*) AS c FROM license_activations WHERE license_id = ? AND is_active = 1'
    )
      .bind(lic.id)
      .first();
    const usedCount = used?.c || 0;

    if (usedCount < lic.max_devices) {
      // Còn chỗ → tự liên kết máy này vào key.
      await env.DB.prepare(
        'INSERT INTO license_activations (id, license_id, machine_id, machine_name, sketchup_version, is_active) VALUES (?, ?, ?, ?, ?, 1)'
      )
        .bind(crypto.randomUUID(), lic.id, machineId, machineName, '')
        .run();
      bound = lic;
      break;
    }

    if (!fullLicense) fullLicense = lic;
  }

  if (bound) return null;

  // CẬP NHẬT cho máy đã liên kết: cho phép tải lại kể cả khi key đã hết hạn
  // (chỉ chặn khi key bị thu hồi hoặc máy chưa từng liên kết).
  const { results: boundAny } = await env.DB.prepare(
    `SELECT l.id FROM licenses l
     JOIN license_activations a ON a.license_id = l.id
     WHERE l.user_id = ? AND a.machine_id = ? AND a.is_active = 1
       AND l.deleted_at IS NULL
       AND l.status <> 'revoked'
       AND (l.product_slug = 'all' OR l.product_slug = ?
            OR instr(',' || COALESCE(l.product_slugs,'') || ',', ',' || ? || ',') > 0)
     LIMIT 1`
  )
    .bind(user.id, machineId, slug, slug)
    .all();

  if (boundAny && boundAny.length) return null;

  return json(
    {
      error: 'Key đã dùng hết số máy. Hãy gỡ máy cũ trên trang tài khoản trước khi dùng máy khác.',
      code: 'device_limit',
      license_key: fullLicense ? fullLicense.license_key : null,
      max_devices: fullLicense ? fullLicense.max_devices : null
    },
    403,
    cors
  );
}

export default {
  async fetch(request, env) {
    const cors = buildCorsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    // Serve static site assets for all non-/api routes when ASSETS binding is present
    if (!path.startsWith('/api')) {
      // Gói cài đặt plugin (.rbz): CHỈ tải được qua KR Center kèm tài khoản + giấy phép + mã máy.
      // KR Center là bộ cài gốc nên được tải công khai.
      if (path.toLowerCase().endsWith('.rbz')) {
        try {
          const blocked = await guardRbzDownload(request, env, path, cors);
          if (blocked) return blocked;
        } catch (e) {
          return json(
            { error: 'Không xác thực được quyền tải plugin.', detail: String((e && e.message) || e) },
            401,
            cors
          );
        }
      }

      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      if (path === '/') {
        return json({ ok: true, service: 'kr-account-api', time: nowIso() }, 200, cors);
      }
      return json({ error: 'Không tìm thấy đường dẫn.' }, 404, cors);
    }

    try {
      // Health check
      if (path === '/api/health') {
        return json({ ok: true, service: 'kr-ecosystem', time: nowIso() }, 200, cors);
      }

      // -----------------------------------------------------------------------
      // PUBLIC: Plugin catalog (dùng cho KR Center / client)
      // -----------------------------------------------------------------------
      if (path === '/api/catalog' && method === 'GET') {
        const origin = new URL(request.url).origin;
        const plugins = CATALOG.map((p) => ({
          ...p,
          download_url: p.download_path ? `${origin}${p.download_path}` : '',
          icon_url: p.icon_path ? `${origin}${p.icon_path}` : ''
        }));
        return json({ ok: true, version: 1, count: plugins.length, plugins }, 200, cors);
      }

      // -----------------------------------------------------------------------
      // AUTH: Send Register Verification Code (Email)
      // -----------------------------------------------------------------------
      if (path === '/api/auth/send-register-code' && method === 'POST') {
        const body = await readJson(request);
        const email = String(body?.email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({ error: 'Địa chỉ email không hợp lệ.' }, 400, cors);
        }
        const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
        if (existing) {
          return json({ error: 'Email này đã được đăng ký. Vui lòng đăng nhập.' }, 409, cors);
        }
        const { mail } = await createAndSendEmailCode(env, { email, purpose: 'register' });
        return json(
          {
            ok: true,
            email_sent: mail.sent,
            message: mail.sent
              ? 'Đã gửi mã xác nhận 6 số về email của bạn (hiệu lực 15 phút).'
              : 'Đã tạo mã xác nhận 6 số (hiệu lực 15 phút). Hệ thống chưa gắn RESEND_API_KEY để tự gửi thư — Admin có thể xem mã tại trang Quản trị.'
          },
          200,
          cors
        );
      }

      // -----------------------------------------------------------------------
      // AUTH: Register (yêu cầu mã xác nhận Email + tự sinh KR-XXXXXX + trial 3 ngày)
      // -----------------------------------------------------------------------
      if (path === '/api/auth/register' && method === 'POST') {
        if (!env.JWT_SECRET) {
          return json({ error: 'Thiếu cấu hình JWT_SECRET trên server.' }, 500, cors);
        }
        const body = await readJson(request);
        const email = String(body?.email || '').trim().toLowerCase();
        const emailCode = String(body?.email_code || '').trim();
        const password = String(body?.password || '');
        const fullName = String(body?.full_name || '').trim().slice(0, 100);
        const phone = String(body?.phone || '').trim().slice(0, 30);

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({ error: 'Email không hợp lệ.' }, 400, cors);
        }
        if (password.length < 8) {
          return json({ error: 'Mật khẩu cần tối thiểu 8 ký tự.' }, 400, cors);
        }

        const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
        if (existing) {
          return json({ error: 'Email này đã được đăng ký.' }, 409, cors);
        }

        const verified = await verifyAndConsumeEmailCode(env, { email, purpose: 'register', code: emailCode });
        if (!verified.ok) {
          return json({ error: verified.error }, 400, cors);
        }

        // First registered user can optionally be promoted later via D1 SQL; default is 'user'
        const userId = crypto.randomUUID();
        const krUid = await generateUniqueKrUid(env);
        const passwordHash = await hashPassword(password);

        const trialDays = Math.max(0, Number(env.TRIAL_DAYS ?? 3));
        const trialMaxDevices = Math.max(1, Number(env.TRIAL_MAX_DEVICES ?? 1));
        const trialProduct = PRODUCT_PREFIXES[env.TRIAL_PRODUCT_SLUG] ? env.TRIAL_PRODUCT_SLUG : 'all';

        await env.DB.prepare(
          `INSERT INTO users (id, kr_uid, email, password_hash, full_name, phone, role, status, trial_claimed)
           VALUES (?, ?, ?, ?, ?, ?, 'user', 'active', ?)`
        )
          .bind(userId, krUid, email, passwordHash, fullName, phone, trialDays > 0 ? 1 : 0)
          .run();

        let trialLicense = null;
        if (trialDays > 0) {
          const licId = crypto.randomUUID();
          const licKey = await generateUniqueLicenseKey(env, trialProduct);
          const expiresAt = addDaysIso(trialDays);
          await env.DB.prepare(
            `INSERT INTO licenses (id, license_key, user_id, product_slug, plan, max_devices, status, expires_at, note, created_by)
             VALUES (?, ?, ?, ?, 'trial', ?, 'active', ?, ?, 'system')`
          )
            .bind(licId, licKey, userId, trialProduct, trialMaxDevices, expiresAt, `Gói dùng thử tự động ${trialDays} ngày (${trialMaxDevices} máy)`)
            .run();

          trialLicense = {
            id: licId,
            license_key: licKey,
            product_slug: trialProduct,
            plan: 'trial',
            max_devices: trialMaxDevices,
            status: 'active',
            expires_at: expiresAt
          };
          await writeAudit(env, userId, 'trial_granted', 'license', licId, `${licKey} (${trialDays}d)`);
        }

        await writeAudit(env, userId, 'user_registered', 'user', userId, krUid);

        const token = await signJwt({ sub: userId, kr_uid: krUid, role: 'user' }, env.JWT_SECRET);
        return json(
          {
            token,
            user: {
              id: userId,
              kr_uid: krUid,
              email,
              full_name: fullName,
              phone,
              role: 'user',
              status: 'active',
              trial_claimed: trialDays > 0 ? 1 : 0
            },
            trial_license: trialLicense
          },
          201,
          cors
        );
      }

      // -----------------------------------------------------------------------
      // AUTH: Login
      // -----------------------------------------------------------------------
      if (path === '/api/auth/login' && method === 'POST') {
        if (!env.JWT_SECRET) {
          return json({ error: 'Thiếu cấu hình JWT_SECRET trên server.' }, 500, cors);
        }
        const body = await readJson(request);
        const identifier = String(body?.email || body?.identifier || '').trim();
        const password = String(body?.password || '');

        if (!identifier || !password) {
          return json({ error: 'Vui lòng nhập email (hoặc mã KR UID) và mật khẩu.' }, 400, cors);
        }

        const user = await env.DB.prepare(
          'SELECT id, kr_uid, email, password_hash, full_name, phone, role, status, trial_claimed, created_at FROM users WHERE email = ? OR kr_uid = ?'
        )
          .bind(identifier.toLowerCase(), identifier.toUpperCase())
          .first();

        if (!user || !(await verifyPassword(password, user.password_hash))) {
          return json({ error: 'Thông tin đăng nhập không chính xác.' }, 401, cors);
        }
        if (user.status !== 'active') {
          return json({ error: 'Tài khoản của bạn đang bị tạm khóa.' }, 403, cors);
        }

        const token = await signJwt({ sub: user.id, kr_uid: user.kr_uid, role: user.role }, env.JWT_SECRET);
        return json(
          {
            token,
            user: {
              id: user.id,
              kr_uid: user.kr_uid,
              email: user.email,
              full_name: user.full_name,
              phone: user.phone,
              role: user.role,
              status: user.status,
              trial_claimed: user.trial_claimed,
              created_at: user.created_at
            }
          },
          200,
          cors
        );
      }

      // -----------------------------------------------------------------------
      // AUTH: Forgot / Reset Password (CHỈ qua Email)
      // -----------------------------------------------------------------------
      if (path === '/api/auth/forgot-password' && method === 'POST') {
        const body = await readJson(request);
        const email = String(body?.email || body?.identifier || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({ error: 'Vui lòng nhập địa chỉ Email hợp lệ đã đăng ký.' }, 400, cors);
        }

        const user = await env.DB.prepare('SELECT id, kr_uid, email FROM users WHERE email = ?').bind(email).first();
        if (!user) {
          return json(
            {
              ok: true,
              email_sent: false,
              message: 'Nếu email này đã đăng ký, mã khôi phục 6 số (hiệu lực 15 phút) đã được gửi tới hộp thư của bạn.'
            },
            200,
            cors
          );
        }

        const { mail } = await createAndSendEmailCode(env, {
          email: user.email,
          purpose: 'reset_password',
          userId: user.id,
          krUid: user.kr_uid
        });
        await writeAudit(env, user.id, 'password_reset_requested', 'user', user.id, `emailSent=${mail.sent}`);

        return json(
          {
            ok: true,
            email_sent: mail.sent,
            message: mail.sent
              ? 'Đã gửi thư kèm mã xác nhận 6 số về email của bạn (hiệu lực 15 phút).'
              : 'Đã tạo mã khôi phục 6 số (hiệu lực 15 phút). Hệ thống chưa gắn RESEND_API_KEY để tự gửi thư — Admin có thể xem mã tại trang Quản trị.'
          },
          200,
          cors
        );
      }

      if (path === '/api/auth/reset-password' && method === 'POST') {
        const body = await readJson(request);
        const email = String(body?.email || body?.identifier || '').trim().toLowerCase();
        const code = String(body?.code || '').trim();
        const newPassword = String(body?.new_password || '');

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !code || newPassword.length < 8) {
          return json({ error: 'Vui lòng nhập đủ Email, mã xác nhận 6 số và mật khẩu mới (tối thiểu 8 ký tự).' }, 400, cors);
        }

        const user = await env.DB.prepare('SELECT id, kr_uid FROM users WHERE email = ?').bind(email).first();
        if (!user) return json({ error: 'Thông tin xác thực không hợp lệ.' }, 400, cors);

        const verified = await verifyAndConsumeEmailCode(env, {
          email,
          purpose: 'reset_password',
          code,
          userId: user.id
        });
        if (!verified.ok) return json({ error: verified.error }, 400, cors);

        const newHash = await hashPassword(newPassword);
        await env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
          .bind(newHash, nowIso(), user.id)
          .run();
        await writeAudit(env, user.id, 'password_reset_completed', 'user', user.id, user.kr_uid);

        return json({ ok: true, message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.' }, 200, cors);
      }

      // -----------------------------------------------------------------------
      // USER: Profile, Change Email (với mã xác nhận), Change Password
      // -----------------------------------------------------------------------
      if (path === '/api/me/email-code' && method === 'POST') {
        const auth = await requireAuth(request, env, cors);
        if (auth.error) return auth.error;
        const body = await readJson(request);
        const newEmail = String(body?.new_email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
          return json({ error: 'Địa chỉ email mới không hợp lệ.' }, 400, cors);
        }
        if (newEmail === auth.user.email.toLowerCase()) {
          return json({ error: 'Email mới trùng với email hiện tại.' }, 400, cors);
        }
        const taken = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(newEmail).first();
        if (taken) return json({ error: 'Email này đã được sử dụng bởi tài khoản khác.' }, 409, cors);

        const { mail } = await createAndSendEmailCode(env, {
          email: newEmail,
          purpose: 'change_email',
          userId: auth.user.id,
          krUid: auth.user.kr_uid
        });
        return json(
          {
            ok: true,
            email_sent: mail.sent,
            message: mail.sent
              ? 'Đã gửi mã xác nhận 6 số tới địa chỉ email mới (hiệu lực 15 phút).'
              : 'Đã tạo mã xác nhận đổi email (hiệu lực 15 phút). Hệ thống chưa gắn RESEND_API_KEY để tự gửi thư — Admin có thể xem mã tại trang Quản trị.'
          },
          200,
          cors
        );
      }

      if (path === '/api/me/change-email' && method === 'POST') {
        const auth = await requireAuth(request, env, cors);
        if (auth.error) return auth.error;
        const body = await readJson(request);
        const newEmail = String(body?.new_email || '').trim().toLowerCase();
        const code = String(body?.code || '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
          return json({ error: 'Địa chỉ email mới không hợp lệ.' }, 400, cors);
        }
        const taken = await env.DB.prepare('SELECT id FROM users WHERE email = ? AND id != ?').bind(newEmail, auth.user.id).first();
        if (taken) return json({ error: 'Email này đã được sử dụng bởi tài khoản khác.' }, 409, cors);

        const verified = await verifyAndConsumeEmailCode(env, {
          email: newEmail,
          purpose: 'change_email',
          code,
          userId: auth.user.id
        });
        if (!verified.ok) return json({ error: verified.error }, 400, cors);

        await env.DB.prepare('UPDATE users SET email = ?, updated_at = ? WHERE id = ?')
          .bind(newEmail, nowIso(), auth.user.id)
          .run();
        await writeAudit(env, auth.user.id, 'email_changed', 'user', auth.user.id, newEmail);

        return json({ ok: true, user: { ...auth.user, email: newEmail }, message: 'Đã cập nhật email mới thành công.' }, 200, cors);
      }

      if (path === '/api/me/change-password' && method === 'POST') {
        const auth = await requireAuth(request, env, cors);
        if (auth.error) return auth.error;
        const body = await readJson(request);
        const currentPassword = String(body?.current_password || '');
        const newPassword = String(body?.new_password || '');
        if (!currentPassword || newPassword.length < 8) {
          return json({ error: 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới (tối thiểu 8 ký tự).' }, 400, cors);
        }

        const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(auth.user.id).first();
        if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
          return json({ error: 'Mật khẩu hiện tại không chính xác.' }, 400, cors);
        }
        const newHash = await hashPassword(newPassword);
        await env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
          .bind(newHash, nowIso(), auth.user.id)
          .run();
        await writeAudit(env, auth.user.id, 'password_changed', 'user', auth.user.id, auth.user.kr_uid);

        return json({ ok: true, message: 'Đổi mật khẩu thành công.' }, 200, cors);
      }

      // -----------------------------------------------------------------------
      // USER: Current Profile + Licenses + Activations
      // -----------------------------------------------------------------------
      if (path === '/api/me' && method === 'GET') {
        const auth = await requireAuth(request, env, cors);
        if (auth.error) return auth.error;
        return json({ user: auth.user }, 200, cors);
      }

      if (path === '/api/me' && method === 'PATCH') {
        const auth = await requireAuth(request, env, cors);
        if (auth.error) return auth.error;
        const body = await readJson(request);
        const fullName = String(body?.full_name ?? body?.display_name ?? auth.user.full_name).trim().slice(0, 100);
        const phone = String(body?.phone ?? auth.user.phone).trim().slice(0, 30);

        await env.DB.prepare('UPDATE users SET full_name = ?, phone = ?, updated_at = ? WHERE id = ?')
          .bind(fullName, phone, nowIso(), auth.user.id)
          .run();

        return json({ user: { ...auth.user, full_name: fullName, phone } }, 200, cors);
      }

      if (path === '/api/downloads' && method === 'GET') {
        const auth = await requireAuth(request, env, cors);
        if (auth.error) return auth.error;
        const { results } = await env.DB.prepare(
          `SELECT id, application_id, plugin_id, version, file_href, downloaded_at
           FROM download_history
           WHERE user_id = ?
           ORDER BY downloaded_at DESC
           LIMIT 50`
        )
          .bind(auth.user.id)
          .all();
        return json({ downloads: results || [] }, 200, cors);
      }

      if (path === '/api/downloads' && method === 'POST') {
        const auth = await requireAuth(request, env, cors);
        if (auth.error) return auth.error;
        const body = await readJson(request);
        const applicationId = String(body?.application_id || 'sketchup').trim().slice(0, 40);
        const pluginId = String(body?.plugin_id || '').trim().slice(0, 80);
        const version = String(body?.version || '').trim().slice(0, 30);
        const fileHref = String(body?.file_href || '').trim().slice(0, 260);
        if (!pluginId) return json({ error: 'Thiếu plugin_id.' }, 400, cors);

        await env.DB.prepare(
          'INSERT INTO download_history (id, user_id, application_id, plugin_id, version, file_href) VALUES (?, ?, ?, ?, ?, ?)'
        )
          .bind(crypto.randomUUID(), auth.user.id, applicationId, pluginId, version, fileHref)
          .run();
        return json({ ok: true }, 201, cors);
      }

      if (path === '/api/licenses' && method === 'GET') {
        const auth = await requireAuth(request, env, cors);
        if (auth.error) return auth.error;

        const { results: licenses } = await env.DB.prepare(
          `SELECT l.*, p.name AS product_name
           FROM licenses l
           LEFT JOIN products p ON p.slug = l.product_slug
           WHERE l.user_id = ?
             AND l.deleted_at IS NULL
           ORDER BY l.created_at DESC`
        )
          .bind(auth.user.id)
          .all();

        const enriched = [];
        for (const lic of licenses || []) {
          const { results: devices } = await env.DB.prepare(
            `SELECT id, machine_id, machine_name, sketchup_version, is_active, activated_at, last_seen_at
             FROM license_activations
             WHERE license_id = ?
             ORDER BY is_active DESC, last_seen_at DESC`
          )
            .bind(lic.id)
            .all();

          enriched.push({
            ...lic,
            effective_status: computeEffectiveStatus(lic),
            active_devices_count: (devices || []).filter((d) => d.is_active === 1).length,
            devices: devices || []
          });
        }

        return json({ licenses: enriched }, 200, cors);
      }

      // Claim an unassigned key into current user's account
      if (path === '/api/licenses/claim' && method === 'POST') {
        const auth = await requireAuth(request, env, cors);
        if (auth.error) return auth.error;

        const body = await readJson(request);
        const licenseKey = String(body?.license_key || '').trim().toUpperCase();
        if (!isValidLicenseKeyFormat(licenseKey)) {
          return json({ error: 'Định dạng key kích hoạt không hợp lệ (VD: KRAI-XXXX-XXXX-XXXX).' }, 400, cors);
        }

        const lic = await env.DB.prepare('SELECT * FROM licenses WHERE license_key = ?').bind(licenseKey).first();
        if (!lic) return json({ error: 'Không tìm thấy key kích hoạt này.' }, 404, cors);
        if (lic.status === 'revoked') return json({ error: 'Key này đã bị thu hồi.' }, 400, cors);
        if (lic.user_id && lic.user_id !== auth.user.id) {
          return json({ error: 'Key này đã được gắn vào một tài khoản khác.' }, 409, cors);
        }
        if (lic.user_id === auth.user.id) {
          return json({ error: 'Key này đã nằm trong tài khoản của bạn.' }, 409, cors);
        }

        await env.DB.prepare('UPDATE licenses SET user_id = ?, updated_at = ? WHERE id = ?')
          .bind(auth.user.id, nowIso(), lic.id)
          .run();

        await writeAudit(env, auth.user.id, 'license_claimed', 'license', lic.id, licenseKey);
        return json({ ok: true, message: 'Đã gắn key kích hoạt vào tài khoản của bạn.' }, 200, cors);
      }

      // Deactivate a device from a user's license (disallowed for trial plan)
      const deactivateMatch = path.match(/^\/api\/licenses\/([^/]+)\/deactivate-device$/);
      if (deactivateMatch && method === 'POST') {
        const auth = await requireAuth(request, env, cors);
        if (auth.error) return auth.error;

        const licenseId = deactivateMatch[1];
        const body = await readJson(request);
        const activationId = String(body?.activation_id || '').trim();
        if (!activationId) return json({ error: 'Thiếu activation_id.' }, 400, cors);

        const lic = await env.DB.prepare('SELECT * FROM licenses WHERE id = ? AND user_id = ?')
          .bind(licenseId, auth.user.id)
          .first();
        if (!lic) return json({ error: 'Không tìm thấy key thuộc tài khoản của bạn.' }, 404, cors);
        if (lic.plan === 'trial') {
          return json({ error: 'Gói dùng thử 3 ngày không hỗ trợ đổi thiết bị.' }, 403, cors);
        }

        await env.DB.prepare('UPDATE license_activations SET is_active = 0 WHERE id = ? AND license_id = ?')
          .bind(activationId, licenseId)
          .run();

        await writeAudit(env, auth.user.id, 'device_deactivated', 'license_activation', activationId, lic.license_key);
        return json({ ok: true }, 200, cors);
      }

      // -----------------------------------------------------------------------
      // ADMIN ENDPOINTS (role = 'admin')
      // -----------------------------------------------------------------------
      if (path === '/api/admin/overview' && method === 'GET') {
        const auth = await requireAdmin(request, env, cors);
        if (auth.error) return auth.error;

        const userCount = await env.DB.prepare('SELECT COUNT(*) AS c FROM users').first();
        const licCount = await env.DB.prepare('SELECT COUNT(*) AS c FROM licenses').first();
        const activeLicCount = await env.DB.prepare(
          "SELECT COUNT(*) AS c FROM licenses WHERE status = 'active' AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))"
        ).first();
        const deviceCount = await env.DB.prepare('SELECT COUNT(*) AS c FROM license_activations WHERE is_active = 1').first();

        return json(
          {
            users: userCount?.c || 0,
            licenses: licCount?.c || 0,
            active_licenses: activeLicCount?.c || 0,
            active_devices: deviceCount?.c || 0
          },
          200,
          cors
        );
      }

      if (path === '/api/admin/email-codes' && method === 'GET') {
        const auth = await requireAdmin(request, env, cors);
        if (auth.error) return auth.error;
        const { results } = await env.DB.prepare(
          `SELECT e.id, e.email, e.purpose, e.code, e.expires_at, e.used, e.created_at, u.kr_uid
           FROM email_verifications e
           LEFT JOIN users u ON u.id = e.user_id
           ORDER BY e.created_at DESC
           LIMIT 30`
        ).all();
        return json({ codes: results || [] }, 200, cors);
      }

      if (path === '/api/admin/users' && method === 'GET') {
        const auth = await requireAdmin(request, env, cors);
        if (auth.error) return auth.error;

        const q = String(url.searchParams.get('q') || '').trim();
        let stmt;
        if (q) {
          const like = `%${q}%`;
          stmt = env.DB.prepare(
            `SELECT u.id, u.kr_uid, u.email, u.full_name, u.phone, u.role, u.status, u.created_at,
                    (SELECT COUNT(*) FROM licenses l WHERE l.user_id = u.id) AS license_count
             FROM users u
             WHERE u.kr_uid LIKE ? OR u.email LIKE ? OR u.full_name LIKE ?
             ORDER BY u.created_at DESC
             LIMIT 100`
          ).bind(like, like, like);
        } else {
          stmt = env.DB.prepare(
            `SELECT u.id, u.kr_uid, u.email, u.full_name, u.phone, u.role, u.status, u.created_at,
                    (SELECT COUNT(*) FROM licenses l WHERE l.user_id = u.id) AS license_count
             FROM users u
             ORDER BY u.created_at DESC
             LIMIT 100`
          );
        }
        const { results } = await stmt.all();
        return json({ users: results || [] }, 200, cors);
      }

      if (path === '/api/admin/licenses' && method === 'GET') {
        const auth = await requireAdmin(request, env, cors);
        if (auth.error) return auth.error;

        const q = String(url.searchParams.get('q') || '').trim();
        let stmt;
        if (q) {
          const like = `%${q}%`;
          stmt = env.DB.prepare(
            `SELECT l.*, p.name AS product_name, u.kr_uid, u.email AS user_email,
                    (SELECT COUNT(*) FROM license_activations a WHERE a.license_id = l.id AND a.is_active = 1) AS active_devices_count
             FROM licenses l
             LEFT JOIN products p ON p.slug = l.product_slug
             LEFT JOIN users u ON u.id = l.user_id
             WHERE l.license_key LIKE ? OR u.kr_uid LIKE ? OR u.email LIKE ?
             ORDER BY l.created_at DESC
             LIMIT 100`
          ).bind(like, like, like);
        } else {
          stmt = env.DB.prepare(
            `SELECT l.*, p.name AS product_name, u.kr_uid, u.email AS user_email,
                    (SELECT COUNT(*) FROM license_activations a WHERE a.license_id = l.id AND a.is_active = 1) AS active_devices_count
             FROM licenses l
             LEFT JOIN products p ON p.slug = l.product_slug
             LEFT JOIN users u ON u.id = l.user_id
             ORDER BY l.created_at DESC
             LIMIT 100`
          );
        }
        const { results } = await stmt.all();
        const items = (results || []).map((l) => ({ ...l, effective_status: computeEffectiveStatus(l) }));
        return json({ licenses: items }, 200, cors);
      }

      if (path === '/api/admin/licenses/generate' && method === 'POST') {
        const auth = await requireAdmin(request, env, cors);
        if (auth.error) return auth.error;

        const body = await readJson(request);
        const rawList = Array.isArray(body?.product_slugs) ? body.product_slugs : [];
        const picked = rawList.map((x) => String(x || '').trim()).filter((x) => x && PRODUCT_PREFIXES[x]);
        const productSlug = String(body?.product_slug || (picked.length && !picked.includes('all') ? picked[0] : 'all')).trim();
        const storedSlugs = picked.length && !picked.includes('all') ? picked.join(',') : null;
        const plan = String(body?.plan || 'pro').trim();
        const maxDevices = Math.min(20, Math.max(1, Number(body?.max_devices || 1)));
        const durationDays = body?.duration_days === null || body?.duration_days === '' ? null : Number(body?.duration_days);
        const quantity = Math.min(50, Math.max(1, Number(body?.quantity || 1)));
        const assignKrUid = String(body?.assign_kr_uid || '').trim().toUpperCase();
        const note = String(body?.note || '').trim().slice(0, 200);

        if (!PRODUCT_PREFIXES[productSlug]) {
          return json({ error: 'Sản phẩm (product_slug) không hợp lệ.' }, 400, cors);
        }
        if (!['trial', 'pro', 'lifetime', 'studio'].includes(plan)) {
          return json({ error: 'Loại gói (plan) không hợp lệ.' }, 400, cors);
        }

        let assignedUserId = null;
        if (assignKrUid) {
          const targetUser = await env.DB.prepare('SELECT id FROM users WHERE kr_uid = ? OR email = ?')
            .bind(assignKrUid, assignKrUid.toLowerCase())
            .first();
          if (!targetUser) {
            return json({ error: `Không tìm thấy tài khoản "${assignKrUid}".` }, 404, cors);
          }
          assignedUserId = targetUser.id;
        }

        const expiresAt = durationDays === null ? null : addDaysIso(Math.max(1, durationDays));
        const created = [];

        for (let i = 0; i < quantity; i++) {
          const licId = crypto.randomUUID();
          const licKey = await generateUniqueLicenseKey(env, productSlug);
          await env.DB.prepare(
            `INSERT INTO licenses (id, license_key, user_id, product_slug, product_slugs, plan, max_devices, status, expires_at, note, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`
          )
            .bind(licId, licKey, assignedUserId, productSlug, storedSlugs, plan, maxDevices, expiresAt, note, auth.user.kr_uid)
            .run();

          created.push({
            id: licId,
            license_key: licKey,
            product_slug: productSlug,
            plan,
            max_devices: maxDevices,
            expires_at: expiresAt,
            assign_kr_uid: assignKrUid || null
          });
        }

        await writeAudit(env, auth.user.id, 'admin_generate_keys', 'license', created[0].id, `qty=${quantity} product=${productSlug} plan=${plan}`);
        return json({ licenses: created }, 201, cors);
      }

      const adminLicMatch = path.match(/^\/api\/admin\/licenses\/([^/]+)$/);
      if (adminLicMatch && method === 'DELETE') {
        const auth = await requireAdmin(request, env, cors);
        if (auth.error) return auth.error;

        const licenseId = adminLicMatch[1];
        const lic = await env.DB.prepare('SELECT * FROM licenses WHERE id = ?').bind(licenseId).first();
        if (!lic) return json({ error: 'Không tìm thấy key.' }, 404, cors);
        if (lic.status !== 'revoked') {
          return json({ error: 'Chỉ xoá được key đã thu hồi. Hãy thu hồi key trước.' }, 400, cors);
        }

        await env.DB.prepare('UPDATE licenses SET deleted_at = ?, updated_at = ? WHERE id = ?')
          .bind(nowIso(), nowIso(), licenseId)
          .run();
        await writeAudit(env, auth.user.id, 'admin_archive_license', 'license', licenseId, lic.license_key);
        return json({ ok: true, archived: true, license_key: lic.license_key }, 200, cors);
      }

      if (adminLicMatch && method === 'PATCH') {
        const auth = await requireAdmin(request, env, cors);
        if (auth.error) return auth.error;

        const licenseId = adminLicMatch[1];
        const lic = await env.DB.prepare('SELECT * FROM licenses WHERE id = ?').bind(licenseId).first();
        if (!lic) return json({ error: 'Không tìm thấy key.' }, 404, cors);

        const body = await readJson(request);
        let status = body?.status && ['active', 'revoked', 'expired'].includes(body.status) ? body.status : lic.status;
        const maxDevices = body?.max_devices ? Math.min(20, Math.max(1, Number(body.max_devices))) : lic.max_devices;

        // Quy ước: key VĨNH VIỄN <=> expires_at rỗng (không có thời hạn).
        let expiresAt = lic.expires_at;
        let extensionApplied = false;

        // Chuyển về vĩnh viễn (bỏ thời hạn).
        if (body?.set_lifetime === true) {
          expiresAt = null;
          if (status === 'expired') status = 'active';
        }

        // Cấp thêm ngày: áp dụng cho MỌI key.
        // Key vĩnh viễn -> trở thành key có hạn (now + N ngày), đúng ngữ nghĩa.
        const extendDays = Number(body?.extend_days || 0);
        if (Number.isFinite(extendDays) && extendDays > 0) {
          const baseMs = expiresAt && new Date(expiresAt).getTime() > Date.now()
            ? new Date(expiresAt).getTime()
            : Date.now();
          expiresAt = new Date(baseMs + extendDays * 86400 * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
          extensionApplied = true;
          status = 'active'; // cấp thêm ngày => dùng được ngay
        }

        const willRevoke = status === 'revoked';
        const reasonIn = String(body?.revoke_reason ?? '').trim().slice(0, 300);
        const revokeReason = willRevoke ? (reasonIn || String(lic.revoke_reason || '')) : null;
        const revokedAt = willRevoke ? (lic.revoked_at || nowIso()) : null;
        const revokedBy = willRevoke ? auth.user.kr_uid : null;

        await env.DB.prepare(
          'UPDATE licenses SET status = ?, max_devices = ?, expires_at = ?, revoke_reason = ?, revoked_at = ?, revoked_by = ?, updated_at = ? WHERE id = ?'
        )
          .bind(status, maxDevices, expiresAt, revokeReason, revokedAt, revokedBy, nowIso(), licenseId)
          .run();

        const auditDetail = willRevoke
          ? `status=revoked max=${maxDevices} reason=${revokeReason || '(none)'}`
          : `status=${status} max=${maxDevices}${extensionApplied ? ' +days' : ''}${expiresAt === null ? ' lifetime' : ''}`;
        await writeAudit(env, auth.user.id, willRevoke ? 'admin_revoke_license' : 'admin_update_license', 'license', licenseId, auditDetail);
        return json(
          {
            ok: true, status, max_devices: maxDevices, expires_at: expiresAt,
            is_lifetime: expiresAt === null, extension_applied: extensionApplied,
            revoke_reason: revokeReason, revoked_at: revokedAt, revoked_by: revokedBy
          },
          200,
          cors
        );
      }

      // -----------------------------------------------------------------------
      // PLUGIN API (Sẵn sàng để tích hợp SketchUp Ruby sau này)
      // -----------------------------------------------------------------------
      if (path === '/api/v1/activate' && method === 'POST') {
        if (!env.JWT_SECRET) {
          return json({ error: 'Thiếu cấu hình JWT_SECRET trên server.' }, 500, cors);
        }
        const body = await readJson(request);
        const licenseKey = String(body?.license_key || '').trim().toUpperCase();
        const productSlug = String(body?.product_slug || '').trim();
        const machineId = String(body?.machine_id || '').trim();
        const machineName = String(body?.machine_name || '').trim().slice(0, 80);
        const sketchupVersion = String(body?.sketchup_version || '').trim().slice(0, 30);

        if (!licenseKey || !machineId) {
          return json({ error: 'Thiếu license_key hoặc machine_id.' }, 400, cors);
        }

        const lic = await env.DB.prepare('SELECT * FROM licenses WHERE license_key = ?').bind(licenseKey).first();
        if (!lic) return json({ error: 'Key kích hoạt không tồn tại.' }, 404, cors);
        const eff = computeEffectiveStatus(lic);
        if (eff !== 'active') {
          return json({ error: eff === 'revoked' ? 'Key đã bị thu hồi.' : 'Key đã hết hạn sử dụng.' }, 403, cors);
        }
        if (productSlug && lic.product_slug !== 'all' && lic.product_slug !== productSlug) {
          return json({ error: 'Key này không áp dụng cho plugin hiện tại.' }, 403, cors);
        }

        const existingAct = await env.DB.prepare(
          'SELECT * FROM license_activations WHERE license_id = ? AND machine_id = ?'
        )
          .bind(lic.id, machineId)
          .first();

        if (existingAct) {
          await env.DB.prepare(
            'UPDATE license_activations SET is_active = 1, machine_name = ?, sketchup_version = ?, last_seen_at = ? WHERE id = ?'
          )
            .bind(machineName || existingAct.machine_name, sketchupVersion || existingAct.sketchup_version, nowIso(), existingAct.id)
            .run();
        } else {
          const activeCount = await env.DB.prepare(
            'SELECT COUNT(*) AS c FROM license_activations WHERE license_id = ? AND is_active = 1'
          )
            .bind(lic.id)
            .first();

          if ((activeCount?.c || 0) >= lic.max_devices) {
            return json(
              { error: `Key đã đạt giới hạn tối đa ${lic.max_devices} thiết bị.` },
              403,
              cors
            );
          }

          await env.DB.prepare(
            'INSERT INTO license_activations (id, license_id, machine_id, machine_name, sketchup_version, is_active) VALUES (?, ?, ?, ?, ?, 1)'
          )
            .bind(crypto.randomUUID(), lic.id, machineId, machineName, sketchupVersion)
            .run();
        }

        const offlineTtl = lic.plan === 'trial' ? 60 * 60 * 24 * 3 : 60 * 60 * 24 * 7;
        const licenseToken = await signJwt(
          {
            typ: 'kr_license',
            lid: lic.id,
            key: lic.license_key,
            product: lic.product_slug,
            plan: lic.plan,
            mid: machineId,
            exp_at: lic.expires_at
          },
          env.JWT_SECRET,
          offlineTtl
        );

        return json(
          {
            ok: true,
            plan: lic.plan,
            product_slug: lic.product_slug,
            expires_at: lic.expires_at,
            max_devices: lic.max_devices,
            license_token: licenseToken
          },
          200,
          cors
        );
      }

      if (path === '/api/v1/verify' && method === 'POST') {
        const body = await readJson(request);
        const licenseKey = String(body?.license_key || '').trim().toUpperCase();
        const machineId = String(body?.machine_id || '').trim();
        if (!licenseKey || !machineId) {
          return json({ valid: false, error: 'Thiếu license_key hoặc machine_id.' }, 400, cors);
        }

        const lic = await env.DB.prepare('SELECT * FROM licenses WHERE license_key = ?').bind(licenseKey).first();
        if (!lic) return json({ valid: false, reason: 'not_found' }, 200, cors);

        const eff = computeEffectiveStatus(lic);
        if (eff !== 'active') return json({ valid: false, reason: eff }, 200, cors);

        const act = await env.DB.prepare(
          'SELECT id FROM license_activations WHERE license_id = ? AND machine_id = ? AND is_active = 1'
        )
          .bind(lic.id, machineId)
          .first();

        if (!act) return json({ valid: false, reason: 'device_not_active' }, 200, cors);

        await env.DB.prepare('UPDATE license_activations SET last_seen_at = ? WHERE id = ?').bind(nowIso(), act.id).run();
        return json({ valid: true, plan: lic.plan, product_slug: lic.product_slug, expires_at: lic.expires_at }, 200, cors);
      }

      return json({ error: 'Không tìm thấy endpoint.' }, 404, cors);
    } catch (err) {
      return json({ error: 'Lỗi máy chủ nội bộ.', detail: err?.message || String(err) }, 500, cors);
    }
  }
};
