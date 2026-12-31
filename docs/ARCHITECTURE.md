# Architecture

RASED is a desktop Electron/React/TypeScript app for Windows, macOS and Linux with SQLite (`node:sqlite`). It has no hosted backend.

| Directory | Responsibility |
| --- | --- |
| `src/main/` | App lifecycle, trusted IPC, polling orchestration, notifications and updates |
| `src/main/platform/` | Platform adapters for autostart, updater behavior and tray/menu template |
| `src/main/ai/` | Provider contracts, encrypted keys, catalogs, consent and generation |
| `src/main/extension/` | Local broker, pairing, native-host setup and job delivery on Windows, macOS and Linux |
| `src/main/search/` | Bounded isolated SQL reader and on-demand public index builder |
| `src/preload/` | Restricted typed bridge; no renderer Node access |
| `src/renderer/` | React views, shared components, RTL/LTR and theme CSS |
| `src/collector/` | RSS/HTML parsing, scheduling, enrichment and backoff |
| `src/storage/` | SQLite repositories and ordered migrations |
| `src/shared/` | Validated contracts, IPC channels and reusable rules |
| `extension/`, `native-host/` | Chrome Manifest V3 extension and Windows native-messaging executable |
| `tests/`, `scripts/` | Deterministic fixtures, Vitest and isolated integration/build tooling |
| `resources/`, `docs/` | Runtime branding/licenses and maintained public documentation |

## Monitoring

Mostaql uses public RSS with optional detail enrichment; Khamsat shows its requests listing to signed-in members only, so it is read through an optional account link (below); Nafezly uses its public RSS description and fetches public project-card budget/duration on demand when a project is previewed or opened. Healthy polling is approximately five seconds for Mostaql, 60–70 seconds for a linked Khamsat account and 15–18 seconds for Nafezly. Each source has its own baseline, scheduler, pause and notification settings. Errors and `Retry-After` trigger backoff. Publication/feed delays remain outside the app's control.

### Khamsat account link

`src/main/khamsatBrowser.ts` starts the user's installed Chrome, Edge or Brave with a separate profile in `<userData>/platform-browser`. It is off until the user accepts the notice in Settings → Watching.

- **Sign-in** is an ordinary browser window with no debugging connection, so Google sign-in works. The user signs in; RASED sees only that the window closed.
- **Reading** starts the same profile with `--no-startup-window --remote-debugging-pipe` (a private pipe, never a port) and a CDP hidden page, so no window or taskbar button stays; a browser that refuses it falls back to a minimized window. It opens `https://khamsat.com/requests` and returns HTML only when the page address is exactly the list. The existing parser and pipeline handle the rest.
- A sign-in page or a 401/403/429/verification response stops reading, closes the browser and shows one notice. It resumes only when the user acts; after a block, restarting RASED also allows one new attempt once the stored cooldown ends.
- RASED never reads cookies or passwords, never fills or submits anything, and does not disguise the browser. Headless mode is not used.
- Pausing, disabling the source, withdrawing access and quitting close the browser. Unlinking deletes the folder. The folder and link state are outside backups, settings exports, reports and telemetry; `feature_used: khamsat_link` records only that linking succeeded.
- Firefox and Safari are not supported for this link. Snap and Flatpak browsers are not guaranteed.

From 0.12.1 all collector requests (RSS/listings, details, enrichment and project watch) go through `src/main/systemFetch.ts`: a `fetch`-compatible adapter over Electron `net.request` on the in-memory `rased-network` session, so the operating system's proxy/PAC settings apply. It supports `redirect` manual (returns the 3xx with its `Location`), follow (up to 20 hops, final `response.url`) and error; sends no cookies, uses no HTTP cache, never answers auth prompts and closes any body still open 60 s after its response. `net.fetch` is not used because it rejects manual redirects. AI providers and the telemetry worker keep Node `fetch`. `npm run test:network` checks the adapter in real Electron with a loopback server and a fake proxy.

The first successful fetch creates a silent baseline. Later discoveries are deduplicated and saved before filtered notification dispatch. The UI reads local data; it does not scrape account pages to monitor opportunities.

`src/shared/sources.ts` defines public source names, endpoints, control keys and capabilities for monitoring settings, tray controls and diagnostics. All four sources have persistent enable and alert flags plus a separate session-only pause. `src/shared/monitoring.ts` classifies status/errors and builds an explicit safe support report; `src/storage/monitoring.ts` records last discovery and possible coverage gaps within each discovery transaction. Later successful checks do not silently clear unresolved gaps. KAF can resolve its warning after verified pagination catch-up. [Monitoring health](MONITORING_HEALTH.md) describes user-facing behavior and `npm run test:monitoring`.

