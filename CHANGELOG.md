# Changelog

All notable changes to this project are documented here.

## [1.2.5] - 2026-12-31 (EST, America/New_York)

- Backup CSVs are now prepared ahead of time (on app load and after every save) so the iPhone share sheet opens instantly when the export button is tapped — iOS needs the share call inside the tap itself.
- Export button relabeled to "구글 드라이브로 백업 (CSV 내보내기)"; in the share sheet choose Google Drive, pick a folder, and tap Upload. Falls back to downloads when sharing is unavailable.

## [1.2.4] - 2026-12-31 (EST, America/New_York)

- Focused mobile backup on direct Google Drive folder saving via iOS Share Sheet.
- Removed title/text from navigator.share payload so iOS Google Drive receives the actual CSV files instead of a text snippet.
- Clarified button label to "구글 드라이브로 백업 (CSV 내보내기)" and updated hint text for phone users.

## [1.2.3] - 2026-12-31 (EST, America/New_York)

- Removed the demo-data loader — the app now contains only your real data.
- Settings export reworked into the manual-backup flow: the export button shares the 3 CSV files via the native share sheet when available (e.g. iPhone/iPad → Files/Google Drive), falling back to a regular download.
- Added an export hint in Settings.

## [1.2.2] - 2026-12-31 (EST, America/New_York)

- Added a `navigator.storage.persist()` request on app start so the device is asked to keep the app's IndexedDB data persistent (not evicted under storage pressure).
- App version bumped for the new storage mode.

## [1.2.1] - 2026-12-31 (EST, America/New_York)

- Added an update popup on app open whenever the app version changes — "앱이 업데이트되었습니다" with the version, release time (US Eastern, Philadelphia) and a 확인 button.
- Added a service-worker-driven update popup ("새 버전 업데이트가 준비되었습니다") that appears when a new version installs, with a 지금 업데이트 button that reloads the app with the new version.
- Settings gains an "🔄 업데이트 확인 / 적용" button: it checks for the latest version, and if a new version is ready, applies it immediately.
- Reworked the service worker (`jenbiz-v5`): network-first for HTML/JS/CSS so a fresh deploy is never served stale, plus cache-first for images.
- Removed the small localStorage banner that never appeared with stale cached pages.

## [1.2.0] - 2026-12-31 (EST, America/New_York)

- Switched from a visual demo to a real local-first app.
- Added IndexedDB storage (`db.js`) with Income/Expense/FixedExpenses records.
- Added CSV import and export in Settings (your data never leaves your device).
- Added data stats (records, totals, date range) in Settings.
- Added demo data loader for first-time experience.
- Home/Monthly/Yearly/Settings now render real aggregated data.
- `service-worker.js` cache bumped to `jenbiz-v4`.

## [1.1.0] - 2026-12-31 (EST, America/New_York)

- Add Settings screen with app version badge and release time in US Eastern time (`america/New_York`).
- Add an "업데이트되었습니다" banner on the Home screen the first time the app is opened after a version bump.

## [1.0.0] - 2026-12-31 (EST)

- Initial release: mobile-first income/expense/profit tracker PWA demo (5 screens).
