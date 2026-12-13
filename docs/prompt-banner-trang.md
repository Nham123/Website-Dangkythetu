# Prompt ảnh banner trượt và ảnh các trang – từ ảnh "Cổng sinh viên"

Bộ prompt dùng **ảnh cổng "CỔNG SINH VIÊN"** (biển xanh lá, mái tôn xanh dương, 2 trụ barie vàng có logo, đầu đọc RFID, bàn bảo vệ, Lối ra / Lối vào) làm ảnh gốc, để mọi ảnh trên website trông như **cùng một địa điểm, cùng một bộ ảnh**.

- Dùng với công cụ nhận ảnh mẫu: **ChatGPT**, **Gemini**, **Ideogram (Remix)**, **Leonardo (Image to Image)**.
- Đính kèm: **Ảnh 1** = ảnh cổng sinh viên, **Ảnh 2** = logo trường (`public/img/logo-ued.png`).
- Prompt viết bằng tiếng Anh vì công cụ tạo ảnh hiểu tốt hơn. Phần giải thích bằng tiếng Việt.

---

## 1. Ảnh sẽ đặt ở đâu

| # | Vị trí trên website | Số ảnh | Kích thước xuất | Tên file gợi ý |
|---|---|---|---|---|
| A | **Banner trượt** đầu trang chủ (thay khối chữ nền xanh) | 4 | 1920 × 800 (tỉ lệ 12:5) | `banner-1.webp` … `banner-4.webp` |
| A' | Bản cắt cho điện thoại của từng banner | 4 | 1080 × 1200 | `banner-1-m.webp` … |
| B | Trang chủ – 4 bước "Quy trình đăng ký" | 4 | 800 × 600 (4:3) | `buoc-1.webp` … `buoc-4.webp` |
| C | Trang chủ – khối "Phân luồng gửi xe" | 1 | 1600 × 900 (16:9) | `phan-luong.webp` |
| D | Trang chủ – cạnh bảng phí / câu hỏi thường gặp | 1 | 1200 × 900 (4:3) | `the-sinh-vien.webp` |
| E | Đầu trang **Đăng ký**, **Tra cứu**, **Hướng dẫn** (dải mỏng) | 1 | 1920 × 480 (4:1) | `dai-trang.webp` |
| F | Trang **Đăng nhập sinh viên** (ảnh bên cạnh form) | 1 | 1000 × 1200 (5:6) | `dang-nhap-sv.webp` |
| G | Trang **Đăng nhập nhân viên** (ảnh nền) | 1 | 1920 × 1080 | `dang-nhap-nv.webp` |
| H | Ảnh xem trước khi chia sẻ link (Facebook, Zalo) | 1 | 1200 × 630 | `og-share.webp` |

---

## 2. Câu mở đầu chung (dán ở **đầu** mọi prompt)

```
Image 1 is our university's student parking gate "CỔNG SINH VIÊN". Image 2 is our university logo.
This is the same place in every image: keep the green sign with the text "ĐẠI HỌC SƯ PHẠM - ĐẠI HỌC ĐÀ NẴNG / CỔNG SINH VIÊN", the blue metal awning, the two yellow barrier posts with the round logo, the RFID readers on black posts, the "LỐI RA" and "LỐI VÀO" blue signs, the old cream building on the left and the green trees exactly as in Image 1.
Do not rewrite, translate or misspell any Vietnamese text on the signs. If a sign must be visible, copy it from Image 1; otherwise keep it out of frame or blurred.
Use the logo from Image 2 exactly as provided, never redraw it.
```

## 3. Đoạn phong cách chung (dán ở **cuối** mọi prompt)

```
Style: realistic editorial photography, bright natural daylight of central Vietnam, slightly warm tone, clean and professional, sharp subject with gentle background blur. Colors should harmonize with university blue #1E73BE, deep blue #054FA8 and golden yellow. Real-looking Vietnamese university students wearing helmets, casual clothes. No watermark, no extra text, no bank logos, no card numbers, no readable license plates.
```

---

## 4. Banner trượt trang chủ (A)

