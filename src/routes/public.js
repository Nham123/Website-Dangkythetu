// Trang công khai: trang chủ, đăng ký vé tháng, đăng nhập sinh viên, tra cứu
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { one, run, getSettings } = require('../db');
const { nowStr, plateKey, formatPlate, FACULTIES, VEHICLE_TYPES, ticketState } = require('../utils');
const { latestForStudent } = require('../services/registrations');

const router = express.Router();

router.get('/', (req, res) => res.render('public/home', { title: 'Trang chủ' }));

router.get('/dang-ky', (req, res) => {
  if (req.session.user && req.session.user.role === 'student') return res.redirect('/sinh-vien');
  res.render('public/register', { title: 'Đăng ký vé tháng', form: {}, errors: {}, FACULTIES, VEHICLE_TYPES });
});

// Kiểm tra dữ liệu form đăng ký; dùng chung cho đăng ký mới và đăng ký lại
function validateVehicle(f, errors) {
  if (!VEHICLE_TYPES.includes(f.vehicle_type)) errors.vehicle_type = 'Chọn loại phương tiện.';
  const needPlate = f.vehicle_type !== 'Xe đạp';
  const key = plateKey(f.plate);
  if (needPlate) {
    if (!/^\d{2}[A-Z]{1,2}\d{0,2}\d{4,5}$/.test(key)) errors.plate = 'Biển số chưa đúng định dạng (VD: 43B1-123.45 hoặc 92MĐ1-234.56).';
  } else if (!f.vehicle_desc || !f.vehicle_desc.trim()) {
    errors.vehicle_desc = 'Xe đạp không có biển số: hãy mô tả xe (hãng, màu sắc).';
  }
  return needPlate ? key : 'XEDAP';
}

router.post('/dang-ky', (req, res) => {
  const f = Object.fromEntries(Object.entries(req.body).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
  const errors = {};
  if (!f.full_name || f.full_name.length < 4) errors.full_name = 'Nhập đầy đủ họ và tên.';
  if (!/^\d{10}$/.test(f.mssv || '')) errors.mssv = 'MSSV gồm 10 chữ số, in trên thẻ sinh viên.';
  if (!f.class_name) errors.class_name = 'Nhập lớp sinh hoạt (VD: 24SCD).';
  if (!f.faculty) errors.faculty = 'Chọn khoa của bạn.';
  if (!/^0\d{9}$/.test(f.phone || '')) errors.phone = 'Số điện thoại gồm 10 số, bắt đầu bằng 0.';
  if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) errors.email = 'Email chưa đúng định dạng.';
  const key = validateVehicle(f, errors);
  if (!f.password || f.password.length < 6) errors.password = 'Mật khẩu tối thiểu 6 ký tự.';
  if (f.password !== f.password2) errors.password2 = 'Mật khẩu nhập lại không khớp.';
  if (!f.agree) errors.agree = 'Bạn cần đồng ý với quy định để gửi đăng ký.';
  f.otp_channel = f.otp_channel === 'email' ? 'email' : 'sms';
  f.card_kind = f.card_kind === 'rfid' ? 'rfid' : 'student';
  const domain = getSettings().school_email_domain;
  if (f.otp_channel === 'email' && !errors.email && !new RegExp(`@${domain.replace(/\./g, '\\.')}$`, 'i').test(f.email || '')) {
    errors.email = `Nhận mã qua email thì cần email nhà trường (…@${domain}).`;
  }

  if (!errors.mssv && one('SELECT id FROM students WHERE mssv=?', f.mssv)) {
    errors.mssv = 'MSSV này đã có tài khoản. Vui lòng đăng nhập để xem hồ sơ.';
  }
  if (!errors.plate && key !== 'XEDAP' &&
      one(`SELECT id FROM registrations WHERE plate_key=? AND status IN ('pending','approved','active')`, key)) {
    errors.plate = 'Biển số này đang được đăng ký vé tháng bởi sinh viên khác.';
  }

  if (Object.keys(errors).length) {
    delete f.password; delete f.password2;
    return res.status(400).render('public/register', { title: 'Đăng ký vé tháng', form: f, errors, FACULTIES, VEHICLE_TYPES });
  }

  // Chưa tạo tài khoản ngay: gửi mã OTP (mô phỏng) để xác nhận số điện thoại / email trước
  const pwHash = bcrypt.hashSync(f.password, 10);
  delete f.password; delete f.password2;
  req.session.pendingReg = { f, key, pwHash, attempts: 0, sends: 0 };
  sendOtp(req.session.pendingReg, f.otp_channel);
  res.redirect('/dang-ky/xac-nhan');
});

