// Tạo NHIỀU dữ liệu mẫu để demo báo cáo, biểu đồ, phân trang (sinh viên giả, không phải người thật).
// Chạy: npm run reset && npm run seed:large
// Tuỳ chọn: --students=400 (số sinh viên)  --days=90 (số ngày lịch sử ra vào)  --force (chạy cả khi đã có dữ liệu)
const bcrypt = require('bcryptjs');
const { db, one, run, tx } = require('./db');
const U = require('./utils');

const arg = (name, def) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  const v = a ? Number(a.split('=')[1]) : def;
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : def;
};
const N_STUDENTS = arg('students', 400);
const N_DAYS = arg('days', 90);

if (one('SELECT COUNT(*) n FROM students').n > 0 && !process.argv.includes('--force')) {
  console.log('CSDL đã có sinh viên. Dùng "npm run reset" để xoá hết rồi chạy lại, hoặc thêm --force.');
  process.exit(0);
}

// Bộ sinh số ngẫu nhiên cố định để lần nào chạy cũng ra dữ liệu giống nhau
// (mulberry32: các số liên tiếp không tương quan, nên tỉ lệ các tình huống hiếm đúng như đặt)
let seed = 20261213;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const chance = (p) => rnd() < p;

const HO = ['Nguyễn', 'Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Võ', 'Phan', 'Đặng', 'Bùi', 'Đỗ', 'Ngô', 'Dương', 'Hồ', 'Lý', 'Trương', 'Đoàn', 'Lương', 'Mai'];
const DEM = ['Thị', 'Văn', 'Minh', 'Ngọc', 'Thanh', 'Hữu', 'Quốc', 'Bảo', 'Gia', 'Khánh', 'Thu', 'Hoài', 'Anh', 'Đức', 'Phương', 'Kim', 'Xuân', 'Như', 'Công', 'Tuấn'];
const TEN = ['An', 'Bình', 'Châu', 'Dung', 'Giang', 'Hà', 'Hải', 'Khoa', 'Linh', 'Mai', 'Nam', 'Ngân', 'Phúc', 'Quân', 'Tâm', 'Trang', 'Tú', 'Uyên',
  'Vy', 'Yến', 'Long', 'My', 'Hiếu', 'Huy', 'Nhi', 'Thảo', 'Trinh', 'Duy', 'Khang', 'Lộc', 'Hân', 'Nhung', 'Oanh', 'Sơn', 'Thắng', 'Việt', 'Hương', 'Loan'];
// Mã lớp theo khoa (khoá 22–25)
const FAC_CLASS = {
  'Khoa Toán': ['ST', 'CTUD'], 'Khoa Tin học': ['CNTT', 'SPTin'], 'Khoa Vật lý': ['SVL', 'CVL'], 'Khoa Hóa học': ['SHH', 'CHD'],
  'Khoa Sinh học – Môi trường': ['SSH', 'CQM'], 'Khoa Ngữ văn': ['SNV', 'CVH', 'CBC'], 'Khoa Sử – Địa – Chính trị': ['SCD', 'SLS', 'CDL'],
  'Khoa Tâm lý – Giáo dục': ['CTL', 'CTXH'], 'Khoa Giáo dục Tiểu học': ['STH'], 'Khoa Giáo dục Mầm non': ['SMN'],
};
const DESCS = ['Wave Alpha đỏ', 'Wave RSX xanh', 'Vision trắng', 'Vision đen nhám', 'Air Blade đen', 'Air Blade xám', 'Sirius xanh', 'Sirius đen',
  'Lead bạc', 'Exciter xanh GP', 'Future nâu', 'Janus hồng', 'Grande trắng', 'SH Mode xám', 'Winner X đỏ', 'Blade đen', 'Jupiter xanh', 'Cub 50 vàng'];
