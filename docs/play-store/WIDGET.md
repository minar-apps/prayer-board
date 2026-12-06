# Widget — design and limits

## What it is
A native Android home-screen widget (`AppWidgetProvider`) showing:
- **Now:** current prayer + its time (light-green in the app; white bold here)
- **Next:** next prayer + its time (gold)
- **Countdown:** "in 1h 23m" / "in 12m"
- Tap anywhere → opens the app.

Files: `android/app/src/main/java/.../widget/PrayerBoardWidget.java`,
`PrayerTimes.java`, `WidgetUpdateReceiver.java`; layout
`android/app/src/main/res/layout/widget_prayer_board.xml`; provider XML
`android/app/src/main/res/xml/prayer_board_widget_info.xml`.

## Data
`android/app/src/main/assets/timetable.json`, generated from the web
app's own schedule data — regenerate after any timetable change:

```bash
node scripts/generate-timetable-json.mjs
npx cap sync android
```

The widget follows the **official table** and the web app's rules:
- Active entry = last entry whose full date (YYYY-MM-DD) ≤ today (same as
  `getActiveScheduleEntry()` in `src/engine/scheduleStore.js`) — 2027 dates
  use the 2027 table, never the 2026 row with the same month-day.
- Friday: Zuhr is replaced by **Jumu'ah 1:30 PM**.
- Combined prayers are not separate events: 'Asr "Combined with Zuhr"
  and 'Ishaa "Combined with Maghrib" produce no separate Now/Next slot.
- Before today's Fajr, "Now" is yesterday's last prayer.
- Ramadan 2027 (Feb 8–Mar 9): no Ramadan times exist — the widget keeps
  showing Now/Next on the normal (Feb 5) times, and the alarms keep firing
  (Musty, 2026-12-05). The small notice lives in the app's Times drawer only.

## Refresh
- The widget updates itself every **30 minutes** via an inexact-repeating
  `AlarmManager` alarm (`WidgetUpdateReceiver`), plus on time/timezone/date
  changes and when the device boots. `updatePeriodMillis` is 0 (we drive
  updates ourselves — Play's minimum widget update interval is 30 min
  anyway, and minute-granular countdowns do not need second precision).
- Tapping the widget opens the app for live seconds.

## Limits (honest)
1. **Custom uploads / overrides are NOT reflected yet.** A timetable the user
   imports in the web app (Settings → Times → Import timetable from image /
   PDF) or a per-prayer Quick Custom Override lives in WebView localStorage
   (`baitul_ghaffar_prayer_board_v1`), which native code cannot read. The
   widget always shows the **official bundled table**. The web side now
   calls the bridge (`syncTimetable`, `src/main.js`) whenever the effective
   table changes, but the native `syncTimetable` method is still to be
   added to `AlarmBridgePlugin` (see `WEB_BRIDGE_PATCH_SPEC.md` §2); until
   then this is a documented limitation.
2. **2027 table — done in the Dec 2026 launch pass.** `src/data/schedule2027.js`
   exists (52 entries from the verified 2027 flyer) and `timetable.json`
   was regenerated with both years (101 entries); native lookup compares
   full dates.
3. **Ramadan 2027 — notice card only, normal times keep running.** The 2027 flyer provides no
   Ramadan times. The app shows a small notice in the Times drawer; the board, widget and alarms
   keep using the normal (Feb 5) times Feb 8–Mar 9, 2027 (Musty, 2026-12-05) until a Ramadan
   timetable is uploaded; the regular table resumes Mar 10.
4. **No Tahajjud** — it has no fixed table time, so there is no widget
   event for it.
