# Data safety form — answers for Play Console

Fill these into Play Console → App content → Data safety. They must match
`PRIVACY_POLICY.md`.

## Does the app collect or share any user data?
**Yes — location only, as below. No other data type is collected or shared.**

## Location (approximate + precise)
- **Collected:** Yes — precise location, **only when the user taps the
  location button** (GPS), and city-search text the user types.
- **Why:** App functionality — show nearest mosques and compute prayer
  times for the user's city.
- **Shared with third parties:** The typed city-search text is sent to
  **Nominatim (OpenStreetMap)** for the place lookup. GPS coordinates are
  processed on-device and are **not** sent to us or to any third party.
- **Optional / user control:** Location is optional. The app works fully
  without it (built-in Baitul Ghaffar timetable). The user can also deny
  the permission; the app does not ask again on its own.
- **Ephemeral:** Yes — location is used for the immediate lookup/display
  and is not stored on any server (the last searched city may be kept
  on-device in app settings only).

## All other data types
| Data type | Collected? |
|---|---|
| Personal info (name, email, phone, address, user IDs) | No |
| Financial info | No |
| Health / fitness | No |
| Messages / emails | No |
| Photos / videos / audio files | No (the Azan sound is a bundled asset, not a recording of the user) |
| Files / docs | No |
| Calendar | No (the .ics export is generated on-device from the timetable) |
| Contacts | No |
| App activity / browsing / search history | No |
| Device / other IDs | No |
| Crash logs / diagnostics / analytics | No |

## Security practices (form checkboxes)
- Data encrypted in transit: **Yes** (all network calls are HTTPS —
  Nominatim, Google Fonts, map links).
- Data encrypted at rest: **Not applicable** — no user data leaves the device.
- Users can request data deletion: **Not applicable** — there is no account
  and no server copy; clearing the app's storage (or uninstalling) deletes
  everything.
- Follows the Families Policy / designed for children: **No** — general
  audience app; no data collected from children either.

## Third-party SDKs that collect data
None. No analytics, ads, or crash-reporting SDKs are bundled.