const E_DESCS = ['VinFast Evo200 trắng', 'VinFast Feliz xanh', 'Yadea G5 đen', 'Pega Cap A xám', 'Dibao Gogo hồng'];
const REJECT_NOTES = ['MSSV không khớp danh sách sinh viên', 'Biển số chưa đúng định dạng', 'Trùng hồ sơ đã đăng ký trước đó', 'Ảnh/thông tin xe không rõ, đề nghị đăng ký lại'];

const today = U.todayStr();
const now = new Date();
const pw = bcrypt.hashSync('sv123456', 8);
const START = U.addDays(today, -(N_DAYS - 1));

const pad = (n) => String(n).padStart(2, '0');
// Thời điểm ngẫu nhiên trong khoảng phút [a, b] của một ngày (a, b tính bằng phút từ 0h)
const atMin = (day, a, b) => { const m = ri(a, b); return `${day} ${pad(Math.floor(m / 60))}:${pad(m % 60)}:${pad(ri(0, 59))}`; };
const at = (day, h, m) => `${day} ${pad(h)}:${pad(m)}:${pad(ri(0, 59))}`;
const isPast = (ts) => U.parseLocal(ts) <= now;
const H = (h, m = 0) => h * 60 + m;
// Mốc thời gian rơi vào tương lai (giờ muộn hơn bây giờ của hôm nay) thì lùi về trước hiện tại
const past = (ts) => (isPast(ts) ? ts : U.nowStr(new Date(now.getTime() - ri(5, 180) * 60000)));

