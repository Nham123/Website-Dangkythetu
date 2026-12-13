// Các hàm tiện ích dùng chung: thời gian, định dạng, nhãn tiếng Việt

const pad = (n) => String(n).padStart(2, '0');

// Thời gian theo giờ máy (giờ Việt Nam) dạng "YYYY-MM-DD HH:MM:SS"
function nowStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function todayStr(d = new Date()) {
  return nowStr(d).slice(0, 10);
}
function parseLocal(s) {
  if (!s) return null;
  const [d, t = '00:00:00'] = s.split(' ');
  const [y, m, day] = d.split('-').map(Number);
  const [hh, mm, ss] = t.split(':').map(Number);
  return new Date(y, m - 1, day, hh || 0, mm || 0, ss || 0);
}
// Cộng tháng theo lịch (13/12 → 13/01). Ngày 31 sang tháng ít ngày hơn thì lấy ngày cuối tháng.
function addMonths(dateStr, months) {
  const d = parseLocal(dateStr);
  const day = d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return todayStr(target);
}
function addDays(dateStr, days) {
  const d = parseLocal(dateStr);
  d.setDate(d.getDate() + days);
  return todayStr(d);
}
// Số ngày còn lại của vé (vé có hiệu lực hết ngày expires_on). Âm = đã hết hạn.
function daysLeft(expiresOn) {
  if (!expiresOn) return null;
  const a = parseLocal(todayStr());
  const b = parseLocal(expiresOn);
  return Math.round((b - a) / 86400000);
}

function fmtDate(s) {
  if (!s) return '—';
  const [y, m, d] = s.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}
function fmtDateTime(s) {
  if (!s) return '—';
  return `${s.slice(11, 16)} ${fmtDate(s)}`;
}
function fmtTime(s) {
  return s ? s.slice(11, 19) : '—';
}
function fmtMoney(n) {
  return new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';
}

// Chuẩn hoá mã thẻ: bỏ khoảng trắng, dấu ":" "-", viết hoa
function normalizeUid(uid) {
  return String(uid || '').toUpperCase().replace(/[^0-9A-F]/g, '');
}
// Chuẩn hoá biển số để so sánh: "43B1-123.45" → "43B112345"
function plateKey(plate) {
  return String(plate || '').toUpperCase().replace(/Đ/g, 'D').replace(/[^0-9A-Z]/g, '');
}
function formatPlate(plate) {
  return String(plate || '').toUpperCase().replace(/\s+/g, ' ').trim();
}

const FACULTIES = [
  'Khoa Toán',
  'Khoa Tin học',
  'Khoa Vật lý',
  'Khoa Hóa học',
  'Khoa Sinh học – Môi trường',
  'Khoa Ngữ văn',
  'Khoa Sử – Địa – Chính trị',
  'Khoa Tâm lý – Giáo dục',
  'Khoa Giáo dục Tiểu học',
  'Khoa Giáo dục Mầm non',
];

const VEHICLE_TYPES = ['Xe máy', 'Xe máy điện', 'Xe đạp điện', 'Xe đạp'];

const REG_STATUS = {
  pending: { label: 'Chờ duyệt', cls: 'warning' },
  approved: { label: 'Đã duyệt – chờ nhận thẻ', cls: 'info' },
  active: { label: 'Đang sử dụng', cls: 'success' },
  rejected: { label: 'Bị từ chối', cls: 'danger' },
  cancelled: { label: 'Đã trả thẻ / huỷ', cls: 'secondary' },
};

const CARD_STATUS = {
  active: { label: 'Đang dùng', cls: 'success' },
  locked: { label: 'Đã khoá', cls: 'danger' },
  returned: { label: 'Đã thu hồi', cls: 'secondary' },
};

const PAYMENT_TYPES = {
  deposit: 'Cọc thẻ',
  monthly: 'Phí gửi xe tháng',
  refund: 'Hoàn cọc',
};
const PAYMENT_METHODS = { tien_mat: 'Tiền mặt', chuyen_khoan: 'Chuyển khoản' };

const INCIDENT_TYPES = {
  lost_card: 'Mất thẻ',
  forgot_card: 'Quên thẻ',
  card_error: 'Thẻ hỏng / không đọc được',
  reader_error: 'Đầu đọc lỗi',
  power_outage: 'Mất điện / mất kết nối',
  plate_mismatch: 'Biển số không khớp',
  locked_card_used: 'Thẻ đã khoá bị sử dụng',
  missing_exit: 'Không quẹt thẻ khi ra',
  exit_without_entry: 'Ra nhưng không có lượt vào',
  other: 'Khác',
};
// Các lý do bảo vệ chọn khi cho xe qua thủ công
const MANUAL_REASONS = ['forgot_card', 'lost_card', 'card_error', 'reader_error', 'power_outage', 'other'];

// Ticket state cho hiển thị: còn hạn / sắp hết hạn / hết hạn / chưa thanh toán
function ticketState(reg, expiringDays = 3) {
  if (!reg) return null;
  if (reg.status === 'pending') return { label: 'Chờ duyệt', cls: 'warning' };
  if (reg.status === 'approved') return { label: 'Chưa thanh toán – chờ nhận thẻ', cls: 'info' };
  if (reg.status !== 'active') return REG_STATUS[reg.status];
  const left = daysLeft(reg.expires_on);
  if (left < 0) return { label: 'Hết hạn', cls: 'danger' };
  if (left <= expiringDays) return { label: `Sắp hết hạn (còn ${left} ngày)`, cls: 'warning' };
  return { label: 'Còn hạn', cls: 'success' };
}

// Tiền sinh viên đóng khi nhận vé lần đầu, theo loại thẻ: student = dùng thẻ sinh viên, rfid = thẻ từ nhà xe
function firstFee(settings, kind) {
  const deposit = kind === 'student' ? settings.student_deposit_fee || 0 : settings.deposit_fee;
  return { deposit, monthly: settings.monthly_fee, total: deposit + settings.monthly_fee };
}

// Chủ đề trên form liên hệ
const CONTACT_TOPICS = ['Đăng ký vé tháng', 'Thẻ và quẹt thẻ', 'Mất thẻ / khoá thẻ', 'Phí, gia hạn và hoàn cọc', 'Góp ý cho nhà xe', 'Khác'];

module.exports = {
  CONTACT_TOPICS,
  firstFee, nowStr, todayStr, parseLocal, addMonths, addDays, daysLeft,
  fmtDate, fmtDateTime, fmtTime, fmtMoney,
  normalizeUid, plateKey, formatPlate,
  FACULTIES, VEHICLE_TYPES, REG_STATUS, CARD_STATUS, PAYMENT_TYPES, PAYMENT_METHODS,
  INCIDENT_TYPES, MANUAL_REASONS, ticketState,
};
