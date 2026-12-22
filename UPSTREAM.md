# Upstream source and OrbitDock changes

Preview 4 adds manual numbered page assignments in `switching.rs`/`profiles.rs` and a packaged inspector extension in `ui/streamdock-pages.js`. It bundles and registers native Stream Dock profile exports and sends their exact registered filenames. The installer preserves customized scenes and regenerates their exports for host registration. The generated-token process test covers foot/pilot context transitions and a manual page-five assignment on a 293SV3.

- Source: https://github.com/cig-oss/sc-stardeck-plugin
- Vendored baseline: `8e7c47f9f8834e31eb4363d9aff0d7fbd1ffc78b` (upstream v1.0.1).
- Vendored source lives in `upstream/`; it is a normal directory, not a nested Git repository or submodule.
- Community repository: https://github.com/halsoy/OrbitDock

OrbitDock adds a Stream Dock host adapter in `crates/sd-protocol/src/streamdock.rs`, selects it for the published `orbitdock.exe` (or the community UUID used by development tools), and normalizes model identification during registration. Stream Dock supplies a generated runtime registration token, so host selection must not rely on that token equalling the manifest UUID. It translates public action IDs, Knob/Information controllers, instrument image feedback, image/title targets and page numbering. The original Elgato contract remains available to upstream tools and integration tests. No telemetry authentication protections are replaced or bypassed.

Three source profile definitions add 293S, N3 and N1 layouts. The root `scripts/` folder handles native flat-profile conversion, bundle packaging and simulated-host checks. The game-status and product artwork use the original OrbitDock orbit emblem instead of upstream product branding. The protobuf build uses a vendored compiler. The root PowerShell build script includes the MSVC zlib header workaround required by freetype-sys 0.23.

The source inspector names the three new model types. One upstream offline-trigger integration assertion now waits for the intended INOP frame rather than assuming the next queued animation frame is that image. A new process-level MiraBox integration test covers the community wire protocol and mock-game action/telemetry round trip together.

The original upstream licence, notices, documentation, source headers and separate CIG asset notice are preserved. CIG assets remain part of this Star Citizen software integration and are not offered separately as an icon pack. Root branding, host adapter, build scripts, tests and watcher are community modifications. This project is unofficial and independent; it is neither endorsed nor supported by RSI or Cloud Imperium Games.

The Windows watcher is optional and is never registered by the plugin installer. To configure it for a source checkout, initialize `scripts/Watch-Upstream.ps1 -Initialize` and then run `scripts/Register-UpstreamWatcher.ps1`. State and local reports are excluded from version control. Before applying future upstream changes, compare the baseline above with upstream, preserve the host adapter, regenerate artwork/profiles, rebuild, and run targeted Rust tests plus `npm test`.
