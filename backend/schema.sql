-- KR Ecosystem Account, License & Download History Schema (Cloudflare D1 / SQLite)
PRAGMA foreign_keys = ON;

-- 1. Tài khoản người dùng & mã định danh KR UID (VD: KR-7M4P9X)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  kr_uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  trial_claimed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 2. Danh mục sản phẩm KR (khớp slug trong data/plugins.json)
CREATE TABLE IF NOT EXISTS products (
  slug TEXT PRIMARY KEY,
  prefix TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);

INSERT OR IGNORE INTO products (slug, prefix, name) VALUES
  ('all', 'KREC', 'Toàn bộ hệ sinh thái KR'),
  ('kr_ai_mcp', 'KRAI', 'KR AI MCP'),
  ('kr_center', 'KRCT', 'KR Center'),
  ('kr_layout', 'KRLO', 'KR Layout'),
  ('kr_architect', 'KRAR', 'KR Architect'),
  ('kr_build', 'KRBD', 'KR Build'),
  ('kr_smartroof', 'KRSR', 'KR SmartRoof'),
  ('kr_steel_estimator', 'KRSE', 'KR Steel Estimator');

-- 3. Key kích hoạt (License Keys)
CREATE TABLE IF NOT EXISTS licenses (
  id TEXT PRIMARY KEY,
  license_key TEXT NOT NULL UNIQUE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  product_slug TEXT NOT NULL REFERENCES products(slug),
  plan TEXT NOT NULL CHECK (plan IN ('trial', 'pro', 'lifetime', 'studio')),
  max_devices INTEGER NOT NULL DEFAULT 1 CHECK (max_devices >= 1),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  expires_at TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  deleted_at TEXT,
  product_slugs TEXT,
  revoke_reason TEXT,
  revoked_at TEXT,
  revoked_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 4. Liên kết Key <-> Thiết bị (sẵn sàng cho tích hợp plugin SketchUp sau này)
CREATE TABLE IF NOT EXISTS license_activations (
  id TEXT PRIMARY KEY,
  license_id TEXT NOT NULL REFERENCES licenses(id) ON DELETE CASCADE,
  machine_id TEXT NOT NULL,
  machine_name TEXT NOT NULL DEFAULT '',
  sketchup_version TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  activated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (license_id, machine_id)
);

-- 5. Lịch sử tải xuống theo tài khoản
CREATE TABLE IF NOT EXISTS download_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id TEXT NOT NULL DEFAULT 'sketchup',
  plugin_id TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '',
  file_href TEXT NOT NULL DEFAULT '',
  downloaded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 6. Mã xác nhận Email (đăng ký, đổi email, quên mật khẩu — hiệu lực 15 phút)
CREATE TABLE IF NOT EXISTS email_verifications (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE,
  purpose TEXT NOT NULL CHECK (purpose IN ('register', 'change_email', 'reset_password')),
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_email_verifications_lookup ON email_verifications(email, purpose, created_at DESC);

-- 7. Nhật ký hệ thống
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_users_kr_uid ON users(kr_uid);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_licenses_user_id ON licenses(user_id);
CREATE INDEX IF NOT EXISTS idx_licenses_key ON licenses(license_key);
CREATE INDEX IF NOT EXISTS idx_activations_license_id ON license_activations(license_id);
CREATE INDEX IF NOT EXISTS idx_downloads_user_id ON download_history(user_id, downloaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at DESC);
