/**
 * Thermal & Environmental Simulator for a Thai Studio Room.
 * Models diurnal outdoor temperature curve, AC cooling power, fan convective effect,
 * and relative humidity dynamics.
 */

export const TEMP_MIN = 15;
export const TEMP_MAX = 45;
export const HUMIDITY_MIN = 20;
export const HUMIDITY_MAX = 95;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Compute typical tropical/Bangkok outdoor ambient temperature for a given time of day.
 * Peaks around 14:30 (~34.5°C) and reaches lowest around 05:00 (~24.5°C).
 *
 * @param {number} timeMinutes - Minutes since midnight [0..1439]
 * @returns {number} Outdoor ambient temperature in °C
 */
export function getOutdoorAmbientTemp(timeMinutes) {
  const hours = (((timeMinutes % 1440) + 1440) % 1440) / 60;
  // Cosine wave peaking at 14.5h (2:30 PM), trough at 2.5h–5h
  const rad = ((hours - 14.5) / 24) * Math.PI * 2;
  const baseline = 29.5;
  const amplitude = 5.0;
  return Number((baseline + amplitude * Math.cos(rad)).toFixed(2));
}

/**
 * Get human-readable Thai sky phase label from timeMinutes.
 *
 * @param {number} timeMinutes
 * @returns {{ phase: string, label: string }}
 */
export function getSkyPhase(timeMinutes) {
  const h = ((((timeMinutes % 1440) + 1440) % 1440) / 60);
  if (h >= 5.5 && h < 9.5) return { phase: 'morning', label: 'เช้า • แสงแดดอ่อน' };
  if (h >= 9.5 && h < 16.5) return { phase: 'day', label: 'กลางวัน • แสงธรรมชาติ' };
  if (h >= 16.5 && h < 19.0) return { phase: 'evening', label: 'เย็น • แสงอาทิตย์อัสดง' };
  return { phase: 'night', label: 'กลางคืน • ท้องฟ้ามืด' };
}

/**
 * Step the thermal simulation forward by deltaSeconds (real wall time).
 *
 * @param {object} params
 * @param {number} params.temperature - Current indoor temp (°C)
 * @param {number} params.humidity - Current indoor humidity (%)
 * @param {number} params.timeMinutes - Current simulated clock minutes
 * @param {object} params.devices - Current device states (ac, ceilingFan, floorFan, lights)
 * @param {number} params.speedMultiplier - Simulation speed (1, 5, 20)
 * @param {boolean} params.thermalPhysics - Whether AC/fans affect room temperature
 * @param {number} params.deltaSeconds - Frame delta time in seconds
 * @returns {{ temperature: number, humidity: number, timeMinutes: number, ambientTemp: number, thermalRatePerMin: number }}
 */
export function stepThermalSimulation({
  temperature,
  humidity,
  timeMinutes,
  devices,
  speedMultiplier = 1,
  thermalPhysics = true,
  deltaSeconds = 1,
}) {
  const dt = Math.max(0, Math.min(deltaSeconds, 2)); // Guard against large tab-switch jumps
  // At 1x speed: 1 real second = 1 simulated minute (fast enough to observe smoothly)
  const simMinutes = dt * speedMultiplier;
  const nextTimeMinutes = (timeMinutes + simMinutes) % 1440;
  const ambientTemp = getOutdoorAmbientTemp(nextTimeMinutes);

  if (!thermalPhysics) {
    return {
      temperature: clamp(temperature, TEMP_MIN, TEMP_MAX),
      humidity: clamp(humidity, HUMIDITY_MIN, HUMIDITY_MAX),
      timeMinutes: nextTimeMinutes,
      ambientTemp,
      thermalRatePerMin: 0,
    };
  }

  // Passive heat transfer toward outdoor ambient temperature
  const insulationFactor = 0.018; // °C per sim-min per °C difference
  let dTempPerMin = (ambientTemp - temperature) * insulationFactor;

  // Lights add a tiny amount of internal heat
  if (devices.lights?.on) {
    dTempPerMin += 0.008;
  }

  // AC actively pulls indoor temperature toward targetTemp
  if (devices.ac?.on) {
    const acTarget = devices.ac.targetTemp ?? 24;
    const diffToTarget = acTarget - temperature;
    if (diffToTarget < 0) {
      // Cooling power proportional to gap, capped at -0.35°C / sim-min
      dTempPerMin += Math.max(-0.35, diffToTarget * 0.09 - 0.04);
    } else {
      // Maintain near target
      dTempPerMin += diffToTarget * 0.03;
    }
  }

  // Fans provide mild evaporative/ventilation cooling if indoor > 23°C
  const fanLevel =
    (devices.ceilingFan?.on ? devices.ceilingFan.speed || 1 : 0) +
    (devices.floorFan?.on ? devices.floorFan.speed || 1 : 0);

  if (fanLevel > 0 && temperature > 23) {
    dTempPerMin -= Math.min(0.09, fanLevel * 0.014);
  }

  const nextTemp = clamp(temperature + dTempPerMin * simMinutes, TEMP_MIN, TEMP_MAX);

  // Humidity responds to AC dehumidification vs ambient humidity (~62% day, ~72% night)
  const ambientHumidity = ambientTemp > 30 ? 55 : 68;
  let dHumidPerMin = (ambientHumidity - humidity) * 0.02;
  if (devices.ac?.on) {
    // Air conditioners dehumidify toward ~45%
    dHumidPerMin += (45 - humidity) * 0.06;
  }
  const nextHumidity = clamp(humidity + dHumidPerMin * simMinutes, HUMIDITY_MIN, HUMIDITY_MAX);

  return {
    temperature: Number(nextTemp.toFixed(2)),
    humidity: Number(nextHumidity.toFixed(1)),
    timeMinutes: nextTimeMinutes,
    ambientTemp,
    thermalRatePerMin: Number(dTempPerMin.toFixed(3)),
  };
}
