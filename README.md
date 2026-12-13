# Website nhà xe thẻ từ RFID – Trường ĐHSP, ĐH Đà Nẵng

Nguyên mẫu (prototype) cho dự án **"Ứng dụng thẻ từ RFID trong kiểm soát phương tiện ra vào và quản lý phí gửi xe theo tháng tại Trường Đại học Sư phạm – Đại học Đà Nẵng"** (Nhóm 03, học phần Tư duy sáng tạo và khởi nghiệp).

> Đây là sản phẩm đồ án, **không phải hệ thống chính thức của Nhà trường**. Việc thanh toán là mô phỏng: nhân viên tự xác nhận "đã thu tiền", website không kết nối ngân hàng.

## 1. Website có gì

| Khu vực | Địa chỉ | Dành cho | Chức năng |
|---|---|---|---|
| Sinh viên | `/` | Sinh viên | Trang chủ, **đăng ký vé tháng** (họ tên, lớp, MSSV, khoa, SĐT, biển số), chọn **dùng thẻ sinh viên** hoặc thẻ từ nhà xe, có **xác nhận mã OTP** qua SMS hoặc email nhà trường (mô phỏng), đăng nhập xem hạn vé, lịch sử gửi xe, thanh toán, **báo mất thẻ**, tra cứu nhanh |
| Bảo vệ | `/bao-ve` | Nhân viên nhà xe | **Màn hình cổng** (quẹt thẻ → XANH/ĐỎ, hiện biển số để đối chiếu), xử lý thủ công (quên/mất thẻ, đầu đọc lỗi, mất điện), xe trong bãi, sự cố |
| Quản lý | `/quan-tri` | Bộ phận quản lý | Tổng quan, duyệt hồ sơ, **cấp thẻ & thu phí**, gia hạn, khoá thẻ, cấp lại, trả thẻ – hoàn cọc, lượt ra vào, thu phí & đối soát, báo cáo biểu đồ, **thử nghiệm bấm giờ**, xuất Excel, **quản trị tài khoản** sinh viên và nhân viên (sửa, đặt lại mật khẩu, khoá/mở khoá), cài đặt |

Tám nhóm chức năng theo báo cáo:

1. **Đăng ký và cấp thẻ**: sinh viên đăng ký online, quản lý duyệt, sinh viên mang thẻ SV đến nhận thẻ từ, quản lý quẹt thẻ để gắn mã UID và thu 90.000đ.
2. **Vé tháng và thanh toán**: cọc 50.000đ (miễn khi dùng thẻ sinh viên) + 40.000đ/tháng; trạng thái *còn hạn / sắp hết hạn / hết hạn / chưa thanh toán*.
3. **Kiểm soát ra vào**: quẹt thẻ, hệ thống kiểm tra hạn vé, ghi giờ vào/ra.
4. **Lịch sử**: lượt ra vào và các khoản thu; lọc theo ngày; xuất Excel.
5. **Xử lý sự cố** (mục 4.7 báo cáo): mất/quên thẻ, thẻ hỏng, đầu đọc lỗi, mất điện/mạng, thẻ hết hạn, biển số không khớp; chống quẹt lặp (trừ trùng).
6. **Khoá và cấp lại thẻ**: sinh viên tự khoá khi mất; quản lý cấp thẻ mới.
7. **Hoàn cọc**: trả thẻ thì hoàn 50.000đ; thẻ được tái sử dụng.
8. **Báo cáo và đối soát**: lượt xe theo khung giờ (so với giờ cao điểm 7h, 12h30, 13h, 17h), doanh thu theo tháng, tình huống phát sinh, so sánh thời gian Luồng 1 với Luồng 2.

## 2. Công nghệ

| Thành phần | Công nghệ |
|---|---|
| Máy chủ | Node.js + Express |
| Giao diện | HTML (EJS) + Bootstrap 5, màu sắc theo website ued.udn.vn |
| Cơ sở dữ liệu | SQLite (module `node:sqlite` có sẵn trong Node.js, không phải cài MySQL) |
| Biểu đồ / Excel | Chart.js / ExcelJS |
| Phần cứng | Thẻ Mifare 13.56 MHz, đầu đọc RFID USB 13.56 MHz; tuỳ chọn ESP32 + RC522 + servo cho barie sa bàn |

## 3. Cài đặt và chạy

Cần **Node.js 22.13 trở lên** (tải bản LTS tại nodejs.org).

```bash
npm install
```

```bash
npm run seed:demo
```

```bash
npm start
```

Mở trình duyệt:

