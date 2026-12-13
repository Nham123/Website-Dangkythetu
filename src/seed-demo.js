// Tạo dữ liệu mẫu để demo (sinh viên giả, không phải người thật).
// Chạy: npm run seed:demo   (thêm --force để chạy cả khi đã có dữ liệu)
const bcrypt = require('bcryptjs');
const { one, run, tx } = require('./db');
const U = require('./utils');

if (one('SELECT COUNT(*) n FROM students').n > 0 && !process.argv.includes('--force')) {
  console.log('CSDL đã có sinh viên. Dùng "npm run reset" để xoá hết rồi chạy lại, hoặc thêm --force.');
  process.exit(0);
}

// Bộ sinh số ngẫu nhiên cố định để lần nào chạy cũng ra dữ liệu giống nhau
let seed = 20261213;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

const HO = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Võ', 'Đặng', 'Đỗ', 'Ngô', 'Dương', 'Hồ'];
const DEM = ['Thị', 'Văn', 'Minh', 'Ngọc', 'Thanh', 'Hữu', 'Quốc', 'Bảo', 'Gia', 'Khánh'];
const TEN = ['An', 'Bình', 'Châu', 'Dung', 'Giang', 'Hà', 'Hải', 'Khoa', 'Linh', 'Mai', 'Nam', 'Ngân', 'Phúc', 'Quân', 'Tâm', 'Trang', 'Tú', 'Uyên', 'Vy', 'Yến', 'Long', 'My'];
const CLASSES = [['23CNTT1', 'Khoa Tin học'], ['24ST', 'Khoa Toán'], ['22SNV', 'Khoa Ngữ văn'], ['24SCD', 'Khoa Sử – Địa – Chính trị'],
  ['23SMN', 'Khoa Giáo dục Mầm non'], ['24STH2', 'Khoa Giáo dục Tiểu học'], ['23SHH', 'Khoa Hóa học'], ['22CTL', 'Khoa Tâm lý – Giáo dục'], ['24SVL', 'Khoa Vật lý']];
const DESCS = ['Wave Alpha đỏ', 'Vision trắng', 'Air Blade đen', 'Sirius xanh', 'Lead bạc', 'Exciter xanh GP', 'Future nâu', 'Janus hồng'];

