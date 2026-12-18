/**
 * Astronomical Solar & Islamic Prayer Time Engine (Al-Islam / ISNA 15° standard)
 * Computes exact daily Fajr, Sunrise, Zuhr, 'Asr, Sunset, Maghrib, 'Ishaa',
 * and Tahajjud (last third of the night) for any coordinates on Earth.
 */

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

function fixAngle(a) {
  return a - 360 * Math.floor(a / 360);
}

function fixHour(h) {
  return h - 24 * Math.floor(h / 24);
}

function julianDate(year, month, day) {
  if (month <= 2) {
    year -= 1;
    month += 12;
  }
  const A = Math.floor(year / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;
}

function sunPosition(jd) {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * Math.sin(g * D2R) + 0.020 * Math.sin(2 * g * D2R));
  const e = 23.439 - 0.00000036 * D;

  const RA = Math.atan2(Math.cos(e * D2R) * Math.sin(L * D2R), Math.cos(L * D2R)) * R2D / 15;
  const eqt = q / 15 - fixHour(RA);
  const decl = Math.asin(Math.sin(e * D2R) * Math.sin(L * D2R)) * R2D;
  return { decl, eqt };
}

function midDay(jd, time) {
  const { eqt } = sunPosition(jd + time);
  return fixHour(12 - eqt);
}

const MAX_SAFE_LAT = 89.9;
function clampLatitude(lat) {
  const n = Number(lat);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-MAX_SAFE_LAT, Math.min(MAX_SAFE_LAT, n));
}

function sunAngleTime(jd, angle, time, lat, ccw = false) {
  const safeLat = clampLatitude(lat);
  const { decl } = sunPosition(jd + time);
  const noon = midDay(jd, time);
  const num = -Math.sin(angle * D2R) - Math.sin(decl * D2R) * Math.sin(safeLat * D2R);
  const den = Math.cos(decl * D2R) * Math.cos(safeLat * D2R);
  const ratio = Math.max(-1, Math.min(1, num / den));
  const t = (Math.acos(ratio) * R2D) / 15;
  return noon + (ccw ? -t : t);
}

function asrTime(jd, factor, time, lat) {
  const safeLat = clampLatitude(lat);
  const { decl } = sunPosition(jd + time);
  const angle = -Math.atan(1 / (factor + Math.tan(Math.abs(safeLat - decl) * D2R))) * R2D;
  return sunAngleTime(jd, angle, time, safeLat, false);
}

/**
 * Get timezone offset in hours for a given Date in an IANA timezone (or local browser tz).
 * Uses Intl.DateTimeFormat().formatToParts() instead of fragile toLocaleString() re-parsing.
 */
export function getTzOffsetHours(date, timeZone) {
  if (!timeZone) {
    return -date.getTimezoneOffset() / 60;
  }
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    });
    const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
    const asUtcMs = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour) % 24,
      Number(parts.minute),
      Number(parts.second)
    );
    const roundedDateMs = Math.floor(date.getTime() / 1000) * 1000;
    return (asUtcMs - roundedDateMs) / 3600000;
  } catch {
    return -date.getTimezoneOffset() / 60;
  }
}

/**
 * Compute prescribed astronomical prayer times for a location & date.
 * Uses ISNA / Ahmadiyya North America standard (15° Fajr, 15° Ishaa, standard Asr factor 1).
 * Returns times as minutes since midnight (0..1440) and formatted 12-hour strings.
 */
export function computeAstronomicalTimes(date, lat, lng, timeZone = null) {
  const safeLat = clampLatitude(lat);
  const tz = getTzOffsetHours(date, timeZone);
  const jd = julianDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);

  let fajrH = sunAngleTime(jd, 15, 5 / 24, safeLat, true);
  let sunriseH = sunAngleTime(jd, 0.833, 6 / 24, safeLat, true);
  let zuhrH = midDay(jd, 12 / 24);
  let asrH = asrTime(jd, 1, 13 / 24, safeLat);
  let sunsetH = sunAngleTime(jd, 0.833, 18 / 24, safeLat, false);
  let ishaaH = sunAngleTime(jd, 15, 18 / 24, safeLat, false);

  // Apply timezone and longitude offset
  const shift = tz - lng / 15;
  fajrH = fixHour(fajrH + shift);
  sunriseH = fixHour(sunriseH + shift);
  const zenithH = fixHour(midDay(jd, 12 / 24) + shift);
  zuhrH = fixHour(zenithH + 2 / 60); // 2-min zenith safety margin
  asrH = fixHour(asrH + shift);
  sunsetH = fixHour(sunsetH + shift);
  const maghribH = fixHour(sunsetH + 1 / 60); // Maghrib 1 min after sunset (ahmadiyya.ca)
  ishaaH = fixHour(ishaaH + shift);

  // Tahajjud: Last third of the night between Sunset and Fajr
  const nightDurationH = fixHour(fajrH - sunsetH);
  const tahajjudStartH = fixHour(sunsetH + (2 / 3) * nightDurationH);

  const toMin = (h) => Math.round(h * 60) % 1440;

  return {
    minutes: {
      tahajjud: toMin(tahajjudStartH),
      fajr: toMin(fajrH),
      sunrise: toMin(sunriseH),
      zenith: toMin(zenithH),
      zuhr: toMin(zuhrH),
      asr: toMin(asrH),
      sunset: toMin(sunsetH),
      maghrib: toMin(maghribH),
      ishaa: toMin(ishaaH)
    },
    formatted: {
      tahajjud: formatMinutes12h(toMin(tahajjudStartH)),
      fajr: formatMinutes12h(toMin(fajrH)),
      sunrise: formatMinutes12h(toMin(sunriseH)),
      zenith: formatMinutes12h(toMin(zenithH)),
      zuhr: formatMinutes12h(toMin(zuhrH)),
      asr: formatMinutes12h(toMin(asrH)),
      sunset: formatMinutes12h(toMin(sunsetH)),
      maghrib: formatMinutes12h(toMin(maghribH)),
      ishaa: formatMinutes12h(toMin(ishaaH))
    }
  };
}

