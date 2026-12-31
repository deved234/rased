# Changelog

## 0.17.0 — 2027-01-01

- Khamsat alerts are back through an optional account link. Khamsat now shows its requests list to signed-in members only. Users sign in once in their own Chrome, Edge or Brave with a separate profile, and RASED reads only the requests list, about once a minute, in the background.
- Monitoring stops with a clear notice when the sign-in expires or Khamsat restricts access. Unlinking deletes RASED's sign-in from the device.
- RASED now alerts for requests that Khamsat lists up to two hours after their publication time, instead of saving them silently.
- Privacy and terms describe the account link. No database change; analytics disclosure unchanged (`2026-11-27-v6`).

## 0.16.2 — 2026-12-23

- Khamsat monitoring works again. Khamsat moved its service requests to `khamsat.com/requests` with a new layout, links and numbering, so every scan failed. RASED now reads the new page and opens the new links. Links saved before the move are still accepted.
- Reading the Khamsat list no longer depends on the page's element names, so small layout changes are less likely to stop it.
- No database, privacy or analytics change; 0.16.1 can still open the database.

## 0.16.1 — 2026-12-12

- Khamsat monitoring works again. Khamsat redesigned its service requests page on 2026-12-11, so every scan failed. RASED now reads the new page and still alerts only for requests posted after the last successful scan.
- No database, privacy or analytics change; 0.16.0 can still open the database.

## 0.16.0 — 2026-12-10

- Mostaql projects now show whether they are a one-time project or a recurring contract (weekly, monthly or every 3 months). You can filter by type, the Proposal Assistant writes per-period proposals, and Quick Apply fills recurring proposals with the price for one period.
- Quick Apply now also works in Microsoft Edge and Brave. Choose your browser in Quick Apply settings.
- After updating, reload the RASED extension once when RASED asks, to get the newest Quick Apply.
- The proposal assistant now follows the Windows proxy and VPN settings, like monitoring.
- Updated Privacy and Terms dated 2026-12-10 to cover Edge and Brave. The analytics disclosure stays `2026-11-27-v6`. New counts show use of the project type filter and Quick Apply results in Edge and Brave, without recording content.
- 0.15.0 cannot open a database upgraded by 0.16.0.

## 0.15.0 — 2026-12-04

- Quick Apply now fills proposal forms on Mostaql and Nafezly in Google Chrome on Windows, Mac and Linux. Review and submit the proposal yourself. On Mac, eligible notifications offer **Prepare draft**. On Linux, use the button on the project card or in its details.
- A five-step guide helps you install and connect the Chrome extension and reload it after an update when needed.
- A welcome tour shows where to find common features. Replay it from Settings or About at any time.
- Updated Privacy and Terms dated 2026-12-04. The analytics disclosure stays `2026-11-27-v6`. New counts show use of the tour and extension setup without recording content.

## 0.14.0 — 2026-11-28

- macOS (beta, universal dmg/zip, ad-hoc signed and not notarized) and Linux (beta, x64 AppImage and deb) builds alongside Windows, with native macOS window buttons and a menu-bar template icon, a Linux close-to-minimize fallback, login-item/autostart support, and Keychain or secret-service key storage (Linux refuses to save keys without a keyring).
- Platform update paths: Windows and AppImage install in place; macOS downloads and checksum-verifies the dmg, then opens it; deb shows the new version and opens the release page.
- Quick Apply and its Chrome extension remain Windows-only and are hidden on macOS and Linux.
- Telegram community links (channel and group) in What's New and About, plus a one-time dismissible invite.
- Updated Terms and Privacy dated 2026-11-27, and analytics disclosure `2026-11-27-v6`. It replaces the Windows family with OS family, macOS major version and processor type, and words feature outcomes as "whether each feature was used and succeeded". The official build asks for acceptance again.
- Plain-language install guides for macOS and Linux, with direct download links.
- CI now runs unit, Electron and packaging checks on Windows, macOS and Ubuntu.
- No database migration.

## 0.12.1 — 2026-11-20

