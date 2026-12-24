/**
 * Thermal & Environmental Simulator for a Thai Studio Room.
 * Models diurnal outdoor temperature curve, AC cooling power, fan convective effect,
 * daytime solar gain through curtains, natural ventilation through the balcony door,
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
  const rad = ((hours - 14.5) / 24) * Math.PI * 2;
  const baseline = 29.5;
  const amplitude = 5.0;
  return Number((baseline + amplitude * Math.cos(rad)).toFixed(2));
}

/**
 * Get human-readable Thai sky phase label from timeMinutes.
 *
 * @param {number} timeMinutes
 * @returns {{ phase: string, label: string, dayFactor: number }}
 */
export function getSkyPhase(timeMinutes) {
  const h = (((timeMinutes % 1440) + 1440) % 1440) / 60;
  const dayFactor = Math.max(0, Math.sin(((h - 6) / 12) * Math.PI));
  if (h >= 5.5 && h < 9.5) return { phase: 'morning', label: 'เช้า • แสงแดดอ่อน', dayFactor };
  if (h >= 9.5 && h < 16.5) return { phase: 'day', label: 'กลางวัน • แสงธรรมชาติ', dayFactor };
  if (h >= 16.5 && h < 19.0) return { phase: 'evening', label: 'เย็น • แสงอาทิตย์อัสดง', dayFactor };
  return { phase: 'night', label: 'กลางคืน • ท้องฟ้ามืด', dayFactor };
}

/**
 * Step the thermal simulation forward by deltaSeconds (real wall time).
 */
export function stepThermalSimulation({
  temperature,
  humidity,
  timeMinutes,
  devices = {},
  environment = {},
  speedMultiplier = 1,
  thermalPhysics = true,
  deltaSeconds = 1,
}) {
  const dt = Math.max(0, Math.min(deltaSeconds, 2));
  const simMinutes = dt * speedMultiplier;
  const nextTimeMinutes = (timeMinutes + simMinutes) % 1440;
  const ambientTemp = getOutdoorAmbientTemp(nextTimeMinutes);
  const { dayFactor } = getSkyPhase(nextTimeMinutes);

  if (!thermalPhysics) {
    return {
      temperature: clamp(temperature, TEMP_MIN, TEMP_MAX),
      humidity: clamp(humidity, HUMIDITY_MIN, HUMIDITY_MAX),
      timeMinutes: nextTimeMinutes,
      ambientTemp,
      thermalRatePerMin: 0,
      simMinutes,
    };
  }

  const curtainsOpen = Boolean(environment.curtainsOpen);
  const balconyDoorOpen = Boolean(environment.balconyDoorOpen);

  // Passive heat transfer toward outdoor ambient (much faster natural ventilation if balcony door is open!)
  const insulationFactor = balconyDoorOpen ? 0.085 : 0.018;
  let dTempPerMin = (ambientTemp - temperature) * insulationFactor;

  // Tropical solar radiation gain through the 2 corner windows during daytime
  if (dayFactor > 0.05) {
    dTempPerMin += (curtainsOpen ? 0.095 : 0.014) * dayFactor;
  }

  // Lights add mild internal heat
  if (devices.lights?.on) {
    dTempPerMin += 0.008;
  }

  // AC actively pulls indoor temperature toward targetTemp (reduced efficiency if balcony door is open!)
  if (devices.ac?.on) {
    const acTarget = devices.ac.targetTemp ?? 24;
    const diffToTarget = acTarget - temperature;
    const acEfficiency = balconyDoorOpen ? 0.45 : 1.0;
    if (diffToTarget < 0) {
      dTempPerMin += Math.max(-0.35, diffToTarget * 0.09 - 0.04) * acEfficiency;
    } else {
      dTempPerMin += diffToTarget * 0.03 * acEfficiency;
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

  // Humidity responds to AC dehumidification vs ambient humidity
  const ambientHumidity = ambientTemp > 30 ? 55 : 68;
  const humidCoupling = balconyDoorOpen ? 0.075 : 0.02;
  let dHumidPerMin = (ambientHumidity - humidity) * humidCoupling;
  if (devices.ac?.on) {
    dHumidPerMin += (45 - humidity) * (balconyDoorOpen ? 0.025 : 0.06);
  }
  const nextHumidity = clamp(humidity + dHumidPerMin * simMinutes, HUMIDITY_MIN, HUMIDITY_MAX);

  return {
    temperature: Number(nextTemp.toFixed(2)),
    humidity: Number(nextHumidity.toFixed(1)),
    timeMinutes: nextTimeMinutes,
    ambientTemp,
    thermalRatePerMin: Number(dTempPerMin.toFixed(3)),
    simMinutes,
  };
}
