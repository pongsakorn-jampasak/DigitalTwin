import { expect, test } from '@playwright/test';

test.describe('Digital Twin Room 3D & VR E2E', () => {
  test('renders 3D room canvas with zero console/page errors and responsive HUD', async ({ page }) => {
    const errors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');

    const canvas = page.locator('#canvas-host canvas');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box.width).toBeGreaterThan(800);
    expect(box.height).toBeGreaterThan(500);

    await expect(page.locator('#hud-temp')).toContainText('°C');
    await expect(page.locator('#mode-pill-text')).toHaveText('AUTO');

    expect(errors).toEqual([]);
  });

  test('auto mode responds to temperature sensor slider and updates devices + decision log', async ({ page }) => {
    await page.goto('/');

    // Pause simulation so slider test is deterministic
    await page.click('#tab-btn-sensors');
    await page.click('#btn-sim-play');
    await expect(page.locator('#sim-play-label')).toHaveText('หยุดจำลองชั่วคราว');

    // Raise sensor temp to 32.5°C -> should trigger AC on
    await page.locator('#slider-temp').fill('32.5');
    await page.locator('#slider-temp').dispatchEvent('input');
    await expect(page.locator('#hud-temp')).toHaveText('32.5°C');

    // Check Devices tab shows AC active
    await page.click('#tab-btn-devices');
    await expect(page.locator('#toggle-ac')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#card-ac')).toHaveClass(/is-on/);

    // Check Rules tab Decision Log captured AC trigger
    await page.click('#tab-btn-rules');
    await expect(page.locator('#decision-log')).toContainText('เปิดแอร์');

    // Lower temp to 22.0°C -> should turn off AC and fans
    await page.click('#tab-btn-sensors');
    await page.locator('#slider-temp').fill('22');
    await page.locator('#slider-temp').dispatchEvent('input');

    await page.click('#tab-btn-devices');
    await expect(page.locator('#toggle-ac')).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('#toggle-ceiling-fan')).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('#toggle-floor-fan')).toHaveAttribute('aria-checked', 'false');
  });

  test('manual device toggles switch mode to MANUAL and sync controls', async ({ page }) => {
    await page.goto('/');

    await page.click('#toggle-lights');
    await expect(page.locator('#mode-pill-text')).toHaveText('MANUAL');
    await expect(page.locator('#toggle-lights')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#card-lights')).toHaveClass(/is-on/);

    // Adjust AC target temperature & toggle AC
    await page.click('#ac-temp-down');
    await expect(page.locator('#val-ac-target')).toHaveText('23°C');
    await page.click('#toggle-ac');
    await expect(page.locator('#toggle-ac')).toHaveAttribute('aria-checked', 'true');

    // Toggle 3D Spatial HUD preview checkbox
    await page.check('#toggle-spatial-hud');
    await expect(page.locator('#toggle-spatial-hud')).toBeChecked();
  });

  test('validates automation thresholds and shows error alert on invalid ordering', async ({ page }) => {
    await page.goto('/');
    await page.click('#tab-btn-rules');

    // Set allOffTemp (29) > fanOnTemp (27) -> must fail validation
    await page.fill('#rule-all-off', '29');
    await page.fill('#rule-fan-on', '27');
    await page.click('#btn-save-rules');

    const errorEl = page.locator('#rules-error');
    await expect(errorEl).toBeVisible();
    await expect(errorEl).toContainText('จุดปิดทั้งหมด');

    // Fix values and save successfully
    await page.fill('#rule-all-off', '23');
    await page.fill('#rule-fan-on', '26');
    await page.fill('#rule-ac-on', '29');
    await page.click('#btn-save-rules');
    await expect(errorEl).toBeHidden();
  });

  test('switches time-of-day presets, camera presets, and collapses drawer cleanly', async ({ page }) => {
    await page.goto('/');

    // Switch to night preset -> auto night light turns lights ON
    await page.click('#tab-btn-sensors');
    await page.click('.preset-chip[data-minutes="1320"]');
    await expect(page.locator('#hud-time')).toHaveText('22:00');
    await expect(page.locator('#sky-phase-label')).toContainText('กลางคืน');

    await page.click('#tab-btn-devices');
    await expect(page.locator('#toggle-lights')).toHaveAttribute('aria-checked', 'true');

    // Camera presets
    await page.click('[data-camera="desk"]');
    await expect(page.locator('[data-camera="desk"]')).toHaveClass(/is-active/);

    // Collapse & expand drawer
    await page.click('#btn-toggle-drawer');
    await expect(page.locator('#control-drawer')).toHaveClass(/is-collapsed/);
    await page.click('#btn-toggle-drawer');
    await expect(page.locator('#control-drawer')).not.toHaveClass(/is-collapsed/);
  });

  test('handles WebXR fallback gracefully and enters/exits Cardboard Stereo VR on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    // Headless Chromium has no XR headset -> clicking WebXR shows helpful fallback toast
    await page.click('#btn-webxr');
    await expect(page.locator('#toast-container .toast').first()).toContainText('ไม่รองรับ WebXR');

    // Enter Cardboard Stereo Split-Screen VR
    await page.click('#btn-cardboard');
    await expect(page.locator('body')).toHaveClass(/is-cardboard-mode/);
    await expect(page.locator('#cardboard-overlay')).toBeVisible();

    // Exit Cardboard VR cleanly
    await page.click('#btn-exit-cardboard');
    await expect(page.locator('body')).not.toHaveClass(/is-cardboard-mode/);
    await expect(page.locator('#cardboard-overlay')).toBeHidden();
  });

  test('supports smooth WASD + Q/E camera navigation on desktop and realistic 1.62m standing height in Cardboard VR', async ({ page }) => {
    await page.goto('/');

    const before = await page.evaluate(() => {
      const c = window.__DIGITAL_TWIN__.camera.position;
      return { x: c.x, y: c.y, z: c.z };
    });

    const waitFrames = () =>
      page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          )
      );

    // Hold W to walk forward, A to strafe left (should NOT toggle AC!), Q to lower height
    await page.keyboard.down('KeyW');
    await waitFrames();
    await page.keyboard.up('KeyW');

    await page.keyboard.down('KeyA');
    await waitFrames();
    await page.keyboard.up('KeyA');

    await page.keyboard.down('KeyQ');
    await waitFrames();
    await page.keyboard.up('KeyQ');

    const after = await page.evaluate(() => {
      const c = window.__DIGITAL_TWIN__.camera.position;
      const acOn = window.__DIGITAL_TWIN__.store.getState().devices.ac.on;
      return { x: c.x, y: c.y, z: c.z, acOn };
    });

    const movedXZ = Math.hypot(after.x - before.x, after.z - before.z);
    expect(movedXZ).toBeGreaterThan(0.1);
    expect(after.y).toBeLessThan(before.y - 0.04);
    expect(after.acOn).toBe(false);

    // Enter Cardboard VR and verify standing eye height is realistic (1.62m) and WASD walks forward
    await page.click('#btn-cardboard');
    const vrStart = await page.evaluate(() => ({
      eyeY: window.__DIGITAL_TWIN__.camera.position.y,
      rigZ: window.__DIGITAL_TWIN__.cameraRig.position.z,
    }));
    expect(vrStart.eyeY).toBeCloseTo(1.62, 2);

    await page.keyboard.down('KeyW');
    await waitFrames();
    await page.keyboard.up('KeyW');

    const vrAfter = await page.evaluate(() => ({
      rigZ: window.__DIGITAL_TWIN__.cameraRig.position.z,
    }));
    expect(vrAfter.rigZ).toBeLessThan(vrStart.rigZ - 0.08);
  });

  test('supports Thermal View, Curtains/Balcony environment toggles, First-Person walk & Spatial Audio', async ({ page }) => {
    const errors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');

    // Thermal View toggle shows legend without errors
    await page.click('#btn-thermal-view');
    await expect(page.locator('#thermal-legend')).toBeVisible();
    await page.click('#btn-thermal-view');
    await expect(page.locator('#thermal-legend')).toBeHidden();

    // Curtains & Balcony Door interactive toggles
    await page.click('#toggle-curtains');
    await expect(page.locator('#toggle-curtains')).toHaveAttribute('aria-pressed', 'true');
    await page.click('#toggle-balcony');
    await expect(page.locator('#toggle-balcony')).toHaveAttribute('aria-pressed', 'true');

    // First-Person mode enter & exit + Spatial Audio toggle
    await page.click('#btn-first-person');
    await expect(page.locator('#fp-banner')).toBeVisible();
    await page.click('#btn-exit-fp');
    await expect(page.locator('#fp-banner')).toBeHidden();

    await page.click('#btn-audio-toggle');
    await expect(page.locator('#btn-audio-toggle')).toHaveAttribute('aria-pressed', 'true');

    expect(errors).toEqual([]);
  });

  test('supports Energy meter, Scenarios, CSV export, Live IoT mock injection & localStorage persistence', async ({ page }) => {
    const errors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');

    // Scenario preset "เมษา 38°C" triggers AC & raises live Watts in Energy Meter
    await page.click('#tab-btn-sensors');
    await page.click('.scenario-chip[data-scenario="summer"]');
    await expect(page.locator('#hud-temp')).toHaveText('38.0°C');
    const wattsHot = await page.evaluate(() => window.__DIGITAL_TWIN__.store.getState().energy.watts);
    expect(wattsHot).toBeGreaterThan(800);

    // Rate preset 4.2 THB updates daily cost estimate & persists to localStorage
    await page.click('.rate-chip[data-rate="4.2"]');
    await expect(page.locator('#input-energy-rate')).toHaveValue('4.2');

    // CSV Export download works cleanly
    const downloadPromise = page.waitForEvent('download');
    await page.click('#btn-export-csv');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('.csv');

    // Scenario "ไม่อยู่ห้อง" turns all devices off & drops watts to base load
    await page.click('.scenario-chip[data-scenario="away"]');
    const wattsAway = await page.evaluate(() => window.__DIGITAL_TWIN__.store.getState().energy.watts);
    expect(wattsAway).toBe(110);

    // Tab 4 Live IoT Mock JSON Injection updates sensor telemetry directly
    await page.click('#tab-btn-iot');
    await page.fill('#iot-mock-payload', '{"temperature": 33.4, "humidity": 66}');
    await page.click('#btn-iot-inject');
    await expect(page.locator('#hud-temp')).toHaveText('33.4°C');
    await expect(page.locator('#hud-humidity')).toHaveText('66%');

    // Verify localStorage persistence across reload (energy rate 4.2 persists!)
    await page.reload();
    await page.click('#tab-btn-sensors');
    await expect(page.locator('#input-energy-rate')).toHaveValue('4.2');

    expect(errors).toEqual([]);
  });
});
