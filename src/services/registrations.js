// Nghiệp vụ hồ sơ vé tháng: duyệt, cấp thẻ, gia hạn, khoá thẻ, cấp lại.
// Cọc làm thẻ thu một lần khi cấp thẻ và KHÔNG hoàn lại; sinh viên giữ luôn thẻ, không có bước trả thẻ (thẻ đã cấp không dùng lại).
const { one, all, run, tx, getSettings } = require('../db');
const { nowStr, todayStr, addMonths, daysLeft, normalizeUid, firstFee } = require('../utils');

class BizError extends Error {}

function getRegistration(id) {
  return one(
    `SELECT r.*, s.mssv, s.full_name, s.class_name, s.faculty, s.phone, s.email
     FROM registrations r JOIN students s ON s.id = r.student_id WHERE r.id = ?`,
    id
  );
}

function activeCard(regId) {
  return one(`SELECT * FROM cards WHERE registration_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1`, regId);
}

function cardInUse(uid) {
  return one(
    `SELECT c.*, s.mssv, s.full_name FROM cards c
     JOIN registrations r ON r.id = c.registration_id JOIN students s ON s.id = r.student_id
     WHERE c.uid = ? AND c.status IN ('active','locked')`,
    uid
  );
}

function mustGet(id) {
  const r = getRegistration(id);
  if (!r) throw new BizError('Không tìm thấy hồ sơ.');
  return r;
}

function approve(id, staffId) {
  const r = mustGet(id);
  if (r.status !== 'pending') throw new BizError('Chỉ duyệt được hồ sơ đang chờ duyệt.');
  run(`UPDATE registrations SET status='approved', note=NULL, reviewed_at=?, reviewed_by=? WHERE id=?`, nowStr(), staffId, id);
}

function reject(id, staffId, note) {
  const r = mustGet(id);
  if (!['pending', 'approved'].includes(r.status)) throw new BizError('Hồ sơ này không thể từ chối.');
  if (!note || !note.trim()) throw new BizError('Vui lòng nhập lý do từ chối để sinh viên biết.');
  run(`UPDATE registrations SET status='rejected', note=?, reviewed_at=?, reviewed_by=? WHERE id=?`, note.trim(), nowStr(), staffId, id);
}

// Kiểm tra mã thẻ từ trước khi gán: đủ dài và chưa gán cho hồ sơ khác.
function checkUid(rawUid) {
  const uid = normalizeUid(rawUid);
  if (uid.length < 4) throw new BizError('Mã thẻ không hợp lệ. Hãy quẹt thẻ lên đầu đọc hoặc nhập mã UID.');
  const used = cardInUse(uid);
  if (used) throw new BizError(`Thẻ ${uid} đang được gán cho ${used.full_name} (${used.mssv}).`);
  return uid;
}

// Cấp thẻ từ lần đầu, kích hoạt vé: thu cọc làm thẻ (không hoàn lại) + phí tháng đầu.
function issueCard(id, rawUid, staffId, method = 'tien_mat') {
  const r = mustGet(id);
  if (r.status !== 'approved') throw new BizError('Chỉ cấp thẻ cho hồ sơ đã duyệt và chưa nhận thẻ.');
  const uid = checkUid(rawUid);
  const s = getSettings();
  const now = nowStr();
  const expires = addMonths(todayStr(), 1);
  const { deposit, total } = firstFee(s);
  tx(() => {
    run(`INSERT INTO cards(uid, registration_id, status, issued_at, issued_by) VALUES (?,?, 'active', ?, ?)`, uid, id, now, staffId);
    if (deposit) {
      run(`INSERT INTO payments(registration_id, type, amount, method, note, created_by, created_at) VALUES (?, 'deposit', ?, ?, ?, ?, ?)`,
        id, deposit, method, 'Cọc làm thẻ (không hoàn lại)', staffId, now);
    }
    run(`INSERT INTO payments(registration_id, type, amount, months, unit_price, expires_before, expires_after, method, note, created_by, created_at)
         VALUES (?, 'monthly', ?, 1, ?, NULL, ?, ?, 'Phí tháng đầu tiên', ?, ?)`, id, s.monthly_fee, s.monthly_fee, expires, method, staffId, now);
    run(`UPDATE registrations SET status='active', expires_on=? WHERE id=?`, expires, id);
  });
  return { uid, expires, total };
}

