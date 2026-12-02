# Baitul Ghaffār — 3D Mosque Prayer Times Board (PWA)

A photorealistic, dynamic 3D mosque display board web app built for **Baitul Ghaffār (5420 Kirby Rd)** and the **2026 Tarbiyat.ca** prayer timings schedule.

## Features
- **Photorealistic 3D Mosque Environment**: Smoothly crossfades across **Night (stars & crescent moon + glowing pendant lamps) → Sunrise → Daylight → Golden Sunset** with subtle 3D breathing camera motion and drag-to-look parallax.
- **Ornate Display Board with 3D Time Boxes**: Bold high-contrast prayer names and times, active golden 3D pill highlight, **Tahajjud** indicator, **Sunrise • Zenith • Sunset**, and live countdown timer.
- **Official 2026 Tarbiyat.ca Calendar**: Automatically applies the active effective date from `tarbiyat.ca` (filtered to namaz change dates), with custom time overrides and **Export / Import JSON** for 2027 updates.
- **Nearest Ahmadiyya Mosque Finder**: Find the closest Ahmadiyya Mosque or Namaz Center by city or GPS and open directions directly in **Google Maps** or **Apple Maps**.
- **20-Minute Pre-Prayer Azan & Phone Calendar Export**: Bundled offline Azan MP3, browser/PWA notifications, Keep Screen Awake wall-display mode, and one-tap 7-day `.ics` calendar export for locked-phone reminders on iPhone & Android.

## Local Development
```bash
npm install
npm run dev
```

## Deploy to GitHub Pages
Push to `main` and enable **Settings → Pages → Source: GitHub Actions**. The included `.github/workflows/deploy.yml` builds and publishes automatically.
