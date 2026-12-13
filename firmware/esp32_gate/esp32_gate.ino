/*
 * CỔNG BARIE THẺ TỪ CHO SA BÀN – ESP32 + RC522 + Servo
 * Đồ án nhóm 03 – Ứng dụng thẻ từ RFID trong quản lý phương tiện ra vào, ĐHSP Đà Nẵng
 *
 * Quẹt thẻ → ESP32 gửi mã UID lên website (/api/gate/scan) → website kiểm tra vé tháng
 * → hợp lệ: đèn xanh, bíp 1 tiếng, nâng barie 3 giây; không hợp lệ: đèn đỏ, bíp dài.
 *
 * Thư viện cần cài (Arduino IDE → Tools → Manage Libraries):
 *   - MFRC522 (tác giả GithubCommunity)
 *   - ESP32Servo (tác giả Kevin Harrington)
 *   - ArduinoJson (tác giả Benoit Blanchon), bản 7
 * Board: "ESP32 Dev Module" (cài ESP32 board package của Espressif)
 *
 * Sơ đồ nối dây:
 *   RC522  SDA(SS) → GPIO 5     SCK → GPIO 18    MOSI → GPIO 23
 *          MISO    → GPIO 19    RST → GPIO 22    3.3V → 3V3 (KHÔNG cắm 5V)   GND → GND
 *   Servo SG90  tín hiệu (cam) → GPIO 13, đỏ → 5V (VIN), nâu → GND
 *   LED xanh → GPIO 26 (qua điện trở 220Ω), LED đỏ → GPIO 27 (qua 220Ω), Buzzer → GPIO 25
 */
#include <WiFi.h>
#include <HTTPClient.h>
#include <SPI.h>
#include <MFRC522.h>
#include <ESP32Servo.h>
#include <ArduinoJson.h>

// ======= CẤU HÌNH – SỬA CHO PHÙ HỢP =======
const char* WIFI_SSID = "TEN_WIFI";              // Wi-Fi chung với laptop chạy website (có thể dùng điểm phát từ điện thoại)
const char* WIFI_PASS = "MAT_KHAU_WIFI";
const char* SERVER    = "http://192.168.1.10:3000"; // IP của laptop chạy website (xem README)
const char* DEVICE_KEY = "DAN_KHOA_THIET_BI_VAO_DAY"; // Trang Quản lý → Cài đặt → Khoá thiết bị
const char* GATE      = "in";                    // "in" = cổng vào, "out" = cổng ra, "auto" = tự xác định
const char* DEVICE_NAME = "ESP32-CONG-VAO";

// Định dạng mã thẻ – phải GIỐNG với đầu đọc USB dùng khi cấp thẻ (xem README, mục "Khớp mã thẻ")
const bool UID_AS_DECIMAL    = false;  // true: gửi số thập phân 10 chữ số (nhiều đầu đọc USB gõ kiểu này)
const bool UID_REVERSE_BYTES = false;  // true: đảo thứ tự byte trước khi đổi
// ==========================================

#define SS_PIN    5
#define RST_PIN   22
#define SERVO_PIN 13
#define LED_OK    26
#define LED_ERR   27
#define BUZZER    25

MFRC522 rfid(SS_PIN, RST_PIN);
Servo barrier;
const int BARRIER_DOWN = 0, BARRIER_UP = 90;

String readUid() {
  byte b[10];
  byte n = rfid.uid.size;
  for (byte i = 0; i < n; i++) b[i] = rfid.uid.uidByte[UID_REVERSE_BYTES ? n - 1 - i : i];
  if (UID_AS_DECIMAL && n == 4) {
    uint32_t v = ((uint32_t)b[0] << 24) | ((uint32_t)b[1] << 16) | ((uint32_t)b[2] << 8) | b[3];
    char buf[11];
    snprintf(buf, sizeof(buf), "%010lu", (unsigned long)v);
    return String(buf);
  }
  String s;
  for (byte i = 0; i < n; i++) {
    if (b[i] < 0x10) s += "0";
    s += String(b[i], HEX);
  }
  s.toUpperCase();
  return s;
}

void beep(int ms) { digitalWrite(BUZZER, HIGH); delay(ms); digitalWrite(BUZZER, LOW); }

void showOk() {
  digitalWrite(LED_OK, HIGH);
  beep(120);
  barrier.write(BARRIER_UP);
  delay(3000);                // giữ barie mở 3 giây cho xe qua
  barrier.write(BARRIER_DOWN);
  digitalWrite(LED_OK, LOW);
}

void showError() {
  digitalWrite(LED_ERR, HIGH);
  beep(600);
  delay(1200);
  digitalWrite(LED_ERR, LOW);
}

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.printf("Dang ket noi Wi-Fi %s", WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) { delay(250); Serial.print("."); }
  Serial.println(WiFi.status() == WL_CONNECTED ? "\nDa ket noi, IP: " + WiFi.localIP().toString() : "\nKHONG ket noi duoc Wi-Fi");
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_OK, OUTPUT); pinMode(LED_ERR, OUTPUT); pinMode(BUZZER, OUTPUT);
  barrier.attach(SERVO_PIN);
  barrier.write(BARRIER_DOWN);
  SPI.begin();
  rfid.PCD_Init();
  connectWifi();
  Serial.println("San sang. Hay quet the...");
}

void loop() {
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) { delay(50); return; }
  String uid = readUid();
  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
  Serial.println("Ma the: " + uid);

  connectWifi();
  if (WiFi.status() != WL_CONNECTED) {
    // Mất mạng: không tự mở, bảo vệ xử lý thủ công (đúng quy trình mục 4.7 báo cáo)
    Serial.println("Mat ket noi -> bao ve xu ly thu cong");
    showError();
    return;
  }

  HTTPClient http;
  http.begin(String(SERVER) + "/api/gate/scan");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_KEY);
  http.setTimeout(4000);
  String body = String("{\"uid\":\"") + uid + "\",\"gate\":\"" + GATE + "\",\"device\":\"" + DEVICE_NAME + "\"}";
  int code = http.POST(body);
  String resp = http.getString();
  http.end();

  if (code != 200) {
    Serial.printf("Loi may chu (HTTP %d): %s\n", code, resp.c_str());
    showError();
    return;
  }

  JsonDocument doc;
  if (deserializeJson(doc, resp)) { Serial.println("Phan hoi khong hop le"); showError(); return; }
  const char* title = doc["title"] | "";
  const char* reason = doc["reason"] | "";
  Serial.printf("%s - %s\n", title, reason);
  if (!doc["person"].isNull()) {
    Serial.printf("  %s | %s | Bien so: %s\n", (const char*)(doc["person"]["full_name"] | ""),
                  (const char*)(doc["person"]["mssv"] | ""), (const char*)(doc["person"]["plate"] | ""));
  }

  // Chỉ mở barie khi website đã ghi nhận lượt vào/ra (có session_id)
  if (!doc["session_id"].isNull()) showOk();
  else showError();
}