Mỗi banner chừa **một vùng yên tĩnh** (trời, tường, bóng mái hiên) để website đặt tiêu đề và nút lên trên. Vùng chữ xen kẽ trái/phải cho slide sinh động.

### Banner 1 – Toàn cảnh cổng buổi sáng · *chữ bên trái*
Tiêu đề đi kèm: **"Gửi xe vé tháng bằng thẻ từ RFID"**
```
Wide cinematic shot of the gate from Image 1 in the early morning rush hour, camera slightly lower and further back than Image 1. Several students on scooters enter through the "LỐI VÀO" lane in an orderly line, the barrier arm on the right is lifting, the RFID reader glows green. Soft golden morning light through the trees. Keep the left 40% of the frame calm and uncluttered (building wall and soft shadow) so headline text can be placed there. Panoramic composition 12:5.
```

### Banner 2 – Cận cảnh quẹt thẻ · *chữ bên phải*
Tiêu đề đi kèm: **"Quẹt thẻ là qua – không xếp hàng nhận vé"**
```
Medium close-up at the "LỐI VÀO" lane of the gate in Image 1: a female student on a scooter, wearing a white helmet and a light jacket, stretches her hand to tap a cream-colored student card with a gold chip on the RFID reader on the black post; the reader shows a bright green light and the yellow barrier post with the round logo is visible beside her. The barrier arm is starting to lift. Background of the gate softly blurred. Keep the right 40% of the frame simple (blurred awning and trees) for headline text. Composition 12:5.
```

### Banner 3 – Bàn bảo vệ và màn hình kiểm soát · *chữ bên trái*
Tiêu đề đi kèm: **"Bảo vệ thấy ngay thẻ và biển số"**
```
Over-the-shoulder shot from behind the security guard at the white desk between the two lanes in Image 1. The guard in a light blue uniform looks at an open laptop whose screen shows a clean blue-and-green web page with a large green check mark, a student card image and a large license plate box (UI is blurred, no readable text). In the background a student on a scooter passes the raised barrier of "LỐI RA". Keep the left 40% of the frame darker and calm for headline text. Composition 12:5.
```

### Banner 4 – Đăng ký trên điện thoại trước cổng · *chữ bên phải*
Tiêu đề đi kèm: **"Đăng ký online trong 2 phút"**
```
A smiling female student standing next to her parked scooter near the gate in Image 1 (gate visible but softly blurred in the background), holding a smartphone that shows a clean blue-and-white registration form with a small card preview (blurred UI, no readable text). Backpack on her shoulder, helmet in her other hand. Shallow depth of field, natural daylight. Keep the right 40% of the frame simple (blurred gate and trees) for headline text. Composition 12:5.
```

### Bản cho điện thoại (A')
Dùng lại từng prompt trên, thay câu cuối bằng:
```
Vertical composition 9:10, subject in the lower half, keep the top 35% of the frame calm (sky, trees or awning) for headline text.
```

---

## 5. Ảnh 4 bước "Quy trình đăng ký" (B)

Cùng góc chụp gần, nền mờ, để 4 ảnh trông đồng bộ khi xếp cạnh nhau (tỉ lệ 4:3).

**Bước 1 – Đăng ký online**
```
Close-up of a student's hands holding a smartphone showing a blue-and-white online registration form (blurred UI), sitting on a scooter seat near the gate from Image 1, gate softly blurred in the background. Composition 4:3.
```

**Bước 2 – Chờ duyệt**
```
A parking office staff member at a small desk near the gate from Image 1, checking a student registration on a laptop with a large green "approved" check mark (blurred UI), a stack of neat papers and a small plant on the desk. Composition 4:3.
```

**Bước 3 – Nhận vé tại nhà xe**
```
At the guard desk of the gate in Image 1, a student hands over her cream-colored student card; the staff member taps it on a small black USB RFID reader next to a laptop. Hands and card in focus, faces partly out of frame. Composition 4:3.
```

**Bước 4 – Quẹt thẻ ra vào**
```
Side view of a student on a scooter tapping a card on the RFID reader of the "LỐI VÀO" lane from Image 1, green light on, barrier lifting, yellow post with the round logo visible. Composition 4:3.
```

