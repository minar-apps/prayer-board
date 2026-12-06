# Screenshots — specs (captures not yet taken)

**Status (2026-12-05): no screenshots were captured in this stream.** This
VM has no headless browser (no Chromium/Playwright) and no Android device
or emulator, so nothing could be rendered. Capture them on a real phone
once the first debug APK is installed — the specs below are exact, so the
person capturing does not have to guess.

## Required (Play minimum)
- **At least 2 phone screenshots.** Provide 4 (below) — Play shows them in
  the listing in order.
- Format: PNG or JPEG, 16:9 or 9:16. Use the phone's native resolution
  (e.g. 1080×2400). Do not add marketing frames; Play forbids misleading
  device frames only if they misrepresent the app — plain screenshots are
  safest.
- **No status-bar clutter:** take them with a charged battery, no
  notifications showing, and the clock set to a normal time. Turn on
  "Demo mode" (Android Developer options → Demo mode) if available.

## The four shots (in listing order)
1. **Room view, daytime** — open the app at ~2 PM (or use the sky
   scrubber to Daylight). Shows the 3D room + board + Now/Next HUD.
   Caption idea: the board as it hangs in the mosque.
2. **Board close-up** — tap the board twice to Close-up. Shows the
   prayer rows, gold changed-this-week highlight, countdown pill.
3. **Prayer sheet** — tap Maghrib (or any prayer). Shows time window,
   rakats and Fazila hadith.
4. **Widget + reminder** — home screen with the widget placed, plus (if
   possible) the reminder notification pulled down. If the notification
   cannot be caught in one shot, use the widget on the home screen alone
   as shot 4 and the Settings → Azan & alarms screen as a 5th shot.

## Also capture (not for the listing — for the closed-test feedback)
- Settings → Times (active/next-change dates), Settings → Guide page 1.
- A Friday Jumu'ah board (Preview any date → a Friday) if the capture day
  is not a Friday.

## How to capture
- On the phone: Power + Volume Down, or Android Studio → Logcat →
  Screen Capture while the debug APK runs. Screenshots go straight into
  Play Console → Store presence → Phone screenshots (drag in order).
- File names: `screenshot-1-room.png`, `screenshot-2-closeup.png`,
  `screenshot-3-sheet.png`, `screenshot-4-widget.png` under
  `docs/play-store/screenshots/`.

## 7-inch / 10-inch tablet screenshots
Optional for this app (phone-first, mosque display). Skip unless Play
flags the listing as incomplete without them.
