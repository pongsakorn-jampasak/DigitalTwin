# GEMINI.md — Project Handover & SDLC Summary (v2)

## 1. ภาพรวมโปรเจกต์ (Project Overview)
**Digital Twin Room (Studio Twin 304 — v2)** — เว็บแอปพลิเคชัน 3D Digital Twin จำลองห้องจริงของผู้ใช้ด้วย **Vite + Three.js** รองรับการ Deploy บน **GitHub Pages** พร้อมระบบจำลองเซ็นเซอร์อุณหภูมิ/ความชื้น, ระบบตัดสินใจอัตโนมัติ (Automation Engine), มิเตอร์พลังงาน & คำนวณค่าไฟเรียลไทม์, ภาพความร้อน 3D + เส้นกระแสลม, ผ้าม่าน/ประตูระเบียง/สวิตช์ผนังโต้ตอบได้, เสียง 3D Spatial Audio, Live IoT MQTT/WebSocket Bridge และรองรับทั้ง **Web Desktop (Orbit + WASD + First-Person)**, **WebXR VR (Parabolic Teleport + Comfort Vignette)** และ **Cardboard Stereo VR + Gyroscope**

## 2. ขั้นตอนการพัฒนาตามมาตรฐาน SDLC
1. **v1 Foundation:** วิเคราะห์วิดีโอห้อง 46 วินาที, เก็บสเปก (`2A, 3A, 4A, 5B`), ออกแบบ Architectural Spatial Glass UI/UX, พัฒนาและ Deploy บน GitHub Pages
2. **Locomotion & VR Precision Fix:** เพิ่ม `WASD` + `Q/E` (รองรับคีย์บอร์ดไทย), Auto Eye-Height Calibration (`1.62m`), Head-Directed VR Walking + 30° Snap Turn, Offset-Compensated Teleport, Laser Hit Cursor, Haptics และ Appliance Hover Highlight
3. **v2 Full 6-Feature Upgrade:**
   - **Energy & Cost Monitor (`energyCalculator.js`):** กำลังไฟ Watts เรียลไทม์, หน่วยสะสม kWh, ประมาณการค่าไฟบาท/วัน-เดือน (ปรับเรทได้), % ประหยัดไฟจากโหมด AUTO และ Export CSV
   - **3D Thermal Heatmap & Airflow Overlay (`thermalOverlay.js`):** สนามอุณหภูมิ 28×32 เรียลไทม์ + เส้นกระแสลม 3D จากแอร์, พัดลม 2 ตัว และประตูระเบียง
   - **Interactive Room Environment (`roomGeometry.js`, `thermalSimulator.js`):** ผ้าม่านสีฟ้า 2 ด้าน (เปิดรับแสงแดด/เพิ่มความร้อนแดด), ประตูระเบียงบานเลื่อน (ระบายอากาศธรรมชาติ), สวิตช์ไฟผนัง และรีโมตแอร์บนผนัง
   - **3D Spatial Audio (`spatialAudio.js`):** Web Audio API PositionalAudio บนแอร์และพัดลม + เสียงคลิกสวิตช์/รีโมต
   - **VR Comfort & First-Person (`vrManager.js`, `firstPersonController.js`):** Parabolic Teleport Arc, VR Comfort Vignette Shader, Spatial HUD v2 และโหมดเดินบุคคลที่หนึ่ง (`V`)
   - **Live IoT Bridge & Scenarios (`iotBridge.js`, `stateStore.js`):** Pure-browser WebSocket JSON & MQTT 3.1.1 over WSS + Mock JSON Injector + ตัวอย่างโค้ด ESP32 + 4 Scenario Presets + บันทึกค่าลง `localStorage`

## 3. ผลการทดสอบล่าสุด (v2 Verification Results)
- **Unit & Integration Tests (`npm test` / Vitest):** **31/31 ผ่านทั้งหมด** (5 test suites: `automationEngine`, `thermalSimulator`, `vrLocomotion`, `energyCalculator`, `iotBridge`)
- **Production Build (`npm run build` / Vite):** Build สำเร็จ (2.06s) พร้อม Relative Asset Path (`base: './'`)
- **End-to-End UI Tests (`npm run test:e2e` / Playwright Headless):** **9/9 ผ่านทั้งหมด** ไม่มี Console Error หรือ Page Error ครอบคลุมครบทุกฟีเจอร์ v1 & v2

## 4. โครงสร้างไฟล์หลัก
- `src/core/` — `stateStore.js`, `automationEngine.js`, `thermalSimulator.js`, `energyCalculator.js`, `iotBridge.js`
- `src/scene/` — `createScene.js`, `roomGeometry.js`, `furnitureBuilder.js`, `appliancesBuilder.js`, `textures.js`, `thermalOverlay.js`, `spatialAudio.js`
- `src/vr/` — `vrLocomotion.js`, `spatialHud.js`, `vrManager.js`, `cardboardManager.js`
- `src/utils/` — `cameraPresets.js`, `wasdController.js`, `firstPersonController.js`
- `src/ui/` — `styles.css`, `icons.js`, `sparklineChart.js`, `hudController.js`
- `.github/workflows/deploy.yml` — GitHub Actions อัตโนมัติสำหรับรัน Unit Tests, Build และ Deploy ไปยัง GitHub Pages

## 5. คำสั่งรันและทดสอบบน Windows PowerShell
```powershell
npm install
npm run dev
npm test
npm run build
npm run test:e2e
```

## 6. ลิงก์ใช้งานจริง
- **Live GitHub Pages:** https://pongsakorn-jampasak.github.io/DigitalTwin/
- **Repository:** https://github.com/pongsakorn-jampasak/DigitalTwin
