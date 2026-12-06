# Native reminders — design and how web settings carry over

## The problem
The web app's Azan reminder is an in-page 1-second timer (`alarmManager.js`
`checkAlarms`). It only fires while the page is open; a locked phone or a
suspended browser kills it. The `.ics` export is a manual 7-day workaround.
Native alarms fix this properly.

## What was built
- `alarms/AlarmScheduler.java` — schedules an alarm for
  (prayer time − leadMinutes) for every enabled prayer, 7 days ahead.
- `alarms/PrayerAlarmReceiver.java` — fires the reminder: posts the
  notification, starts the Azan service, tops the 7-day window back up.
- `alarms/PrayerAlarmService.java` — foreground service playing the Azan
  (`android/app/src/main/res/raw/azan.mp3`, copied from
  `public/audio/azan.mp3`) with a Stop action. Stops itself when the Azan
  finishes.
- `alarms/NotificationHelper.java` — one notification channel **per
  prayer** (Fajr, Zuhr, Jumu'ah, 'Asr, Maghrib, 'Ishaa) + a general
  channel, so users can silence individual prayers in Android Settings.
  Channel sound is off — the Azan is played by the service, never doubled.
- `bridge/AlarmBridgePlugin.java` — Capacitor plugin `AlarmBridge`
  (see below).
- Manifest: `RECEIVE_BOOT_COMPLETED`, `POST_NOTIFICATIONS`,
  `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_MEDIA_PLAYBACK`. **No
  `SCHEDULE_EXACT_ALARM` permission is declared on purpose** (see below).

## Why it fires with the phone locked and the app closed
Alarms use `AlarmManager.setAlarmClock()`. That API:
- fires even in Doze / App Standby, with the phone locked and the app closed;
- is **exempt from the `SCHEDULE_EXACT_ALARM` permission** (no Play
  declaration needed for it);
- shows an alarm-clock icon in the status bar while a reminder is pending
  — the standard behaviour for alarm-clock apps, and the honest trade-off
  for reliability. Tapping the icon opens the app.

## Settings: how the web toggles carry over
The web app keeps its settings in WebView localStorage under key
`baitul_ghaffar_prayer_board_v1` (`masterAlarm`, `leadMinutes`,
`alarmEnabled: {fajr, zuhr, asr, maghrib, ishaa, tahajjud}`, defaults:
master on, lead 20, five prayers on, Tahajjud off). Native code cannot
read WebView localStorage, so the carry-over is an explicit bridge:

1. The web app (patch spec in `WEB_BRIDGE_PATCH_SPEC.md`, **not** applied
   here) calls `Capacitor.Plugins.AlarmBridge.syncSettings(...)` whenever
   the user saves alarm settings, and once on startup.
2. `AlarmBridgePlugin.syncSettings` writes SharedPreferences
   `"prayer_alarms"` (`master`, `leadMinutes`, `enabled_<prayer>`) and
   calls `AlarmScheduler.rescheduleAll()` immediately.
3. `MainActivity.onCreate` also calls `rescheduleAll()` on every app
   launch, and `WidgetUpdateReceiver` re-schedules on `BOOT_COMPLETED`.

**What happens if the user changes a toggle on the web side:** the bridge
call rewrites the preferences and re-schedules at once — the next alarm
reflects the new setting; alarms already fired are gone; pending alarms
for a prayer just switched off are cancelled. If the web patch has not
landed yet, the native alarms simply run on the defaults (master on,
lead 20, all five prayers on), which are the same as the web defaults.

Lead times supported: **20 / 15 / 10 / 5 / 0** minutes (0 = at the exact
prayer time), matching the web `<select id="alarm-lead-minutes">`.

## What is NOT scheduled (and why)
- **Tahajjud** — no fixed time in the timetable (web default is also off).
- **Combined prayers** — 'Asr "Combined with Zuhr" and 'Ishaa "Combined
  with Maghrib" are covered by the prayer they are combined with.
- **Friday Zuhr** is replaced by **Jumu'ah 1:30 PM**; the "zuhr" toggle
  controls it.

## Permissions the user will see
- **Notifications** (Android 13+): runtime permission. The web patch
  (see `WEB_BRIDGE_PATCH_SPEC.md`) asks for it the first time the user
  enables an alarm; until then the alarms schedule silently but cannot
  show the notification (the Azan service still plays, since the
  foreground service owns its own notification). If the user denies it,
  reminders are silent — the web settings screen should say so.
- **Exact alarms:** none needed (`setAlarmClock` exemption above).
- **Battery optimisation:** `setAlarmClock` is unaffected by Doze, so no
  "ignore battery optimisations" prompt is needed.