- Sinh viên: http://localhost:3000
- Bảo vệ: http://localhost:3000/bao-ve
- Quản lý: http://localhost:3000/quan-tri

Lệnh `npm run seed:demo` (không bắt buộc) tạo 30 sinh viên **giả**, có thẻ, thanh toán và lượt ra vào 14 ngày gần nhất, để biểu đồ có dữ liệu. Xoá toàn bộ dữ liệu: tắt máy chủ rồi chạy `npm run reset`.

### Tài khoản mặc định (đổi trong trang Tài khoản trước khi demo cho người khác dùng)

| Vai trò | Tên đăng nhập | Mật khẩu |
|---|---|---|
| Quản lý | `admin` | `admin123` |
| Bảo vệ | `baove` | `baove123` |
| Sinh viên mẫu (sau khi chạy `seed:demo`) | MSSV bất kỳ trong danh sách Hồ sơ | `sv123456` |

### Cho điện thoại truy cập (sinh viên đăng ký bằng điện thoại khi demo)

Laptop và điện thoại dùng chung một Wi-Fi (hoặc phát Wi-Fi từ điện thoại). Khi chạy `npm start`, màn hình in ra dòng `Trong mạng Wi-Fi: http://192.168.x.x:3000`. Mở địa chỉ đó trên điện thoại. Nếu không vào được, cho phép Node.js qua tường lửa (macOS: System Settings → Network → Firewall).

## 4. Kịch bản demo khi thuyết trình (khoảng 5 phút)

1. **Sinh viên đăng ký** trên điện thoại: vào `/dang-ky`, điền phiếu, nhập email nhà trường để nhận mã. Trang xác nhận hiện khung **mô phỏng tin nhắn / hộp thư** có mã 6 số (bấm vào mã để điền); nhập đúng thì hồ sơ chuyển sang "Chờ duyệt".
2. **Quản lý duyệt**: `/quan-tri` → Hồ sơ cần xử lý → *Duyệt hồ sơ*.
3. **Cấp thẻ**: trong hồ sơ, đặt con trỏ vào ô *Mã thẻ*, quẹt thẻ mới lên đầu đọc USB, tích *Đã thu đủ tiền*, bấm *Cấp thẻ & kích hoạt vé*.
4. **Gửi xe**: mở `/bao-ve` (màn hình cổng), chọn *CỔNG VÀO*, quẹt thẻ: màn hình XANH "MỜI VÀO".
5. **Quẹt lặp**: quẹt lại ngay, hệ thống báo "Quẹt lặp – đã bỏ qua" (chống trừ trùng).
6. **Lấy xe**: chọn *CỔNG RA*, quẹt thẻ: hiện biển số lớn để bảo vệ đối chiếu. Thử nút *Biển số KHÔNG KHỚP*.
7. **Mất thẻ**: sinh viên đăng nhập, bấm *Báo mất thẻ*; quẹt lại thẻ đó, màn hình ĐỎ "Thẻ đã bị khoá".
8. **Quên thẻ**: bảo vệ vào *Thủ công*, tìm theo MSSV, bấm *Cho VÀO*.
9. **Báo cáo**: `/quan-tri/bao-cao` xem biểu đồ giờ cao điểm, doanh thu, sự cố; *Xuất Excel*.

Chưa có đầu đọc? Màn hình cổng có ô **Mô phỏng quẹt thẻ** (chọn thẻ rồi bấm *Quẹt thẻ này*), hoặc gõ mã UID rồi nhấn Enter.

## 5. Đầu đọc RFID USB

- Mua loại **13.56 MHz (Mifare / ISO 14443A)**, kết nối USB kiểu "bàn phím" (HID). Loại 125 kHz không đọc được thẻ Mifare.
- Cắm vào laptop, không cần cài driver. Quẹt thẻ thì đầu đọc **gõ mã thẻ + Enter** vào ô đang chọn.
- Dùng **cùng một loại đầu đọc** cho cả lúc cấp thẻ và lúc quẹt ở cổng, để mã thẻ cùng định dạng.

### Dùng thẻ sinh viên làm thẻ xe

Thẻ sinh viên ĐHSP là thẻ liên kết BIDV, có **chip tiếp xúc** (thẻ ATM) và **ăng-ten không chạm** (biểu tượng sóng). Phần không chạm là chuẩn ISO 14443-A, 13,56 MHz, cùng chuẩn với thẻ Mifare, nên đầu đọc USB và module RC522 trên ESP32 đều đọc được **mã UID của chip**. Hệ thống gửi xe chỉ cần mã này.