KAF is a fourth independent source from RASED 0.7.0. Its controller polls the public HTML fragment every 5–6 seconds, bounds catch-up to three pages per cycle and persists the cursor/backoff. Only newly visible open projects notify; baseline and recovery are silent. Details use a separate on-demand queue and 24-hour cache. Raw publication times retain their unverified timezone rather than populating `publishedAt`. Migration 8 adds nullable status/duration fields. KAF is excluded from Quick Apply but is included in AI proposal previews. [User guide](KAF.md); `npm run test:kaf` exercises actual Electron wiring with isolated fixtures.

Project watch (from RASED 0.12.0) checks individual watched Mostaql, Nafezly and KAF projects. `src/main/projectWatcher.ts` checks at most one project per platform per slot (10 s, slowed after blocks), always yielding to primary monitoring and details through a per-platform arbiter; a block pauses that platform's watching for at least 30 minutes and applies its primary cooldown. Migration 11 adds `project_watch`, `watch_source_state`, away-summary episodes and watch notification events. In configured builds, user-requested watch mutations and watch network checks require analytics acceptance; unconfigured development builds are exempt. [Project watch](PROJECT_WATCH.md); `npm run test:watch`.

## Optional workflows

Search filters/counts/pages run in a read-only utility process, independent of monitoring and startup readiness. Schema10 provides small public metadata, a separate normalized body cache, a contentless trigram candidate index and a durable dirty queue. Literal predicates verify candidates; absent cache falls back to source records. Another utility process builds the disposable index and exits when idle. Notes/drafts are normalized from originals only when explicitly included, never stored in derived indexes. [Project search](PROJECT_SEARCH.md) documents semantics, live snapshot ceilings, backup compatibility and `npm run test:search`.

Windows project notifications use Electron's persistent foreground activation handler and a local hashed destination ticket, independent of extension pairing. `src/main/notifications/` requests default-browser focus before URL delivery where the window can be identified, then observes the result without repeated activation. The main-only `koffi` Windows binding is bundled outside ASAR. No separate native-focus executable or system Node installation is required. Migration 9 adds non-portable notification tickets; schema-8 backups remain restorable. See [Notifications](NOTIFICATIONS.md) for limits and verification.

AI generation is user initiated, uses one chosen provider and requires a preview/consent fingerprint. The app saves editable drafts and never submits them. [Assistant guide](AI_ASSISTANT.md).

Quick Apply sends a snapshot to one paired Google Chrome profile through an authenticated local broker and native host. Windows uses a named pipe and per-user registration under `HKCU\Software\Google\Chrome\NativeMessagingHosts\<host>`. macOS and Linux use a private Unix socket and a per-user host manifest under `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/` on macOS and `${XDG_CONFIG_HOME:-$HOME/.config}/google-chrome/NativeMessagingHosts/` on Linux. Unregistering targets only the RASED entry. Revoking a pairing removes that profile's access. The content script checks the destination and fills permitted fields, preserving existing drafts. The extension setup wizard checks file preparation, extension connection and pairing, and prompts to reload when the connected extension version differs. [Extension guide](QUICK_APPLY.md).

## Builds and data

Analytics is isolated behind explicit contracts in `src/shared/telemetry.ts`. Main owns consent; a dedicated worker and separate SQLite file own bounded aggregation, queueing and PostHog transport. No raw project data or administrative credentials enter the pipeline. Nothing is sent before explicit acceptance, and unconfigured builds cannot send. Since 0.10.0 the configured distribution also derives an application access gate from persisted acceptance (`AnalyticsStatus.accessAllowed`). The renderer mounts feature views only inside `AnalyticsAccess`. Main independently gates all four collectors, enrichment, notifications, project opening, AI, Quick Apply and the compact window, and aborts active work when access is withdrawn. Transport failures never revoke access. Administrative dashboards/download snapshots/requested-person deletion live under `scripts/analytics/`, outside app bundles. No age-based server deletion is scheduled; provider policies and applicable legal requirements remain independent. Cloud-event deletion completion is still unverified. See [Analytics](ANALYTICS.md).

`prebuild` generates legal notices, extension files and the native helper. `out/` contains compiled code; `release/` contains NSIS/update artifacts. Neither is committed. `resources/chrome-extension/` and `resources/chrome-bridge/` are generated and packaged outside ASAR.

User data lives under `%APPDATA%\RASED`. Never use a real profile in tests. Database schema upgrades preserve existing records. Settings exports exclude AI keys and browser credentials. Internal plans, research and generated QA screenshots stay in ignored `.local/` rather than public documentation.

Settings transfer and portable backups are described in [Backup and restore](BACKUP_AND_RESTORE.md). Snapshot sanitation runs in `src/main/backupWorker.ts`; confirmed restoration runs at boot in one storage transaction before collectors/services start. API keys and extension pairing remain device-local.
