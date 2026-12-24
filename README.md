# Studio Twin 304 — 3D Digital Twin Room (Three.js + VR + IoT)

เว็บแอปพลิเคชัน **3D Digital Twin (v2)** จำลองห้องพักจริงด้วย **Vite + Three.js** พร้อมระบบจำลองเซ็นเซอร์อุณหภูมิ/ความชื้น, ระบบตัดสินใจควบคุมอุปกรณ์อัตโนมัติ (Automation Engine), มิเตอร์พลังงานและค่าไฟเรียลไทม์, โหมดภาพความร้อน 3D + ทิศทางลม, เสียงรอบทิศทาง 3D, การเชื่อมต่อ IoT จริง (MQTT over WSS / WebSocket) และรองรับทั้ง **Web Desktop/Mobile**, **WebXR VR** และ **Cardboard Stereo VR + Gyroscope**

### 🔗 Live Demo
👉 **เปิดใช้งานออนไลน์ผ่าน GitHub Pages:** https://pongsakorn-jampasak.github.io/DigitalTwin/

---

## ✨ ฟีเจอร์หลัก (Key Features)

### 1. 3D Room Reconstruction & Interactive Environment
- จำลองผังห้อง เฟอร์นิเจอร์ และอุปกรณ์ตามห้องจริงครบทุกโซน (เตียง, หน้าต่างม่านฟ้า 2 ด้าน, ประตูระเบียงและราวตากผ้า, โต๊ะทำงานพร้อมโน้ตบุ๊ก, ชั้นวางของ, โซนไมโครเวฟ/ตู้เย็นเล็ก, ตู้เสื้อผ้า และแผงสวิตช์หน้าประตู)
- **อุปกรณ์และสิ่งแวดล้อมที่คลิก/โต้ตอบใน 3D และ VR ได้จริง:**
  - **ไฟนีออนเพดาน 2 จุด** (พร้อม **สวิตช์ไฟผนัง** ข้างประตูที่คลิกได้จริง)
  - **แอร์ติดผนัง** (บานสวิง, ไฟ LED, ปรับอุณหภูมิ `18–28°C`, ละอองลมเย็น และ **รีโมตแอร์บนผนัง** ที่คลิกได้จริง)
  - **พัดลมเพดาน 3 ใบพัด** และ **พัดลมตั้งพื้นหน้าประตู** (ระดับ `0–3`, ส่ายซ้าย-ขวา)
  - **ผ้าม่านหน้าต่างสีฟ้า 2 ด้าน** — เปิด/ปิดม่านได้จริง มีผลต่อแสงสว่างและความร้อนจากแสงแดด
  - **ประตูระเบียงบานเลื่อน** — เลื่อนเปิด/ปิดเพื่อระบายอากาศธรรมชาติกับภายนอก
  - **กล่องเซ็นเซอร์ IoT ติดผนัง** — จอ OLED แสดงอุณหภูมิ/ความชื้นแบบเรียลไทม์

### 2. 3D Thermal Heatmap, Airflow Streamlines & Energy Monitor
- **Thermal View (`T`):** แสดงแผนที่ความร้อน 3D ทั่วทั้งห้อง (โซนรับแดดจากหน้าต่าง, โซนความเย็นจากแอร์, การระบายอากาศจากประตูระเบียง) พร้อมเส้นกระแสลมหมุนเวียน 3D
- **Energy & Cost Digital Twin:** คำนวณกำลังไฟเรียลไทม์ (**Watts**), หน่วยสะสม (**kWh**), ประมาณการค่าไฟ (**บาท/วัน และ บาท/เดือน**) ตั้งเรทค่าไฟต่อหน่วยได้ (`4.2฿` / `7.0฿` หรือกำหนดเอง), แสดง **% ประหยัดไฟจากโหมด AUTO** และ **Export CSV**

