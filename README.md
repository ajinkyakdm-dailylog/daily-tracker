# My Daily Tracker — V3 (`v3.0.2`)

An offline-first, privacy-focused, Android-first Progressive Web App (PWA) for personal daily planning, Indian food & nutrition tracking, health metrics, exercise, work shifts (including overnight shifts), study & skill sessions, habits, goals, smart local insights, and full JSON/CSV backup.

---

## Version & Release Notes

- **Current Version:** `3.0.2` (IndexedDB Schema `v3`, Cache `mdt-v3.0.2`)

### Release History
- **v3.0.2 — Food & Nutrition Hardening:** Added error boundary + module-load guard for Food & Nutrition, preserved selected Meal Category and typed input across re-renders, fixed gram/ml fallback scaling (`100g dal` no longer multiplies by 100 bowls), resolved rounding drift on draft `+/-` buttons, added alias search to Foods & Recipes filter, auto-moved newly created custom foods from Unknown into Meal Draft, and bumped cache to `mdt-v3.0.2`.
- **v3.0.1 — Patch & Packaging Fix:** Fixed natural-language split regex in `nutrition.js` (line 125), confirmed clean CSV newline/quote escaping in `reports.js` (lines 140 and 197), restored `manifest.webmanifest` and `icon.svg` so all 15 precached files are included, and bumped cache version to `mdt-v3.0.2`.
- **V1 — Core Application:** Dashboard, Offline Indian Food Database & Natural-Language Nutrition Calculator, Health Tracker, Exercise Tracker, Work Shift Tracker (with overnight shift calculation), Study & Skill Tracker, IndexedDB primary storage, JSON/CSV Backup & Restore, PWA installation.
- **V2 — Smart Features:** Smart Daily Planner (priorities, recurrence, overdue carry-forward with confirmation, reusable templates), Configurable Reminders with in-app fallback & deduplication, Independent Habit & Streak Tracker (neutral missed-day history), Goals & Milestones, Local Rule-Based Smart Insights Engine.
- **V3 — Advanced Features:** Multi-period Reports & Analytics (Daily/Weekly/Monthly/Custom range with previous-period comparisons), Customizable Dashboard Widgets, Safe one-time `localStorage` migration with verification, Enhanced JSON Import validation/preview/duplicate detection (Merge vs Replace), Locally bundled Canvas 2D charting library (`charts.js`), Service Worker update notification banner.

---

## Project Structure

| File | Purpose |
| :--- | :--- |
| `index.html` | Android-first responsive app shell, bottom navigation, More drawer, modals, toasts |
| `styles.css` | Mobile-first CSS3 with Light & Dark themes and touch-friendly controls |
| `db.js` | IndexedDB wrapper (12 object stores), schema versioning, quota checks, legacy `localStorage` migration |
| `food-database.js` | Offline Indian food database (50+ common items with approximate standard servings & aliases) |
| `nutrition.js` | Natural-language food parser (`"2 chapati, 1 banana, 1 bowl dal"`), unknown-item flagging, nutrition insights |
| `charts.js` | Locally bundled, zero-dependency responsive Canvas 2D bar & line charts |
| `planner.js` | Daily planner partitioning, recurrence spawning, carry-forward, reusable templates |
| `reminders.js` | Configurable reminders, snooze/dismiss, deduplication, Notification API + in-app banner fallback |
| `insights.js` | Local rule-based insights engine with date ranges and data availability counts |
| `reports.js` | Daily/Weekly/Monthly/Custom range aggregations, previous-period comparison, JSON backup validation & CSV exports |
| `app.js` | Main application controller, router, and interactive UI views |
| `manifest.webmanifest` | Relative-path PWA manifest compatible with GitHub Pages subdirectories |
| `sw.js` | Versioned offline Service Worker with cache cleanup and update prompt |
| `icon.svg` | Adaptive vector PWA icon |
| `README.md` | Documentation, deployment, backup, and testing guides |

---

## Privacy & Data Storage Warning

- **100% On-Device:** All personal data is stored locally in your browser's IndexedDB. There is no backend, no login, no ads, no analytics, and no cloud transmission.
- **Important Warning:** Because data is stored inside browser storage, **clearing site data, uninstalling the browser, or resetting your device will erase your records** unless you export a JSON backup first. There is no automatic cloud backup.

---

## GitHub Pages Deployment Guide (From Android)

Prepared for: `https://YOUR-USERNAME.github.io/personal-daily-tracker/`

