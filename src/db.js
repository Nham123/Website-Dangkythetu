// Kết nối CSDL SQLite (dùng module có sẵn của Node.js, không cần cài MySQL)
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'nhaxe.db');

const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','guard')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY,
  mssv TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  faculty TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Hồ sơ đăng ký vé tháng (mỗi hồ sơ gắn với một phương tiện)
-- status: pending (chờ duyệt) | approved (đã duyệt, chờ nhận thẻ) | active (đang sử dụng)
--         | rejected (từ chối) | cancelled (đã kết thúc, chỉ có ở dữ liệu cũ)
CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id),
  plate TEXT NOT NULL,
  plate_key TEXT NOT NULL,
  vehicle_type TEXT NOT NULL,
  vehicle_desc TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  note TEXT,
  expires_on TEXT,
  created_at TEXT NOT NULL,
  reviewed_at TEXT,
  reviewed_by INTEGER
);

-- Thẻ từ RFID. status: active | locked (khoá do mất) | returned (đã huỷ khi đổi thẻ mới; không dùng lại)
CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY,
  uid TEXT NOT NULL,
  registration_id INTEGER NOT NULL REFERENCES registrations(id),
  status TEXT NOT NULL DEFAULT 'active',
  issued_at TEXT NOT NULL,
  issued_by INTEGER,
  closed_at TEXT,
  close_reason TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_cards_uid_inuse ON cards(uid) WHERE status IN ('active','locked');

-- Các khoản thu. type: deposit (cọc làm thẻ, không hoàn lại) | monthly (phí tháng) | refund (hoàn cọc, số âm – chỉ còn trong dữ liệu cũ)
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  registration_id INTEGER NOT NULL REFERENCES registrations(id),
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  months INTEGER NOT NULL DEFAULT 0,
  expires_before TEXT,
  expires_after TEXT,
  method TEXT NOT NULL DEFAULT 'tien_mat',
  note TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL
);

-- Lượt gửi xe: time_out NULL nghĩa là xe đang trong bãi
CREATE TABLE IF NOT EXISTS parking_sessions (
  id INTEGER PRIMARY KEY,
  registration_id INTEGER NOT NULL REFERENCES registrations(id),
  card_id INTEGER,
  time_in TEXT NOT NULL,
  time_out TEXT,
  in_manual INTEGER NOT NULL DEFAULT 0,
  out_manual INTEGER NOT NULL DEFAULT 0,
  plate_check TEXT,
  note TEXT
);
CREATE INDEX IF NOT EXISTS ix_sessions_open ON parking_sessions(registration_id, time_out);

-- Nhật ký mỗi lần quẹt thẻ. result: ok | denied | ignored (quẹt lặp)
CREATE TABLE IF NOT EXISTS scan_logs (
  id INTEGER PRIMARY KEY,
  uid TEXT,
  gate TEXT,
  source TEXT,
  result TEXT NOT NULL,
  action TEXT,
  reason TEXT,
  registration_id INTEGER,
  session_id INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_scan_uid ON scan_logs(uid, id);

CREATE TABLE IF NOT EXISTS incidents (
  id INTEGER PRIMARY KEY,
  type TEXT NOT NULL,
  registration_id INTEGER,
  session_id INTEGER,
  uid TEXT,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_by_role TEXT,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolution TEXT
);

-- Bấm giờ thử nghiệm so sánh Luồng 1 (thẻ từ) và Luồng 2 (vé giấy) – phục vụ Chương 5 báo cáo
CREATE TABLE IF NOT EXISTS trial_timings (
  id INTEGER PRIMARY KEY,
  lane TEXT NOT NULL,
  action TEXT NOT NULL,
  seconds REAL NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  mssv TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  topic TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',          -- new | done
  reply_note TEXT,                             -- ghi chú cách đã xử lý / trả lời
  handled_by INTEGER REFERENCES staff(id),
  handled_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

// Bổ sung cột cho CSDL đã tạo từ phiên bản trước (chạy nhiều lần không sao)
function addColumn(table, col, def) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
addColumn('students', 'locked', 'INTEGER NOT NULL DEFAULT 0');      // 1 = bị khoá, không đăng nhập được
addColumn('students', 'last_login_at', 'TEXT');
addColumn('students', 'verified_via', 'TEXT');                      // kênh nhận OTP khi đăng ký: luôn là email nhà trường
addColumn('students', 'verified_at', 'TEXT');
addColumn('staff', 'locked', 'INTEGER NOT NULL DEFAULT 0');
addColumn('staff', 'last_login_at', 'TEXT');
// Bản trước cho chọn dùng thẻ sinh viên làm thẻ xe; nay chỉ cấp thẻ từ của nhà xe nên bỏ cột loại thẻ (chạy nhiều lần không sao)
function dropColumn(table, col) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col)) return false;
  db.exec(`ALTER TABLE ${table} DROP COLUMN ${col}`);
  return true;
}
dropColumn('registrations', 'card_kind');
if (dropColumn('cards', 'kind')) {
  db.prepare(`UPDATE cards SET close_reason='Sinh viên trả thẻ' WHERE close_reason='Huỷ liên kết thẻ sinh viên'`).run();
}
db.prepare(`DELETE FROM settings WHERE key='student_deposit_fee'`).run();
// Đơn giá 1 tháng tại thời điểm thu, để đổi mức phí trong Cài đặt không làm sai đối soát các khoản đã thu
addColumn('payments', 'unit_price', 'INTEGER');