/**
 * Compute exact Solar Zenith (Zawal) as midpoint between Sunrise and Sunset.
 */
export function computeZenithFromMin(sunriseMin, sunsetMin) {
  return Math.round((sunriseMin + sunsetMin) / 2) % 1440;
}

/**
 * Parse a 12-hour string like "6:45 AM" or "5:00 PM" into minutes since midnight.
 * Returns null if not a clock time (e.g., "Combined with Zuhr").
 */
export function parseTimeToMinutes(str) {
  if (!str || typeof str !== 'string') return null;
  const m = str.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) {
    // Also support 24h HH:MM
    const m24 = str.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m24) return null;
    return (parseInt(m24[1], 10) % 24) * 60 + parseInt(m24[2], 10);
  }
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const ampm = m[3].toUpperCase();
  if (ampm === 'PM' && h !== 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return h * 60 + min;
}

/**
 * Format minutes since midnight (0..1439) to "6:45 AM"
 */
export function formatMinutes12h(totalMin) {
  const mNorm = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h24 = Math.floor(mNorm / 60);
  const min = mNorm % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min).padStart(2, '0')} ${ampm}`;
}

/**
 * Format minutes since midnight to 24h "HH:MM" for <input type="time">
 */
export function formatMinutes24h(totalMin) {
  const mNorm = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h24 = Math.floor(mNorm / 60);
  const min = mNorm % 60;
  return `${String(h24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/**
 * Compute Tahajjud start time (last third of the night) given sunset & fajr in minutes.
 */
export function computeTahajjudFromMin(sunsetMin, fajrMin) {
  const nightLen = ((fajrMin - sunsetMin) + 1440) % 1440;
  return Math.round((sunsetMin + (2 / 3) * nightLen) % 1440);
}

/**
 * Determine sky phase & normalized sun progress for the 3D mosque lighting engine.
 */
export function getSkyState(currentMinutes, sunriseMin, sunsetMin, tahajjudMin, fajrMin) {
  const m = ((currentMinutes % 1440) + 1440) % 1440;
  const isTahajjudActive =
    tahajjudMin <= fajrMin
      ? (m >= tahajjudMin && m < fajrMin)
      : (m >= tahajjudMin || m < fajrMin);

  let phase = 'Night';
  if (isTahajjudActive) {
    phase = 'Tahajjud';
  } else if (m >= fajrMin && m < sunriseMin - 20) {
    phase = 'Dawn';
  } else if (m >= sunriseMin - 20 && m < sunriseMin + 55) {
    phase = 'Sunrise';
  } else if (m >= sunriseMin + 55 && m < sunsetMin - 65) {
    phase = 'Daylight';
  } else if (m >= sunsetMin - 65 && m < sunsetMin + 25) {
    phase = 'Sunset';
  } else if (m >= sunsetMin + 25 && m < sunsetMin + 75) {
    phase = 'Dusk';
  } else {
    phase = 'Night';
  }

  // Sun altitude proxy: -1 at midnight, 0 at sunrise/sunset, +1 at solar noon
  const noon = (sunriseMin + sunsetMin) / 2;
  const halfDay = Math.max(60, (sunsetMin - sunriseMin) / 2);
  let sunElevation;
  if (m >= sunriseMin && m <= sunsetMin) {
    const x = (m - noon) / halfDay; // -1..1
    sunElevation = Math.cos(x * (Math.PI / 2)); // 0..1..0
  } else {
    // Night: smoothly negative
    const distFromSunrise = Math.min(Math.abs(m - sunriseMin), 1440 - Math.abs(m - sunriseMin));
    const distFromSunset = Math.min(Math.abs(m - sunsetMin), 1440 - Math.abs(m - sunsetMin));
    const nearestEdge = Math.min(distFromSunrise, distFromSunset);
    sunElevation = -Math.min(1, nearestEdge / 90);
  }

    return {
    phase,
    sunElevation, // -1 (deep night) .. 0 (horizon) .. +1 (noon)
    isDay: m >= sunriseMin && m <= sunsetMin,
    isSunrise: m >= sunriseMin - 25 && m <= sunriseMin + 60,
    isSunset: m >= sunsetMin - 65 && m <= sunsetMin + 30,
    isTahajjudActive
  };
}