### Initial Upload (Android Browser)
1. Unzip `my-daily-tracker-v3.0.2.zip` on your Android phone (using Files by Google or your built-in file manager).
2. Open Chrome on Android and sign in to [github.com](https://github.com).
3. Tap **+** (top-right) → **New repository**.
4. Name it `personal-daily-tracker`, set visibility to **Public** (required for free GitHub Pages), and tap **Create repository**.
5. On the repository page, tap **uploading an existing file**.
6. Select all 15 files inside the unzipped `my-daily-tracker-v3` folder (`index.html`, `styles.css`, `app.js`, `db.js`, `food-database.js`, `nutrition.js`, `charts.js`, `planner.js`, `reminders.js`, `insights.js`, `reports.js`, `manifest.webmanifest`, `sw.js`, `icon.svg`, `README.md`).
7. Enter commit message `Initial deploy v3.0.1` and tap **Commit changes**.
8. Go to **Settings** → **Pages** → under **Build and deployment**, select **Deploy from a branch**, choose **main** and **/ (root)**, then tap **Save**.
9. Wait 1–2 minutes and open `https://YOUR-USERNAME.github.io/personal-daily-tracker/`.

### Updating Files Later From Android
1. Open your repository on GitHub in Android Chrome.
2. Tap **Add file** → **Upload files**, upload the modified files (keeping exact filenames), and commit.
3. Bump `CACHE_VERSION` inside `sw.js` (e.g., `mdt-v3.0.2`) so installed PWAs detect the update and display the **Update Now** banner.

---

## Android PWA Installation Guide

1. Open your deployed HTTPS URL (`https://YOUR-USERNAME.github.io/personal-daily-tracker/`) in **Google Chrome** on Android.
2. Wait 2–3 seconds for the Service Worker to cache assets.
3. Tap the **📲** install button in the top bar (or Chrome menu **⋮** → **Install app** / **Add to Home screen**).
4. Launch **My Daily Tracker** from your home screen. It will open in standalone full-screen mode and work completely offline.

---

## Backup & Restore Guide

### Exporting a Backup
1. Open **More (☰)** → **Backup**.
2. Tap **Download Full JSON Backup** to save `my-daily-tracker-v3-backup-YYYY-MM-DD.json` to your Android Downloads folder.
3. Copy this file periodically to Google Drive, an SD card, or your PC for safekeeping.
4. Use the **CSV Exports** buttons for spreadsheet-ready Food, Health, Exercise, Work, and Study logs.

### Restoring a Backup
1. Open **More (☰)** → **Backup** → **Restore from JSON Backup**.
2. Select your `.json` backup file.
3. Review the validation preview (app version, schema version, record count, duplicate count).
4. Choose **Merge (Skip Duplicates)** to add missing records safely, or **Replace All Data** to overwrite local storage after confirmation.

---

## Testing Checklist

- [ ] **Android Layout:** Verify bottom navigation, More sheet, forms, and charts fit cleanly on mobile screens in Light & Dark modes.
- [ ] **PWA Install & Offline:** Install via Chrome, enable Airplane Mode, reopen app, and verify all views load and save data.
- [ ] **Food Parser & Unknown Flagging:** Enter `"2 chapati, 1 banana, 1 bowl dal"` → verify parsed totals; enter `"1 mystery dish"` → verify it is flagged as unknown and never silently guessed.
- [ ] **Custom Foods & Recipes:** Add a custom food, then parse it in natural-language entry.
- [ ] **Overnight Shift Math:** Select **Night** shift (`21:30` to `08:00`, `60` min break) → verify net duration equals `9.5 hrs (overnight)` and never negative.
- [ ] **Planner:** Add High/Medium/Low tasks, mark a recurring task complete to verify next occurrence, test Overdue Carry Forward confirmation, and save/apply a daily template.
- [ ] **Habits & Goals:** Toggle habit completion, verify streak & neutral missed-day calendar, update a goal to 100% and verify milestone toast.
- [ ] **Reports & Insights:** Switch Daily/Weekly/Monthly/Custom ranges and verify charts + insights show date ranges and data availability.
- [ ] **Backup & Restore:** Export JSON, delete a record, import JSON in Merge mode, and confirm restoration; test CSV exports.
- [ ] **Service Worker Update:** Increment `CACHE_VERSION` in `sw.js`, reload, and verify the **Update Now** banner appears.

---

## Known Limitations

1. **Background Notifications on Android PWAs:** Android browsers restrict background JavaScript execution when a PWA is completely closed. Scheduled reminders fire reliably while the app is open/active and use an in-app banner fallback; they cannot guarantee wake-up alarms when the browser process is killed.
2. **Approximate Nutrition & Calorie Burn:** Food calories/protein and optional exercise calorie burn values are approximate standard estimates and remain editable by the user.
3. **Device-Local Storage Only:** No automatic cloud sync or multi-device background sync is performed. Users should export JSON backups regularly.
4. **Voice Input:** Uses the standard Android keyboard microphone (Gboard / Samsung Keyboard) inside text inputs without requiring an external speech API.
