# Prompt tạo ảnh minh hoạ – Nhà xe thẻ từ ĐHSP Đà Nẵng

Bộ prompt để tạo ảnh sinh viên quẹt thẻ vào/ra cổng nhà xe, có gắn logo trường, dùng cho website và slide thuyết trình.
Prompt viết bằng tiếng Anh vì các công cụ tạo ảnh hiểu tiếng Anh tốt hơn. Dùng được với ChatGPT (DALL·E), Gemini, Ideogram, Midjourney, Leonardo…

---

## 1. Cách gắn logo trường

Công cụ AI thường **vẽ méo logo** và **sai chữ tiếng Việt** (VD "ĐẠI HỌC SƯ PHẠM"). Có 2 cách:

| Cách | Làm thế nào | Khi nào dùng |
|---|---|---|
| **A. Dán logo sau** (chắc ăn nhất) | Tạo ảnh có **chỗ trống cho logo** (mặt thẻ trơn, biển hiệu trơn), rồi dán logo thật bằng Canva / Photoshop | Mọi công cụ |
| **B. Gửi logo kèm prompt** | Tải file logo lên cùng prompt, thêm câu ở dưới | ChatGPT, Gemini, Ideogram (có nhận ảnh mẫu) |

Câu thêm khi dùng cách B:

```
Use the attached logo exactly as provided, do not redraw or alter it. Place it on [vị trí, VD: the blank sign above the gate].
```

---

## 2. Đoạn chung (dán vào cuối mọi prompt)

Giữ các ảnh cùng tông màu với website: xanh UED `#1E73BE`, xanh đậm `#054FA8`, điểm nhấn vàng, không dùng gradient.

```
Color palette: university blue #1E73BE and deep blue #054FA8 with small golden-yellow accents, clean white surfaces. Natural daylight, Vietnamese university campus atmosphere, tropical trees. Realistic photo style, sharp focus, no text except where specified, no watermarks, no bank logos, no card numbers.
```

---

## 3. Danh sách prompt

### 3.1. Ảnh bìa trang chủ
- **Tỉ lệ:** 16:9
- **Dùng cho:** phần đầu trang chủ (`/`)

```
Wide shot of a modern motorbike parking gate at a Vietnamese university in the morning. A female student wearing a white shirt and helmet, sitting on a scooter, taps a student ID card on a small RFID reader mounted on a blue post next to an automatic barrier arm. The barrier is lifting, a small green light glows on the reader. Behind her, a queue of students on scooters waits calmly. A blank blue sign above the gate, empty space reserved for a university logo. Shallow depth of field, cinematic composition, space on the left side for website headline text.
```

### 3.2. Cận cảnh quẹt thẻ
- **Tỉ lệ:** 1:1
- **Dùng cho:** trang Hướng dẫn, trang Đăng ký

```
Close-up of a student's hand holding a white-and-cream student ID card with a gold chip and a contactless symbol, tapping it on a compact black RFID card reader with a glowing green LED ring. The card face is plain with an empty circular area in the top-left corner reserved for a logo, no readable text. Blurred background of a parking lot with scooters. Macro photography, soft bokeh.
```

### 3.3. Nhân viên bảo vệ ở cổng
- **Tỉ lệ:** 16:9
- **Dùng cho:** giới thiệu trang bảo vệ, slide thuyết trình

```
A friendly security guard in a light blue uniform sitting in a small gatehouse booth at a university parking entrance, looking at a monitor that shows a large green "approved" screen with a student card image and a license plate. Through the booth window, a student on a scooter passes the raised barrier. Clean modern booth, blue accents, a blank logo plaque on the booth wall.
```

### 3.4. Giờ tan học: hai luồng vào/ra
- **Tỉ lệ:** 16:9
- **Dùng cho:** phần "Phân luồng gửi xe" ở trang chủ

```
Aerial three-quarter view of a university motorbike parking area at noon with two organized lanes: Lane 1 on the right for RFID card users moving quickly through automatic barriers, Lane 2 on the left with a staff member handing out paper tickets. Many students in white shirts and helmets on scooters, orderly flow, rows of parked motorbikes under green trees. Blue lane signs left blank for later labeling.
```

### 3.5. Sinh viên đăng ký trên điện thoại
- **Tỉ lệ:** 4:5
- **Dùng cho:** trang Đăng ký, trang Tra cứu

