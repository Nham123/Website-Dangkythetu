// Khu vực quản lý: duyệt hồ sơ, cấp thẻ, thu phí, báo cáo, thử nghiệm, cài đặt
const express = require('express');
const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');
const { one, all, run, getSettings, setSetting, DB_FILE } = require('../db');
const { requireStaff } = require('../auth');
const U = require('../utils');
const R = require('../services/registrations');
const G = require('../services/gate');

const router = express.Router();

// ---------- Đăng nhập nhân viên ----------
router.get('/dang-nhap', (req, res) => {
  res.render('admin/login', { title: 'Đăng nhập nhân viên', username: '', error: null });
});

router.post('/dang-nhap', (req, res) => {
  const username = (req.body.username || '').trim().toLowerCase();
  const s = one('SELECT * FROM staff WHERE username=?', username);
  if (!s || !bcrypt.compareSync(req.body.password || '', s.password_hash)) {
    return res.status(401).render('admin/login', { title: 'Đăng nhập nhân viên', username, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' });
  }
  if (s.locked) {
    return res.status(403).render('admin/login', { title: 'Đăng nhập nhân viên', username, error: 'Tài khoản đã bị khoá. Liên hệ quản lý nhà xe.' });
  }
  run('UPDATE staff SET last_login_at=? WHERE id=?', U.nowStr(), s.id);
  req.session.user = { role: s.role, id: s.id, name: s.full_name, username: s.username };
  res.redirect(s.role === 'guard' ? '/bao-ve' : '/quan-tri');
});

router.use(requireStaff('admin'));
router.use((req, res, next) => { res.locals.area = 'admin'; next(); });

function range(req, defDays = 30) {
  const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '') ? req.query.to : U.todayStr();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? req.query.from : U.addDays(to, -defDays + 1);
  return { from, to };
}

// ---------- Tổng quan ----------
router.get('/', (req, res) => {
  const s = getSettings();
  const today = U.todayStr();
  const soon = U.addDays(today, s.expiring_days);
  const month = today.slice(0, 7);
  const count = (sql, ...p) => one(sql, ...p).n;
  const stats = {
    pending: count(`SELECT COUNT(*) n FROM registrations WHERE status='pending'`),
    approved: count(`SELECT COUNT(*) n FROM registrations WHERE status='approved'`),
    active: count(`SELECT COUNT(*) n FROM registrations WHERE status='active' AND expires_on >= ?`, today),
    expiring: count(`SELECT COUNT(*) n FROM registrations WHERE status='active' AND expires_on BETWEEN ? AND ?`, today, soon),
    expired: count(`SELECT COUNT(*) n FROM registrations WHERE status='active' AND expires_on < ?`, today),
    inLot: G.inLotCount(),
    todayIn: count(`SELECT COUNT(*) n FROM scan_logs WHERE result='ok' AND action='in' AND substr(created_at,1,10)=?`, today),
    todayDenied: count(`SELECT COUNT(*) n FROM scan_logs WHERE result='denied' AND substr(created_at,1,10)=?`, today),
    revenueMonth: one(`SELECT COALESCE(SUM(amount),0) n FROM payments WHERE substr(created_at,1,7)=?`, month).n,
    openIncidents: count(`SELECT COUNT(*) n FROM incidents WHERE status='open'`),
  };
  const byHour = all(
    `SELECT CAST(substr(created_at,12,2) AS INTEGER) h, SUM(action='in') i, SUM(action='out') o FROM scan_logs
     WHERE result='ok' AND substr(created_at,1,10)=? GROUP BY h`, today
  );
  const pending = all(
    `SELECT r.*, s.mssv, s.full_name, s.class_name FROM registrations r JOIN students s ON s.id=r.student_id
     WHERE r.status IN ('pending','approved') ORDER BY r.status DESC, r.id LIMIT 8`
  );
  const expiringList = all(
    `SELECT r.*, s.mssv, s.full_name, s.phone FROM registrations r JOIN students s ON s.id=r.student_id
     WHERE r.status='active' AND expires_on <= ? ORDER BY expires_on LIMIT 10`, soon
  );
  res.render('admin/dashboard', { title: 'Tổng quan', stats, byHour, pending, expiringList, recent: G.recentScans(8) });
});

// ---------- Hồ sơ đăng ký ----------
function listRegistrations(status, q) {
  const where = [];
  const p = [];
  const today = U.todayStr();
  if (status === 'expired') { where.push(`r.status='active' AND r.expires_on < ?`); p.push(today); }
  else if (status === 'expiring') { where.push(`r.status='active' AND r.expires_on BETWEEN ? AND ?`); p.push(today, U.addDays(today, getSettings().expiring_days)); }
  else if (status && status !== 'all') { where.push('r.status = ?'); p.push(status); }
  if (q) {
    where.push(`(s.mssv LIKE ? OR UPPER(s.full_name) LIKE ? OR r.plate_key LIKE ? OR UPPER(s.class_name) LIKE ?)`);
    p.push(`%${q}%`, `%${q.toUpperCase()}%`, `%${U.plateKey(q)}%`, `%${q.toUpperCase()}%`);
  }
  return all(
    `SELECT r.*, s.mssv, s.full_name, s.class_name, s.faculty, s.phone,
       (SELECT uid FROM cards c WHERE c.registration_id=r.id AND c.status='active' ORDER BY id DESC LIMIT 1) AS card_uid
     FROM registrations r JOIN students s ON s.id=r.student_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY r.id DESC LIMIT 500`,
    ...p
  );
}

router.get('/ho-so', (req, res) => {
  const status = req.query.status || 'all';
  const q = (req.query.q || '').trim();
  const counts = Object.fromEntries(all(`SELECT status, COUNT(*) n FROM registrations GROUP BY status`).map((r) => [r.status, r.n]));
  res.render('admin/registrations', { title: 'Hồ sơ đăng ký', rows: listRegistrations(status, q), status, q, counts });
});

router.get('/ho-so/:id', (req, res) => {
  const reg = R.getRegistration(Number(req.params.id));
  if (!reg) return res.redirect('/quan-tri/ho-so');
  const cards = all('SELECT * FROM cards WHERE registration_id=? ORDER BY id DESC', reg.id);
  const payments = all(
    `SELECT p.*, st.full_name AS staff_name FROM payments p LEFT JOIN staff st ON st.id=p.created_by WHERE registration_id=? ORDER BY p.id DESC`, reg.id
  );
  const sessions = all('SELECT * FROM parking_sessions WHERE registration_id=? ORDER BY id DESC LIMIT 30', reg.id);
  const incidents = all('SELECT * FROM incidents WHERE registration_id=? ORDER BY id DESC LIMIT 20', reg.id);
  const others = all(`SELECT * FROM registrations WHERE student_id=? AND id != ? ORDER BY id DESC`, reg.student_id, reg.id);
  res.render('admin/registration', {
    title: `Hồ sơ ${reg.mssv}`, reg, cards, payments, sessions, incidents, others,
    activeCard: cards.find((c) => c.status === 'active'), VEHICLE_TYPES: U.VEHICLE_TYPES, depositHeld: R.depositHeld(reg.id),
  });
});

router.post('/ho-so/:id/:action', (req, res) => {
  const id = Number(req.params.id);
  const staffId = req.session.user.id;
  const b = req.body;
  const method = b.method === 'chuyen_khoan' ? 'chuyen_khoan' : 'tien_mat';
  try {
    switch (req.params.action) {
      case 'duyet':
        R.approve(id, staffId);
        req.flash('success', 'Đã duyệt hồ sơ. Sinh viên mang thẻ SV đến nhà xe để nhận vé và đóng phí.');
        break;
      case 'tu-choi':
        R.reject(id, staffId, b.note);
        req.flash('success', 'Đã từ chối hồ sơ.');
        break;
      case 'cap-the': {
        if (!b.paid) throw new R.BizError('Hãy xác nhận đã thu tiền trước khi cấp thẻ.');
        const r = R.issueCard(id, b.uid, staffId, method, b.card_kind, b.uid2);
        req.flash('success', `${r.kind === 'student' ? 'Đã liên kết thẻ sinh viên' : 'Đã cấp thẻ từ'} ${r.uid}, thu ${U.fmtMoney(r.total)}. Vé có hạn đến ${U.fmtDate(r.expires)}.`);
        break;
      }
      case 'gia-han': {
        if (!b.paid) throw new R.BizError('Hãy xác nhận đã thu tiền trước khi gia hạn.');
        const r = R.renew(id, b.months, staffId, method);
        req.flash('success', `Đã gia hạn, thu ${U.fmtMoney(r.amount)}. Hạn mới: ${U.fmtDate(r.after)}.`);
        break;
      }
      case 'khoa-the':
        R.lockCard(id, 'staff', staffId, (b.reason || '').trim() || 'Quản lý khoá thẻ');
        req.flash('success', 'Đã khoá thẻ. Thẻ này sẽ bị từ chối tại cổng.');
        break;
      case 'cap-lai': {
        const r = R.replaceCard(id, b.uid, staffId, !!b.charge_deposit, method, b.card_kind, b.uid2);
        req.flash('success', r.kind === 'student' ? `Đã liên kết thẻ sinh viên ${r.uid}.` : `Đã cấp thẻ mới ${r.uid}.`);
        break;
      }
      case 'tra-the': {
        const r = R.returnCard(id, staffId, !!b.refund, method);
        const what = r.kind === 'student' ? 'Đã huỷ liên kết thẻ sinh viên' : 'Đã thu hồi thẻ';
        req.flash('success', r.refundAmount ? `${what} và hoàn cọc ${U.fmtMoney(r.refundAmount)}.` : `${what}, kết thúc vé tháng.`);
        break;
      }
      case 'sua-xe': {
        const type = U.VEHICLE_TYPES.includes(b.vehicle_type) ? b.vehicle_type : null;
        if (!type) throw new R.BizError('Loại xe không hợp lệ.');
        const key = type === 'Xe đạp' ? 'XEDAP' : U.plateKey(b.plate);
        if (key !== 'XEDAP' && key.length < 6) throw new R.BizError('Biển số không hợp lệ.');
        R.updateVehicle(id, key === 'XEDAP' ? 'Không biển số' : U.formatPlate(b.plate), key, type, (b.vehicle_desc || '').trim());
        req.flash('success', 'Đã cập nhật thông tin phương tiện.');
        break;
      }
      default:
        req.flash('danger', 'Thao tác không hợp lệ.');
    }
  } catch (e) {
    if (!(e instanceof R.BizError)) console.error(e);
    req.flash('danger', e.message.includes('UNIQUE') ? 'Mã thẻ này đang được sử dụng.' : e.message);
  }
  res.redirect(`/quan-tri/ho-so/${id}`);
});

// ---------- Tin liên hệ từ trang Liên hệ ----------
router.get('/lien-he', (req, res) => {
  const status = ['new', 'done'].includes(req.query.status) ? req.query.status : 'all';
  const rows = all(
    `SELECT c.*, st.full_name AS staff_name FROM contact_messages c LEFT JOIN staff st ON st.id=c.handled_by
     ${status === 'all' ? '' : 'WHERE c.status=?'} ORDER BY (c.status='new') DESC, c.id DESC LIMIT 500`,
    ...(status === 'all' ? [] : [status])
  );
  const counts = { all: 0, new: 0, done: 0 };
  all('SELECT status, COUNT(*) n FROM contact_messages GROUP BY status').forEach((r) => { counts[r.status] = r.n; counts.all += r.n; });
  res.render('admin/contacts', { title: 'Tin liên hệ', rows, status, counts });
});

router.post('/lien-he/:id/xu-ly', (req, res) => {
  const note = String(req.body.reply_note || '').trim().slice(0, 1000);
  const done = req.body.done !== '0';
  run(`UPDATE contact_messages SET status=?, reply_note=?, handled_by=?, handled_at=? WHERE id=?`,
    done ? 'done' : 'new', note || null, done ? req.session.user.id : null, done ? U.nowStr() : null, req.params.id);
  req.flash('success', done ? 'Đã đánh dấu tin liên hệ là đã xử lý.' : 'Đã chuyển tin về “chưa xử lý”.');
  res.redirect(`/quan-tri/lien-he${req.body.back ? '?status=' + encodeURIComponent(req.body.back) : ''}`);
});

router.post('/lien-he/:id/xoa', (req, res) => {
  run('DELETE FROM contact_messages WHERE id=?', req.params.id);
  req.flash('success', 'Đã xoá tin liên hệ.');
  res.redirect('/quan-tri/lien-he');
});

// ---------- Thẻ từ ----------
router.get('/the', (req, res) => {
  const status = req.query.status || 'all';
  const rows = all(
    `SELECT c.*, r.plate, r.id AS reg_id, s.full_name, s.mssv FROM cards c
     JOIN registrations r ON r.id=c.registration_id JOIN students s ON s.id=r.student_id
     ${status === 'all' ? '' : 'WHERE c.status=?'} ORDER BY c.id DESC LIMIT 500`,
    ...(status === 'all' ? [] : [status])
  );
  const counts = { all: 0 };
  all('SELECT status, COUNT(*) n FROM cards GROUP BY status').forEach((r) => { counts[r.status] = r.n; counts.all += r.n; });
  res.render('admin/cards', { title: 'Thẻ từ RFID', rows, status, counts });
});

// ---------- Lượt ra vào ----------
function sessionRows(from, to, q) {
  const p = [from, to];
  let extra = '';
  if (q) {
    extra = ` AND (s.mssv LIKE ? OR UPPER(s.full_name) LIKE ? OR r.plate_key LIKE ?)`;
    p.push(`%${q}%`, `%${q.toUpperCase()}%`, `%${U.plateKey(q)}%`);
  }
  return all(
    `SELECT p.*, r.plate, s.full_name, s.mssv, s.class_name FROM parking_sessions p
     JOIN registrations r ON r.id=p.registration_id JOIN students s ON s.id=r.student_id
     WHERE substr(p.time_in,1,10) BETWEEN ? AND ?${extra} ORDER BY p.time_in DESC LIMIT 1000`,
    ...p
  );
}

router.get('/ra-vao', (req, res) => {
  const { from, to } = range(req, 7);
  const q = (req.query.q || '').trim();
  const scans = all(
    `SELECT l.*, s.full_name, s.mssv, r.plate FROM scan_logs l LEFT JOIN registrations r ON r.id=l.registration_id
     LEFT JOIN students s ON s.id=r.student_id WHERE l.result != 'ok' AND substr(l.created_at,1,10) BETWEEN ? AND ? ORDER BY l.id DESC LIMIT 200`,
    from, to
  );
  res.render('admin/sessions', { title: 'Lượt ra vào', rows: sessionRows(from, to, q), scans, from, to, q });
});

// ---------- Thu phí ----------
function paymentRows(month) {
  return all(
    `SELECT p.*, r.plate, s.full_name, s.mssv, st.full_name AS staff_name FROM payments p
     JOIN registrations r ON r.id=p.registration_id JOIN students s ON s.id=r.student_id LEFT JOIN staff st ON st.id=p.created_by
     WHERE substr(p.created_at,1,7)=? ORDER BY p.id DESC`, month
  );
}

router.get('/thu-phi', (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : U.todayStr().slice(0, 7);
  const rows = paymentRows(month);
  const sum = (t) => rows.filter((r) => r.type === t).reduce((a, r) => a + r.amount, 0);
  const totals = { deposit: sum('deposit'), monthly: sum('monthly'), refund: sum('refund') };
  totals.net = totals.deposit + totals.monthly + totals.refund;
  // Đối soát: số tháng đã thu phải khớp số tiền theo đơn giá hiện hành
  const monthsSold = rows.filter((r) => r.type === 'monthly').reduce((a, r) => a + r.months, 0);
  const fee = getSettings().monthly_fee;
  const mismatch = rows.filter((r) => r.type === 'monthly' && r.amount !== r.months * (r.unit_price || fee));
  res.render('admin/payments', { title: 'Thu phí', rows, month, totals, monthsSold, mismatch });
});

// ---------- Báo cáo ----------
router.get('/bao-cao', (req, res) => {
  const { from, to } = range(req, 30);
  const today = U.todayStr();
  const s = getSettings();
  const byHour = all(
    `SELECT CAST(substr(created_at,12,2) AS INTEGER) h, SUM(action='in') i, SUM(action='out') o FROM scan_logs
     WHERE result='ok' AND substr(created_at,1,10) BETWEEN ? AND ? GROUP BY h ORDER BY h`, from, to
  );
  const byDay = all(
    `SELECT substr(created_at,1,10) d, SUM(result='ok' AND action='in') i, SUM(result='ok' AND action='out') o, SUM(result='denied') x
     FROM scan_logs WHERE substr(created_at,1,10) BETWEEN ? AND ? GROUP BY d ORDER BY d`, from, to
  );
  const revenue = all(
    `SELECT substr(created_at,1,7) m, SUM(CASE WHEN type='deposit' THEN amount ELSE 0 END) deposit,
       SUM(CASE WHEN type='monthly' THEN amount ELSE 0 END) monthly, SUM(CASE WHEN type='refund' THEN amount ELSE 0 END) refund
     FROM payments WHERE created_at >= ? GROUP BY m ORDER BY m`, U.addMonths(today.slice(0, 8) + '01', -5)
  );
  const denied = all(
    `SELECT reason, COUNT(*) n FROM scan_logs WHERE result IN ('denied','ignored') AND substr(created_at,1,10) BETWEEN ? AND ?
     GROUP BY reason ORDER BY n DESC`, from, to
  );
  const incidents = all(
    `SELECT type, COUNT(*) n, SUM(status='open') open FROM incidents WHERE substr(created_at,1,10) BETWEEN ? AND ? GROUP BY type ORDER BY n DESC`, from, to
  );
  const manual = one(
    `SELECT SUM(in_manual) mi, SUM(out_manual) mo, COUNT(*) total FROM parking_sessions WHERE substr(time_in,1,10) BETWEEN ? AND ?`, from, to
  );
  const tickets = {
    active: one(`SELECT COUNT(*) n FROM registrations WHERE status='active' AND expires_on > ?`, U.addDays(today, s.expiring_days)).n,
    expiring: one(`SELECT COUNT(*) n FROM registrations WHERE status='active' AND expires_on BETWEEN ? AND ?`, today, U.addDays(today, s.expiring_days)).n,
    expired: one(`SELECT COUNT(*) n FROM registrations WHERE status='active' AND expires_on < ?`, today).n,
    waiting: one(`SELECT COUNT(*) n FROM registrations WHERE status IN ('pending','approved')`).n,
  };
  const trials = all(`SELECT lane, action, COUNT(*) n, AVG(seconds) avg, MIN(seconds) mn, MAX(seconds) mx FROM trial_timings GROUP BY lane, action`);
  res.render('admin/reports', { title: 'Báo cáo', from, to, byHour, byDay, revenue, denied, incidents, manual, tickets, trials });
});

// ---------- Thử nghiệm: bấm giờ so sánh 2 luồng ----------
router.get('/thu-nghiem', (req, res) => {
  const rows = all('SELECT * FROM trial_timings ORDER BY id DESC LIMIT 300');
  const summary = all(`SELECT lane, action, COUNT(*) n, AVG(seconds) avg, MIN(seconds) mn, MAX(seconds) mx FROM trial_timings GROUP BY lane, action`);
  res.render('admin/trials', { title: 'Thử nghiệm bấm giờ', rows, summary });
});

router.post('/thu-nghiem', (req, res) => {
  const lane = req.body.lane === 'the_tu' ? 'the_tu' : 've_giay';
  const action = req.body.action === 'ra' ? 'ra' : 'vao';
  const seconds = Number(req.body.seconds);
  if (!(seconds > 0 && seconds < 3600)) return res.status(400).json({ ok: false });
  run('INSERT INTO trial_timings(lane, action, seconds, note, created_at) VALUES (?,?,?,?,?)',
    lane, action, Math.round(seconds * 10) / 10, (req.body.note || '').trim() || null, U.nowStr());
  if (req.get('Accept') && req.get('Accept').includes('json')) return res.json({ ok: true });
  res.redirect('/quan-tri/thu-nghiem');
});

router.post('/thu-nghiem/:id/xoa', (req, res) => {
  run('DELETE FROM trial_timings WHERE id=?', Number(req.params.id));
  res.redirect('/quan-tri/thu-nghiem');
});

// ---------- Cài đặt ----------
router.get('/cai-dat', (req, res) => {
  // Số liệu dữ liệu hệ thống cho khối "Dữ liệu" bên phải
  const sys = one(`SELECT (SELECT COUNT(*) FROM registrations) regs, (SELECT COUNT(*) FROM cards) cards,
    (SELECT COUNT(*) FROM parking_sessions) sessions, (SELECT COUNT(*) FROM payments) payments, (SELECT COUNT(*) FROM scan_logs) scans,
    (SELECT COUNT(*) FROM incidents) incidents`);
  const acc = one(`SELECT (SELECT COUNT(*) FROM staff WHERE role='admin') admins, (SELECT COUNT(*) FROM staff WHERE role='guard') guards,
    (SELECT COUNT(*) FROM students) students, (SELECT COUNT(*) FROM students WHERE verified_at IS NOT NULL) verified,
    (SELECT COUNT(*) FROM students WHERE locked=1) + (SELECT COUNT(*) FROM staff WHERE locked=1) locked`);
  let dbSize = 0;
  try { dbSize = require('node:fs').statSync(DB_FILE).size; } catch { /* không đọc được thì để 0 */ }
  res.render('admin/settings', {
    title: 'Cài đặt', staff: all('SELECT id, username, full_name, role, created_at FROM staff ORDER BY id'),
    sys, acc, dbSize, dbFile: require('node:path').relative(process.cwd(), DB_FILE),
  });
});

router.post('/cai-dat', (req, res) => {
  const b = req.body;
  const nums = {
    monthly_fee: [1000, 1e7, 'Phí gửi xe tháng'], deposit_fee: [0, 1e7, 'Cọc thẻ từ'], student_deposit_fee: [0, 1e7, 'Cọc thẻ sinh viên'],
    double_scan_seconds: [0, 600, 'Chống quẹt lặp'], expiring_days: [0, 60, 'Báo sắp hết hạn'],
  };
  const bad = [];
  for (const [k, [mn, mx, label]] of Object.entries(nums)) {
    if (b[k] === undefined) continue;
    const v = Number(b[k]);
    if (b[k] !== '' && Number.isFinite(v) && v >= mn && v <= mx) setSetting(k, Math.round(v));
    else bad.push(label);
  }
  if (b.device_key && /^[A-Za-z0-9_-]{6,64}$/.test(b.device_key)) setSetting('device_key', b.device_key);
  if (b.school_email_domain !== undefined) {
    const d = String(b.school_email_domain).trim().toLowerCase().replace(/^@/, '');
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) setSetting('school_email_domain', d);
    else bad.push('Tên miền email');
  }
  // Thông tin liên hệ hiển thị ở trang Liên hệ
  if (b.contact_place !== undefined) setSetting('contact_place', String(b.contact_place).trim().slice(0, 200));
  if (b.contact_hours !== undefined) setSetting('contact_hours', String(b.contact_hours).trim().slice(0, 200));
  if (b.contact_phone !== undefined) {
    const ph = String(b.contact_phone).trim();
    if (ph === '' || /^[0-9 .+()-]{8,20}$/.test(ph)) setSetting('contact_phone', ph); else bad.push('Số điện thoại liên hệ');
  }
  if (b.contact_email !== undefined) {
    const em = String(b.contact_email).trim();
    if (em === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) setSetting('contact_email', em); else bad.push('Email liên hệ');
  }
  if (bad.length) req.flash('warning', `Đã lưu, trừ: ${bad.join(', ')} (giá trị không hợp lệ, giữ mức cũ).`);
  else req.flash('success', 'Đã lưu cài đặt. Mức phí mới áp dụng ngay cho các lần thu tiếp theo.');
  res.redirect('/quan-tri/cai-dat');
});

