# KokkLauncher

Windows x64 launcher for Kokk × FENIX, intended only for private CS2 training. This is an initial preview, not a tested stable distribution.

## Build and release

- `npm install`, `npm run check`, `npm start` for development.
- `npm run dist` builds the Windows NSIS installer locally.
- [Actions](https://github.com/kokkas56/KokkLauncher/actions/workflows/build.yml) builds a preview artifact on main, or manually via Run workflow (publish disabled). Once tested, a new version in package.json pushed to the release branch publishes a release with the installer and updater metadata. Do not publish until tested. No signing certificate is configured yet.

## Pack updates

The launcher reads the latest stable release of [KokkFenix-pack](https://github.com/kokkas56/KokkFenix-pack). It requires the uploaded asset `Kokk_Fenix_Windows.zip` with GitHub's SHA-256 digest and an internal `manifest.json` (array of path, size, sha256) plus payload files. It validates the ZIP and file hashes, copies changed files only, and backs up overwritten files. The download is currently the full ZIP, not a delta. Downloaded scripts are not executed.

The first pack release must come from a tested local portable export, with permission to redistribute all included components. The launcher does not yet implement multiplayer authorization, bot behavior changes, or a publisher GUI. Windows installation and update tests are required before release.

## Map thumbnails
Screenshots supplied for CS2 projects by https://github.com/ghostcap-gaming/cs2-map-images (pinned commit 2b24f0bef2977698a168a1b52c8e2f50fcbf32e3). Run `npm run maps` for local UI development. CS2 artwork belongs to its respective owners. The launcher bundles 25 verified PNG, JPEG and WebP images, without a runtime image service.

Local practice activation waits for a fresh KokkBridge runtime log with a ready, single-human LAN gate, then sends one `all` request using the existing plugin file interface. The UI reports confirmation only when the plugin logs success. Manual activation is the fallback; no multiplayer restrictions are changed.

Map selection includes a searchable catalog, filters for defusal/hostage/Arms Race, and locally discovered standalone map VPKs. Missing maps are marked unavailable when the local inventory can be recognized. Workshop-specific launch support is not included. Arms Race uses its native mode; full training compatibility remains experimental.

## Experimental launch profiles

The AI tab saves an opt-in launch profile locally. Available presets: active, balanced and quiet. Parameters are chat, chat pace, public banter, Russian names, retaliation (0 or 2–8 seconds), ping mode, teammate support, defense sectors, adaptation and tactical intensity. Changes apply on the next launch only. Requires KokkBridge 1.9.5-profile-dev or later; turn off the custom profile for older plugins. The launcher sends only a bounded `profile-v1` request via the local plugin request file and waits for a matching acknowledgement; it does not report success from the older full-preset acknowledgement alone. The server plugin and real CS2 gameplay require separate compilation and testing. No stable release is authorized by this branch.

## Local statistics and performance

The Statistics tab reads only the last 2 MiB of the local KokkBridge runtime log, displaying up to 100 ordinary completed rounds and 120 performance samples from the versioned `telemetry round-v1` and `telemetry perf-v1` records. Requires KokkBridge 1.9.6-telemetry-dev or later. A session is one map load, and displayed wins are recorded rounds, not official match totals. Warmup, incomplete and late-activation rounds are omitted; custom FENIX modes may not produce ordinary round results. Player names/slots are local; no Steam IDs, IP addresses or chat messages are included in these telemetry records. Performance is KokkBridge Tick execution time in milliseconds, not FPS or whole-server tick time. No network upload. A separate compiled plugin and real in-game validation are still required.