// Gia hạn N tháng. Còn hạn thì cộng nối tiếp, hết hạn thì tính từ hôm nay.
function renew(id, months, staffId, method = 'tien_mat') {
  const r = mustGet(id);
  if (r.status !== 'active') throw new BizError('Chỉ gia hạn cho vé đang sử dụng.');
  months = Number(months);
  if (!Number.isInteger(months) || months < 1 || months > 12) throw new BizError('Số tháng gia hạn từ 1 đến 12.');
  const s = getSettings();
  const base = r.expires_on && daysLeft(r.expires_on) >= 0 ? r.expires_on : todayStr();
  const after = addMonths(base, months);
  const amount = s.monthly_fee * months;
  tx(() => {
    run(`INSERT INTO payments(registration_id, type, amount, months, unit_price, expires_before, expires_after, method, note, created_by, created_at)
         VALUES (?, 'monthly', ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, amount, months, s.monthly_fee, r.expires_on, after, method, `Gia hạn ${months} tháng`, staffId, nowStr());
    run(`UPDATE registrations SET expires_on=? WHERE id=?`, after, id);
  });
  return { amount, after };
}

// Khoá thẻ (báo mất). by: 'student' | 'staff'
function lockCard(id, byRole, byId, reason = 'Báo mất thẻ') {
  const r = mustGet(id);
  const card = activeCard(id);
  if (!card) throw new BizError('Hồ sơ không có thẻ đang hoạt động.');
  const now = nowStr();
  tx(() => {
    run(`UPDATE cards SET status='locked', closed_at=?, close_reason=? WHERE id=?`, now, reason, card.id);
    run(`INSERT INTO incidents(type, registration_id, uid, description, status, created_by_role, created_by, created_at)
         VALUES ('lost_card', ?, ?, ?, 'open', ?, ?, ?)`,
      id, card.uid, `${reason}. Thẻ ${card.uid} đã bị khoá, chờ cấp thẻ mới.`, byRole, byId, now);
  });
  return card;
}

// Cấp thẻ từ mới thay thẻ đã khoá (mất) hoặc hỏng, có thể thu cọc làm thẻ mới. Thẻ cũ bị huỷ, không dùng lại.
function replaceCard(id, rawUid, staffId, chargeFee, method = 'tien_mat') {
  const r = mustGet(id);
  if (r.status !== 'active') throw new BizError('Chỉ cấp lại thẻ cho vé đang sử dụng.');
  const uid = checkUid(rawUid);
  const fee = chargeFee ? firstFee(getSettings()).deposit : 0;
  const now = nowStr();
  tx(() => {
    const old = activeCard(id);
    if (old) run(`UPDATE cards SET status='returned', closed_at=?, close_reason='Đổi thẻ mới' WHERE id=?`, now, old.id);
    run(`INSERT INTO cards(uid, registration_id, status, issued_at, issued_by) VALUES (?,?, 'active', ?, ?)`, uid, id, now, staffId);
    if (fee > 0) {
      run(`INSERT INTO payments(registration_id, type, amount, method, note, created_by, created_at) VALUES (?, 'deposit', ?, ?, ?, ?, ?)`,
        id, fee, method, 'Cọc làm thẻ mới (không hoàn lại)', staffId, now);
    }
    run(`UPDATE incidents SET status='resolved', resolved_at=?, resolution=? WHERE registration_id=? AND type='lost_card' AND status='open'`,
      now, `Đã cấp thẻ mới ${uid}`, id);
  });
  return { uid, fee };
}


function updateVehicle(id, plate, plateKeyVal, type, desc) {
  mustGet(id);
  run(`UPDATE registrations SET plate=?, plate_key=?, vehicle_type=?, vehicle_desc=? WHERE id=?`, plate, plateKeyVal, type, desc || null, id);
}

function latestForStudent(studentId) {
  return one(`SELECT * FROM registrations WHERE student_id=? ORDER BY id DESC LIMIT 1`, studentId);
}

function paymentsFor(regIds) {
  if (!regIds.length) return [];
  return all(`SELECT * FROM payments WHERE registration_id IN (${regIds.map(() => '?').join(',')}) ORDER BY id DESC`, ...regIds);
}

module.exports = {
  BizError, getRegistration, activeCard, cardInUse, approve, reject, issueCard, renew,
  lockCard, replaceCard, updateVehicle, latestForStudent, paymentsFor,
};
