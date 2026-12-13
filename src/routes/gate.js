// Cổng kiểm soát (bảo vệ) + API cho đầu đọc / ESP32
const express = require('express');
const { one, all, run, getSettings } = require('../db');
const { requireStaff } = require('../auth');
const { nowStr, plateKey, daysLeft, MANUAL_REASONS, INCIDENT_TYPES } = require('../utils');
const G = require('../services/gate');

const router = express.Router();
const staffOnly = requireStaff('guard', 'admin');

// API cho phép: nhân viên đã đăng nhập HOẶC thiết bị gửi kèm khoá X-Device-Key
function staffOrDevice(req, res, next) {
  const key = req.get('X-Device-Key') || req.query.key;
  if (key && key === getSettings().device_key) {
    req.device = true;
    return next();
  }
  return staffOnly(req, res, next);
}

router.post('/api/gate/scan', staffOrDevice, (req, res) => {
  const result = G.scan({
    uid: req.body.uid,
    gate: req.body.gate,
    source: req.device ? `thiết bị ${req.body.device || 'ESP32'}` : 'cổng web',
  });
  res.json(result);
});

// Danh sách quẹt thẻ gần nhất (trang cổng tự cập nhật, kể cả lượt quẹt từ ESP32)
router.get('/api/gate/recent', staffOnly, (req, res) => {
  res.json({ scans: G.recentScans(10), inLot: G.inLotCount(), today: G.todayCounts() });
});

router.post('/api/gate/plate-mismatch', staffOnly, (req, res) => {
  G.plateMismatch({
    sessionId: req.body.session_id ? Number(req.body.session_id) : null,
    registrationId: req.body.registration_id ? Number(req.body.registration_id) : null,
    note: req.body.note,
    staffId: req.session.user.id,
  });
  res.json({ ok: true });
});

// ---------- Trang dành cho bảo vệ ----------
router.get('/bao-ve', staffOnly, (req, res) => {
  // Danh sách thẻ để mô phỏng quẹt khi chưa có đầu đọc, chia nhóm theo trạng thái thẻ để dễ thử từng tình huống
  const expiringDays = getSettings().expiring_days;
  const rows = all(
    `SELECT c.uid, c.status AS card_status, s.full_name, s.mssv, r.plate, r.status AS reg_status, r.expires_on,
       EXISTS(SELECT 1 FROM parking_sessions p WHERE p.registration_id=r.id AND p.time_out IS NULL) AS in_lot
     FROM cards c JOIN registrations r ON r.id=c.registration_id JOIN students s ON s.id=r.student_id
     WHERE c.status IN ('active','locked')
        OR (c.status='returned' AND NOT EXISTS(SELECT 1 FROM cards c2 WHERE c2.uid=c.uid AND c2.status IN ('active','locked')))
     ORDER BY s.full_name`
  );
  const GROUPS = [
    ['open', 'Thẻ mở – vé còn hạn'],
    ['expiring', `Thẻ mở – vé sắp hết hạn (≤ ${expiringDays} ngày)`],
    ['expired', 'Thẻ mở – vé đã hết hạn'],
    ['locked', 'Thẻ đã khoá (báo mất)'],
    ['returned', 'Thẻ đã huỷ (đã đổi thẻ mới)'],
  ];
  const demoGroups = GROUPS.map(([key, label]) => ({ key, label, cards: [] }));
  const byKey = Object.fromEntries(demoGroups.map((g) => [g.key, g]));
  for (const c of rows) {
    const left = daysLeft(c.expires_on);
    let key, status;
    if (c.card_status === 'returned') { key = 'returned'; status = 'ĐÃ HUỶ'; }
    else if (c.card_status === 'locked') { key = 'locked'; status = 'KHOÁ'; }
    else if (c.reg_status !== 'active' || left === null || left < 0) { key = 'expired'; status = left === null ? 'HẾT HIỆU LỰC' : `HẾT HẠN ${-left} ngày`; }
    else if (left <= expiringDays) { key = 'expiring'; status = `SẮP HẾT – còn ${left} ngày`; }
    else { key = 'open'; status = `MỞ – còn ${left} ngày`; }
    const g = byKey[key];
    if (g.cards.length >= 25) continue; // mỗi nhóm tối đa 25 thẻ cho gọn
    g.cards.push({ ...c, status });
  }
  res.render('guard/gate', { title: 'Cổng kiểm soát', demoGroups: demoGroups.filter((g) => g.cards.length), area: 'guard' });
});

