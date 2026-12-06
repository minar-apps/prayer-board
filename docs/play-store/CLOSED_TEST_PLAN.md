# Closed test — plan (12 testers, 14 days)

Play requires a **new personal developer account** to run a closed test
with **at least 12 testers opted in for the last 14 days** before it will
allow a production release. That clock cannot be shortened, so start it
as soon as the first installable AAB exists.

## What Musty must supply
- [ ] **12 tester email addresses** (Google accounts they use on their
      Android phones). Aim for a mix: a few family members at Baitul
      Ghaffar, a few Khuddam, at least one person on an older Android
      (Android 8–10) and one on a Samsung + one on a Pixel if possible.
- [ ] The testers' agreement that they will **opt in via the Play link
      and keep the app installed for 14 days**, and will actually open it
      (Play counts testers who opted in; silent installs still count, but
      feedback needs real use).
- [ ] His decision on the **canonical repo** first (minar-apps vs
      mustjabq15-hue — the inventory review §0): the AAB must be built
      from the repo that will stay canonical, or the testers will test a
      build that is not the release build.

## Setup checklist (coordinator / Musty in Play Console)
- [ ] Identity verification completed (government photo ID — only Musty;
      see the blocker note in `REMAINING_STEPS.md`). The closed test can
      be created while verification is pending, but production stays
      blocked until it clears.
- [ ] Upload the signed AAB to **Testing → Closed testing** (create a
      track, e.g. "Closed test 1").
- [ ] Create the tester list (email list) in Play Console and add the 12
      addresses.
- [ ] Copy the **opt-in link** and send it to the 12 testers.
- [ ] Confirm at least 12 show as opted in; note the date the 12th opts
      in — production unlocks 14 days after that.
- [ ] Privacy policy URL set (see `STORE_LISTING.md`); store listing,
      icon, feature graphic and screenshots filled in (screenshots can be
      added during the test, but the listing must be complete for review).

## What to ask testers to check (send them this list)
1. Install from the opt-in link; does the board open and show today's times?
2. Tap the board → Board view → Close-up; tap a prayer → sheet opens?
3. Add the **widget**: long-press home screen → Widgets → Prayer Board.
   Does it show Now/Next correctly, and update after ~30 min?
4. In Settings → Azan & alarms: turn on a prayer reminder with a 5-min
   lead; lock the phone; does the Azan sound at the right time?
5. Friday: does Zuhr show as Jumu'ah 1:30 PM?
6. Language toggle EN/Urdu — does the board switch?
7. Any lag, blur, or crash? Which phone + Android version?
8. GPS button: does it find their location / nearest mosque?

## Feedback channel
- Testers reply to Musty (WhatsApp group or email — his call). He collects
  the issues; the coordinator triages into fixes vs. known web-app quirks
  (e.g. sky-preview persistence, wake lock not persisted).

## After 14 days
- [ ] Fix anything the testers found that blocks release.
- [ ] Rebuild + re-upload the AAB to the same closed track; testers get
      the update automatically. (A rebuild does **not** restart the
      14-day clock as long as the 12 testers stay opted in.)
- [ ] When the listing is complete and the test has run 14 days with 12
      testers: **Create production release** from the closed-test build.
