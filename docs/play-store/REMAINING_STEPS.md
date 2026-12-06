# Remaining steps — who does what, in order

## Done in this stream (2026-12-05)
- [x] Capacitor 9 Android project scaffolded; `npm run build` passes;
      `npx cap sync android` passes (timetable.json survives sync).
- [x] Shared timetable generated (101 entries, 2026 + 2027 — regenerated
      in the coordinator merge after `schedule2027.js` landed; blocker 1
      below is cleared).
- [x] Widget (Now/Next + countdown) + native AlarmManager reminders with
      per-prayer channels + Azan service + web→native bridge plugin.
- [x] 512 icon, feature graphic, launcher mipmaps (same design as
      `public/icon-192.svg`, no redesign).
- [x] Privacy policy (MD + HTML), store listing, data-safety answers,
      closed-test plan, signing guide, screenshot specs, bridge patch spec.

## Blockers — only Musty can clear these
1. ~~**2027 timetable does not exist yet.**~~ **Cleared 2026-12-06 (coordinator
   merge):** `src/data/schedule2027.js` exists (52 entries, verified against
   the 2027 flyer), `timetable.json` regenerated (101 entries, 2026+2027),
   and the native lookup now compares full dates. The web Ramadan notice
   card and the normal-times rule (no pause — Musty, 2026-12-05) were also
   wired in the merge.
2. **Google Play identity verification (government photo ID) is pending.**
   Only Musty can do it (Play Console → identity verification, passport
   or driver's licence, details matching the ID exactly; can take a few
   days). **It blocks submission, not the fixes** — everything in this
   stream can be finished while it is pending, but no production release
   can be created until it clears. Owner: Musty.
3. **Canonical repo — cleared.** Musty confirmed minar-apps on 2026-12-04
   ("get the prayer board ready, it's in minar apps"). All launch work is
   on `minar-apps/prayer-board`, branch `feat/play-launch-fixes`.
4. **12 tester email addresses** for the closed test. Owner: Musty
   (see `CLOSED_TEST_PLAN.md`).

## Next steps — coordinator / build machine (needs JDK 17+ + Android SDK)
5. Install Android Studio (or JDK 17+ + command-line tools + SDK 37) and
   run the first real compile: `cd android && ./gradlew :app:assembleDebug`.
   Fix whatever the compiler finds in the widget/alarm code — it could
   not be compiled on this VM (no JDK/SDK here; verified by inspection
   only — see `README.md`).
6. Install the debug APK on a real phone; verify: board opens, widget
   shows Now/Next, a 5-minute-lead reminder sounds with the phone locked,
   Friday shows Jumu'ah 1:30 PM.
7. ~~Apply `WEB_BRIDGE_PATCH_SPEC.md` (alarm sync + timetable export +
   manifest 512 icon), rebuild, re-verify the toggle carry-over.~~ **Done
   in the coordinator merge (2026-12-06):** alarm sync is wired into
   `saveState()`, the effective-table export calls the bridge when the
   table changes, and the 512 icon is registered in the manifest. Still
   open: add the native `syncTimetable` method to `AlarmBridgePlugin`
   (spec §2) so the widget/alarms can actually receive a custom table,
   then re-verify the toggle carry-over on a real phone.
8. Capture the 4 phone screenshots per `SCREENSHOTS.md`.
9. Musty creates the release keystore per `SIGNING.md` (his machine only),
   then `./gradlew :app:bundleRelease` → upload the AAB to the closed-test
   track → send the opt-in link to the 12 testers → 14-day clock starts.
10. After 14 days with 12 testers opted in and identity verification
    cleared: production release from the closed-test build.

## Explicitly NOT done here
- No push to GitHub, no merge to main, nothing submitted to Play Console.
- No release keystore created or stored.
- Web changes from the bridge spec are applied in the coordinator merge
  (see step 7); the native `syncTimetable` method is still open.
