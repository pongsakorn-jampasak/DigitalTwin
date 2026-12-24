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
});
