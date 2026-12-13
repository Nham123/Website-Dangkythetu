// Xử lý quẹt thẻ tại cổng (dùng chung cho trang Cổng bảo vệ và thiết bị ESP32)
const { one, all, run, tx, getSettings } = require('../db');
const { nowStr, parseLocal, daysLeft, normalizeUid, fmtDate, INCIDENT_TYPES } = require('../utils');

function openSession(regId) {
  return one(`SELECT * FROM parking_sessions WHERE registration_id=? AND time_out IS NULL ORDER BY id DESC LIMIT 1`, regId);
}

function logScan(o) {
  return run(
    `INSERT INTO scan_logs(uid, gate, source, result, action, reason, registration_id, session_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
    o.uid || null, o.gate, o.source, o.result, o.action || null, o.reason || null, o.registration_id || null, o.session_id || null, o.created_at
  ).lastInsertRowid;
}

function addIncident(type, o) {
  run(
    `INSERT INTO incidents(type, registration_id, session_id, uid, description, status, created_by_role, created_by, created_at, resolved_at, resolution)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    type, o.registration_id || null, o.session_id || null, o.uid || null, o.description || null,
    o.status || 'open', o.by_role || 'system', o.by_id || null, o.created_at || nowStr(),
    o.status === 'resolved' ? o.created_at || nowStr() : null, o.resolution || null
  );
}

function personOf(row) {
  if (!row) return null;
  return {
    registration_id: row.registration_id,
    full_name: row.full_name,
    mssv: row.mssv,
    class_name: row.class_name,
    faculty: row.faculty,
    plate: row.plate,
    vehicle_type: row.vehicle_type,
    vehicle_desc: row.vehicle_desc,
    card_kind: row.card_kind_used || row.card_kind || 'rfid',
    expires_on: row.expires_on,
    expires_text: fmtDate(row.expires_on),
    days_left: daysLeft(row.expires_on),
  };
}

/**
 * Quẹt thẻ.
 * gate: 'in' (cổng vào) | 'out' (cổng ra) | 'auto' (tự xác định theo lượt đang mở)
 * Trả về { level: success|warning|danger, title, reason, action, person, scan_id, session_id }
 */