router.get('/bao-ve/thu-cong', staffOnly, (req, res) => {
  const q = (req.query.q || '').trim();
  let rows = [];
  if (q) {
    const like = `%${q.toUpperCase()}%`;
    rows = all(
      `SELECT r.*, s.mssv, s.full_name, s.class_name, s.faculty, s.phone,
        (SELECT time_in FROM parking_sessions p WHERE p.registration_id=r.id AND p.time_out IS NULL ORDER BY id DESC LIMIT 1) AS open_in
       FROM registrations r JOIN students s ON s.id=r.student_id
       WHERE r.status IN ('active','approved') AND (s.mssv LIKE ? OR UPPER(s.full_name) LIKE ? OR r.plate_key LIKE ?)
       ORDER BY s.full_name LIMIT 20`,
      `%${q}%`, like, `%${plateKey(q)}%`
    );
  }
  res.render('guard/manual', { title: 'Xử lý thủ công', q, rows, MANUAL_REASONS, INCIDENT_TYPES, area: 'guard' });
});

router.post('/bao-ve/thu-cong', staffOnly, (req, res) => {
  const action = req.body.action === 'out' ? 'out' : 'in';
  try {
    const { reg } = G.manualPass({
      registrationId: Number(req.body.registration_id), action, reason: req.body.reason, note: req.body.note, staffId: req.session.user.id,
    });
    req.flash('success', `Đã cho xe ${reg.plate} (${reg.full_name}) ${action === 'in' ? 'VÀO' : 'RA'} thủ công và ghi nhận sự cố.`);
  } catch (e) {
    req.flash('danger', e.message);
  }
  res.redirect(`/bao-ve/thu-cong?q=${encodeURIComponent(req.body.q || '')}`);
});

router.get('/bao-ve/trong-bai', staffOnly, (req, res) => {
  const rows = all(
    `SELECT p.*, r.plate, r.vehicle_type, r.expires_on, s.full_name, s.mssv, s.class_name
     FROM parking_sessions p JOIN registrations r ON r.id=p.registration_id JOIN students s ON s.id=r.student_id
     WHERE p.time_out IS NULL ORDER BY p.time_in DESC`
  );
  res.render('guard/inlot', { title: 'Xe đang trong bãi', rows, area: 'guard' });
});

router.get('/bao-ve/su-co', staffOnly, (req, res) => {
  const status = req.query.status || 'open';
  const rows = all(
    `SELECT i.*, s.full_name, s.mssv, r.plate FROM incidents i
     LEFT JOIN registrations r ON r.id=i.registration_id LEFT JOIN students s ON s.id=r.student_id
     ${status === 'all' ? '' : 'WHERE i.status = ?'} ORDER BY i.id DESC LIMIT 200`,
    ...(status === 'all' ? [] : [status])
  );
  const counts = one(`SELECT COUNT(*) all_n, SUM(status='open') open, SUM(status='resolved') resolved FROM incidents`);
  res.render('guard/incidents', { title: 'Sự cố', rows, status, counts, INCIDENT_TYPES, area: req.session.user.role === 'admin' ? 'admin' : 'guard' });
});

router.post('/bao-ve/su-co', staffOnly, (req, res) => {
  const type = INCIDENT_TYPES[req.body.type] ? req.body.type : 'other';
  let regId = null;
  if (req.body.lookup) {
    const k = req.body.lookup.trim();
    const r = one(`SELECT r.id FROM registrations r JOIN students s ON s.id=r.student_id WHERE s.mssv=? OR r.plate_key=? ORDER BY r.id DESC LIMIT 1`, k, plateKey(k));
    regId = r ? r.id : null;
  }
  run(`INSERT INTO incidents(type, registration_id, description, status, created_by_role, created_by, created_at) VALUES (?,?,?,'open','staff',?,?)`,
    type, regId, (req.body.description || '').trim() || null, req.session.user.id, nowStr());
  req.flash('success', 'Đã ghi nhận sự cố.');
  res.redirect('/bao-ve/su-co');
});

router.post('/bao-ve/su-co/:id/xu-ly', staffOnly, (req, res) => {
  run(`UPDATE incidents SET status='resolved', resolved_at=?, resolution=? WHERE id=?`,
    nowStr(), (req.body.resolution || '').trim() || 'Đã xử lý', Number(req.params.id));
  req.flash('success', 'Đã cập nhật sự cố.');
  res.redirect(req.get('Referer') || '/bao-ve/su-co');
});

module.exports = router;