| Câu hỏi | Trả lời |
|---|---|
| Đọc gì từ thẻ? | Chỉ mã UID của chip (4 hoặc 7 byte). **Không** đọc số thẻ ngân hàng trên chip (phải gửi lệnh EMV, thuộc dữ liệu thanh toán) và **không** nhập số in trên mặt thẻ. |
| Rủi ro lớn nhất | Nhiều thẻ thanh toán phát **UID ngẫu nhiên mỗi lần chạm** (UID 4 byte bắt đầu bằng `08` theo ISO 14443-3) để chống theo dõi. Loại này không dùng làm thẻ xe được. |
| Cách kiểm | Khi cấp vé, nhân viên **quẹt thẻ 2 lần** (nhấc ra, đặt lại). Hai mã giống nhau và không bắt đầu bằng `08` thì mới liên kết; khác thì chuyển sang thẻ từ nhà xe. Có thể thử trước bằng app *NFC Tools* trên Android: chạm vài lần, xem *Serial number* có đổi không. |
| Lợi ích | Sinh viên **không phải cọc 50.000đ**, không giữ thêm thẻ; nhà xe không phải mua và quản lý kho thẻ. |
| Mã vạch trên thẻ | Không dùng: dễ bị chụp ảnh sao chép, cần thêm máy quét mã vạch. MSSV in trên thẻ vẫn dùng để nhân viên đối chiếu bằng mắt. |
| Mất thẻ sinh viên | Sinh viên bấm **Báo mất thẻ** trên web để khoá ở nhà xe (khoá thẻ ngân hàng thì báo BIDV). Làm lại thẻ SV có chip mới → nhân viên **liên kết lại**, không thu cọc. |
| Kết thúc vé | "Huỷ liên kết": gỡ mã chip khỏi hệ thống, không thu hồi thẻ, không có cọc để hoàn. |

Trên website: phiếu đăng ký có mục **Thẻ dùng để quẹt khi gửi xe** (mặc định *Dùng thẻ sinh viên*, hoặc *Nhận thẻ từ của nhà xe*). Phí và tổng tiền tự đổi theo lựa chọn. Ở trang hồ sơ, nhân viên vẫn đổi được loại thẻ nếu chip thẻ SV không đọc ổn định. Ở cổng, nhãn trên thẻ hiện **THẺ SV** hoặc **RFID**.

## 6. Barie tự động trên sa bàn (ESP32) – tuỳ chọn

Code nằm ở `firmware/esp32_gate/esp32_gate.ino` (sơ đồ nối dây ghi ở đầu file).

1. Cài Arduino IDE, board package ESP32, thư viện **MFRC522**, **ESP32Servo**, **ArduinoJson**.
2. Sửa phần CẤU HÌNH: tên/mật khẩu Wi-Fi, `SERVER` = địa chỉ "Trong mạng Wi-Fi" in ra khi chạy `npm start`, `DEVICE_KEY` = giá trị ở *Quản lý → Cài đặt → Khoá thiết bị*, `GATE` = `"in"` hoặc `"out"`.
3. Nạp code, mở Serial Monitor (115200) để xem kết quả.

Muốn có 2 cổng (vào/ra) thì dùng 2 bộ ESP32 + RC522, một bộ `GATE = "in"`, một bộ `GATE = "out"`. Lượt quẹt từ ESP32 vẫn hiện trên màn hình cổng của bảo vệ.

**Khớp mã thẻ** giữa ESP32 và đầu đọc USB: quẹt cùng một thẻ trên đầu đọc USB (gõ vào Notepad) và trên ESP32 (xem Serial Monitor). Nếu khác nhau, đổi `UID_AS_DECIMAL` và/hoặc `UID_REVERSE_BYTES` cho tới khi giống.

## 7. Logo

Website đang dùng biểu tượng tạm. Muốn dùng logo của trường cho bài thuyết trình, lưu ảnh vào `public/img/logo-ued.png`, website tự nhận (không cần khởi động lại).

### Ảnh minh hoạ

Ảnh cổng "Cổng sinh viên" trong `public/img/anh/` do nhóm tạo bằng AI (prompt trong `docs/prompt-banner-trang.md`), dùng để mô phỏng hệ thống khi đi vào hoạt động; trên website đều ghi "Ảnh minh hoạ".