- Mostaql project watch now works. In 0.12.0 every Mostaql check was rejected before any request because stored Mostaql links use `/go/<id>`; watch now follows that link's redirect to the project page under the same same-site rules. Existing Mostaql watches resume on their own after updating; their first successful check is a silent baseline. Nafezly and KAF watch were not affected.
- Monitoring, project details and project watch now follow the Windows proxy settings (manual proxy, PAC/automatic configuration and VPNs in system-proxy mode) like the browser, instead of timing out on every source. Requests still use no cookies, no sign-in and the same limits and cooldowns. Proposal Assistant requests and analytics are unchanged.
- Mostaql durations written in the Arabic dual («2 يومين», «2 أسبوعين») are now read as 2 days and 14 days.
- No database migration, analytics disclosure or legal change: the disclosure stays `2026-11-15-v5`, Terms and Privacy stay dated 2026-11-15, and 0.12.0 can still open the database.

## 0.12.0 — 2026-11-15

- Watch individual Mostaql, Nafezly and KAF projects from the list (after Preview), the preview, full details or the compact window. RASED tells you when contacts start on Mostaql ("sure" or "maybe" wording, both an inference), when a project moves to in progress, and when it closes. The first check is silent; offer-count changes alone do not notify. Khamsat is not supported.
- A Watched projects screen in the sidebar lists active, waiting and recently stopped watches with an N / 10 counter per platform. Up to 10 active per platform; the rest wait or swap. Marking a project Submitted starts watching it unless you stopped it yourself; Ignore or hiding stops it. Watches expire 14 days after becoming active.
- Watching never competes with primary monitoring: one check per platform per 10-second slot at most, slower after blocks. A block pauses that platform's watching for at least 30 minutes, applies its primary cooldown, and resumes only after primary monitoring succeeds.
- Three new notification toggles for watch alerts; Do Not Disturb suppresses without replaying later. A single "While you were away" summary after startup or resume when the first checks find changes.
- Migration 11 adds watch tables; 0.11.0 cannot open a database upgraded by 0.12.0. Active and waiting watched projects are protected from history cleanup.
- Updated Terms and Privacy dated 2026-11-15 and analytics disclosure `2026-11-15-v5`, which adds project watch events. The official build asks for acceptance again.

## 0.11.0 — 2026-10-23

- Save up to ten freelancer profiles, each with an optional Quick Apply template. Choose a default for Quick Apply buttons, notifications and Assistant generation under standing consent, or select another profile for a manual request with a refreshed preview and renewed approval. Existing drafts stay unchanged.
- Transfer all profiles through settings format v3 and portable backups, without a database schema change. Version 0.10.0 cannot import v3 settings or backups containing profile sets; downgrading shows only the default profile. If Quick Apply is enabled with an empty default template, 0.10.0 resets all Quick Apply preferences. Unreadable profile sets stay intact until explicit recovery.
- Prepare the saved Quick Apply template in one click, using saved price and duration preferences. Notifications remain template-based. There is no preview dialog or one-time override; review and submit yourself in Chrome. An empty default template shows guidance without opening Chrome.
- Quick Apply with Assistant reuses a saved draft or, when none exists, generates with optional, revocable consent tied to the provider, model and key. Follow or cancel writing; generated drafts remain saved if Chrome preparation fails. Standing consent is cleared on key or provider/model changes, settings import and backup restore, and is excluded from exports and backups.
- Prepare directly from the Assistant after saving edits. The editor stays locked during preparation, the displayed text is checked against the saved draft, and concurrent draft changes are preserved.
- Proposal Assistant now supports Nafezly and KAF using already stored project data, without extra fetching or cooldown changes. KAF offers copy and open only. Quick Apply, Quick Apply with Assistant and Chrome preparation support Mostaql/Nafezly only; Khamsat remains excluded.
- Added a bilingual What's New screen after upgrades, shown after startup and required analytics acceptance, with keyboard dismissal, local version tracking and manual review from About settings.
- Clearer Quick Apply errors and an expanded bilingual extension guide explain setup, preparation phases, recovery and Chrome 120 compatibility. Only Google Chrome is supported.
- Updated Terms and Privacy dated 2026-10-23. Analytics disclosure `2026-10-21-v4` is unchanged; no new analytics fields are added.