const usedUids = new Set();
const hex = (bytes) => Array.from({ length: bytes }, () => ri(0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();
// Thẻ từ nhà xe: UID 4 byte (không bắt đầu bằng 08, là dải mã ngẫu nhiên).
function newUid() {
  for (;;) {
    const u = hex(4);
    if (u.startsWith('08') || usedUids.has(u)) continue;
    usedUids.add(u);
    return u;
  }
}
const usedPlates = new Set();
function newPlate() {
  for (;;) {
    const p = `${pick(['43', '43', '43', '43', '92', '92', '75', '74', '73', '76', '47'])}${pick(['B1', 'C1', 'D1', 'E1', 'F1', 'K1', 'H1', 'G1', 'L1', 'AA'])}-${ri(100, 999)}.${pad(ri(0, 99))}`;
    if (!usedPlates.has(p)) { usedPlates.add(p); return p; }
  }
}

// ---------- Tài khoản nhân viên ----------
const ADMIN = one(`SELECT id FROM staff WHERE role='admin' LIMIT 1`);
const adminId = ADMIN ? ADMIN.id : null;
const guardHash = bcrypt.hashSync('baove123', 8);
for (const [u, name] of [['baove2', 'Bảo vệ ca sáng – Cổng A'], ['baove3', 'Bảo vệ ca chiều – Cổng B']]) {
  if (!one('SELECT id FROM staff WHERE username=?', u)) {
    run('INSERT INTO staff(username, password_hash, full_name, role, created_at) VALUES (?,?,?,?,?)', u, guardHash, name, 'guard', at(START, 7, 0));
  }
}
const guards = db.prepare(`SELECT id FROM staff WHERE role='guard'`).all().map((g) => g.id);
const guard = () => (guards.length ? pick(guards) : adminId);

// ---------- Câu lệnh dùng nhiều lần ----------
const S = {
  student: db.prepare(`INSERT INTO students(mssv, full_name, class_name, faculty, phone, email, password_hash, created_at, locked, last_login_at, verified_via, verified_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`),
  reg: db.prepare(`INSERT INTO registrations(student_id, plate, plate_key, vehicle_type, vehicle_desc, status, note, expires_on, created_at, reviewed_at, reviewed_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`),
  card: db.prepare(`INSERT INTO cards(uid, registration_id, status, issued_at, issued_by, closed_at, close_reason) VALUES (?,?,?,?,?,?,?)`),
  pay: db.prepare(`INSERT INTO payments(registration_id, type, amount, months, unit_price, expires_before, expires_after, method, note, created_by, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`),
  ses: db.prepare(`INSERT INTO parking_sessions(registration_id, card_id, time_in, time_out, in_manual, out_manual, plate_check, note) VALUES (?,?,?,?,?,?,?,?)`),
  scan: db.prepare(`INSERT INTO scan_logs(uid, gate, source, result, action, reason, registration_id, session_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)`),
  inc: db.prepare(`INSERT INTO incidents(type, registration_id, session_id, uid, description, status, created_by_role, created_by, created_at, resolved_at, resolution)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`),
};
const method = () => (chance(0.55) ? 'chuyen_khoan' : 'tien_mat');
const src = () => (chance(0.2) ? 'thiết bị ESP32' : 'cổng web');
const scan = (uid, gate, result, action, reason, rid, sesId, ts, source = src()) => S.scan.run(uid, gate, source, result, action, reason, rid, sesId, ts);
// Sự cố: ngày cũ thì đã xử lý, 3 ngày gần nhất còn một phần đang mở
function incident(type, rid, sesId, uid, desc, ts, resolution, role = 'staff') {
  const open = U.parseLocal(ts) > new Date(now.getTime() - 3 * 86400000) && chance(0.5);
  const doneAt = U.nowStr(new Date(U.parseLocal(ts).getTime() + ri(2, 90) * 60000));
  S.inc.run(type, rid, sesId, uid, desc, open ? 'open' : 'resolved', role, role === 'student' ? null : guard(), ts,
    open ? null : doneAt, open ? null : resolution);
}

// Kế hoạch trạng thái hồ sơ theo tỉ lệ
const PLAN = [
  // Không có bước trả thẻ: vé không gia hạn thì để hết hạn (cọc làm thẻ không hoàn lại, sinh viên giữ luôn thẻ)
  ['normal', 0.66], ['expiring', 0.06], ['expired', 0.10], ['lost', 0.02], ['reissued', 0.03],
  ['pending', 0.06], ['approved', 0.04], ['rejected', 0.03],
];
function kindFor() {
  let x = rnd();
  for (const [k, p] of PLAN) { if ((x -= p) < 0) return k; }
  return 'normal';
}

const regs = [];
let counts = {};
tx(() => {
  // ---------- Sinh viên, hồ sơ, thẻ, thanh toán ----------
  for (let i = 0; i < N_STUDENTS; i++) {
    const kind = kindFor();
    counts[kind] = (counts[kind] || 0) + 1;
    const fac = pick(Object.keys(FAC_CLASS));
    const yy = pick(['22', '23', '23', '24', '24', '25']);
    const cls = `${yy}${pick(FAC_CLASS[fac])}${chance(0.4) ? ri(1, 3) : ''}`;
    const name = `${pick(HO)} ${pick(DEM)} ${pick(TEN)}`.toUpperCase();
    const mssv = `31${ri(1, 9)}${yy}${String(1000 + i).padStart(4, '0')}`;
    const via = 'email'; // OTP chỉ gửi qua email nhà trường
    const plate = newPlate();
    const vType = chance(0.85) ? 'Xe máy' : chance(0.7) ? 'Xe máy điện' : 'Xe đạp điện';
    const desc = vType === 'Xe máy' ? pick(DESCS) : pick(E_DESCS);

    // Chọn hạn vé và ngày nhận thẻ
    let target, issued, n;
    if (['pending', 'approved', 'rejected'].includes(kind)) {
      issued = null;
    } else {
      if (kind === 'expiring') target = U.addDays(today, ri(0, 3));
      else if (kind === 'expired' || kind === 'cancelled') target = U.addDays(today, -ri(2, 25));
      else target = U.addDays(today, ri(4, 30));
      // Thẻ bị mất phải được cấp ít nhất 2 tháng trước, để ngày báo mất nằm sau ngày nhận thẻ
      n = kind === 'lost' || kind === 'reissued' ? ri(2, 4) : ri(1, 4);
      issued = U.addMonths(target, -n);
    }
    const created = issued ? U.addDays(issued, -ri(2, 5)) : U.addDays(today, -ri(0, kind === 'pending' ? 4 : 10));
    const createdTs = past(atMin(created, H(7), H(22)));
    const locked = (kind === 'cancelled' || kind === 'rejected') && chance(0.15) ? 1 : 0;
    const lastLogin = kind === 'pending' || chance(0.2) ? null : past(atMin(U.addDays(today, -ri(0, 20)), H(6), H(22)));
    const sid = S.student.run(mssv, name, cls, fac, `0${pick(['9', '8', '3', '7'])}${ri(10000000, 99999999)}`,
      `${mssv}@ued.udn.vn`, pw, createdTs, locked,
      lastLogin && lastLogin < createdTs ? null : lastLogin, via, createdTs).lastInsertRowid;

    if (!issued) {
      // Duyệt/từ chối trong vòng 20 phút – 30 giờ sau khi nộp, nhưng không muộn hơn hiện tại
      let reviewed = null;
      if (kind !== 'pending') {
        const t = U.parseLocal(createdTs).getTime() + ri(20, 1800) * 60000;
        reviewed = t <= now.getTime() ? U.nowStr(new Date(t)) : U.nowStr(new Date(Math.max(U.parseLocal(createdTs).getTime() + 60000, now.getTime() - 60000)));
      }
      S.reg.run(sid, plate, U.plateKey(plate), vType, desc, kind, kind === 'rejected' ? pick(REJECT_NOTES) : null, null,
        createdTs, reviewed, kind === 'pending' ? null : adminId);
      continue;
    }

    const rid = S.reg.run(sid, plate, U.plateKey(plate), vType, desc, kind === 'cancelled' ? 'cancelled' : 'active', null, target,
      createdTs, atMin(U.addDays(created, 1), H(7, 30), H(16, 30)), adminId).lastInsertRowid;
    const issuedTs = atMin(issued, H(7), H(16, 30));
    const uid = newUid();
    const cid = S.card.run(uid, rid, 'active', issuedTs, adminId, null, null).lastInsertRowid;
    S.pay.run(rid, 'deposit', 50000, 0, null, null, null, method(), 'Cọc làm thẻ (không hoàn lại)', adminId, issuedTs);

    // Phí tháng: tháng đầu khi nhận thẻ, sau đó gia hạn (đôi khi đóng 2 tháng một lần)
    let exp = null, k = 0;
    while (k < n) {
      const m = k > 0 && n - k >= 2 && chance(0.25) ? 2 : 1;
      const after = U.addMonths(issued, k + m);
      const payTs = k === 0 ? issuedTs : atMin(U.addDays(U.addMonths(issued, k), -ri(0, 3)), H(7), H(17));
      S.pay.run(rid, 'monthly', 40000 * m, m, 40000, exp, after, method(),
        k === 0 ? 'Phí tháng đầu tiên' : `Gia hạn ${m} tháng`, adminId, payTs);
      exp = after; k += m;
    }

    const r = { rid, sid, kind, issued, target, cards: [{ cid, uid, from: issued, to: null }], blockedFrom: null };

    if (kind === 'lost' || kind === 'reissued') {
      // Báo mất thẻ: lost = còn chờ cấp lại, reissued = đã cấp thẻ mới
      const lostDay = kind === 'lost' ? U.addDays(today, -ri(1, 4)) : U.addDays(today, -ri(6, Math.max(7, Math.min(40, N_DAYS - 5))));
      const lostDayOk = lostDay > issued ? lostDay : U.addDays(issued, 2);
      const ts = atMin(lostDayOk, H(17), H(22));
      db.prepare(`UPDATE cards SET status='locked', closed_at=?, close_reason='Sinh viên báo mất thẻ qua website' WHERE id=?`).run(ts, cid);
      r.cards[0].to = lostDayOk;
      if (kind === 'lost') {
        S.inc.run('lost_card', rid, null, uid, `Sinh viên báo mất thẻ qua website. Thẻ ${uid} đã bị khoá, chờ cấp thẻ mới.`,
          'open', 'student', sid, ts, null, null);
        r.blockedFrom = U.addDays(lostDayOk, 1);
      } else {
        const reDay = U.addDays(lostDayOk, ri(1, 3));
        const reTs = atMin(reDay, H(7, 30), H(16));
        const uid2 = newUid();
        const cid2 = S.card.run(uid2, rid, 'active', reTs, adminId, null, null).lastInsertRowid;
        S.pay.run(rid, 'deposit', 50000, 0, null, null, null, method(), 'Cọc làm thẻ mới (không hoàn lại)', adminId, reTs);

        S.inc.run('lost_card', rid, null, uid, `Sinh viên báo mất thẻ qua website. Thẻ ${uid} đã bị khoá.`, 'resolved', 'student', sid, ts,
          reTs, `Đã cấp thẻ mới ${uid2}`);
        r.cards.push({ cid: cid2, uid: uid2, from: reDay, to: null });
        r.gap = [U.addDays(lostDayOk, 1), U.addDays(reDay, -1)]; // không có thẻ: vào/ra thủ công
      }
    }
    regs.push(r);
  }

  // ---------- Lượt ra vào ----------
  let nSessions = 0;
  const lastOpen = new Map(); // rid → lượt chưa quẹt ra (để mô phỏng "không quẹt thẻ khi ra")
  const cardOn = (r, day) => r.cards.find((c) => day > c.from && (!c.to || day <= c.to));

  function enter(r, day, tIn, tOut, opts = {}) {
    if (!isPast(tIn)) return;
    const c = opts.manual ? null : cardOn(r, day);
    if (!opts.manual && !c) return;
    const expired = day > r.target;
    if (expired) {
      if (c && chance(0.35)) scan(c.uid, 'in', 'denied', null, 'Vé tháng đã hết hạn', r.rid, null, tIn);
      return;
    }
    // Lượt trước chưa quẹt ra: hệ thống tự đóng khi xe vào lại
    const prev = lastOpen.get(r.rid);
    if (prev) {
      db.prepare(`UPDATE parking_sessions SET time_out=?, note='Tự đóng: không quẹt thẻ khi ra' WHERE id=?`).run(tIn, prev.id);
      incident('missing_exit', r.rid, prev.id, c ? c.uid : null, `Lượt vào lúc ${prev.tIn} không có lượt ra. Hệ thống tự đóng khi xe vào lại.`, tIn,
        'Đã liên hệ sinh viên, xác nhận xe đã ra');
      lastOpen.delete(r.rid);
    }
    let out = tOut && isPast(tOut) ? tOut : null;
    const missing = out && !opts.manual && chance(0.004) && day < U.addDays(today, -1);
    if (missing) out = null;
    const mismatch = out && chance(0.004);
    const sesId = S.ses.run(r.rid, c ? c.cid : null, tIn, out, opts.manual ? 1 : 0, opts.manual && out ? 1 : 0,
      mismatch ? 'mismatch' : null, opts.manual ? opts.label : null).lastInsertRowid;
    nSessions++;
    if (missing) lastOpen.set(r.rid, { id: sesId, tIn });
    if (opts.manual) {
      scan(null, 'in', 'ok', 'in', opts.label, r.rid, sesId, tIn, 'manual');
      if (out) scan(null, 'out', 'ok', 'out', opts.label, r.rid, sesId, out, 'manual');
      incident(opts.type, r.rid, sesId, null, opts.desc, tIn, 'Bảo vệ đã xác minh giấy tờ và cho qua thủ công');
      return;
    }
    scan(c.uid, 'in', 'ok', 'in', null, r.rid, sesId, tIn);
    if (chance(0.04)) scan(c.uid, 'in', 'ignored', null, `Quẹt lặp sau ${ri(1, 12)} giây`, null, null, tIn.slice(0, 17) + '59');
    if (out) {
      scan(c.uid, 'out', 'ok', 'out', null, r.rid, sesId, out);
      if (mismatch) {
        incident('plate_mismatch', r.rid, sesId, c.uid, `Biển số thực tế: ${newPlate()} – ${pick(['sinh viên mượn xe người nhà', 'đi xe của bạn cùng phòng', 'xe mới mua chưa cập nhật'])}`,
          out, 'Đã đối chiếu giấy tờ xe, cho ra');
      }
    }
  }

  for (let d = N_DAYS - 1; d >= 0; d--) {
    const day = U.addDays(today, -d);
    const dow = U.parseLocal(day).getDay();
    const pAttend = dow === 0 ? 0.06 : dow === 6 ? 0.3 : 0.78;
    for (const r of regs) {
      if (day <= r.issued) continue;
      if (r.kind === 'cancelled' && day > r.target) continue;
      if (r.blockedFrom && day >= r.blockedFrom) {
        // Thẻ đã khoá: thỉnh thoảng vẫn quẹt nhầm thẻ cũ, hoặc vào thủ công
        if (chance(0.04) && dow !== 0) {
          const ts = atMin(day, H(6, 35), H(7, 15));
          if (isPast(ts)) {
            scan(r.cards[0].uid, 'in', 'denied', null, 'Thẻ đã bị khoá', r.rid, null, ts);
            incident('locked_card_used', r.rid, null, r.cards[0].uid, `Thẻ ${r.cards[0].uid} đã khoá (báo mất) nhưng được quẹt tại cổng vào.`, ts,
              'Đã xác minh đúng chủ thẻ, hướng dẫn làm thủ tục cấp lại');
          }
        }
        continue;
      }
      if (!chance(pAttend)) continue;
      const inGap = r.gap && day >= r.gap[0] && day <= r.gap[1];
      const shift = rnd();
      let tIn, tOut;
      if (shift < 0.55) { tIn = atMin(day, H(6, 30), H(7, 20)); tOut = chance(0.6) ? atMin(day, H(10, 50), H(11, 40)) : atMin(day, H(12, 10), H(12, 45)); }
      else if (shift < 0.85) { tIn = atMin(day, H(12, 25), H(13, 15)); tOut = atMin(day, H(16, 35), H(17, 40)); }
      else { tIn = atMin(day, H(6, 30), H(7, 20)); tOut = atMin(day, H(16, 35), H(17, 50)); }
      if (inGap || chance(0.005)) {
        const t = inGap ? 'lost_card' : pick(['forgot_card', 'forgot_card', 'card_error']);
        const label = { lost_card: 'Mất thẻ, chờ cấp lại', forgot_card: 'Quên thẻ', card_error: 'Thẻ không đọc được' }[t];
        enter(r, day, tIn, tOut, { manual: true, type: t, label, desc: `Cho xe vào thủ công (${label.toLowerCase()}). Đã kiểm tra thẻ sinh viên và biển số.` });
      } else {
        enter(r, day, tIn, tOut);
      }
      // Một số bạn quay lại học buổi tối
      if (chance(0.04) && dow !== 0) enter(r, day, atMin(day, H(18), H(19)), atMin(day, H(20, 30), H(21, 30)));
    }

    if (dow === 0) continue;
    // Thẻ lạ (sinh viên đi nhầm làn, thẻ chưa đăng ký)
    for (let k = ri(0, 4); k > 0; k--) {
      const ts = atMin(day, H(6, 40), H(13, 10));
      if (isPast(ts)) scan(hex(4), 'in', 'denied', null, 'Thẻ chưa đăng ký', null, null, ts);
    }
    // Sự cố thiết bị
    if (chance(0.08)) {
      const ts = atMin(day, H(6, 45), H(7, 30));
      if (isPast(ts)) incident('reader_error', null, null, null, `Đầu đọc cổng ${pick(['vào', 'ra'])} không nhận thẻ khoảng ${ri(3, 15)} phút`, ts,
        pick(['Cắm lại cáp USB, hoạt động bình thường', 'Khởi động lại máy tính cổng', 'Thay cáp USB dự phòng']));
    }
    if (chance(0.025)) {
      const ts = atMin(day, H(9), H(16));
      if (isPast(ts)) incident('power_outage', null, null, null, `Mất điện khu nhà xe ${ri(10, 40)} phút, chuyển sang ghi sổ tay`, ts,
        'Có điện lại, đã nhập bổ sung các lượt ghi tay');
    }
    if (chance(0.03)) {
      const ts = atMin(day, H(11), H(12, 30));
      const r = pick(regs);
      const c = r.cards[r.cards.length - 1];
      if (isPast(ts) && c) {
        scan(c.uid, 'out', 'denied', 'out', 'Không có lượt vào', r.rid, null, ts);
        incident('exit_without_entry', r.rid, null, c.uid, 'Quẹt thẻ ra nhưng không có lượt vào tương ứng.', ts, 'Đối chiếu biển số, cho ra thủ công');
      }
    }
  }
  // Lượt "không quẹt ra" còn treo ở ngày cũ: đóng vào cuối ngày đó
  for (const [rid, prev] of lastOpen) {
    db.prepare(`UPDATE parking_sessions SET time_out=?, out_manual=1, note='Bảo vệ đóng lượt cuối ngày' WHERE id=?`).run(prev.tIn.slice(0, 10) + ' 21:30:00', prev.id);
    incident('missing_exit', rid, prev.id, null, `Lượt vào lúc ${prev.tIn} không có lượt ra.`, prev.tIn.slice(0, 10) + ' 21:30:00', 'Bảo vệ kiểm tra bãi, xe đã ra');
  }
  counts.sessions = nSessions;

  // ---------- Thử nghiệm bấm giờ (Luồng 1 thẻ từ vs Luồng 2 vé giấy) ----------
  const ttm = db.prepare(`INSERT INTO trial_timings(lane, action, seconds, note, created_at) VALUES (?,?,?,?,?)`);
  for (let dd = 0; dd < 3; dd++) {
    const day = U.addDays(today, -(4 + dd * 2));
    for (let i = 0; i < 20; i++) {
      const ts = at(day, i < 10 ? 7 : 17, i * 2 + ri(0, 1));
      const act = i % 2 ? 'ra' : 'vao';
      ttm.run('the_tu', act, +(2.2 + rnd() * 3.8).toFixed(1), 'Dữ liệu mẫu', ts);
      ttm.run('ve_giay', act, +(8 + rnd() * 14).toFixed(1), 'Dữ liệu mẫu', ts);
    }
  }
});

const c = (sql) => one(sql).n;
console.log(`Đã tạo dữ liệu mẫu (${N_DAYS} ngày lịch sử):`);
console.log(`  Sinh viên        : ${c('SELECT COUNT(*) n FROM students')}`);
console.log(`  Hồ sơ theo trạng thái: ${Object.entries(counts).filter(([k]) => k !== 'sessions').map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`  Thẻ              : ${c('SELECT COUNT(*) n FROM cards')}`);
console.log(`  Khoản thu/chi    : ${c('SELECT COUNT(*) n FROM payments')}  (tổng ${U.fmtMoney(c('SELECT SUM(amount) n FROM payments'))})`);
console.log(`  Lượt gửi xe      : ${c('SELECT COUNT(*) n FROM parking_sessions')}  (đang trong bãi: ${c('SELECT COUNT(*) n FROM parking_sessions WHERE time_out IS NULL')})`);
console.log(`  Lượt quẹt thẻ    : ${c('SELECT COUNT(*) n FROM scan_logs')}`);
console.log(`  Sự cố            : ${c('SELECT COUNT(*) n FROM incidents')}  (đang mở: ${c(`SELECT COUNT(*) n FROM incidents WHERE status='open'`)})`);
console.log('Mật khẩu sinh viên mẫu: sv123456. Bảo vệ thêm: baove2, baove3 (mật khẩu baove123).');
