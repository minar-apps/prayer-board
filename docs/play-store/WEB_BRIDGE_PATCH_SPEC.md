# Web bridge patch spec — for the coordinator (DO NOT apply in this stream)

This stream owns only `android/`, `public/icons/` and `docs/play-store/`.
The three small web changes below are needed to connect the native widget
and alarms to the web app. They are specified here exactly; the coordinator
applies them to `src/*` / `index.html` / `public/manifest.webmanifest`
(the files this stream was told not to edit).

## 1. Sync alarm settings to native (required for reminders to follow the toggles)

**File:** `src/main.js` — in `saveState()` (after the `localStorage.setItem`
line, ~line 74) and once after `loadState()` at startup.

```js
// Native bridge: carry the web alarm settings into Android SharedPreferences
// so AlarmManager reminders follow the same toggles. No-op on the web.
async function syncAlarmSettingsToNative() {
  try {
    const cap = window.Capacitor;
    const bridge = cap?.Plugins?.AlarmBridge;
    if (!bridge?.syncSettings) return;
    await bridge.syncSettings({
      master: appState.masterAlarm,
      leadMinutes: appState.leadMinutes,
      enabled: appState.alarmEnabled,
    });
  } catch { /* native bridge absent on web — ignore */ }
}
```

Call `syncAlarmSettingsToNative()` at the end of `saveState()`, and once
after the initial `loadState()` (so a fresh install picks up stored
settings). The native side (`AlarmBridgePlugin.syncSettings`) writes
SharedPreferences `"prayer_alarms"` and re-schedules immediately.

**Also:** when the user enables alarms for the first time, request the
Android 13+ notification permission from the web side before (or just
after) the sync — e.g. via Capacitor's `PushNotifications`/`LocalNotifications`
permission request, or a small native call added to the same plugin.
Without it, the Azan service still plays but the reminder notification
cannot show. If the user denies it, the Settings screen should say
reminders will be silent.

## 2. Export the effective timetable to native (required for the widget / alarms to follow custom tables)

**Problem:** the widget and native alarms read the bundled
`android/app/src/main/assets/timetable.json` (official table only). A
user-imported timetable (`customTable`) or per-prayer Quick Custom
Overrides live in localStorage and are invisible to native code.

**Fix (minimal):** in `saveState()`, after the bridge sync above, also
write the *effective* table — the same rows `computeCurrentBoardData()`
uses, i.e. official table + `customTable` if set + `overrides` applied —
to the plugin:

```js
await bridge.syncTimetable({ entries: effectiveEntries });
// effectiveEntries: [{ date, fajr, sunrise, zuhr, asr, sunset, maghrib, ishaa }, ...]
// — same shape as TARBIYAT_2026_SCHEDULE rows, with overrides applied
```

**Native side (coordinator or a follow-up stream):** add a
`syncTimetable` method to `AlarmBridgePlugin` that writes the JSON to
`getFilesDir()/timetable-override.json`, and make `PrayerTimes.loadTimetable()`
prefer that file over the asset when it exists and is non-empty. Until
this lands, the widget/alarms follow the official table only — documented
in `WIDGET.md` / `ALARMS.md`.

## 3. Register the 512 icon in the PWA manifest (one line)

**File:** `public/manifest.webmanifest` — add to the `icons` array
(the 512 PNG already exists at `public/icons/icon-512.png`; move or copy
it to `public/icon-512.png` so the path below resolves):

```json
{ "src": "./icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
{ "src": "./icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
```

Keep the existing 192 SVG entry. The Play listing uses
`public/icons/icon-512.png` directly, so this is for the PWA only.

## Out of scope for this patch (do not add)
- No redesign, no new screens, no change to the board/canvas code.
- No change to the alarm lead-time options (20/15/10/5/0) or the
  per-prayer toggle defaults.
- No `package.json` dependency changes.