## 0.10.0 — 2026-10-21

- **Usage analytics acceptance is now required in the official build.** A bilingual **Agree & use RASED / Exit** screen appears before any feature or monitoring. Nothing is collected and no platform is checked until you accept. Disclosure `2026-10-21-v4`: 0.9.1 participants must accept again, and earlier declines stay declined behind the same screen. Withdrawing stops monitoring and returns to this screen without deleting local data. Development/unconfigured builds remain exempt and send nothing. This distribution policy does not change MIT or certify legal compliance; cloud-event deletion verification remains pending.
- The language chosen on the acceptance screen is now saved and kept after acceptance.
- Fixed transient project-search errors caused by reused refresh generations and expected request supersession. Expected cancellation no longer logs an Electron IPC handler error; genuine query failures keep a retry warning. Delayed progress feedback floats over the list, so quick refreshes neither move the toolbar nor reduce list height at small window sizes.
- Added 0.9.1 (v3) consent migration, saved acceptance-screen language and deterministic live-search layout regressions.

## 0.9.1 — 2026-10-21

- Enabled optional usage analytics in the official configured build, only after explicit user consent; ordinary development and fork builds remain unconfigured.
- Added a bilingual pre-consent disclosure that completed cloud-event deletion is still awaiting end-to-end verification. The owner explicitly accepted deferring that check; no deletion-completion claim is made. Updated disclosure version preserves prior declines and requires renewed approval from earlier participants.
- Added a manual GitHub build using the existing reviewed ingest secret, package destination/isolation verification and artifact-only upload. Administrative tokens remain excluded.
- Allowed a bounded cold-start budget for the local identity-cleanup worker while retaining the overall deadline and verified purge requirement. Added a delayed-start/restart regression and waited for the previous test debugging endpoint to close before reusing its port.
- Activated the separately gated public GitHub installer-counter workflow as part of launch verification. Local search behavior and its documented performance limits are unchanged.

## 0.9.0 — 2026-10-21