```
A smiling Vietnamese university student sitting on a campus bench, holding a smartphone showing a clean blue-and-white registration form with a preview of a parking card. A backpack and helmet beside her. Soft natural light, campus building softly blurred in the background, empty space at the top for a logo.
```

### 3.6. Minh hoạ dạng phẳng (vector)
- **Tỉ lệ:** 16:9
- **Dùng cho:** khi muốn cả website theo phong cách vẽ thay vì ảnh chụp

```
Flat vector illustration, isometric style: a university parking gate with an RFID reader post and an automatic barrier, a student on a scooter tapping a card, a guard booth with a monitor, a phone showing an approval checkmark. Limited palette of blue #1E73BE, navy #054FA8, golden yellow and white, soft shadows, clean geometric shapes, no text, a blank circular badge on the gate reserved for a logo.
```

### 3.7. Mô hình sa bàn ESP32
- **Tỉ lệ:** 4:3
- **Dùng cho:** báo cáo cuối kỳ, slide thuyết trình

```
A tabletop model of a parking gate for a student engineering project: a small servo-driven barrier arm, an RC522 RFID module, an ESP32 board on a breadboard, a mini LCD showing "OK", a hand tapping a card on the reader. Neat wiring, white desk, laptop in the background showing a blue dashboard. Product photography lighting.
```

---

## 3B. Tạo ảnh khớp với cổng thật của trường (có ảnh mẫu)

Khi có **ảnh chụp cổng / khuôn viên thật** và **file logo**, dùng các prompt dưới đây thay cho mục 3. AI sẽ giữ nguyên kiến trúc cổng thật và chỉ thêm người, đầu đọc thẻ, barie.

### Chuẩn bị ảnh mẫu

| Ảnh | Yêu cầu |
|---|---|
| **Ảnh cổng** | Chụp ngang, ban ngày, rõ toàn cảnh cổng nhà xe, càng ít người càng tốt. Nên có 2–3 góc: chính diện, chéo 45°, cận chỗ đặt đầu đọc. |
| **Logo** | File PNG nền trong suốt (đã có ở `public/img/logo-ued.png`). |
| **Lưu ý** | Nếu ảnh cổng có **mặt người hoặc biển số xe thật**, làm mờ trước khi tải lên, hoặc thêm câu *replace all people and license plates with new generic ones* vào prompt. |

### Công cụ nào nhận ảnh mẫu

| Công cụ | Cách đưa ảnh vào |
|---|---|
| **ChatGPT** | Đính kèm cả 2 ảnh (cổng + logo) trong cùng một tin nhắn rồi dán prompt. Muốn sửa chi tiết thì yêu cầu tiếp trong cùng cuộc trò chuyện. |
| **Gemini** | Đính kèm 2 ảnh + prompt. Gemini giữ bố cục ảnh gốc khá tốt khi được dặn *keep the scene*. |
| **Ideogram** | Dùng **Remix** với ảnh cổng, mức Image weight khoảng 60–75%. Logo dán sau bằng Canva (cách A ở mục 1). |
| **Midjourney** | Dán link ảnh cổng ở đầu prompt, thêm `--iw 1.5` để bám ảnh gốc. Logo dán sau. |
| **Leonardo / Stable Diffusion** | Dùng *Image to Image* (độ bám ảnh gốc khoảng 0.6–0.7) hoặc *Inpainting* để chỉ vẽ thêm vào vùng cần. |

### Câu mở đầu chung (đặt ở **đầu** mỗi prompt bên dưới)

```
Image 1 is a real photo of our university's motorbike parking gate. Image 2 is our university logo.
Keep the real gate, buildings, trees, ground and camera angle from Image 1 exactly as they are. Do not change the architecture.
Use the logo from Image 2 exactly as provided, do not redraw, recolor or distort it, and do not add any other text around it.
```

### Prompt theo từng cảnh

**3B.1. Sinh viên quẹt thẻ ở cổng thật** (ảnh bìa trang chủ, 16:9)
```
Add to the scene: a compact RFID card reader on a slim blue post (#1E73BE) beside the lane, and an automatic barrier arm with blue and white stripes. A female student in a white shirt and helmet, sitting on a scooter, taps her student card on the reader; a small green light glows and the barrier is lifting. A few students on scooters wait behind her. Place the logo from Image 2 on a clean blue sign above the gate. Keep natural daylight that matches Image 1. Photorealistic, the new elements must blend in with the original lighting, perspective and shadows.
```