// ---------- Tài khoản người dùng: sinh viên và nhân viên ----------
// Quay lại đúng tab / bộ lọc đang xem sau khi thao tác
const backTo = (req) => (typeof req.body.back === 'string' && req.body.back.startsWith('/quan-tri/tai-khoan') ? req.body.back : '/quan-tri/tai-khoan');
const activeAdmins = () => one(`SELECT COUNT(*) n FROM staff WHERE role='admin' AND locked=0`).n;

router.get('/tai-khoan', (req, res) => {
  const tab = req.query.tab === 'nv' ? 'nv' : 'sv';
  const q = (req.query.q || '').trim();
  const status = ['active', 'locked'].includes(req.query.status) ? req.query.status : 'all';
  const where = [], params = [];
  if (q) { where.push('(s.mssv LIKE ? OR s.full_name LIKE ? OR s.phone LIKE ? OR s.email LIKE ? OR s.class_name LIKE ?)'); params.push(...Array(5).fill(`%${q}%`)); }
  if (status !== 'all') { where.push('s.locked=?'); params.push(status === 'locked' ? 1 : 0); }
  const students = all(`SELECT s.*,
      (SELECT COUNT(*) FROM registrations r WHERE r.student_id=s.id) AS reg_count,
      (SELECT id FROM registrations r WHERE r.student_id=s.id ORDER BY id DESC LIMIT 1) AS last_reg_id,
      (SELECT status FROM registrations r WHERE r.student_id=s.id ORDER BY id DESC LIMIT 1) AS last_status
    FROM students s ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY s.id DESC LIMIT 200`, ...params);
  const counts = one(`SELECT (SELECT COUNT(*) FROM students) sv, (SELECT COUNT(*) FROM students WHERE locked=1) sv_locked,
      (SELECT COUNT(*) FROM students WHERE verified_at IS NOT NULL) sv_verified,
      (SELECT COUNT(*) FROM staff) nv, (SELECT COUNT(*) FROM staff WHERE role='admin') admins,
      (SELECT COUNT(*) FROM staff WHERE role='guard') guards, (SELECT COUNT(*) FROM staff WHERE locked=1) nv_locked`);
  const staff = all('SELECT id, username, full_name, role, locked, created_at, last_login_at FROM staff ORDER BY role, id');
  res.render('admin/accounts', { title: 'Tài khoản', tab, q, status, students, staff, counts, FACULTIES: U.FACULTIES, back: req.originalUrl });
});

