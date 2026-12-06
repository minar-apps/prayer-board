# Play Store readiness — Baitul Ghaffār Prayer Board

Android wrapper (Capacitor 9) + home-screen widget + native Azan reminders
for the Baitul Ghaffar 3D Mosque Prayer Board web app. The web app is
unchanged: this stream owns only `android/`, `public/icons/` and
`docs/play-store/` (plus the two generator scripts in `scripts/`).

## What is in this stream

| Item | Where |
|---|---|
| Capacitor Android project (app id `ca.ahmadiyya.baitulghaffar.prayerboard`) | `android/` |
| Shared timetable (generated from `src/data/schedule2026.js`) | `android/app/src/main/assets/timetable.json` |
| Home-screen widget (Now/Next + countdown) | `android/app/src/main/java/.../widget/` |
| Native alarms (AlarmManager + per-prayer channels + Azan service) | `android/app/src/main/java/.../alarms/` |
| Web → native settings bridge (Capacitor plugin `AlarmBridge`) | `android/app/src/main/java/.../bridge/` |
| 512×512 Play icon + 192 PNG + launcher mipmaps | `public/icons/`, `android/app/src/main/res/mipmap-*` |
| Feature graphic 1024×500 | `docs/play-store/feature-graphic-1024x500.png` |
| Privacy policy, listing, data safety, closed-test plan | this folder |

## Build (on a machine with Android Studio / JDK 17+ + Android SDK)

```bash
# 1. Web build + copy into the Android project (already done here; re-run after web changes)
npm run build
npx cap sync android

# 2. Regenerate the shared timetable after any schedule change
node scripts/generate-timetable-json.mjs   # reads src/data/schedule2026.js (+ schedule2027.js when it exists)
npx cap sync android                       # re-copies assets (timetable.json lives in assets/, sync preserves it)

# 3. Debug build (Android Studio: Run, or command line)
cd android && ./gradlew :app:assembleDebug

# 4. Release bundle for Play (after signing is set up — see SIGNING.md)
cd android && ./gradlew :app:bundleRelease
# Output: android/app/build/outputs/bundle/release/app-release.aab
```

## Target SDK

- Capacitor 9.1.0 scaffolds **compileSdk 37, targetSdk 37, minSdk 26**
  (`android/variables.gradle`). Play requires target API 35+ for new apps
  (Aug 2025); 37 exceeds that, so the project is Play-compliant on SDK
  level. minSdk 26 = Android 8.0+, which covers the whole congregation's
  phones in practice.

## Status on this VM (2026-12-05)

- `npm run build` (web): **passes**.
- `npx cap sync android`: **passes**; timetable.json (49 entries) survives sync.
- Gradle AAB build: **could NOT run here — no JDK and no Android SDK on
  this VM** (`./gradlew` fails: "JAVA_HOME is not set and no 'java' command
  could be found"). The Java code was verified by inspection instead: all
  XML parses, every Capacitor API used (`registerPlugin`, `PluginCall`
  getters, `JSObject.put`, `@CapacitorPlugin`) was checked against the
  installed Capacitor 9.1.0 source, and one real bug found that way
  (`PluginCall.hasOption` does not exist in Capacitor 9) was fixed.
  **A real compile + install on a device is still required before any
  submission** — see `docs/play-store/REMAINING_STEPS.md`.

## Files in this folder

- `SIGNING.md` — release keystore steps Musty does himself (no real key in the repo).
- `PRIVACY_POLICY.md` / `privacy-policy.html` — policy text; host the HTML and put its URL in Play Console.
- `STORE_LISTING.md` — short (80-char) + full description, category, content-rating answers.
- `DATA_SAFETY.md` — data-safety form answers.
- `CLOSED_TEST_PLAN.md` — 12 testers, 14 days, checklist + what Musty supplies.
- `SCREENSHOTS.md` — screenshot specs (no headless browser on this VM, so no real captures yet).
- `WIDGET.md` — widget design + limits.
- `ALARMS.md` — native reminders design + how web toggles carry over.
- `WEB_BRIDGE_PATCH_SPEC.md` — exact web patch the coordinator must apply (NOT applied here: `src/*` is out of scope for this stream).
- `REMAINING_STEPS.md` — who does what, in order.