// ---------- Xác nhận OTP khi đăng ký (mô phỏng, không gửi SMS / email thật) ----------
const OTP_TTL = 5 * 60 * 1000;     // mã có hiệu lực 5 phút
const OTP_RESEND = 60 * 1000;      // chờ 60 giây mới được gửi lại
const OTP_MAX_TRIES = 5;           // nhập sai quá 5 lần phải lấy mã mới
const OTP_MAX_SENDS = 5;           // tối đa 5 lần gửi cho một phiếu

function sendOtp(p, channel) {
  p.channel = channel;
  p.target = channel === 'email' ? p.f.email : p.f.phone;
  p.otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  p.sentAt = Date.now();
  p.expiresAt = p.sentAt + OTP_TTL;
  p.attempts = 0;
  p.sends += 1;
  console.log(`[OTP mô phỏng] ${channel === 'email' ? 'Email' : 'SMS'} tới ${p.target}: ${p.otp}`);
}

const maskTarget = (p) => (p.channel === 'email'
  ? p.target.replace(/^(.{2}).*(@.*)$/, '$1•••$2')
  : `${p.target.slice(0, 3)} •••• ${p.target.slice(-3)}`);

function renderOtp(req, res, error = null, status = 200) {
  const p = req.session.pendingReg;
  const domain = getSettings().school_email_domain;
  res.status(status).render('public/otp', {
    title: 'Xác nhận mã OTP', p, error, masked: maskTarget(p),
    expiresIn: Math.max(0, Math.round((p.expiresAt - Date.now()) / 1000)),
    resendIn: Math.max(0, Math.round((p.sentAt + OTP_RESEND - Date.now()) / 1000)),
    triesLeft: OTP_MAX_TRIES - p.attempts, sendsLeft: OTP_MAX_SENDS - p.sends,
    canEmail: !!p.f.email && new RegExp(`@${domain.replace(/\./g, '\\.')}$`, 'i').test(p.f.email), domain,
  });
}

router.get('/dang-ky/xac-nhan', (req, res) => {
  if (!req.session.pendingReg) return res.redirect('/dang-ky');
  renderOtp(req, res);
});