// Sửa thông tin sinh viên
router.post('/tai-khoan/sv/:id/sua', (req, res) => {
  const id = Number(req.params.id);
  const b = Object.fromEntries(Object.entries(req.body).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
  const errs = [];
  if (!b.full_name || b.full_name.length < 4) errs.push('họ tên');
  if (!b.class_name) errs.push('lớp');
  if (!U.FACULTIES.includes(b.faculty)) errs.push('khoa');
  if (!/^0\d{9}$/.test(b.phone || '')) errs.push('số điện thoại (10 số)');
  if (b.email && !/^\S+@\S+\.\S+$/.test(b.email)) errs.push('email');
  if (errs.length) req.flash('danger', `Chưa lưu: kiểm tra lại ${errs.join(', ')}.`);
  else {
    run('UPDATE students SET full_name=?, class_name=?, faculty=?, phone=?, email=? WHERE id=?',
      b.full_name.toUpperCase(), b.class_name.toUpperCase(), b.faculty, b.phone, b.email || null, id);
    req.flash('success', 'Đã cập nhật thông tin sinh viên.');
  }
  res.redirect(backTo(req));
});

// Đặt lại mật khẩu (sinh viên hoặc nhân viên)
router.post('/tai-khoan/:kind/:id/mat-khau', (req, res, next) => {
  if (!['sv', 'nv'].includes(req.params.kind)) return next();
  const id = Number(req.params.id);
  const table = req.params.kind === 'sv' ? 'students' : 'staff';
  if ((req.body.password || '').length < 6) req.flash('danger', 'Mật khẩu tối thiểu 6 ký tự.');
  else {
    run(`UPDATE ${table} SET password_hash=? WHERE id=?`, bcrypt.hashSync(req.body.password, 10), id);
    req.flash('success', 'Đã đặt mật khẩu mới. Hãy báo mật khẩu này cho chủ tài khoản.');
  }
  res.redirect(backTo(req));
});

// Khoá / mở khoá tài khoản
router.post('/tai-khoan/:kind/:id/khoa', (req, res, next) => {
  if (!['sv', 'nv'].includes(req.params.kind)) return next();
  const id = Number(req.params.id);
  if (req.params.kind === 'sv') {
    const st = one('SELECT id, locked, mssv FROM students WHERE id=?', id);
    if (st) {
      run('UPDATE students SET locked=? WHERE id=?', st.locked ? 0 : 1, id);
      req.flash('success', st.locked ? `Đã mở khoá tài khoản ${st.mssv}.` : `Đã khoá tài khoản ${st.mssv}. Sinh viên không đăng nhập được nữa (thẻ từ vẫn dùng bình thường).`);
    }
  } else {
    const s = one('SELECT id, locked, role, username FROM staff WHERE id=?', id);
    if (!s) { /* bỏ qua */ }
    else if (s.id === req.session.user.id) req.flash('danger', 'Không thể tự khoá tài khoản đang đăng nhập.');
    else if (!s.locked && s.role === 'admin' && activeAdmins() <= 1) req.flash('danger', 'Phải còn ít nhất một tài khoản quản lý đang hoạt động.');
    else {
      run('UPDATE staff SET locked=? WHERE id=?', s.locked ? 0 : 1, id);
      req.flash('success', s.locked ? `Đã mở khoá ${s.username}.` : `Đã khoá ${s.username}.`);
    }
  }
  res.redirect(backTo(req));
});

// Thêm nhân viên
router.post('/tai-khoan/nv/them', (req, res) => {
  const b = req.body;
  const username = (b.username || '').trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,30}$/.test(username) || !(b.full_name || '').trim() || (b.password || '').length < 6) {
    req.flash('danger', 'Tên đăng nhập 3–30 ký tự (a-z, 0-9, dấu chấm, gạch dưới), có họ tên, mật khẩu tối thiểu 6 ký tự.');
  } else if (one('SELECT id FROM staff WHERE username=?', username)) {
    req.flash('danger', 'Tên đăng nhập đã tồn tại.');
  } else {
    run('INSERT INTO staff(username, password_hash, full_name, role, created_at) VALUES (?,?,?,?,?)',
      username, bcrypt.hashSync(b.password, 10), b.full_name.trim(), b.role === 'admin' ? 'admin' : 'guard', U.nowStr());
    req.flash('success', `Đã tạo tài khoản ${username}.`);
  }
  res.redirect('/quan-tri/tai-khoan?tab=nv');
});

