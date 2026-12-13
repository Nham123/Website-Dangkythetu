// Nghiệp vụ hồ sơ vé tháng: duyệt, cấp thẻ, gia hạn, khoá thẻ, cấp lại, trả thẻ – hoàn cọc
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

const CARD_KINDS = { rfid: 'Thẻ từ nhà xe', student: 'Thẻ sinh viên' };
const cardKind = (k) => (k === 'student' ? 'student' : 'rfid');

// Kiểm tra mã thẻ trước khi gán. Thẻ sinh viên (thẻ ngân hàng liên kết) phải quẹt 2 lần ra cùng một mã:
// nhiều thẻ thanh toán không chạm phát mã UID ngẫu nhiên mỗi lần chạm (UID 4 byte bắt đầu bằng 08 theo ISO 14443-3),
// loại đó không dùng làm thẻ xe được. Hệ thống chỉ lưu UID của chip, không đọc và không lưu số thẻ ngân hàng.
function checkUid(rawUid, kind = 'rfid', rawUid2 = '') {
  const uid = normalizeUid(rawUid);
  if (uid.length < 4) throw new BizError('Mã thẻ không hợp lệ. Hãy quẹt thẻ lên đầu đọc hoặc nhập mã UID.');
  if (kind === 'student') {
    if (uid.length === 8 && uid.startsWith('08')) {
      throw new BizError(`Mã ${uid} là mã ngẫu nhiên (bắt đầu bằng 08): chip thẻ sinh viên này đổi mã mỗi lần chạm nên không dùng làm thẻ xe được. Hãy cấp thẻ từ riêng.`);
    }
    if (normalizeUid(rawUid2) !== uid) {
      throw new BizError('Hai lần quẹt thẻ sinh viên cho ra 2 mã khác nhau (hoặc chưa quẹt lần 2). Thẻ đổi mã mỗi lần chạm thì không dùng được: hãy cấp thẻ từ riêng.');
    }
  }
  const used = cardInUse(uid);
  if (used) throw new BizError(`Thẻ ${uid} đang được gán cho ${used.full_name} (${used.mssv}).`);
  return uid;
}