### 3. Automation Engine, Scenarios & Live IoT Bridge
- โหมด **AUTO / MANUAL** ปรับ Threshold + **Hysteresis (±0.5°C)** และ **Auto Night Lights** พร้อมบันทึกค่าลง `localStorage` อัตโนมัติ และมี **Decision Log**
- **Scenario Presets 1 คลิก:** `เมษา 38°C`, `ฝนตก 23°C`, `โหมดนอน`, `ไม่อยู่ห้อง`
- **Live IoT Bridge (แท็บ IoT):** รองรับการรับค่าเซ็นเซอร์จริงผ่าน **MQTT 3.1.1 over WSS** และ **WebSocket JSON** (ทำงานบนเบราว์เซอร์โดยตรง) พร้อมปุ่มทดสอบยิง JSON และ **ตัวอย่างโค้ด ESP32 + DHT22**

### 4. Dual VR Experience + Spatial 3D Audio
- **WebXR VR (Meta Quest / แว่น VR):** Auto Eye-Height Calibration (`1.62m`), จอยซ้ายเดินตามทิศมอง, จอยขวาหมุน `30°`, **Parabolic Teleport Arc** วาร์ปข้ามเฟอร์นิเจอร์, **Comfort Vignette** ลดอาการเวียนหัว, Haptic feedback, แผงลอย **Spatial VR HUD** (เรียกมาข้างหน้าด้วยปุ่ม Grip)
- **Cardboard / Mobile Gyroscope VR:** Stereo Split-Screen + Gyroscope + Gaze Dwell (`1.2 วิ`) สำหรับกดอุปกรณ์และจ้องพื้นเพื่อเดิน
- **3D Positional Spatial Audio (`M`):** เสียงลมแอร์/พัดลมแบบ 3 มิติตามตำแหน่งยืนจริง + เสียงคลิกสวิตช์และเสียงติ๊ดรีโมตแอร์ (สังเคราะห์ด้วย Web Audio API)

---

## ⌨️ คีย์ลัดและการควบคุม (Desktop & VR)
| ปุ่ม | การทำงาน |
| --- | --- |
| `W` `A` `S` `D` / ลูกศร | เดินหน้า-ถอยหลัง-เลื่อนซ้าย-ขวาตามทิศมุมกล้อง (รองรับแป้นพิมพ์ไทย/อังกฤษ, กด `Shift` เดินเร็ว) |
| `Q` / `E` | ปรับระดับความสูงกล้อง ลง / ขึ้น |
| `V` | สลับโหมดเดินบุคคลที่หนึ่ง (First-Person Mouse Look ระดับสายตา `1.62m`, กด `ESC` ออก) |
| `T` | เปิด/ปิด โหมดภาพความร้อน 3D & เส้นทิศทางลม (Thermal View) |
| `M` | เปิด/ปิด เสียงรอบทิศทาง 3D (Spatial Audio) |
| `1` – `4` | เปลี่ยนมุมกล้องลัด (ทั้งห้อง / โต๊ะทำงาน / เตียง-แอร์ / ประตู) |
| `L` / `C` / `F` | เปิด/ปิด ไฟนีออน (`L`) • แอร์ (`C`) • พัดลมทั้งหมด (`F`) |
| `H` | ซ่อน/แสดง แผงควบคุม (HUD) |
| **VR Controller** | จอยซ้ายเดินตามทิศมอง • จอยขวาหมุน 30° • Trigger กดอุปกรณ์/วาร์ปโค้ง • Grip เรียกแผงควบคุม |

---

## 🛠️ Tech Stack
- **3D, VR & Audio:** [Three.js](https://threejs.org/) (`OrbitControls`, `WebXR`, `StereoEffect`, `PositionalAudio`)
- **Build & Tooling:** [Vite](https://vite.dev/)
- **Testing:** [Vitest](https://vitest.dev/) (31 Unit Tests) & [Playwright](https://playwright.dev/) (9 Headless E2E Tests)
- **Deployment:** GitHub Actions → GitHub Pages

---

## 🚀 การติดตั้งและรันในเครื่อง (Local Development)

```bash
# ติดตั้ง Dependencies
npm install

# รัน Dev Server
npm run dev

# รัน Unit Tests (Vitest)
npm test

# รัน E2E Tests แบบ Headless (Playwright)
npm run test:e2e

# สร้างไฟล์ Production สำหรับ Deploy
npm run build
```
