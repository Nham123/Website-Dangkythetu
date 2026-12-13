// Khu vực sinh viên: xem hồ sơ, hạn vé, lịch sử, báo mất thẻ, đăng ký lại
const express = require('express');
const bcrypt = require('bcryptjs');
const { one, all, run } = require('../db');
const { requireStudent } = require('../auth');
const { nowStr, plateKey, formatPlate, VEHICLE_TYPES } = require('../utils');
const R = require('../services/registrations');

const router = express.Router();
router.use(requireStudent);

router.get('/', (req, res) => {
  const st = one('SELECT * FROM students WHERE id=?', req.session.user.id);
  if (!st) return req.session.destroy(() => res.redirect('/dang-nhap'));
  const regs = all('SELECT * FROM registrations WHERE student_id=? ORDER BY id DESC', st.id);
  const reg = regs[0] || null;
  const card = reg ? R.activeCard(reg.id) : null;
  const lockedCard = reg && !card ? one(`SELECT * FROM cards WHERE registration_id=? AND status='locked' ORDER BY id DESC LIMIT 1`, reg.id) : null;
  const payments = R.paymentsFor(regs.map((r) => r.id));
  const sessions = reg
    ? all(`SELECT * FROM parking_sessions WHERE registration_id IN (${regs.map(() => '?').join(',')}) ORDER BY id DESC LIMIT 15`, ...regs.map((r) => r.id))
    : [];
  res.render('student/dashboard', { title: 'Vé tháng của tôi', st, reg, card, lockedCard, payments, sessions, VEHICLE_TYPES });
});

router.post('/bao-mat-the', (req, res) => {
  const reg = R.latestForStudent(req.session.user.id);
  try {
    R.lockCard(reg && reg.id, 'student', req.session.user.id, 'Sinh viên báo mất thẻ qua website');
    req.flash('success', 'Đã khoá thẻ. Vui lòng mang thẻ sinh viên đến Bộ phận quản lý nhà xe để được cấp thẻ mới.');
  } catch (e) {
    req.flash('danger', e.message);
  }
  res.redirect('/sinh-vien');
});

router.post('/dang-ky-lai', (req, res) => {
  const reg = R.latestForStudent(req.session.user.id);
  if (reg && ['pending', 'approved', 'active'].includes(reg.status)) {
    req.flash('warning', 'Bạn đang có hồ sơ còn hiệu lực.');
    return res.redirect('/sinh-vien');
  }
  const f = req.body;
  const type = VEHICLE_TYPES.includes(f.vehicle_type) ? f.vehicle_type : null;
  const key = type === 'Xe đạp' ? 'XEDAP' : plateKey(f.plate);
  if (!type || (key !== 'XEDAP' && !/^\d{2}[A-Z]{1,2}\d{0,2}\d{4,5}$/.test(key))) {
    req.flash('danger', 'Thông tin phương tiện chưa hợp lệ (kiểm tra loại xe và biển số).');
    return res.redirect('/sinh-vien');
  }
  if (key !== 'XEDAP' && one(`SELECT id FROM registrations WHERE plate_key=? AND status IN ('pending','approved','active')`, key)) {
    req.flash('danger', 'Biển số này đang được đăng ký bởi sinh viên khác.');
    return res.redirect('/sinh-vien');
  }
  run(`INSERT INTO registrations(student_id, plate, plate_key, vehicle_type, vehicle_desc, card_kind, status, created_at) VALUES (?,?,?,?,?,?, 'pending', ?)`,
    req.session.user.id, key === 'XEDAP' ? 'Không biển số' : formatPlate(f.plate), key, type, (f.vehicle_desc || '').trim() || null,
    f.card_kind === 'rfid' ? 'rfid' : 'student', nowStr());
  req.flash('success', 'Đã gửi hồ sơ đăng ký mới, vui lòng chờ duyệt.');
  res.redirect('/sinh-vien');
});

router.post('/doi-mat-khau', (req, res) => {
  const st = one('SELECT * FROM students WHERE id=?', req.session.user.id);
  const { old_password, new_password } = req.body;
  if (!bcrypt.compareSync(old_password || '', st.password_hash)) req.flash('danger', 'Mật khẩu hiện tại không đúng.');
  else if (!new_password || new_password.length < 6) req.flash('danger', 'Mật khẩu mới tối thiểu 6 ký tự.');
  else {
    run('UPDATE students SET password_hash=? WHERE id=?', bcrypt.hashSync(new_password, 10), st.id);
    req.flash('success', 'Đã đổi mật khẩu.');
  }
  res.redirect('/sinh-vien');
});

module.exports = router;