// Cấp thẻ lần đầu, kích hoạt vé. Thẻ từ nhà xe: thu cọc + phí tháng đầu. Thẻ sinh viên: chỉ thu phí tháng đầu.
function issueCard(id, rawUid, staffId, method = 'tien_mat', kind = null, rawUid2 = '') {
  const r = mustGet(id);
  if (r.status !== 'approved') throw new BizError('Chỉ cấp thẻ cho hồ sơ đã duyệt và chưa nhận thẻ.');
  kind = cardKind(kind || r.card_kind);
  const uid = checkUid(rawUid, kind, rawUid2);
  const s = getSettings();
  const now = nowStr();
  const expires = addMonths(todayStr(), 1);
  const { deposit } = firstFee(s, kind);
  tx(() => {
    run(`INSERT INTO cards(uid, registration_id, status, issued_at, issued_by, kind) VALUES (?,?, 'active', ?, ?, ?)`, uid, id, now, staffId, kind);
    run(`UPDATE registrations SET card_kind=? WHERE id=?`, kind, id);
    if (deposit) {
      run(`INSERT INTO payments(registration_id, type, amount, method, note, created_by, created_at) VALUES (?, 'deposit', ?, ?, ?, ?, ?)`,
        id, deposit, method, kind === 'student' ? 'Cọc khi liên kết thẻ sinh viên' : 'Cọc thẻ từ khi nhận thẻ', staffId, now);
    }
    run(`INSERT INTO payments(registration_id, type, amount, months, unit_price, expires_before, expires_after, method, note, created_by, created_at)
         VALUES (?, 'monthly', ?, 1, ?, NULL, ?, ?, 'Phí tháng đầu tiên', ?, ?)`, id, s.monthly_fee, s.monthly_fee, expires, method, staffId, now);
    run(`UPDATE registrations SET status='active', expires_on=? WHERE id=?`, expires, id);
  });
  return { uid, kind, expires, total: deposit + s.monthly_fee };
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

// Cấp thẻ mới thay thẻ đã khoá/hỏng. Thẻ từ bị mất thì thu cọc mới; gán thẻ sinh viên (mới) thì không thu cọc.
function replaceCard(id, rawUid, staffId, chargeDeposit, method = 'tien_mat', kind = null, rawUid2 = '') {
  const r = mustGet(id);
  if (r.status !== 'active') throw new BizError('Chỉ cấp lại thẻ cho vé đang sử dụng.');
  kind = cardKind(kind || r.card_kind);
  const uid = checkUid(rawUid, kind, rawUid2);
  const depositAmount = chargeDeposit ? firstFee(getSettings(), kind).deposit : 0;
  const s = getSettings();
  const now = nowStr();
  tx(() => {
    const old = activeCard(id);
    if (old) run(`UPDATE cards SET status='returned', closed_at=?, close_reason='Đổi thẻ mới' WHERE id=?`, now, old.id);
    run(`INSERT INTO cards(uid, registration_id, status, issued_at, issued_by, kind) VALUES (?,?, 'active', ?, ?, ?)`, uid, id, now, staffId, kind);
    run(`UPDATE registrations SET card_kind=? WHERE id=?`, kind, id);
    if (depositAmount > 0) {
      run(`INSERT INTO payments(registration_id, type, amount, method, note, created_by, created_at) VALUES (?, 'deposit', ?, ?, ?, ?, ?)`,
        id, depositAmount, method, kind === 'student' ? 'Cọc khi liên kết thẻ sinh viên mới' : 'Cọc thẻ cấp lại', staffId, now);
    }
    run(`UPDATE incidents SET status='resolved', resolved_at=?, resolution=? WHERE registration_id=? AND type='lost_card' AND status='open'`,
      now, `Đã cấp thẻ mới ${uid}`, id);
  });
  return { uid, kind };
}

// Tiền cọc nhà xe đang giữ của hồ sơ (cọc đã thu trừ đã hoàn)
function depositHeld(id) {
  return one(`SELECT COALESCE(SUM(amount),0) AS n FROM payments WHERE registration_id=? AND type IN ('deposit','refund')`, id).n;
}

// Trả thẻ (hoặc huỷ liên kết thẻ sinh viên), hoàn cọc nếu có, kết thúc vé tháng
function returnCard(id, staffId, refund, method = 'tien_mat') {
  const r = mustGet(id);
  if (!['active'].includes(r.status)) throw new BizError('Hồ sơ không ở trạng thái đang sử dụng.');
  const s = getSettings();
  const now = nowStr();
  const card = activeCard(id);
  const held = depositHeld(id);
  const refundAmount = refund && held > 0 ? held : 0; // hoàn đúng số cọc đã thu, kể cả khi mức cọc đã đổi
  tx(() => {
    if (card) {
      run(`UPDATE cards SET status='returned', closed_at=?, close_reason=? WHERE id=?`, now,
        card.kind === 'student' ? 'Huỷ liên kết thẻ sinh viên' : 'Sinh viên trả thẻ', card.id);
    }
    if (refundAmount) {
      run(`INSERT INTO payments(registration_id, type, amount, method, note, created_by, created_at) VALUES (?, 'refund', ?, ?, 'Hoàn cọc khi trả thẻ', ?, ?)`,
        id, -refundAmount, method, staffId, now);
    }
    run(`UPDATE registrations SET status='cancelled', note='Đã trả thẻ' WHERE id=?`, id);
    run(`UPDATE parking_sessions SET time_out=?, out_manual=1, note='Đóng lượt khi trả thẻ' WHERE registration_id=? AND time_out IS NULL`, now, id);
  });
  return { refundAmount, kind: card ? card.kind : r.card_kind };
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
  BizError, CARD_KINDS, getRegistration, activeCard, cardInUse, approve, reject, issueCard, renew,
  lockCard, replaceCard, returnCard, depositHeld, updateVehicle, latestForStudent, paymentsFor,
};
