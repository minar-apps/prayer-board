/**
 * scheduleValidator.js — strict schema validation for imported schedule JSON.
 *
 * Prevents persistent DOM XSS and malformed schedule data by validating every
 * row against strict date, time, combined-prayer, and label patterns before
 * anything is persisted to localStorage.
 */

const ISO_DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME_12H_RE = /^(1[0-2]|[1-9]):[0-5]\d\s?(AM|PM)$/i;
const COMBINED_ASR_RE = /^Combined with (Zuhr|Jumu'ah)$/i;
const COMBINED_ISHAA_RE = /^Combined with Maghrib$/i;
const SAFE_LABEL_RE = /^[A-Za-z0-9\s.,'’\-/]{1,40}$/;

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const MAX_ROWS = 400;

function isRealCalendarDate(isoDate) {
  if (!ISO_DATE_RE.test(isoDate)) return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function normaliseTime(val) {
  const s = val.trim().replace(/\s+/g, ' ');
  const m = s.match(/^(1[0-2]|[1-9]):([0-5]\d)\s?(AM|PM)$/i);
  if (!m) return null;
  return `${m[1]}:${m[2]} ${m[3].toUpperCase()}`;
}

function deriveLabel(isoDate) {
  const [, m, d] = isoDate.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${d}`;
}

/**
 * Validate a single schedule row.
 * Returns { ok: true, row } or { ok: false, error }.
 */
export function validateScheduleRow(row, index = 0) {
  const prefix = `Row ${index + 1}`;
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    return { ok: false, error: `${prefix}: must be an object.` };
  }

  if (typeof row.date !== 'string' || !isRealCalendarDate(row.date.trim())) {
    return { ok: false, error: `${prefix}: invalid date (expected YYYY-MM-DD).` };
  }
  const date = row.date.trim();

  let label;
  if (row.label === undefined || row.label === null || String(row.label).trim() === '') {
    label = deriveLabel(date);
  } else if (typeof row.label === 'string' && SAFE_LABEL_RE.test(row.label.trim())) {
    label = row.label.trim();
  } else {
    return { ok: false, error: `${prefix}: invalid label (plain text only, max 40 chars).` };
  }

  const timeOnlyFields = ['fajr', 'sunrise', 'zuhr', 'sunset', 'maghrib'];
  const sanitized = { date, label };

  for (const field of timeOnlyFields) {
    if (typeof row[field] !== 'string') {
      return { ok: false, error: `${prefix}: missing or invalid "${field}" time.` };
    }
    const norm = normaliseTime(row[field]);
    if (!norm) {
      return { ok: false, error: `${prefix}: invalid "${field}" time (expected H:MM AM/PM).` };
    }
    sanitized[field] = norm;
  }

  // 'Asr: H:MM AM/PM or "Combined with Zuhr" / "Combined with Jumu'ah"
  if (typeof row.asr !== 'string') {
    return { ok: false, error: `${prefix}: missing or invalid "asr" time.` };
  }
  const asrTrim = row.asr.trim();
  const asrTime = normaliseTime(asrTrim);
  if (asrTime) {
    sanitized.asr = asrTime;
  } else if (COMBINED_ASR_RE.test(asrTrim)) {
    sanitized.asr = /jumu/i.test(asrTrim) ? "Combined with Jumu'ah" : 'Combined with Zuhr';
  } else {
    return { ok: false, error: `${prefix}: invalid "asr" time (expected H:MM AM/PM or "Combined with Zuhr").` };
  }

  // 'Ishaa': H:MM AM/PM or "Combined with Maghrib"
  if (typeof row.ishaa !== 'string') {
    return { ok: false, error: `${prefix}: missing or invalid "ishaa" time.` };
  }
  const ishaaTrim = row.ishaa.trim();
  const ishaaTime = normaliseTime(ishaaTrim);
  if (ishaaTime) {
    sanitized.ishaa = ishaaTime;
  } else if (COMBINED_ISHAA_RE.test(ishaaTrim)) {
    sanitized.ishaa = 'Combined with Maghrib';
  } else {
    return { ok: false, error: `${prefix}: invalid "ishaa" time (expected H:MM AM/PM or "Combined with Maghrib").` };
  }

  return { ok: true, row: sanitized };
}

/**
 * Validate an entire imported schedule JSON array.
 * Returns { ok: true, rows } or { ok: false, error }.
 */
export function validateScheduleJson(parsed) {
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return {
      ok: false,
      error: 'Invalid schedule JSON format. Expected a non-empty array of { date, label, fajr, sunrise, zuhr, asr, sunset, maghrib, ishaa }.'
    };
  }
  if (parsed.length > MAX_ROWS) {
    return {
      ok: false,
      error: `Schedule JSON has too many rows (${parsed.length}; maximum is ${MAX_ROWS}).`
    };
  }

  const rows = [];
  for (let i = 0; i < parsed.length; i++) {
    const res = validateScheduleRow(parsed[i], i);
    if (!res.ok) return res;
    rows.push(res.row);
  }
  return { ok: true, rows };
}
