# OrbitDock for Star Citizen

Unofficial Windows port of [cig-oss/sc-stardeck-plugin](https://github.com/cig-oss/sc-stardeck-plugin) for MiraBox Stream Dock. This project is unofficial and independent. It is neither endorsed nor supported by Roberts Space Industries or Cloud Imperium Games.

**Preview release:** automated protocol and simulated-host checks pass. Basic live status has been confirmed on one user's hardware. Broader device/function testing remains pending; knob placement and information-screen behavior may vary by firmware.

Download the complete **OrbitDock-StreamDock.zip** from [Releases](https://github.com/halsoy/OrbitDock/releases). Extract it and use the included installer. The native plugin installer is available separately for manual installation.

See [COMPATIBILITY.md](COMPATIBILITY.md) for the full upstream inventory, validation coverage, host differences and remaining hardware checks.

Includes the native Rust telemetry/action engine, all 22 action types, the source action catalogue, generated action and state artwork, live gauges, warning lamps, settings inspector, keyboard shortcuts, and seven prepared pages per model: PILOT, SHIP, SELF, SOCIAL, MINE, SALV and SCAN. The 293S uses a 5×3 grid, N3 uses 3×2 keys plus three knobs, and N1 uses a 3×5 keypad plus one knob. All original action types remain available in the inspector for custom layouts, including weapons and IFCS controls.

## Install

1. Download and extract the complete release ZIP, then fully exit Stream Dock from its tray icon.
2. Double-click **Install.cmd** inside the extracted folder. Use your normal Windows account. It detects an existing Stream Dock data folder, installs the plugin/profiles, saves **OrbitDock-install.log**, and stays open so errors remain visible. No administrator rights are normally needed. For a source build, the same installer is in `dist/`.
3. Reopen Stream Dock. Select each device and choose **OrbitDock 293S**, **OrbitDock N3**, or **OrbitDock N1** from the profile selector.
4. If making your own layout, drag actions from the **OrbitDock** category. Their settings include **Global Plugin Settings** for game connection and demo mode.

The installer checks existing app-data directories rather than assuming a destination. If no valid Stream Dock data folder exists, open the Stream Dock app once, exit it, and retry. If several folders exist, it lists them and stops; use `Install.cmd -StreamDockRoot "C:\path\to\the\actual\data\folder"` to select the app's folder. The selected folder must already contain Stream Dock configuration and plugin/profile directories. A custom data folder outside the detected app-data locations also requires this option. Run `Install.cmd -Diagnose` for a read-only installation check. If OrbitDock is absent from both the action category list and profile list, send the installation log; telemetry is not required for those to appear. Download the named **OrbitDock-StreamDock.zip** asset, not GitHub's **Source code** ZIP.

`dist/store/com.community.orbitdock.sdPlugin` is also a plugin installation archive. The PowerShell installer adds the prepared native profiles as well, so use it for the complete setup. Keep the whole `dist` folder together when moving it to another PC. No Rust, Node.js or protobuf compiler is needed to run the built plugin.

The default profile bindings are **293S, N3 E, N1 E**. The installer detects an existing 293-family binding, including **293SV3**, from the app's profiles. If several 293 families exist, select one explicitly with `-Device293UUID 'StreamDock[293SV3]'`. For non-E N3/N1 use `-N3DeviceUUID 'MBox-N3 ' -N1DeviceUUID 'MBox-N1'` with the installer. Some host versions omit the trailing space on N3's family ID; set `-N3DeviceUUID 'MBox-N3E'` if the profile does not appear.

## Automatic page assignments

Page switching requires **Stream Dock 3.10.206 or newer**. Earlier versions can display telemetry and send game actions but ignore the page-switch command. The plugin registers three native OrbitDock scenes with the host. After installing, use the appropriate **OrbitDock 293S**, **OrbitDock N3**, or **OrbitDock N1** scene. If Stream Dock asks to import the bundled scene, accept it.

Select an OrbitDock button, expand **Global Plugin Settings**, enable **Auto switch** and the desired decks, then choose the page for each situation. Each row offers the bundled named preset and explicit **Page 1 (manual)** through **Page 99 (manual)** choices. For example, set **On foot → Page 5 (manual)** and **Pilot seat → Page 1 (manual)**. Numbers are the same one-based numbers shown beneath the deck in the app. Create the destination pages first; an out-of-range page may make the host return to its default page. The numbers apply inside the corresponding OrbitDock scene, not arbitrary unrelated scenes, and apply across enabled docks. Ground vehicles use the pilot/crew rules rather than a separate ground-vehicle assignment.

Bundled defaults are **1 Flight/PILOT, 2 Ship/SHIP, 3 On Foot/SELF, 4 Social/SOCIAL, 5 Mining/MINE, 6 Salvage/SALV, 7 Scanning/SCAN**. EVA follows the On foot assignment; the gunner rule falls back to the crew page on these compact layouts. Use **Don't switch** to disable a situation or the **Same as…** choices to follow another row. Settings save automatically.

Upgrades preserve existing OrbitDock pages and button settings, including reordered or added pages. The registered native export is rebuilt from that preserved layout. `Install.cmd -ReplaceProfiles` explicitly restores the bundled page content; use it only if you want to reset your layouts. Physical automatic switching still needs confirmation for each app/firmware combination.

## Connect to the game

A Star Citizen build that provides the telemetry service is required. Add to that game's `user.cfg`:

```ini
server.game.telemetry.enabled = 1
server.game.telemetry.trigger.actions.enabled = 1
```

Restart the game. The plugin normally reads the telemetry passphrase from the game profile. You can instead copy it from **Options → Comms** into **Global Plugin Settings**. Do not share the passphrase. For FPS displays also enable `server.game.telemetry.debug.displayinfo=1`.

For an offline check, set **Global Plugin Settings → Demo mode → Fake data**. Return it to Off before playing. OFFLINE means no game connection; STALE means no fresh telemetry for five seconds. Action availability depends on the running game's telemetry API.

## Verification and limits

The build includes automated protocol tests and a simulated Stream Dock host that launches the actual executable, checks registration, settings, key/knob rendering, configuration messages and page switching. This does not prove physical-device operation or a live Star Citizen connection. Hardware testing is still needed, particularly N1 knob slot mapping and N3 information-screen presentation. Stream Dock's Information and Knob surfaces use images; Elgato touch-strip layouts and Elgato Assistant/MCP are not available in this host. The knob instrument art is adapted to `setImage` and scaled by Stream Dock; the N3 screen has different proportions from Elgato's strip.

Prepared N3/N1 knob placements follow the host's flat profile format; if a firmware revision places the knob elsewhere, drag the corresponding Flight Instruments / Ship / Navigation action onto the physical knob in the editor. Changing tabs by rotation is supported. Push/hold needs the host to send both `dialDown` and `dialUp`; firmware that sends only one cannot expose hold gestures. Automatic page switching can be enabled in Global Plugin Settings after selecting the prepared profiles. Existing profiles are preserved.

## Build and source

The adapted upstream source is vendored in `upstream/`, including the original notices and asset licence. Its source baseline and changes are recorded in [UPSTREAM.md](UPSTREAM.md). Stream Dock packaging and native profile conversion are in `scripts/`. The port translates its public UUID `com.community.orbitdock` at the host boundary, retaining upstream internal action IDs. It maps Knob/Information lifecycle events, routes instrument feedback to images, identifies devices by model name, and converts zero-based internal page numbers to Stream Dock's one-based wire protocol. The original rendering engine and telemetry authentication remain in use.

Requires Windows, Rust 1.95+, Visual Studio C++ Build Tools and Node.js for building. Run `./Build.ps1`. A protobuf compiler is bundled as a build dependency. The build script downloads locked dependencies before resolving freetype-sys's Windows zlib include path. `npm test` checks a completed package. Protocol unit tests: `cargo test --locked -p sd-protocol` from `upstream`. Run `node scripts/test-watcher.cjs` for offline watcher tests. The Windows CI workflow builds and checks release packages from source.

This repository is source-available under the **Star Citizen Developer Terms and Licence**, not MIT. The original engine and documents retain that licence, included at the repository root and with the plugin. CIG icons/font: the separate notice at `upstream/tools/sc-icons/LICENSE.md`, copied into the bundle as `CIG-ASSET-LICENSE.md`; assets are included only within this free Star Citizen integration. Third-party notices are preserved. OrbitDock's orbit emblem replaces upstream product branding. See [LICENSE](LICENSE), [CIG-ASSET-LICENSE.md](CIG-ASSET-LICENSE.md), [NOTICE](NOTICE), and [TRADEMARKS.md](TRADEMARKS.md) for the full terms. Source and binary use remain limited to the applicable free, non-commercial Star Citizen project terms.