router.post('/dang-ky/xac-nhan', (req, res) => {
  const p = req.session.pendingReg;
  if (!p) return res.redirect('/dang-ky');
  const code = String(req.body.code || '').replace(/\D/g, '');
  if (Date.now() > p.expiresAt) return renderOtp(req, res, 'Mã đã hết hạn. Bấm "Gửi lại mã" để nhận mã mới.', 400);
  if (p.attempts >= OTP_MAX_TRIES) return renderOtp(req, res, 'Bạn đã nhập sai quá 5 lần. Hãy gửi lại mã mới.', 400);
  if (code !== p.otp) {
    p.attempts += 1;
    const left = OTP_MAX_TRIES - p.attempts;
    return renderOtp(req, res, left > 0 ? `Mã không đúng. Còn ${left} lần thử.` : 'Bạn đã nhập sai quá 5 lần. Hãy gửi lại mã mới.', 400);
  }

  // Đúng mã: kiểm tra lại MSSV / biển số (có thể đã có người đăng ký trong lúc chờ) rồi mới tạo tài khoản
  const { f, key } = p;
  const errors = {};
  if (one('SELECT id FROM students WHERE mssv=?', f.mssv)) errors.mssv = 'MSSV này đã có tài khoản. Vui lòng đăng nhập để xem hồ sơ.';
  if (key !== 'XEDAP' && one(`SELECT id FROM registrations WHERE plate_key=? AND status IN ('pending','approved','active')`, key)) {
    errors.plate = 'Biển số này đang được đăng ký vé tháng bởi sinh viên khác.';
  }
  if (Object.keys(errors).length) {
    delete req.session.pendingReg;
    return res.status(409).render('public/register', { title: 'Đăng ký vé tháng', form: f, errors, FACULTIES, VEHICLE_TYPES });
  }
  const now = nowStr();
  const studentId = run(
    `INSERT INTO students(mssv, full_name, class_name, faculty, phone, email, password_hash, created_at, verified_via, verified_at, last_login_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    f.mssv, f.full_name.toUpperCase(), f.class_name.toUpperCase(), f.faculty, f.phone, f.email || null, p.pwHash, now, p.channel, now, now
  ).lastInsertRowid;
  run(
    `INSERT INTO registrations(student_id, plate, plate_key, vehicle_type, vehicle_desc, card_kind, status, created_at) VALUES (?,?,?,?,?,?, 'pending', ?)`,
    studentId, key === 'XEDAP' ? 'Không biển số' : formatPlate(f.plate), key, f.vehicle_type, f.vehicle_desc || null, f.card_kind === 'rfid' ? 'rfid' : 'student', now
  );
  delete req.session.pendingReg;
  req.session.user = { role: 'student', id: Number(studentId), name: f.full_name.toUpperCase(), mssv: f.mssv };
  req.flash('success', `Đã xác nhận ${p.channel === 'email' ? 'email' : 'số điện thoại'} và gửi hồ sơ. Hồ sơ đang chờ Bộ phận quản lý nhà xe duyệt.`);
  res.redirect('/sinh-vien');
});

// Gửi lại mã (có thể đổi kênh SMS / email)
router.post('/dang-ky/gui-lai', (req, res) => {
  const p = req.session.pendingReg;
  if (!p) return res.redirect('/dang-ky');
  const domain = getSettings().school_email_domain;
  const want = req.body.channel === 'email' && p.f.email && new RegExp(`@${domain.replace(/\./g, '\\.')}$`, 'i').test(p.f.email) ? 'email' : (req.body.channel === 'sms' ? 'sms' : p.channel);
  const switching = want !== p.channel;
  if (p.sends >= OTP_MAX_SENDS) req.flash('danger', 'Đã gửi mã quá 5 lần. Vui lòng điền lại phiếu đăng ký.');
  else if (!switching && Date.now() - p.sentAt < OTP_RESEND) req.flash('warning', 'Vui lòng chờ hết 60 giây rồi gửi lại mã.');
  else {
    sendOtp(p, want);
    req.flash('success', `Đã gửi mã mới qua ${want === 'email' ? 'email' : 'SMS'}.`);
  }
  res.redirect('/dang-ky/xac-nhan');
});

// Quay lại sửa phiếu (giữ thông tin đã nhập, trừ mật khẩu)
router.get('/dang-ky/sua', (req, res) => {
  const p = req.session.pendingReg;
  if (!p) return res.redirect('/dang-ky');
  res.render('public/register', { title: 'Đăng ký vé tháng', form: p.f, errors: {}, FACULTIES, VEHICLE_TYPES, editing: true });
});

router.get('/dang-nhap', (req, res) => {
  if (req.session.user && req.session.user.role === 'student') return res.redirect('/sinh-vien');
  res.render('public/login', { title: 'Đăng nhập sinh viên', mssv: '', error: null });
});

router.post('/dang-nhap', (req, res) => {
  const mssv = (req.body.mssv || '').trim();
  const st = one('SELECT * FROM students WHERE mssv=?', mssv);
  if (!st || !bcrypt.compareSync(req.body.password || '', st.password_hash)) {
    return res.status(401).render('public/login', { title: 'Đăng nhập sinh viên', mssv, error: 'MSSV hoặc mật khẩu không đúng.' });
  }
  if (st.locked) {
    return res.status(403).render('public/login', { title: 'Đăng nhập sinh viên', mssv, error: 'Tài khoản đã bị khoá. Liên hệ Bộ phận quản lý nhà xe để được mở lại.' });
  }
  run('UPDATE students SET last_login_at=? WHERE id=?', nowStr(), st.id);
  req.session.user = { role: 'student', id: st.id, name: st.full_name, mssv: st.mssv };
  res.redirect('/sinh-vien');
});

router.get('/dang-xuat', (req, res) => {
  const wasStaff = req.session.user && req.session.user.role !== 'student';
  req.session.destroy(() => res.redirect(wasStaff ? '/quan-tri/dang-nhap' : '/'));
});

// Tra cứu nhanh tình trạng vé bằng MSSV + biển số (không cần đăng nhập, ẩn bớt thông tin cá nhân)
router.get('/tra-cuu', (req, res) => {
  const mssv = (req.query.mssv || '').trim();
  const plate = (req.query.plate || '').trim();
  let result = null, searched = false;
  if (mssv || plate) {
    searched = true;
    const st = one('SELECT * FROM students WHERE mssv=?', mssv);
    if (st) {
      const reg = latestForStudent(st.id);
      if (reg && (reg.plate_key === plateKey(plate) || (reg.plate_key === 'XEDAP' && !plate))) {
        const name = st.full_name.split(' ');
        result = {
          name: name.map((w, i) => (i === name.length - 1 ? w : w[0] + '.')).join(' '),
          mssv: st.mssv, plate: reg.plate, reg, state: ticketState(reg, res.locals.settings.expiring_days),
        };
      }
    }
  }
  res.render('public/lookup', { title: 'Tra cứu vé tháng', mssv, plate, result, searched });
});

module.exports = router;