function scan({ uid: rawUid, gate = 'auto', source = 'web' }) {
  const s = getSettings();
  const uid = normalizeUid(rawUid);
  const now = nowStr();
  if (!['in', 'out', 'auto'].includes(gate)) gate = 'auto';
  const base = { uid, gate, source, created_at: now };

  if (uid.length < 4) {
    return { level: 'danger', title: 'Không đọc được mã thẻ', reason: 'Vui lòng quẹt lại hoặc xử lý thủ công.' };
  }

  // Chống quẹt lặp (trừ trùng): cùng thẻ quẹt lại trong N giây thì bỏ qua
  const last = one(`SELECT * FROM scan_logs WHERE uid=? AND result != 'ignored' ORDER BY id DESC LIMIT 1`, uid);
  if (last) {
    const secs = (parseLocal(now) - parseLocal(last.created_at)) / 1000;
    if (secs < s.double_scan_seconds) {
      const scan_id = logScan({ ...base, result: 'ignored', reason: `Quẹt lặp sau ${Math.round(secs)} giây` });
      return {
        level: 'warning', title: 'Quẹt lặp – đã bỏ qua',
        reason: `Thẻ vừa được quẹt ${Math.round(secs)} giây trước. Hệ thống không ghi nhận thêm lượt.`, scan_id,
      };
    }
  }

  const row = one(
    `SELECT c.id AS card_id, c.status AS card_status, c.kind AS card_kind_used, r.id AS registration_id, r.*, s.mssv, s.full_name, s.class_name, s.faculty
     FROM cards c JOIN registrations r ON r.id = c.registration_id JOIN students s ON s.id = r.student_id
     WHERE c.uid = ? AND c.status IN ('active','locked') ORDER BY c.id DESC LIMIT 1`,
    uid
  );

  const deny = (title, reason, extra = {}) => {
    const scan_id = logScan({ ...base, result: 'denied', reason: title, registration_id: row && row.registration_id });
    return { level: 'danger', title, reason, person: personOf(row), scan_id, ...extra };
  };

  if (!row) {
    return deny('Thẻ chưa đăng ký', `Mã thẻ ${uid} không có trong hệ thống. Mời đi Luồng 2 (vé giấy) hoặc liên hệ bảo vệ.`);
  }
  if (row.card_status === 'locked') {
    addIncident('locked_card_used', {
      registration_id: row.registration_id, uid, created_at: now,
      description: `Thẻ ${uid} đã khoá (báo mất) nhưng được quẹt tại cổng ${gate === 'out' ? 'ra' : 'vào'}.`,
    });
    return deny('Thẻ đã bị khoá', 'Thẻ này đã được báo mất. Bảo vệ kiểm tra giấy tờ và phương tiện.');
  }
  if (row.status !== 'active') {
    return deny('Vé tháng không còn hiệu lực', 'Hồ sơ đã huỷ hoặc chưa kích hoạt.');
  }

  const open = openSession(row.registration_id);
  let action = gate === 'auto' ? (open ? 'out' : 'in') : gate;
  const left = daysLeft(row.expires_on);
  const expired = left < 0;

  if (action === 'in') {
    if (expired) {
      return deny('Vé tháng đã hết hạn', `Vé hết hạn ngày ${fmtDate(row.expires_on)}. Vui lòng gia hạn hoặc đi Luồng 2.`);
    }
    const warnings = [];
    const result = tx(() => {
      if (open) {
        // Lượt trước không quẹt ra: tự đóng để không chặn xe, ghi sự cố để đối soát
        run(`UPDATE parking_sessions SET time_out=?, note='Tự đóng: không quẹt thẻ khi ra' WHERE id=?`, now, open.id);
        addIncident('missing_exit', {
          registration_id: row.registration_id, session_id: open.id, uid, created_at: now,
          description: `Lượt vào lúc ${open.time_in} không có lượt ra. Hệ thống tự đóng khi xe vào lại.`,
        });
        warnings.push('Lượt trước chưa quẹt ra – đã ghi sự cố.');
      }
      const session_id = run(`INSERT INTO parking_sessions(registration_id, card_id, time_in) VALUES (?,?,?)`,
        row.registration_id, row.card_id, now).lastInsertRowid;
      const scan_id = logScan({ ...base, result: 'ok', action: 'in', registration_id: row.registration_id, session_id });
      return { session_id, scan_id };
    });
    if (left <= s.expiring_days) warnings.push(`Vé còn ${left} ngày – nhắc sinh viên gia hạn.`);
    return {
      level: warnings.length ? 'warning' : 'success', title: 'MỜI VÀO', action: 'in',
      reason: warnings.join(' ') || 'Thẻ hợp lệ, đã ghi nhận giờ vào.', person: personOf(row), ...result,
    };
  }

  // action === 'out'
  if (!open) {
    addIncident('exit_without_entry', {
      registration_id: row.registration_id, uid, created_at: now,
      description: 'Quẹt thẻ ra nhưng không có lượt vào tương ứng.',
    });
    const scan_id = logScan({ ...base, result: 'denied', action: 'out', reason: 'Không có lượt vào', registration_id: row.registration_id });
    return {
      level: 'warning', title: 'Không có lượt vào', action: 'out',
      reason: 'Hệ thống không thấy lượt vào của thẻ này. Bảo vệ đối chiếu biển số rồi cho ra thủ công.',
      person: personOf(row), scan_id,
    };
  }
  const result = tx(() => {
    run(`UPDATE parking_sessions SET time_out=? WHERE id=?`, now, open.id);
    const scan_id = logScan({ ...base, result: 'ok', action: 'out', registration_id: row.registration_id, session_id: open.id });
    return { scan_id, session_id: open.id };
  });
  return {
    level: expired ? 'warning' : 'success', title: 'MỜI RA – ĐỐI CHIẾU BIỂN SỐ', action: 'out',
    reason: expired ? `Vé đã hết hạn ngày ${fmtDate(row.expires_on)} – nhắc sinh viên gia hạn.` : `Xe vào lúc ${open.time_in.slice(11, 16)}.`,
    person: personOf(row), time_in: open.time_in, ...result,
  };
}

