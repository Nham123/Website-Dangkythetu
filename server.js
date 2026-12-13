// Máy chủ website: đăng ký vé tháng & kiểm soát xe ra vào bằng thẻ từ RFID
// Chạy: npm start  →  mở http://localhost:3000
const express = require('express');
const PROJECT = require('./src/project');
const session = require('express-session');
const path = require('path');
const crypto = require('crypto');

const { one, getSettings } = require('./src/db');
const utils = require('./src/utils');

// Logo: nếu có file public/img/logo-ued.png thì dùng, không thì dùng biểu tượng tạm
const fs = require('fs');
const LOGO_FILE = path.join(__dirname, 'public/img/logo-ued.png');
const LOGO = () => (fs.existsSync(LOGO_FILE) ? '/img/logo-ued.png' : '/img/emblem.svg');

// Gắn phiên bản (thời điểm sửa file) vào đường dẫn CSS/JS: /css/ued.css → /css/ued.css?v=m4x9k2.
// File đổi thì đường dẫn đổi, trình duyệt và Cloudflare tải bản mới thay vì dùng bản cũ đã lưu.
const asset = (p) => {
  try { return `${p}?v=${Math.floor(fs.statSync(path.join(__dirname, 'public', p)).mtimeMs).toString(36)}`; } catch { return p; }
};

const app = express();
const PORT = process.env.PORT || 3000;

// Website chạy sau Cloudflare Tunnel (cloudflared trên cùng máy): tin header X-Forwarded-* từ 127.0.0.1
// để req.protocol là https và req.ip là IP thật của người dùng.
app.set('trust proxy', 'loopback');
app.locals.asset = asset; // dùng được trong mọi trang, kể cả trang báo lỗi

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use((req, res, next) => { if (!req.body) req.body = {}; next(); }); // form rỗng (VD nút "Duyệt") vẫn có req.body
app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/bootstrap', express.static(path.join(__dirname, 'node_modules/bootstrap/dist')));
app.use('/vendor/bootstrap-icons', express.static(path.join(__dirname, 'node_modules/bootstrap-icons/font')));
app.use('/vendor/chartjs', express.static(path.join(__dirname, 'node_modules/chart.js/dist')));

app.use(session({
  secret: process.env.SESSION_SECRET || crypto.randomBytes(24).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 8 * 3600 * 1000 },
}));

// Biến dùng chung cho mọi trang
app.use((req, res, next) => {
  // Tài khoản bị quản lý khoá (hoặc đã xoá) thì đăng xuất ngay ở lần tải trang kế tiếp
  const su = req.session.user;
  if (su) {
    const row = su.role === 'student' ? one('SELECT locked FROM students WHERE id=?', su.id) : one('SELECT locked FROM staff WHERE id=?', su.id);
    if (!row || row.locked) {
      delete req.session.user;
      req.session.flash = { type: 'danger', msg: 'Tài khoản đã bị khoá hoặc không còn tồn tại. Liên hệ Bộ phận quản lý nhà xe.' };
    }
  }
  res.locals.u = utils;
  res.locals.user = req.session.user || null;
  res.locals.settings = getSettings();
  res.locals.path = req.originalUrl.split('?')[0];
  res.locals.logo = LOGO();
  res.locals.project = PROJECT;
  res.locals.baseUrl = `${req.protocol}://${req.get('host')}`;
  res.locals.area = 'public';
  // Số đếm hiển thị trên sidebar khu nhân viên
  const u = req.session.user;
  if (u && u.role !== 'student') {
    res.locals.navCounts = one(`SELECT
      (SELECT COUNT(*) FROM registrations WHERE status IN ('pending','approved')) AS waiting,
      (SELECT COUNT(*) FROM incidents WHERE status='open') AS openIncidents,
      (SELECT COUNT(*) FROM parking_sessions WHERE time_out IS NULL) AS inLot,
      (SELECT COUNT(*) FROM contact_messages WHERE status='new') AS newContacts`);
  }
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  req.flash = (type, msg) => { req.session.flash = { type, msg }; };
  next();
});

app.use('/', require('./src/routes/public'));
app.use('/sinh-vien', require('./src/routes/student'));
app.use('/', require('./src/routes/gate'));
app.use('/quan-tri', require('./src/routes/admin'));

app.use((req, res) => res.status(404).render('public/message', {
  title: 'Không tìm thấy trang', icon: 'signpost-split', heading: 'Không tìm thấy trang', text: 'Đường dẫn không tồn tại.',
}));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('public/message', {
    title: 'Có lỗi xảy ra', icon: 'exclamation-triangle', heading: 'Có lỗi xảy ra', text: err.message,
  });
});

app.listen(PORT, () => {
  // Địa chỉ IP trong mạng Wi-Fi: dùng cho điện thoại sinh viên và ESP32 truy cập vào laptop
  const lan = Object.values(require('os').networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log(`\nWebsite nhà xe RFID đang chạy:`);
  console.log(`  Sinh viên đăng ký : http://localhost:${PORT}`);
  console.log(`  Cổng bảo vệ       : http://localhost:${PORT}/bao-ve`);
  console.log(`  Quản lý           : http://localhost:${PORT}/quan-tri`);
  lan.forEach((ip) => console.log(`  Trong mạng Wi-Fi  : http://${ip}:${PORT}   (điện thoại / ESP32 dùng địa chỉ này)`));
  console.log('');
});