| Ảnh | Dùng ở |
|---|---|
| `banner-1` … `banner-4` | Banner trượt trang chủ (tự chuyển sau 6 giây) |
| `phan-luong` | Trang chủ – Phân luồng gửi xe; đầu trang Tra cứu |
| `gio-cao-diem`, `bao-ve`, `quet-the-loi-vao`, `cong-buoi-chieu` | Trang chủ – Một ngày ở Cổng sinh viên; ảnh 4 bước quy trình |
| `quet-the-hai-lan` | Trang đăng nhập sinh viên |
| `bao-ve` | Trang đăng nhập nhân viên |
| `og-share` | Ảnh hiện khi chia sẻ link lên Facebook, Zalo |

Thay ảnh: giữ đúng tên file (JPEG), nên nén dưới 350 KB.

### Trang Liên hệ

`/lien-he`: thông tin nhà xe (nơi làm việc, giờ, điện thoại, email, bản đồ) và form gửi câu hỏi (chủ đề, nội dung, email nhận trả lời). Có ô bẫy chống máy gửi tự động và giới hạn 3 tin / 10 phút mỗi trình duyệt.
Quản lý xem và xử lý ở **Quản trị → Tin liên hệ** (số tin mới hiện trên menu); sửa điện thoại, email, giờ làm việc ở **Cài đặt → Thông tin liên hệ** (để trống thì trang ghi "Đang cập nhật").

## 8. Cấu trúc thư mục

```
server.js                 Khởi động máy chủ
src/db.js                 Tạo bảng CSDL, cài đặt mặc định, tài khoản mặc định
src/utils.js              Định dạng ngày/tiền, nhãn tiếng Việt, danh sách khoa
src/services/registrations.js  Nghiệp vụ: duyệt, cấp thẻ, gia hạn, khoá, cấp lại, trả thẻ
src/services/gate.js      Nghiệp vụ cổng: quẹt thẻ, chống quẹt lặp, thủ công, sự cố
src/routes/               Các trang: public (sinh viên), student, gate (bảo vệ + API), admin
views/                    Giao diện (EJS)
public/                   CSS, JS màn hình cổng, hình ảnh
firmware/esp32_gate/      Code ESP32 cho barie sa bàn
data/nhaxe.db             File CSDL (tự tạo khi chạy)
```

## 9. Quy tắc nghiệp vụ

- **Cấp thẻ lần đầu**: thẻ từ nhà xe thu cọc + phí tháng đầu, thẻ sinh viên chỉ thu phí tháng đầu (quẹt 2 lần phải cùng mã); vé có hạn đến cùng ngày tháng sau (VD nhận thẻ 13/12 thì hạn đến 13/01).
- **Gia hạn**: vé còn hạn thì cộng nối tiếp; vé đã hết hạn thì tính từ hôm nay.
- **Cổng vào**: thẻ chưa đăng ký, thẻ đã khoá hoặc vé hết hạn đều bị từ chối. Vé sắp hết hạn vẫn cho vào và nhắc gia hạn.
- **Cổng ra**: vé hết hạn **vẫn cho lấy xe** (kèm nhắc nhở), vì xe đã gửi từ trước.
- **Quẹt lặp**: cùng thẻ quẹt lại trong 15 giây bị bỏ qua (chỉnh được trong Cài đặt).
- **Vào lại khi chưa quẹt ra**: tự đóng lượt cũ và ghi sự cố "Không quẹt thẻ khi ra".
- **Xử lý thủ công**: mọi lượt cho qua thủ công đều ghi vào danh sách sự cố để đối soát.
- **Mức phí** 50.000đ / 40.000đ là đề xuất của nhóm, đổi được trong Cài đặt.

## 10. Giới hạn của nguyên mẫu

- Thanh toán là mô phỏng (nhân viên xác nhận đã thu).
- Mã OTP chỉ gửi về email nhà trường (không còn gửi SMS) và là mô phỏng: không gửi email thật. Mã hiện trong khung mô phỏng trên trang và in ra cửa sổ chạy máy chủ (dòng `[OTP mô phỏng]`). Mã hiệu lực 5 phút, sai quá 5 lần phải lấy mã mới, chờ 60 giây mới gửi lại. Tên miền email nhà trường lấy từ cài đặt `school_email_domain` (mặc định `ued.udn.vn`).
- Khoá tài khoản sinh viên chỉ chặn đăng nhập website; muốn chặn quẹt thẻ thì khoá thẻ trong hồ sơ.
- Phiên đăng nhập lưu trong bộ nhớ: khởi động lại máy chủ thì phải đăng nhập lại.
- Chưa có chống tấn công CSRF và HTTPS. Đủ cho demo trong mạng nội bộ; muốn dùng thật cần bổ sung.