// Bảo vệ cho xe vào/ra thủ công (quên thẻ, mất thẻ, đầu đọc lỗi, mất điện...)
function manualPass({ registrationId, action, reason, note, staffId }) {
  const reg = one(
    `SELECT r.*, s.mssv, s.full_name, s.class_name, s.faculty FROM registrations r JOIN students s ON s.id=r.student_id WHERE r.id=?`,
    registrationId
  );
  if (!reg) throw new Error('Không tìm thấy hồ sơ.');
  if (!INCIDENT_TYPES[reason]) reason = 'other';
  const now = nowStr();
  const open = openSession(reg.id);
  const label = INCIDENT_TYPES[reason];
  return tx(() => {
    let session_id;
    if (action === 'in') {
      if (open) run(`UPDATE parking_sessions SET time_out=?, note='Tự đóng: không quẹt thẻ khi ra' WHERE id=?`, now, open.id);
      session_id = run(`INSERT INTO parking_sessions(registration_id, time_in, in_manual, note) VALUES (?,?,1,?)`, reg.id, now, label).lastInsertRowid;
    } else {
      if (open) {
        run(`UPDATE parking_sessions SET time_out=?, out_manual=1, note=COALESCE(note || '; ', '') || ? WHERE id=?`, now, label, open.id);
        session_id = open.id;
      } else {
        session_id = run(`INSERT INTO parking_sessions(registration_id, time_in, time_out, in_manual, out_manual, note) VALUES (?,?,?,1,1,?)`,
          reg.id, now, now, `${label} (không có lượt vào)`).lastInsertRowid;
      }
    }
    logScan({ uid: null, gate: action, source: 'manual', result: 'ok', action, reason: label, registration_id: reg.id, session_id, created_at: now });
    addIncident(reason, {
      registration_id: reg.id, session_id, created_at: now, by_role: 'staff', by_id: staffId,
      status: reason === 'lost_card' ? 'open' : 'resolved',
      description: `Cho xe ${action === 'in' ? 'vào' : 'ra'} thủ công. ${note || ''}`.trim(),
      resolution: reason === 'lost_card' ? null : 'Bảo vệ đã xác minh và cho qua thủ công',
    });
    return { session_id, reg };
  });
}

function plateMismatch({ sessionId, registrationId, note, staffId }) {
  const now = nowStr();
  if (sessionId) run(`UPDATE parking_sessions SET plate_check='mismatch' WHERE id=?`, sessionId);
  addIncident('plate_mismatch', {
    registration_id: registrationId, session_id: sessionId, created_at: now, by_role: 'staff', by_id: staffId,
    description: note || 'Biển số xe thực tế không khớp với biển số đã đăng ký.',
  });
}

function recentScans(limit = 12) {
  return all(
    `SELECT l.*, s.full_name, s.mssv, r.plate FROM scan_logs l
     LEFT JOIN registrations r ON r.id = l.registration_id LEFT JOIN students s ON s.id = r.student_id
     ORDER BY l.created_at DESC, l.id DESC LIMIT ?`,
    limit
  );
}

// Số lượt vào / ra / từ chối trong ngày hôm nay
function todayCounts() {
  const r = one(
    `SELECT COALESCE(SUM(result='ok' AND action='in'),0) AS i, COALESCE(SUM(result='ok' AND action='out'),0) AS o,
       COALESCE(SUM(result='denied'),0) AS d FROM scan_logs WHERE substr(created_at,1,10) = ?`,
    nowStr().slice(0, 10)
  );
  return { in: r.i, out: r.o, denied: r.d };
}

function inLotCount() {
  return one(`SELECT COUNT(*) AS n FROM parking_sessions WHERE time_out IS NULL`).n;
}

module.exports = { scan, manualPass, plateMismatch, recentScans, inLotCount, openSession, todayCounts };
