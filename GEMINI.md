# GEMINI.md — Project Handover & SDLC Summary

## 1. ภาพรวมโปรเจกต์ (Project Overview)
**Digital Twin Room (Studio Twin 304)** — เว็บแอปพลิเคชัน 3D Digital Twin จำลองห้องจริงของผู้ใช้ด้วย **Vite + Three.js** รองรับการ Deploy บน **GitHub Pages** พร้อมระบบจำลองเซ็นเซอร์อุณหภูมิ/ความชื้น, ระบบตัดสินใจอัตโนมัติ (Automation Engine) และรองรับทั้ง **Web Desktop/Mobile**, **WebXR VR** และ **Cardboard Stereo VR + Gyroscope**

## 2. ขั้นตอนการพัฒนาตามมาตรฐาน SDLC
1. **Requirement Clarification (`get-req`):** วิเคราะห์วิดีโอห้อง 46 วินาที (15 เฟรมครบ 4 มุม) และเก็บข้อกำหนด `2A` (Simulation + Thermal Feedback), `3A` (Auto/Manual + Threshold + Hysteresis), `4A` (WebXR + Cardboard/Gyro + 3D Desktop), `5B` (Vite + Three.js + GitHub Actions)
2. **Phase 1 — Architecture & UI/UX Design Plan:** ออกแบบระบบ **Architectural Spatial Glass** (Smoked Glass HUD, IBM Plex Sans Thai + JetBrains Mono `tabular-nums`, Semantic Status Accents, Inline SVG Icons) และ Spatial 3D Tablet + Gaze Reticle สำหรับโหมด VR
3. **Phase 2 — Modular Implementation:** แยกโครงสร้างชัดเจนเป็น `src/core/`, `src/scene/`, `src/vr/`, `src/ui/`, `src/utils/` และ GitHub Actions Workflow ที่ `.github/workflows/deploy.yml`
4. **Phase 3 — Testing & Verification:**
   - **Unit & Integration Tests (`Vitest`):** 14/14 tests ผ่านทั้งหมด (`tests/unit/automationEngine.test.js`, `tests/unit/thermalSimulator.test.js`)
   - **End-to-End UI Tests (`Playwright Headless`):** 6/6 tests ผ่านทั้งหมด (`tests/e2e/digitalTwin.spec.js`) ไม่มี Console Error หรือ Page Error
   - **Production Build (`Vite`):** Build สำเร็จพร้อม Relative Asset Path (`base: './'`) สำหรับ GitHub Pages

## 3. โครงสร้างไฟล์หลัก
- `src/core/stateStore.js` — Reactive State Store (Pub/Sub) ศูนย์กลางซิงก์ Web HUD, 3D Scene และ VR Spatial HUD
- `src/core/automationEngine.js` — กฎควบคุมอัตโนมัติพร้อม Hysteresis, Auto Night Lights และ Threshold Validation
- `src/core/thermalSimulator.js` — โมเดลอุณหภูมิภายนอกตามเวลาและ Thermal Feedback จากแอร์/พัดลม
- `src/scene/roomGeometry.js`, `furnitureBuilder.js`, `appliancesBuilder.js`, `textures.js`, `createScene.js` — ฉาก 3D ห้องจริง, Procedural CanvasTextures, แสงกลางวัน-กลางคืน, และอุปกรณ์ที่คลิกโต้ตอบได้จริง
- `src/vr/spatialHud.js`, `vrManager.js`, `cardboardManager.js` — แผงควบคุมลอย 3D (1024×640 CanvasTexture), WebXR Controller Raycaster + Floor Teleport, และ Cardboard StereoEffect + Gyroscope + Gaze Dwell (1.2 วิ)
- `src/ui/styles.css`, `icons.js`, `sparklineChart.js`, `hudController.js` — Web HUD โทน Architectural Spatial Glass รองรับ Mobile Bottom Sheet และคีย์ลัด (`1–4`, `L`, `A`, `F`, `H`)
- `.github/workflows/deploy.yml` — GitHub Actions อัตโนมัติสำหรับรัน Unit Tests, Build และ Deploy ไปยัง GitHub Pages

## 4. คำสั่งรันและทดสอบบน Windows PowerShell
```powershell
# ติดตั้ง Dependencies
npm install

# รันโหมดพัฒนา (Dev Server)
npm run dev

# รัน Unit Tests (Vitest)
npm test

# สร้างไฟล์ Production สำหรับ GitHub Pages
npm run build

# รัน E2E Tests แบบ Headless (Playwright)
npm run test:e2e
```

## 5. วิธี Deploy ขึ้น GitHub Pages
1. Push โค้ดขึ้น GitHub Repository ที่ branch `main`
2. ไปที่ **Repository Settings → Pages → Build and deployment → Source** เลือก **GitHub Actions**
3. Workflow `.github/workflows/deploy.yml` จะรัน `npm test` → `npm run build` → Deploy โฟลเดอร์ `dist/` ขึ้น GitHub Pages อัตโนมัติ
