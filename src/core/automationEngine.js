/**
 * Automation Rules Engine for the Digital Twin Room.
 * Evaluates temperature, humidity, and time-of-day against configurable thresholds
 * with hysteresis protection to prevent rapid device cycling.
 */

export const DEFAULT_RULES = Object.freeze({
  fanOnTemp: 27,
  acOnTemp: 30,
  allOffTemp: 24,
  hysteresis: 0.5,
  acTargetTemp: 24,
  autoNightLight: true,
});

/**
 * Validate automation rule thresholds.
 * Ensures strictly ordered thresholds: allOffTemp < fanOnTemp < acOnTemp
 * and valid numeric ranges.
 *
 * @param {object} rules
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateRules(rules) {
  const fanOn = Number(rules.fanOnTemp);
  const acOn = Number(rules.acOnTemp);
  const allOff = Number(rules.allOffTemp);
  const hysteresis = Number(rules.hysteresis);

  if ([fanOn, acOn, allOff, hysteresis].some((v) => Number.isNaN(v))) {
    return { valid: false, error: 'กรุณากรอกตัวเลขที่ถูกต้องในทุกช่องเกณฑ์' };
  }

  if (allOff < 15 || allOff > 38 || fanOn < 16 || fanOn > 42 || acOn < 18 || acOn > 44) {
    return { valid: false, error: 'ค่าอุณหภูมิต้องอยู่ในช่วงที่รองรับ (15°C – 44°C)' };
  }

  if (hysteresis < 0 || hysteresis > 3) {
    return { valid: false, error: 'ค่า Hysteresis ต้องอยู่ระหว่าง 0°C ถึง 3°C' };
  }

  if (allOff >= fanOn) {
    return {
      valid: false,
      error: `จุดปิดทั้งหมด (${allOff}°C) ต้องต่ำกว่าจุดเปิดพัดลม (${fanOn}°C)`,
    };
  }

  if (fanOn >= acOn) {
    return {
      valid: false,
      error: `จุดเปิดพัดลม (${fanOn}°C) ต้องต่ำกว่าจุดเปิดแอร์ (${acOn}°C)`,
    };
  }

  if (fanOn - allOff <= hysteresis) {
    return {
      valid: false,
      error: `ระยะห่างระหว่างจุดปิดและจุดเปิดพัดลมต้องมากกว่าค่า Hysteresis (${hysteresis}°C)`,
    };
  }

  return { valid: true, error: null };
}

/**
 * Determine whether a time-of-day (in minutes 0..1439) is considered night.
 * Night window: 18:30 (1110) through 06:00 (360).
 *
 * @param {number} timeMinutes
 * @returns {boolean}
 */
export function isNightTime(timeMinutes) {
  const normalized = ((timeMinutes % 1440) + 1440) % 1440;
  return normalized >= 1110 || normalized < 360;
}

/**
 * Format minutes since midnight into HH:MM.
 *
 * @param {number} timeMinutes
 * @returns {string}
 */