**3B.2. Giờ cao điểm, hai luồng** (phần "Phân luồng gửi xe", 16:9)
```
Turn the scene into a busy lunchtime: Lane 1 on the right with RFID readers and automatic barriers where students tap cards and pass quickly; Lane 2 on the left where a staff member hands out paper tickets. Many students in white shirts and helmets on scooters, orderly flow. Add two plain blue lane signs reading "LUỒNG 1 – THẺ TỪ" and "LUỒNG 2 – VÉ GIẤY". Place the logo from Image 2 on the main sign above the gate. Photorealistic, match the original perspective and lighting.
```

**3B.3. Bảo vệ trong chốt** (16:9)
```
Add a small modern guard booth at the side of the gate with a large window. Inside, a friendly security guard in a light blue uniform looks at a monitor showing a green "approved" screen with a student card and a license plate. Through the window, a student on a scooter passes the raised barrier. Put the logo from Image 2 as a small plaque on the booth wall. Photorealistic, match the original lighting.
```

**3B.4. Cận cảnh đầu đọc tại cổng thật** (1:1)
```
Close-up at the gate entrance from Image 1, background softly blurred but still recognisable. A student's hand taps a cream-colored student card with a gold chip and a contactless symbol on a black RFID reader with a glowing green LED ring, mounted on a blue post. Place the logo from Image 2 small in the top-left corner of the card; no other text or numbers on the card. Macro photography, shallow depth of field.
```

**3B.5. Buổi tối** (tuỳ chọn, cho slide "hoạt động cả ngày", 16:9)
```
Same gate as Image 1 but at dusk, warm street lights on, the RFID reader's green LED and the barrier's reflective stripes glowing. One student on a scooter taps a card to exit. The logo from Image 2 on a softly backlit blue sign above the gate. Keep the architecture identical to Image 1. Photorealistic night photography, no motion blur on the student.
```

### Nếu kết quả chưa khớp

| Vấn đề | Thêm vào prompt |
|---|---|
| AI vẽ lại cổng khác hẳn | `Edit Image 1 only by adding the new elements. Do not regenerate the background.` |
| Logo bị méo hoặc sai chữ | Bỏ logo khỏi prompt (`leave the sign blank`), rồi dán logo thật bằng Canva |
| Chữ trên biển sai dấu tiếng Việt | `leave all signs blank`, rồi tự gõ chữ bằng Canva |
| Người trông giả, mặt bị méo | `people seen from a distance or from behind, natural poses` |
| Màu lệch với website | Thêm lại đoạn chung ở mục 2 vào cuối prompt |

---

## 4. Mẹo

- **Không dùng ảnh hay tên người thật** (kể cả ảnh thẻ sinh viên thật). Để AI tự tạo người.
- **Không đưa logo ngân hàng và số thẻ** vào ảnh (đoạn chung đã có `no bank logos, no card numbers`).
- Nếu ảnh có chữ bị sai, thêm `no text, no letters` vào prompt rồi tự gõ chữ sau.
- Muốn các ảnh trông cùng một bộ thì giữ nguyên **đoạn chung** ở mục 2.
- **Midjourney:** thêm tham số cuối prompt, VD `--style raw --ar 16:9` (đổi tỉ lệ theo từng ảnh).
- **ChatGPT / Gemini:** nói rõ tỉ lệ bằng lời, VD `Wide landscape format 16:9`.

---

## 5. Đưa ảnh vào website

1. Xuất ảnh dạng `.webp` hoặc `.jpg`, rộng khoảng **1600px**, mỗi ảnh **dưới 300 KB**.
2. Lưu vào thư mục `public/img/`, đặt tên không dấu, VD:

| File | Nội dung |
|---|---|
| `public/img/hero-cong.webp` | 3.1 – Ảnh bìa trang chủ |
| `public/img/quet-the.webp` | 3.2 – Cận cảnh quẹt thẻ |
| `public/img/bao-ve.webp` | 3.3 – Bảo vệ ở cổng |
| `public/img/phan-luong.webp` | 3.4 – Hai luồng vào/ra |
| `public/img/dang-ky-dt.webp` | 3.5 – Đăng ký trên điện thoại |
| `public/img/minh-hoa.webp` | 3.6 – Minh hoạ dạng phẳng |
| `public/img/sa-ban.webp` | 3.7 – Mô hình ESP32 |

3. Gửi ảnh lại để gắn vào trang chủ, trang hướng dẫn và trang đăng ký.