// Sửa họ tên / vai trò nhân viên
router.post('/tai-khoan/nv/:id/sua', (req, res) => {
  const id = Number(req.params.id);
  const s = one('SELECT id, role, locked FROM staff WHERE id=?', id);
  const role = req.body.role === 'admin' ? 'admin' : 'guard';
  const name = (req.body.full_name || '').trim();
  if (!s || !name) req.flash('danger', 'Nhập họ tên nhân viên.');
  else if (s.id === req.session.user.id && role !== 'admin') req.flash('danger', 'Không thể tự hạ quyền tài khoản đang đăng nhập.');
  else if (s.role === 'admin' && role !== 'admin' && !s.locked && activeAdmins() <= 1) req.flash('danger', 'Phải còn ít nhất một tài khoản quản lý đang hoạt động.');
  else {
    run('UPDATE staff SET full_name=?, role=? WHERE id=?', name, role, id);
    if (s.id === req.session.user.id) req.session.user.name = name;
    req.flash('success', 'Đã cập nhật tài khoản nhân viên.');
  }
  res.redirect(backTo(req));
});

// ---------- Xuất Excel ----------
router.get('/xuat/:kind', async (req, res, next) => {
  try {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Dữ liệu');
    let name;
    const { from, to } = range(req, 30);
    switch (req.params.kind) {
      case 'ho-so': {
        name = 'danh-sach-ve-thang';
        ws.columns = [
          { header: 'MSSV', key: 'mssv', width: 14 }, { header: 'Họ và tên', key: 'full_name', width: 26 },
          { header: 'Lớp', key: 'class_name', width: 10 }, { header: 'Khoa', key: 'faculty', width: 28 },
          { header: 'SĐT', key: 'phone', width: 13 }, { header: 'Biển số', key: 'plate', width: 14 },
          { header: 'Loại xe', key: 'vehicle_type', width: 12 }, { header: 'Mã thẻ', key: 'card_uid', width: 14 },
          { header: 'Trạng thái', key: 'st', width: 22 }, { header: 'Hạn vé', key: 'exp', width: 12 }, { header: 'Ngày đăng ký', key: 'created', width: 18 },
        ];
        for (const r of listRegistrations(req.query.status || 'all', (req.query.q || '').trim())) {
          ws.addRow({ ...r, st: U.REG_STATUS[r.status].label, exp: U.fmtDate(r.expires_on), created: U.fmtDateTime(r.created_at) });
        }
        break;
      }
      case 'ra-vao': {
        name = `luot-ra-vao_${from}_${to}`;
        ws.columns = [
          { header: 'Giờ vào', key: 'tin', width: 18 }, { header: 'Giờ ra', key: 'tout', width: 18 },
          { header: 'MSSV', key: 'mssv', width: 14 }, { header: 'Họ và tên', key: 'full_name', width: 26 },
          { header: 'Lớp', key: 'class_name', width: 10 }, { header: 'Biển số', key: 'plate', width: 14 },
          { header: 'Thủ công', key: 'man', width: 12 }, { header: 'Ghi chú', key: 'note', width: 36 },
        ];
        for (const r of sessionRows(from, to, (req.query.q || '').trim())) {
          ws.addRow({ ...r, tin: U.fmtDateTime(r.time_in), tout: U.fmtDateTime(r.time_out),
            man: [r.in_manual ? 'Vào' : '', r.out_manual ? 'Ra' : ''].filter(Boolean).join(', ') });
        }
        break;
      }
      case 'thu-phi': {
        const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : U.todayStr().slice(0, 7);
        name = `thu-phi_${month}`;
        ws.columns = [
          { header: 'Thời gian', key: 't', width: 18 }, { header: 'MSSV', key: 'mssv', width: 14 },
          { header: 'Họ và tên', key: 'full_name', width: 26 }, { header: 'Biển số', key: 'plate', width: 14 },
          { header: 'Khoản', key: 'type', width: 18 }, { header: 'Số tháng', key: 'months', width: 10 },
          { header: 'Số tiền (đ)', key: 'amount', width: 14 }, { header: 'Hình thức', key: 'method', width: 14 },
          { header: 'Hạn mới', key: 'exp', width: 12 }, { header: 'Người thu', key: 'staff_name', width: 24 },
        ];
        for (const r of paymentRows(month)) {
          ws.addRow({ ...r, t: U.fmtDateTime(r.created_at), type: U.PAYMENT_TYPES[r.type], method: U.PAYMENT_METHODS[r.method], exp: U.fmtDate(r.expires_after) });
        }
        ws.getColumn('amount').numFmt = '#,##0';
        break;
      }
      case 'thu-nghiem': {
        name = 'thu-nghiem-bam-gio';
        ws.columns = [
          { header: 'Thời gian', key: 't', width: 18 }, { header: 'Luồng', key: 'lane', width: 22 },
          { header: 'Thao tác', key: 'action', width: 10 }, { header: 'Số giây', key: 'seconds', width: 10 }, { header: 'Ghi chú', key: 'note', width: 36 },
        ];
        for (const r of all('SELECT * FROM trial_timings ORDER BY id')) {
          ws.addRow({ ...r, t: U.fmtDateTime(r.created_at), lane: r.lane === 'the_tu' ? 'Luồng 1 – Thẻ từ' : 'Luồng 2 – Vé giấy', action: r.action === 'ra' ? 'Lấy xe' : 'Gửi xe' });
        }
        break;
      }
      default:
        return res.redirect('/quan-tri');
    }
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E73BE' } };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${name}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (e) {
    next(e);
  }
});

module.exports = router;
