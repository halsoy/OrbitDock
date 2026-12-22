# Upstream comparison and validation

Compared on 21 December 2026 against a freshly cloned `cig-oss/sc-stardeck-plugin` default branch at `8e7c47f9f8834e31eb4363d9aff0d7fbd1ffc78b`. It matches the vendored source baseline.

All **681 original tracked files** are retained: **662 unchanged**, with **19 intentional modifications** for the host adapter, build dependencies, added device declarations/inspector names, community branding and one integration-test timing assertion. OrbitDock's additional files are recorded in the repository history and `UPSTREAM.md`. The field catalogue, action/asset tables, telemetry implementation, rendering implementation and original profile definitions are preserved.

## Inventory checked

| Inventory | Result |
|---|---|
| Plugin action types | All 22 upstream types preserved |
| Game action catalogue | All 193 entries preserved, with generated fallback art |
| Telemetry catalogue | All 138 fields preserved |
| Selectable icon catalogue | All 221 entries preserved |
| Generated artwork | All 956 files copied byte-for-byte into the package; no missing files |
| Presets and settings tables | Generated action, field, icon and preset tables match the source generator |
| Prepared Stream Dock profiles | 21 pages: seven for each of 293S, N3 and N1 |

The artwork count includes product/action icons, state variants, warning frames and source glyphs; it does not mean 956 different game commands. Product/status branding uses OrbitDock's own emblem. The game's supported action list can differ from this source snapshot; the running game's list takes precedence.

## Functions retained

### Reported issue: Ironclad doors

A live user test on the Ironclad found that both `v_open_all_doors` and `v_close_all_doors` operate the doors, while the Doors gauge remains OPEN even when the doors are visibly closed. The user also reported unexpected behavior from `v_toggle_all_doors`. Exterior-light telemetry and commands work on the same setup with Game Telemetry Actions enabled. The cause of the door discrepancy is unconfirmed: the raw `vehicle.state.doors.open_state` value and the toggle-command response still need to be captured. This is not a confirmed CIG defect or a validated door-status implementation. Separate Open and Close actions provide manual control, but the reported door state should not be relied on in this case.

Live diagnosis on 21 December confirmed that the installed Alpha 5.0.0 game serves vehicle telemetry and master mode through the preserved CIG schema. It also exposed a host-selection bug: Stream Dock uses a generated runtime registration token rather than the manifest UUID. Preview 2 identifies the published `orbitdock.exe` independently of that token. The packaged-host checks and process-level mock-game round trip now use a generated token to cover this real launch behavior. Physical display validation remains pending.

All 22 types are registered and exercised in the packaged executable: Trigger Action, State Toggle, Gauge, Annunciator, Game, Boost, Master Mode, Operator Mode, Quantum Drive, Navigation, Mission, Flight Instrument, Pilot, Ship Status, Profile Navigation, and the seven knob types (Master Mode, Flight Instruments, Ship, Navigation, Mission, Pilot and Game).

| Feature | Software status | Remaining limit |
|---|---|---|
| Game telemetry and authentication | Original client/protobuf implementation preserved; mock-server tests | Live Star Citizen build/version and passphrase setup |
| Trigger, toggle and held actions | Original dispatch/confirmation logic preserved and tested | Physical press/release delivery and game acceptance |
| Gauge styles, animation, warnings, stale/death states | Original renderer preserved; unit and rendered-image checks | Physical readability and performance on each screen |
| Settings, colours, backgrounds, fonts, presets | Original inspector retained and UUIDs adapted; catalogue and inspector tests | Actual Stream Dock webview behavior |
| Knob rotation and push/release | Knob controller translated to upstream encoder semantics | Firmware event timing and physical slot mapping |
| Instrument artwork | Rasterized upstream instrument views sent as Stream Dock images | Screen proportions and Information-surface presentation |
| Manual page navigation | Profile names and one-based host page numbers tested on all 21 pages | Real Stream Dock profile switching |
| Automatic page/profile switching | Original supervisor preserved; unit tests and added model types | Real host names, installed profile IDs and game context |
| Multiple attached devices | Original shared-process registry preserved; separate model profiles | Simultaneous physical-device validation |
| Keyboard shortcuts | Original Windows implementation retained | Focus, permissions and actual game input handling |
| Demo mode and offline operation | Packaged executable tested in demo and after transition to offline | No substitute for a live-game test |

## Automatic page assignments

Preview 4 offers explicit Page 1 through Page 99 assignments and labels bundled presets with their default numbers. Targets remain inside the corresponding OrbitDock scene. It bundles native profile exports and registers their exact names with the host; switching requires Stream Dock 3.10.206 or newer. A process-level mock-game test covers on foot → page 3, pilot seat → page 1, and on foot → manually assigned page 5 on a generated-token 293SV3 connection. Inspector tests cover saving/reopening and switching back to defaults. Installer tests cover preserving edited layouts in the native exports and detecting existing 293SV3 bindings. Physical switching remains to be validated on each host/firmware combination.

## Host differences and intentional exclusions

- The prepared 293S/N3/N1 profiles use seven compact pages (PILOT, SHIP, SELF, SOCIAL, MINE, SALV, SCAN). Elgato XL/+ XL layouts have extra WEP and IFCS pages and more simultaneous controls. Their original definitions remain in the source; their actions/fields remain configurable in OrbitDock, but those large layouts are not installed on the smaller MiraBox devices.
- All 193 game actions are selectable in settings, not pre-placed on the compact default pages.
- Elgato's custom touch-strip layout protocol is replaced by Stream Dock image output. This does not reproduce its physical touch strip or guarantee identical touch interactions.
- Elgato Assistant/MCP schemas remain in the vendored source, but are not exposed by Stream Dock. The adapter deliberately omits those Elgato-specific replies/layout commands.
- Model identification and profile-family IDs depend on host/firmware naming. The installer offers overrides; N1 knob placement and N3 screen presentation need hardware checks.
- This release targets Windows x64. It does not promise support for every Elgato model, other Stream Dock models, or other operating systems.

## Reproduce the checks

Run `Build.ps1`, then `npm test`. The package audit verifies every generated asset and all catalogues. The simulated host starts the actual packaged executable for all 21 pages, checks PNG output and navigation, and exercises each action type, settings/inspector messages and knob events. It also renders a trigger instance for each of the 193 catalogue actions; it does not send those actions to the real game.

The Rust runtime unit suite passed **840 tests**; two ignored tests are optional PNG exporters for manual visual inspection. The protocol, field and mock-game telemetry suites passed **162 tests**, and the selected action/hold/toggle/plugin/inspector integration suites passed **107 tests**. These counts are separate from the JavaScript package and simulated-host checks. A process-level integration test starts the actual plugin with the community UUID and MiraBox protocol, authenticates to the mock game, sends a key press through to a game action, checks the response and live inspector action list, and renders knob telemetry as a Stream Dock image. The original Elgato host path remains available for upstream tools and integration tests; the published bundle selects the MiraBox adapter using its public UUID. CI builds from source and runs these checks. Tests do not exhaust every settings combination, game state, possible firmware event or physical interaction.

For a fresh source comparison, clone the original repository into `build/original-reference` and run `node scripts/compare-upstream.cjs`. The script fails if the current upstream head differs from `upstream.json`, if an original file is absent, or if a modified original file is outside the documented change list.

This is strong software-level coverage of the port, not a claim of complete behavioral equivalence or hardware certification. Physical Stream Dock operation, live game integration and real-user input remain to be verified.