---

## 6. Các ảnh khác

### C – Phân luồng gửi xe (trang chủ)
```
High three-quarter view of the gate area from Image 1 at noon, showing two clear flows: on the right "LỐI VÀO" lane with RFID barriers where students tap cards and pass quickly (Lane 1), and on the left a separate side lane where a staff member hands paper tickets to visitors (Lane 2). Orderly traffic, many scooters, trees casting soft shadows. Composition 16:9.
```

### D – Thẻ sinh viên dùng làm thẻ xe (cạnh bảng phí)
```
Macro photo of a hand holding a cream-colored student card with a gold chip and a contactless symbol (no readable text, no numbers, no bank logo; place the logo from Image 2 small in the top-left corner of the card) in front of the RFID reader of the gate from Image 1, green light glowing, yellow barrier post softly blurred behind. Composition 4:3.
```

### E – Dải đầu trang Đăng ký / Tra cứu / Hướng dẫn
```
Very wide, calm crop of the blue awning and the green "CỔNG SINH VIÊN" sign area from Image 1, seen from slightly below, with tree leaves at the top. Apply a soft dark-blue overlay feel (deep blue #054FA8 tones) so white text placed on top stays readable. No people in focus. Composition 4:1.
```

### F – Trang đăng nhập sinh viên
```
Portrait of a friendly male student wearing a grey hoodie and a helmet, sitting on his scooter in the "LỐI RA" lane of the gate in Image 1, holding up his student card toward the camera with a small smile (card face blurred). Background gate softly blurred. Vertical composition 5:6.
```

### G – Trang đăng nhập nhân viên (ảnh nền)
```
Calm wide shot of the guard desk and both lanes of the gate in Image 1 in the late afternoon, no students passing, barriers down, RFID readers glowing softly, the guard reviewing a laptop. Leave the center of the frame calm and slightly darker so a white login card can be placed on top. Composition 16:9.
```

### H – Ảnh chia sẻ link (Facebook, Zalo)
```
The gate from Image 1, straight-on view with the green "CỔNG SINH VIÊN" sign fully visible and sharp, one student on a scooter tapping a card at "LỐI VÀO", green light on. Leave the bottom 30% of the frame as clean blurred ground so a title can be added later. Composition 1200 x 630.
```

---

## 7. Nếu kết quả chưa đúng

| Vấn đề | Thêm vào prompt |
|---|---|
| AI vẽ lại cổng khác hẳn | `Edit Image 1 only: keep the background pixels, change only the people and the parts described.` |
| Chữ trên biển bị sai dấu | `Keep the sign identical to Image 1, do not regenerate any text.` – hoặc để biển ngoài khung, ghép lại sau |
| Logo méo | Bỏ logo khỏi prompt, dán logo thật bằng Canva |
| Mặt người bị méo | `people seen from the side or from behind, faces partly hidden by helmets` |
| Ảnh các bước trông không cùng bộ | Tạo cả 4 ảnh trong **cùng một cuộc trò chuyện**, nhắc `same lighting and color grading as the previous image` |
| Thiếu chỗ đặt chữ ở banner | Nhắc lại `keep the left (right) 40% of the frame empty and calm` |

---

## 8. Lưu ý trước khi đưa lên website

- Ảnh cổng gốc là **ảnh do AI tạo**. Nên ghi nhỏ "Ảnh minh hoạ" ở góc banner để người xem không hiểu nhầm là cổng thật đã lắp đặt.
- Không dùng ảnh hay tên người thật. Không để **biển số xe đọc được** trong ảnh.
- Xuất `.webp`, banner dưới **350 KB**, các ảnh khác dưới **250 KB**. Lưu vào `public/img/` theo tên ở mục 1.
- Gửi lại ảnh để làm **banner trượt** (tự chuyển sau 6 giây, có nút chuyển và chấm chỉ vị trí, chữ và nút "Đăng ký ngay" đặt trên ảnh) và gắn các ảnh còn lại vào từng trang.
