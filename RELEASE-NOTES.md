# OrbitDock v0.1.0-preview.4

Adds explicit numbered page assignments for automatic context switching, with clear bundled default numbers beside the named presets. For example, On foot can target page 5 while Pilot seat targets page 1. Native OrbitDock profiles are now bundled and registered under the exact names sent in switch requests. Switching requires Stream Dock 3.10.206 or newer. Assignments operate within the OrbitDock scene for each enabled dock.

The installer preserves existing customized OrbitDock layouts and builds native exports from those layouts; use `-ReplaceProfiles` only to reset them. Existing 293-family profiles are inspected to detect 293SV3 bindings. Missing or ambiguous destinations still stop with an actionable error.

Validation includes inspector save/reload tests, runtime rule tests, native export/registration checks, isolated installer preservation tests, and process-level telemetry-driven foot/pilot transitions with a generated registration token and a 293SV3 model. Physical switching still needs confirmation on supported host versions.

## Preview 3 installer improvements (included)

Adds a double-click `Install.cmd` launcher with a persistent result window and `OrbitDock-install.log`. Installation detects and validates existing Stream Dock data folders, rejects ambiguous/missing destinations instead of creating an assumed path, checks that Stream Dock is closed, and validates profile inputs before copying. A read-only `-Diagnose` mode reports whether the plugin and profiles are present. This improves diagnosis of installs that previously appeared to close without installing; a specific failure still requires its installer output to confirm the cause.

## Preview 2 fix (included)

Fixes the host-selection error found during live-game validation: Stream Dock passes a generated registration token, so OrbitDock now identifies its published executable independently of that token. Previously telemetry could connect while public action IDs were left untranslated and keys stayed at their default states. Existing profiles and game settings do not need to be reset.

Validation for this fix: generated-token protocol test, process-level mock-game action/telemetry round trip, and all prepared pages exercised with generated registration tokens. A read-only diagnostic against a running Alpha 5.0.0 game received vehicle telemetry and produced master-mode and landing-gear updates through a simulated MiraBox host. Actual physical display behavior still needs validation.

## Original preview contents

First public preview of the unofficial Star Citizen telemetry plugin for MiraBox Stream Dock.

- 22 action types, including live gauges, ship toggles, warning lamps, game status and flight instruments.
- Seven prepared pages each for Stream Dock 293S, N3 E and N1 E, with native profile conversion and knob event support.
- Bundled action artwork, settings inspector and a standalone Windows x64 executable.
- Optional local upstream watcher and reproducible build scripts.

Download **OrbitDock-StreamDock.zip**, extract it, run the included `Install.ps1`, then fully restart Stream Dock and select the matching OrbitDock profile. The separate **com.community.orbitdock.sdPlugin** installs the plugin; use the complete ZIP to include all prepared profiles.

Requires Windows 10+, Stream Dock 3.10+, and a Star Citizen build with telemetry enabled. See the README for `user.cfg` setup and the local telemetry passphrase. No Rust, Node.js or protobuf installation is needed to run the packaged plugin.

Validation: fresh upstream source comparison (681 original files retained), all 193 game actions, 138 fields and 221 selectable icons inventoried, all 956 generated artwork files present, 840 runtime unit tests, protocol/telemetry/field tests and simulated Stream Dock checks across all 21 pages and all 22 action types. See `COMPATIBILITY.md` in the repository for exact coverage and host differences. Physical-device behavior and a live game connection are not yet verified; N1 knob placement and N3 information-screen presentation may need adjustment. This is a preview, not a hardware-certified release.

Based on cig-oss/sc-stardeck-plugin commit `8e7c47f9f8834e31eb4363d9aff0d7fbd1ffc78b`. Licence: Star Citizen Developer Terms and Licence, with the separate CIG asset licence and third-party notices preserved. Free, non-commercial Star Citizen use under those terms; this repository is not MIT-licensed.

This project is unofficial and independent. It is neither endorsed nor supported by Roberts Space Industries or Cloud Imperium Games.
