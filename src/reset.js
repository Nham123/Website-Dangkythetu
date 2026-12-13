// Xoá toàn bộ dữ liệu (xoá file CSDL). Tắt máy chủ trước khi chạy.
const fs = require('fs');
const path = require('path');
const file = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'nhaxe.db');
for (const f of [file, file + '-wal', file + '-shm']) {
  if (fs.existsSync(f)) fs.unlinkSync(f);
}
console.log('Đã xoá dữ liệu. Chạy "npm start" để tạo CSDL mới (kèm tài khoản mặc định).');
