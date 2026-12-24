# Studio Twin 304 — 3D Digital Twin Room (Three.js + VR)

เว็บแอปพลิเคชัน **3D Digital Twin** จำลองห้องพักจริงด้วย **Vite + Three.js** พร้อมระบบจำลองเซ็นเซอร์อุณหภูมิ/ความชื้น, ระบบตัดสินใจควบคุมอุปกรณ์อัตโนมัติ (Automation Engine) และรองรับทั้ง **Web Desktop/Mobile**, **WebXR VR** และ **Cardboard Stereo VR + Gyroscope**

### 🔗 Live Demo
👉 **เปิดใช้งานออนไลน์ผ่าน GitHub Pages:** https://pongsakorn-jampasak.github.io/DigitalTwin/

---

## ✨ ฟีเจอร์หลัก (Key Features)

### 1. 3D Room Reconstruction & Interactive Appliances
- จำลองผังห้อง เฟอร์นิเจอร์ และอุปกรณ์ตามห้องจริงครบทุกโซน (เตียง, หน้าต่างม่านฟ้า 2 ด้าน, ประตูระเบียงและราวตากผ้า, โต๊ะทำงานพร้อมโน้ตบุ๊ก, ชั้นวางของ, โซนไมโครเวฟ/ตู้เย็นเล็ก, ตู้เสื้อผ้า และแผงสวิตช์หน้าประตู)
- **อุปกรณ์ที่ควบคุมและโต้ตอบในฉาก 3D ได้จริง:**
  - **ไฟนีออนเพดาน 2 จุด** — ปรับเปิด-ปิดและความสว่างพร้อมแสงตกกระทบจริงในห้อง
  - **แอร์ติดผนัง** — แอนิเมชันบานสวิง, ไฟ LED สถานะ, ปรับอุณหภูมิเป้าหมาย (`18–28°C`) และอนุภาคลมเย็น
  - **พัดลมเพดาน 3 ใบพัด** — หมุนสมูทตามความแรงระดับ `0–3` พร้อมความเฉื่อย
  - **พัดลมตั้งพื้นหน้าประตู** — ปรับระดับ `0–3` และเปิด/ปิดโหมดส่ายได้
  - **กล่องเซ็นเซอร์ IoT ติดผนัง** — จอ OLED แสดงอุณหภูมิและความชื้นแบบเรียลไทม์

### 2. Sensor Simulation & Thermal Physics
- ปรับค่า **อุณหภูมิ (`15–45°C`)**, **ความชื้น (`20–95%`)** และ **ช่วงเวลาของวัน (`00:00–23:59`)** ได้ทันที พร้อมเปลี่ยนแสงท้องฟ้าและแสงแดดตามเวลา
- **Thermal Feedback:** เมื่อเปิดแอร์หรือพัดลม อุณหภูมิและความชื้นในห้องจะค่อยๆ ลดลงตามโมเดลจำลอง (ปรับความเร็วการจำลองได้ `1× / 5× / 20×`) พร้อมกราฟ Sparkline แสดงแนวโน้ม

### 3. Automation Rules Engine (Auto / Manual + Hysteresis)
- สลับโหมด **AUTO / MANUAL** ได้ตลอดเวลา และปรับแก้ไขเกณฑ์ (Threshold) บนหน้าเว็บพร้อม Validation ป้องกันค่าผิดเงื่อนไข
- เกณฑ์เริ่มต้นพร้อม **Hysteresis (±0.5°C)** กันเปิด-ปิดถี่:
  - อุณหภูมิ `> 27°C` → เปิดพัดลมเพดานและพัดลมตั้งพื้น
  - อุณหภูมิ `> 30°C` → เปิดแอร์ (เป้าหมาย `24°C`) + พัดลมเพดานช่วยกระจายลม
  - อุณหภูมิ `< 24°C` → ปิดแอร์และพัดลมทั้งหมด
  - ช่วงกลางคืน (`18:30 – 06:00`) → เปิดไฟนีออนอัตโนมัติ (ตั้งเปิด/ปิดกฎนี้ได้)
- มี **Decision Log** บันทึกเหตุผลการตัดสินใจของระบบแบบเรียลไทม์

### 4. Dual VR Experience (WebXR + Mobile Cardboard)
- **WebXR VR (Meta Quest / แว่น VR):** เล็งเลเซอร์จาก Controller กดปุ่มบน **Spatial 3D Control Tablet** ที่ลอยในห้อง, ชี้กดที่ตัวเครื่อง (แอร์/พัดลม/ไฟ) โดยตรง และชี้พื้นเพื่อ **Teleport** เดินรอบห้อง
- **Cardboard / Mobile Gyroscope Mode:** แสดงผล Stereo Split-Screen + หมุนตาม Gyroscope (รองรับขอสิทธิ์ iOS) + **Gaze Dwell Reticle** (จ้องที่ปุ่มหรืออุปกรณ์ 1.2 วินาทีเพื่อสั่งงานโดยไม่ต้องใช้จอย)

---

## ⌨️ คีย์ลัดบน Desktop
| ปุ่ม | การทำงาน |
| --- | --- |
| `1` – `4` | เปลี่ยนมุมกล้องลัด (ทั้งห้อง / โต๊ะทำงาน / เตียง-แอร์ / ประตู) |
| `L` | เปิด/ปิด ไฟนีออนเพดาน |
| `A` | เปิด/ปิด แอร์ติดผนัง |
| `F` | เปิด/ปิด พัดลมทั้งหมด |
| `H` | ซ่อน/แสดง แผงควบคุม (HUD) |

---

## 🛠️ Tech Stack
- **3D & VR:** [Three.js](https://threejs.org/) (`OrbitControls`, `WebXR`, `StereoEffect`)
- **Build & Tooling:** [Vite](https://vite.dev/)
- **Testing:** [Vitest](https://vitest.dev/) (Unit Tests) & [Playwright](https://playwright.dev/) (Headless E2E Tests)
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