export function formatTimeMinutes(timeMinutes) {
  const normalized = ((Math.floor(timeMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
  const mm = String(normalized % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Pure evaluation step for the automation engine.
 * Returns the next device states and any human-readable decision entries.
 *
 * @param {object} state - Current digital twin state snapshot
 * @returns {{ devices: object, decisions: Array<{ time: string, message: string, level: string }> }}
 */
export function evaluateAutomation(state) {
  const { mode, sensors, rules, devices } = state;

  // In manual mode, never override user-controlled devices
  if (mode !== 'auto') {
    return { devices, decisions: [] };
  }

  const temp = sensors.temperature;
  const timeStr = formatTimeMinutes(sensors.timeMinutes);
  const h = rules.hysteresis;

  const next = {
    lights: { ...devices.lights },
    ac: { ...devices.ac },
    ceilingFan: { ...devices.ceilingFan },
    floorFan: { ...devices.floorFan },
  };

  const decisions = [];

  // 1. Cooling & Ventilation Logic with Hysteresis
  if (temp < rules.allOffTemp) {
    const anyCoolingOn = next.ac.on || next.ceilingFan.on || next.floorFan.on;
    if (anyCoolingOn) {
      next.ac.on = false;
      next.ceilingFan.on = false;
      next.ceilingFan.speed = 0;
      next.floorFan.on = false;
      next.floorFan.speed = 0;
      decisions.push({
        time: timeStr,
        level: 'info',
        message: `${temp.toFixed(1)}°C < ${rules.allOffTemp}°C → ปิดแอร์และพัดลมทั้งหมด`,
      });
    }
  } else if (temp > rules.acOnTemp) {
    // High heat: turn AC on (at target temp) + keep gentle ceiling fan circulation
    const acWasOff = !next.ac.on;
    next.ac.on = true;
    next.ac.targetTemp = rules.acTargetTemp ?? next.ac.targetTemp;

    // Gentle fan circulation when AC kicks in
    if (!next.ceilingFan.on || next.ceilingFan.speed > 1) {
      next.ceilingFan.on = true;
      next.ceilingFan.speed = 1;
    }
    if (next.floorFan.on) {
      next.floorFan.on = false;
      next.floorFan.speed = 0;
    }

    if (acWasOff) {
      decisions.push({
        time: timeStr,
        level: 'cooling',
        message: `${temp.toFixed(1)}°C > ${rules.acOnTemp}°C → เปิดแอร์ (${next.ac.targetTemp}°C) + พัดลมเพดานเบอร์ 1`,
      });
    }
  } else if (temp > rules.fanOnTemp) {
    // Warm zone: turn fans on; if AC is already running, hold AC until temp drops below (fanOnTemp - h)
    const acHolding = next.ac.on && temp >= rules.fanOnTemp - h;

    if (!acHolding) {
      if (next.ac.on) {
        next.ac.on = false;
        decisions.push({
          time: timeStr,
          level: 'airflow',
          message: `${temp.toFixed(1)}°C ลดลงในโซนอุ่น → ปิดแอร์และใช้พัดลมแทน`,
        });
      }
      const targetSpeed = temp >= (rules.fanOnTemp + rules.acOnTemp) / 2 ? 3 : 2;
      const fanChanged =
        !next.ceilingFan.on ||
        !next.floorFan.on ||
        next.ceilingFan.speed !== targetSpeed;

      next.ceilingFan.on = true;
      next.ceilingFan.speed = targetSpeed;
      next.floorFan.on = true;
      next.floorFan.speed = targetSpeed;

      if (fanChanged) {
        decisions.push({
          time: timeStr,
          level: 'airflow',
          message: `${temp.toFixed(1)}°C > ${rules.fanOnTemp}°C → เปิดพัดลมเพดาน & ตั้งพื้น (เบอร์ ${targetSpeed})`,
        });
      }
    }
  } else {
    // Comfort band: allOffTemp <= temp <= fanOnTemp
    // Apply hysteresis: only shut off AC if below (acOnTemp - h) and below (fanOnTemp - h)
    if (next.ac.on && temp < rules.fanOnTemp - h) {
      next.ac.on = false;
      decisions.push({
        time: timeStr,
        level: 'info',
        message: `${temp.toFixed(1)}°C < ${(rules.fanOnTemp - h).toFixed(1)}°C → ปิดแอร์ (ถึงเกณฑ์ประหยัดพลังงาน)`,
      });
    }

    // Only shut off fans if temp drops below (fanOnTemp - h)
    if ((next.ceilingFan.on || next.floorFan.on) && !next.ac.on && temp < rules.fanOnTemp - h) {
      // Keep fan on speed 1 until allOffTemp, unless below allOffTemp + h
      if (temp <= rules.allOffTemp + h) {
        next.ceilingFan.on = false;
        next.ceilingFan.speed = 0;
        next.floorFan.on = false;
        next.floorFan.speed = 0;
        decisions.push({
          time: timeStr,
          level: 'info',
          message: `${temp.toFixed(1)}°C เข้าโซนเย็นสบาย → ปิดพัดลมทั้งหมด`,
        });
      } else if (next.ceilingFan.speed > 1 || next.floorFan.on) {
        next.ceilingFan.on = true;
        next.ceilingFan.speed = 1;
        next.floorFan.on = false;
        next.floorFan.speed = 0;
        decisions.push({
          time: timeStr,
          level: 'airflow',
          message: `${temp.toFixed(1)}°C เย็นลง → ลดเป็นพัดลมเพดานเบอร์ 1`,
        });
      }
    }
  }

  // 2. Auto Night Lighting Rule
  if (rules.autoNightLight) {
    const shouldLightBeOn = isNightTime(sensors.timeMinutes);
    if (next.lights.on !== shouldLightBeOn) {
      next.lights.on = shouldLightBeOn;
      decisions.push({
        time: timeStr,
        level: 'light',
        message: shouldLightBeOn
          ? `เวลา ${timeStr} (กลางคืน) → เปิดไฟนีออนเพดานอัตโนมัติ`
          : `เวลา ${timeStr} (กลางวัน) → ปิดไฟนีออนเพื่อประหยัดไฟ`,
      });
    }
  }

  return { devices: next, decisions };
}