const DEFAULT_SETTINGS = {
  deposit_fee: '50000',   // cọc làm thẻ, thu một lần khi cấp thẻ, không hoàn lại
  monthly_fee: '40000',
  double_scan_seconds: '15',
  expiring_days: '3',
  school_email_domain: 'ued.udn.vn',  // email nhà trường dùng để nhận OTP khi đăng ký
  // Thông tin trên trang Liên hệ (quản lý sửa trong Cài đặt; để trống thì trang ghi "đang cập nhật")
  contact_place: 'Bàn bảo vệ Cổng sinh viên, Trường Đại học Sư phạm, 459 Tôn Đức Thắng, Liên Chiểu, Đà Nẵng',
  contact_hours: 'Thứ 2 – Thứ 7: 6:30 – 21:00 · Chủ nhật: 7:00 – 17:00',
  contact_phone: '',
  contact_email: '',
  device_key: crypto.randomBytes(8).toString('hex'),
};
for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
  db.prepare('INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)').run(k, v);
}

// Tạo sẵn tài khoản quản lý và bảo vệ ở lần chạy đầu tiên (mật khẩu mặc định ghi trong README.md)
if (!db.prepare('SELECT id FROM staff LIMIT 1').get()) {
  const bcrypt = require('bcryptjs');
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const add = db.prepare('INSERT INTO staff(username, password_hash, full_name, role, created_at) VALUES (?,?,?,?,?)');
  add.run('admin', bcrypt.hashSync('admin123', 10), 'Bộ phận quản lý nhà xe', 'admin', now);
  add.run('baove', bcrypt.hashSync('baove123', 10), 'Nhân viên bảo vệ', 'guard', now);
  console.log('Đã tạo tài khoản nhân viên mặc định (xem README.md). Hãy đổi mật khẩu trong trang Cài đặt.');
}

// Các khoản phí tháng thu trước khi có cột unit_price: coi như thu theo mức phí đang lưu
db.prepare(`UPDATE payments SET unit_price = (SELECT CAST(value AS INTEGER) FROM settings WHERE key='monthly_fee')
            WHERE type='monthly' AND unit_price IS NULL`).run();

function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const s = {};
  for (const r of rows) s[r.key] = r.value;

  s.deposit_fee = Number(s.deposit_fee);
  s.monthly_fee = Number(s.monthly_fee);
  s.double_scan_seconds = Number(s.double_scan_seconds);
  s.expiring_days = Number(s.expiring_days);
  return s;
}

function setSetting(key, value) {
  db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, String(value));
}

// Chạy nhiều câu lệnh trong một giao dịch: lỗi ở đâu thì huỷ toàn bộ
function tx(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const one = (sql, ...p) => db.prepare(sql).get(...p);
const all = (sql, ...p) => db.prepare(sql).all(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);

module.exports = { db, one, all, run, tx, getSettings, setSetting, DB_FILE };