- Expanded literal Arabic/Unicode search to cached project descriptions, with separate opt-ins for personal notes and proposal drafts and labels showing the matching fields.
- Moved SQL filtering, counts and pagination into a bounded read-only utility process, and incremental public indexing into a separate process that exits when idle. Monitoring stays independent of search failures.
- Preserved deferred arrivals and browsing windows during live detail/note changes; added IME-aware debounce, batched refreshes and explicit search errors with retry.
- Added schema-10 disposable public indexes and schema-8/9 backup compatibility. Portable archives omit derived indexes; restore rebuilds them without persisting normalized personal text.
- Added bounded Windows startup retries for transient SQLite WAL mapping failures, preserved committed data and explicit startup failure handling.
- Added optional analytics controls, an isolated queue/worker and maintainer tools with replay-safe counters, cancellation and resumable local identity cleanup. **Production application-usage collection is disabled in this release** pending verified requested-person cloud deletion; the installer has no ingest token.
- Updated privacy, terms, architecture and feature guides, and expanded real Electron, backup, monitoring, search and telemetry regression checks.
- Documented deferred performance work: a synthetic 50,000-project archive measured a first cold text search around three seconds; some warm queries and index-write transactions exceeded internal targets. See [search limits](docs/PROJECT_SEARCH.md#known-performance-limits-in-090).

## 0.8.1 — 2026-10-17

- Fixed source-development notification activation launching Electron's welcome screen: an explicit COM relay preserves the app entry and profile, handles activation separately from the singleton lock, and forwards body/View project tickets through the existing validated dispatcher. Owned legacy development shortcut classes now redirect to the active class as well.
- Added persistent Windows foreground notification activation and a default-browser focus request on project clicks, with separate delivery/focus diagnostics and no automatic duplicate opening when focus is denied.
- Added hashed seven-day notification destinations, duplicate handoff protection, hidden startup for notification activation, and backup/restore isolation while retaining schema-8 backup support. Development protocol/shortcut registration is separated from the installed app.
- Added notification lifecycle and browser-focus regressions. Windows may still deny activation; see [notification behavior](docs/NOTIFICATIONS.md).

## 0.8.0 — 2026-10-16

- Individual project/request notifications now start with the platform name in the interface language, before the project title, across all four sources.
- Added complete local backup/restore with preview, rollback copies, optional daily/weekly backups and damaged-database recovery. Settings transfer now includes all supported platform preferences, professional profile and model choices, while excluding API keys and browser pairing.
- Unified independent platform enable/pause/notification controls, health states, last discovery/check timestamps and local support reports. Fixed manual Khamsat refresh respecting stored cooldowns.
- Added persistent possible-gap warnings and KAF catch-up status. Project-list notices share one compact, keyboard-accessible disclosure with individual acknowledgement and bounded details.
- Fixed on-demand budget/duration metadata and shared preview/detail rendering for Mostaql, Nafezly and KAF. Cached descriptions no longer block missing metadata; failed refreshes preserve values and Khamsat limitations are explicit.
- Fixed Windows taskbar identity collisions between installed and development builds, added complete relaunch metadata and repaired conflicting legacy development shortcuts.
- Fixed a Chrome Quick Apply startup race where a fast-loading project page could leave preparation stuck at opening. Added a real-browser regression; login and existing-draft safeguards remain in place.
- Expanded the founder/About page, maintained privacy and user guides, and added isolated backup, monitoring and metadata regression checks.

## 0.7.0 — 2026-10-14

- Added KAF (formerly Kafiil) as a fourth independent source using its public project list, with a silent initial baseline, 5–6 second healthy polling, open-project alerts and persisted source backoff.
- Added bounded catch-up with a persisted cursor, cancellation on pause/disable/sleep/quit, on-demand cached descriptions and verified budget, skill, category, duration and platform-status data.
- Integrated KAF into Arabic/English lists, previews, details, source controls, saved filters, compact view, tray, notification keywords and settings transfer. KAF links open in the default browser; AI and Quick Apply remain excluded for this source.
- Preserved raw KAF publication times without assuming a timezone, and kept platform status separate from personal status. Scoped paused-source messages to their actual source.
- Updated terms, privacy and maintained guides. Added collector/storage/scheduler regressions, real Electron KAF integration and four-source responsive UI coverage to Windows CI.


## 0.6.0 — 2026-10-09

- Refined Arabic/English layouts, text contrast, keyboard focus, cards and settings navigation. Preview actions stay available while the description scrolls.
- Protected Quick Apply templates, AI configuration/profile, draft edits and notification keywords against accidental navigation and failed saves. Settings are persisted before live state changes.
- Added preparation status beside its matching project, translated job phases and clearer Chrome setup/pairing states. Updated the extension popup identity and language.
- Added an optional compact-window display filter, shortened local startup presentation, and loaded settings on demand.
- Fixed saved-filter name editing, prevented repeated mutations, improved error recovery, legal tab navigation and field labels. Added responsive UI integration coverage and maintained interface guides/screenshots.


## 0.5.0 — 2026-10-09

- Added Gemini, OpenAI and Claude proposal generation with independent encrypted keys, model catalogs/manual IDs, per-draft selection, explicit consent and cancellation. Existing Gemini keys and local drafts migrate without intentional data loss. The assistant remains Mostaql-only.
- Added a free unpacked Chrome extension and bundled native-messaging helper for Quick Apply on Mostaql/Nafezly. Pair one browser profile, fill a saved template/budget position/extra days, then review and submit manually. Khamsat is excluded.
- Removed the embedded Quick Apply browser and its old sessions/tickets; normal browser login is used instead. Saved templates and source history remain local.
- Fixed the development taskbar icon by launching a branded executable; retained packaged application branding.
- Updated privacy/terms and reorganized public documentation. Internal plans, reviews, experimental designs and generated QA screenshots are retained locally outside Git.
- Expanded Windows CI to cover real Electron integration, AI wiring and extension setup in isolated profiles. Live provider accounts, platform forms and physical toast clicks are not certified by fixture tests.

## 0.4.0 — 2026-09-29

- Added read-only monitoring of public Nafezly project RSS with an independent 15–18 second scheduler, silent first scan, local full-description storage, source-specific pause and keyword alerts, and conservative backoff on access errors.
- Added Nafezly to project views, filters, status, tray and settings. Its project links and notification clicks open in the default browser.
- Refined the source-neutral Arabic/English interface, side preview and platform controls so RASED presents opportunities from all supported platforms.
- Updated offline terms, privacy disclosures and documentation for the third source. No account login or automated proposal submission was added.
- Validated 115 unit tests and 82 Electron/SQLite/React integration assertions before packaging. See [release notes](docs/RELEASE_0.4.0.md) for limits.

## 0.3.0 — 2026-09-28

- Added read-only monitoring of the public Khamsat unavailable-service requests listing. It has an independent five-second poller, silent first scan, publication-time freshness checks, error backoff, source filtering, title-keyword alerts and browser-opening notifications.
- Added a Gemini Proposal Assistant for Mostaql projects. Users provide their own API key and freelancer profile, review the data sent, then explicitly generate and edit a locally saved draft. No automatic submission.
- Improved Windows notification priority hints and added guidance for Focus Assist/Do not disturb. Windows and fullscreen applications still control whether a toast appears.
- Updated bilingual terms and privacy disclosures for Khamsat connections and optional Gemini requests. See [release notes](docs/RELEASE_0.3.0.md) for validation and limitations.

## 0.2.6 — 2026-09-26

- Windows project, summary and test notifications now use native HTTPS protocol activation. Clicking opens the default browser without depending on a retained Electron object or running RASED process. Existing notifications are unchanged.
- Package a real PNG outside ASAR for native toast branding; validate destinations and escape XML text.
- Protocol clicks do not reliably call back into RASED, so they no longer automatically mark projects read. In-app actions still do.
- Add native XML regression tests and update integration checks to assert the payload instead of claiming a simulated callback proves a Windows click.


## 0.2.5 — 2026-09-26

- Added in-app updates from public GitHub Releases using electron-updater and NSIS.
- Added automatic startup/6-hour checks, a bilingual settings page and banner, release notes, opt-in download/progress and explicit restart/install.
- Preserved dirty-note approval and graceful SQLite shutdown. Disabled installation on ordinary quit and automatic downloads.
- Added matching update metadata/blockmaps, a publication helper that verifies asset digests, updater privacy disclosures and runtime license notices.
- Validated 94 unit tests, 56 packaged-app integration assertions and a real isolated QA NSIS upgrade/relaunch with preserved SQLite data. See [update guide](docs/UPDATES.md) for limits.
- Users on 0.2.4 or older need one manual installation of this first updater-enabled release.

## 0.2.4 — 2026-09-26

This release includes the local changes since the previously published 0.1.1.

- Redesigned Arabic/English interface with light/dark themes, project details, paging, preview pane, saved filters, local notes/bookmarks/statuses and a compact follower window.
- Fixed filter consistency, list position retention, keyboard/focus behavior, unsaved-note protection and project links opening in the default browser.
- Hardened collector shutdown, pending-notification dispatch and persisted backoff. Added detail fetching with a shared request budget and explicit uncertainty handling.
- Added a bilingual About page crediting david atef, and offline terms, privacy and dependency license pages. These do not imply permission from Mostaql for automated access.
- Added branded window controls, centered vector compass artwork and application/tray/installer icons.
- Improved launch splash with actual local bootstrap milestones, an entry button and automatic transition. Monitoring runs independently of the splash.
- Retained native notification objects and the original project URL for click handling; individual and summary notifications open the browser, without navigating inside RASED.
- Added real Electron/preload/React/SQLite integration checks, release documentation and Windows CI for type checking, lint, unit tests and build.

Validation: 88 unit tests and 49 integration assertions passed locally on the packaged Windows app. OS toast activation, installer upgrades and all Windows versions have not been fully exercised; see [release notes](docs/RELEASE_0.2.4.md).

## 0.1.1 — 2026-09-25

- Initial published open-source release under MIT.
- Improved collector shutdown, filter consistency and persisted backoff.
- Follow-up fixes for downloading a missing Electron executable and development CSS/CSP behavior.
