# OrbitDock v0.1.0-preview.1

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