const today = U.todayStr();
const now = new Date();
const pw = bcrypt.hashSync('sv123456', 8);
const ADMIN = one(`SELECT id FROM staff WHERE role='admin' LIMIT 1`);
const adminId = ADMIN ? ADMIN.id : null;
const at = (dateStr, h, m, s = ri(0, 59)) => `${dateStr} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
const isPast = (ts) => U.parseLocal(ts) <= now;
const uid = () => Array.from({ length: 4 }, () => ri(0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();
const plate = () => `${pick(['43', '43', '43', '92', '75', '74'])}${pick(['B1', 'C1', 'D1', 'E1', 'F1', 'K1', 'H1'])}-${ri(100, 999)}.${String(ri(0, 99)).padStart(2, '0')}`;

// Kế hoạch: trạng thái hồ sơ cho từng sinh viên
const plan = [
  ...Array(18).fill('normal'), 'expiring', 'expiring', 'expired', 'expired', 'lost',
  'pending', 'pending', 'pending', 'approved', 'approved', 'rejected', 'cancelled',
];

const regs = [];
tx(() => {
  plan.forEach((kind, i) => {
    const [cls, fac] = pick(CLASSES);
    const name = `${pick(HO)} ${pick(DEM)} ${pick(TEN)}`.toUpperCase();
    const mssv = `31${ri(60, 70)}${pick(['22', '23', '24'])}${String(4000 + i).padStart(4, '0')}`;
    const p = plate();
    const created = U.addDays(today, -ri(1, 3));
    const sid = run(`INSERT INTO students(mssv, full_name, class_name, faculty, phone, email, password_hash, created_at) VALUES (?,?,?,?,?,?,?,?)`,
      mssv, name, cls, fac, `09${ri(10000000, 99999999)}`, null, pw, at(created, 8, ri(0, 59))).lastInsertRowid;

    if (['pending', 'approved', 'rejected'].includes(kind)) {
      run(`INSERT INTO registrations(student_id, plate, plate_key, vehicle_type, vehicle_desc, status, note, created_at, reviewed_at, reviewed_by) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        sid, p, U.plateKey(p), 'Xe máy', pick(DESCS), kind, kind === 'rejected' ? 'MSSV không khớp danh sách sinh viên' : null,
        at(U.addDays(today, -ri(0, 2)), ri(7, 20), ri(0, 59)), kind === 'pending' ? null : at(today, 8, 5), kind === 'pending' ? null : adminId);
      return;
    }

    // Vé tháng đã kích hoạt: chọn hạn vé, số tháng đã đóng, suy ra ngày nhận thẻ
    let target;
    if (kind === 'expiring') target = U.addDays(today, ri(0, 2));
    else if (kind === 'expired' || kind === 'cancelled') target = U.addDays(today, -ri(2, 6));
    else target = U.addDays(today, ri(5, 27));
    const n = ri(1, 3);
    const issued = U.addMonths(target, -n);
    const regCreated = U.addDays(issued, -ri(1, 3));
    const rid = run(`INSERT INTO registrations(student_id, plate, plate_key, vehicle_type, vehicle_desc, status, expires_on, created_at, reviewed_at, reviewed_by) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      sid, p, U.plateKey(p), pick(['Xe máy', 'Xe máy', 'Xe máy', 'Xe máy điện']), pick(DESCS), kind === 'cancelled' ? 'cancelled' : 'active',
      target, at(regCreated, ri(7, 20), ri(0, 59)), at(U.addDays(regCreated, 1), 9, 0), adminId).lastInsertRowid;
    const cardUid = uid();
    const issuedTs = at(issued, ri(7, 16), ri(0, 59));
    const cid = run(`INSERT INTO cards(uid, registration_id, status, issued_at, issued_by) VALUES (?,?, 'active', ?, ?)`, cardUid, rid, issuedTs, adminId).lastInsertRowid;
    run(`INSERT INTO payments(registration_id, type, amount, method, note, created_by, created_at) VALUES (?, 'deposit', 50000, ?, 'Cọc thẻ từ khi nhận thẻ', ?, ?)`,
      rid, pick(['tien_mat', 'chuyen_khoan']), adminId, issuedTs);
    let exp = null;
    for (let k = 1; k <= n; k++) {
      const after = U.addMonths(issued, k);
      const payDate = k === 1 ? issuedTs : at(U.addDays(U.addMonths(issued, k - 1), -ri(0, 2)), ri(7, 16), ri(0, 59));
      run(`INSERT INTO payments(registration_id, type, amount, months, expires_before, expires_after, method, note, created_by, created_at) VALUES (?, 'monthly', 40000, 1, ?, ?, ?, ?, ?, ?)`,
        rid, exp, after, pick(['tien_mat', 'chuyen_khoan']), k === 1 ? 'Phí tháng đầu tiên' : 'Gia hạn 1 tháng', adminId, payDate);
      exp = after;
    }
    if (kind === 'cancelled') {
      const ts = at(U.addDays(target, 1), 10, 15);
      run(`UPDATE cards SET status='returned', closed_at=?, close_reason='Sinh viên trả thẻ' WHERE id=?`, ts, cid);
      run(`INSERT INTO payments(registration_id, type, amount, method, note, created_by, created_at) VALUES (?, 'refund', -50000, 'tien_mat', 'Hoàn cọc khi trả thẻ', ?, ?)`, rid, adminId, ts);
      run(`UPDATE registrations SET note='Đã trả thẻ' WHERE id=?`, rid);
    }
    if (kind === 'lost') {
      const ts = at(U.addDays(today, -2), 18, 40);
      run(`UPDATE cards SET status='locked', closed_at=?, close_reason='Sinh viên báo mất thẻ qua website' WHERE id=?`, ts, cid);
      run(`INSERT INTO incidents(type, registration_id, uid, description, status, created_by_role, created_by, created_at) VALUES ('lost_card', ?, ?, ?, 'open', 'student', ?, ?)`,
        rid, cardUid, `Sinh viên báo mất thẻ qua website. Thẻ ${cardUid} đã bị khoá, chờ cấp thẻ mới.`, sid, ts);
    }
    regs.push({ rid, cid, cardUid, kind, issued, target, lockedAt: kind === 'lost' ? U.addDays(today, -2) : null });
  });

  // Lượt ra vào 14 ngày gần nhất, tập trung vào các khung giờ cao điểm
  const logScan = (u, gate, result, action, reason, rid, sesId, ts) =>
    run(`INSERT INTO scan_logs(uid, gate, source, result, action, reason, registration_id, session_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      u, gate, 'cổng web', result, action, reason, rid, sesId, ts);
  for (let d = 13; d >= 0; d--) {
    const day = U.addDays(today, -d);
    const dow = U.parseLocal(day).getDay();
    if (dow === 0) continue; // Chủ nhật nghỉ
    for (const r of regs) {
      if (day < r.issued || r.kind === 'cancelled' && day > r.target) continue;
      if (r.lockedAt && day >= r.lockedAt) continue;
      const expired = day > r.target;
      if (rnd() > (dow === 6 ? 0.3 : 0.8)) continue;
      const morning = rnd() < 0.65;
      const tIn = morning ? at(day, 6, ri(35, 59)) : at(day, 12, ri(30, 59));
      const tIn2 = rnd() < 0.5 ? tIn : (morning ? at(day, 7, ri(0, 20)) : at(day, 13, ri(0, 15)));
      if (!isPast(tIn2)) continue;
      if (expired) {
        logScan(r.cardUid, 'in', 'denied', null, 'Vé tháng đã hết hạn', r.rid, null, tIn2);
        continue;
      }
      const tOut = morning ? at(day, rnd() < 0.6 ? 11 : 12, ri(0, 40)) : at(day, 16, ri(40, 59));
      const tOut2 = rnd() < 0.5 ? tOut : (morning ? at(day, 12, ri(30, 45)) : at(day, 17, ri(0, 30)));
      const out = isPast(tOut2) ? tOut2 : null;
      const sesId = run(`INSERT INTO parking_sessions(registration_id, card_id, time_in, time_out) VALUES (?,?,?,?)`, r.rid, r.cid, tIn2, out).lastInsertRowid;
      logScan(r.cardUid, 'in', 'ok', 'in', null, r.rid, sesId, tIn2);
      if (rnd() < 0.05) logScan(r.cardUid, 'in', 'ignored', null, 'Quẹt lặp sau 3 giây', null, null, tIn2.slice(0, 17) + '59');
      if (out) logScan(r.cardUid, 'out', 'ok', 'out', null, r.rid, sesId, out);
    }
    // Vài thẻ lạ (sinh viên đi nhầm làn)
    if (dow !== 0 && rnd() < 0.6) {
      const ts = at(day, 7, ri(0, 10));
      if (isPast(ts)) logScan(uid(), 'in', 'denied', null, 'Thẻ chưa đăng ký', null, null, ts);
    }
  }

  // Một số tình huống phát sinh để demo
  const actives = regs.filter((r) => r.kind === 'normal');
  const d1 = U.addDays(today, -3), d2 = U.addDays(today, -5), d3 = U.addDays(today, -1);
  run(`INSERT INTO parking_sessions(registration_id, time_in, time_out, in_manual, note) VALUES (?,?,?,1,'Quên thẻ')`, actives[0].rid, at(d1, 6, 52), at(d1, 11, 20));
  run(`INSERT INTO incidents(type, registration_id, description, status, created_by_role, created_by, created_at, resolved_at, resolution) VALUES ('forgot_card', ?, 'Cho xe vào thủ công. Đã kiểm tra thẻ sinh viên.', 'resolved', 'staff', ?, ?, ?, 'Bảo vệ đã xác minh và cho qua thủ công')`,
    actives[0].rid, adminId, at(d1, 6, 52), at(d1, 6, 52));
  run(`INSERT INTO incidents(type, registration_id, description, status, created_by_role, created_by, created_at) VALUES ('plate_mismatch', ?, 'Biển số thực tế: 43C1-555.21 – sinh viên mượn xe người nhà', 'open', 'staff', ?, ?)`,
    actives[1].rid, adminId, at(d3, 17, 8));
  run(`INSERT INTO incidents(type, registration_id, description, status, created_by_role, created_by, created_at, resolved_at, resolution) VALUES ('reader_error', NULL, 'Đầu đọc cổng vào không nhận thẻ khoảng 5 phút', 'resolved', 'staff', ?, ?, ?, 'Cắm lại cáp USB, hoạt động bình thường')`,
    adminId, at(d2, 7, 2), at(d2, 7, 9));

  // Thử nghiệm bấm giờ mẫu (thay bằng số liệu đo thật khi nhóm thử nghiệm)
  for (let i = 0; i < 12; i++) {
    const ts = at(U.addDays(today, -4), 7, 10 + i);
    run(`INSERT INTO trial_timings(lane, action, seconds, note, created_at) VALUES ('the_tu', ?, ?, 'Dữ liệu mẫu', ?)`, i % 2 ? 'ra' : 'vao', +(2.5 + rnd() * 3.5).toFixed(1), ts);
    run(`INSERT INTO trial_timings(lane, action, seconds, note, created_at) VALUES ('ve_giay', ?, ?, 'Dữ liệu mẫu', ?)`, i % 2 ? 'ra' : 'vao', +(9 + rnd() * 12).toFixed(1), ts);
  }
});

console.log(`Đã tạo ${plan.length} sinh viên mẫu, kèm thẻ, thanh toán và lượt ra vào 14 ngày gần nhất.`);
console.log('Mật khẩu của mọi sinh viên mẫu xem trong README.md.');
