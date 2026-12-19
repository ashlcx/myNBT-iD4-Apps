# NBT Evo ID4 port status

Last updated: 2026-12-20, at commit `0dd66ea`.

This is the persistent handoff for the experimental NBT Evo ID4 work. Update it when a milestone, blocker or hardware result
changes. Build and usage instructions live in [the Evo guide](../tools/evo/README.md); this file records project state, not every
command. Classic NBT x86 support remains the supported release path.

## Scope and current state

| Area | Current state | Still required |
|---|---|---|
| Native dashboard pages | All five build as ARMv7 ELF against the collected ID4 frameworks. Undefined symbols are checked. Android Auto/CarPlay is separate and excluded from this port. | Evo installation profile, controlled HMI load/unload, CDS values and layout on IDEmu and hardware |
| Performance Dashboard | Complete ARM package builds with the Classic-style `PluginApp` constructor exported by this early ID4 framework. | First vertical slice for HMI and CDS validation |
| Other dashboard pages | Acceleration Timer, G-Force, Trip and Fuel, and Boost and Torque have ARM page builds. MOST/DSI helpers are omitted. | Same runtime validation; Trip distance and measured boost need separate data-source work |
| Linux Apps Manager | Linux source/AppImage packaging works. Target selection and separate Evo diagnostics panels are implemented. | No Evo app installer is enabled; do not mark apps Evo-compatible until installation and recovery are proven |
| MOST diagnostic probe | ARM executable builds. Its PSDZdata DSI library exports, object sizes/offsets and client vtable slots were audited. The Manager enforces an exact DSI SHA256 gate. | A valid execution node/environment and controlled DSI/MOST test; no live attachment has occurred |
| Android Auto video inventory | Read-only GUI collector streams the base and video inventories, with Cancel and Save log. Reduced-command and QNX `pidin` issues were fixed. | Latest collector needs another hardware run; IDEmu needs SSH stdin forwarding |
| Cinemo video path | IDEmu reference XML registers `NmeDeviceScreen` and `NmeCodecDCE`; static defaults enable hardware decode/deinterlace/mix. | Real-unit configuration confirmation, live io-nme options, runtime services, geometry and a separately approved playback test |
| IDEmu | SSH reaches OMAP; HMI, servicebroker and software MOST run. Framework libraries and TerminalUIApp are present. | SSH stdin forwarding, then Screen/LayerManager/Cinemo runtime for video tests |

## Real Evo findings

Firmware evidence identifies `NBTevo_3D1511_Release`. The matching PSDZdata candidates are `swfl_0000271a` versions
`001_056_001` and `001_060_001`; their extracted DSI files were identical in the inspected copies.

The 2026-12-20 hardware inventory established:

- Jacinto and OMAP are ARM QNX 6.5 nodes. Qnet/direct OMAP inspection works; the HMI is genuinely on OMAP.
- `HmiMain3D`, `io-media-cinemo` and `screen` ran; `/dev/screen` and `/dev/layermanager` existed.
- Cinemo binaries and `libNmeVideoDevice`/`libNmeVideoDCE` files existed.
- The optional 007-era MMR/mdev paths checked by the collector were absent.
- All seven approved LayerManager `get` queries failed loading `libilmClient.cpp-ne.so.1`. No geometry or surface IDs were
  established. Do not guess a new `LD_LIBRARY_PATH`; inspect the newly collected process environment first.
- Live io-nme options, hardware decoding state, factory CarPlay contexts and usable Android Auto geometry remain unknown.
- No playback, surface modification, Evo app installation or MOST attachment was tested.

The previous log predates the QNX `pidin arguments`/`mapinfo`/`environment` fix. A new hardware log is needed for process
arguments, loaded-library mappings and the six selected environment variables.

## IDEmu findings and blockers

The `nbt-evo-id4-001-056-001` environment accepts SSH on forwarded port 2222 and presents OMAP directly.

- `HmiMain3D` runs with the ID4 frameworks, `libstdc++.so.6`, Screen and ILM libraries. Its environment includes
  `/opt/hmi/lib`, `/opt/hmi/otf`, `/opt/sys/lib` and `/opt/car/lib` in `LD_LIBRARY_PATH`.
- `servicebroker` and `most --devmode=master` run. This may support HMI and software-MOST tests after SSH transport is fixed.
- SSH exec output works, but SSH stdin is discarded. `sh -s` and `cat` receive empty input, so GUI collectors and uploads do
  not work yet.
- Screen, LayerManagerService and io-media-cinemo are not running; `/dev/screen`, `/dev/layermanager`, `/dev/io-nme` and
  `/dev/io-media` are absent.
- `LayerManagerControl` loads, but its read-only queries return `Interpreter error: failed`, consistent with no service.
- Cinemo's actual classes file is `/opt/mm/lib/cinemo/cinemo_classes.xml`. It registers both Screen output and DCE decoding.
- `/opt/mm/etc/cinemo_options.xml` has static Video defaults: decode/deinterlace/mix enabled, frame-drop threshold 50,
  `DeviceID=?video-window-id=0,1`, and no HMI/Video window IDs. These are configuration defaults, not live GET results.

No IDEmu services were started or files modified during inspection. Fetched XML text was normalized by the SSH transport, so
hashes of that fetched text are not firmware-identity evidence.

## Command-environment constraints

On the real unit, Jacinto had `/bin/mv` but no usable `chmod`, `tar`, `printf`, `cksum`, `tr`, `find` or `dd` in the inspected
environment. OMAP had `/usr/bin/chmod`, `/usr/bin/mv`, `find` and `dd`, but not the checksum utilities, `tr` or `file`.

The video collector therefore uses shell `echo`, absolute-tool discovery and nonfatal `MISSING`/`NOT_COLLECTED` results. The
MOST Manager resolves local-node `chmod` and `mv` before upload and refuses if either is unavailable. Do not use OMAP `chmod` on
Jacinto-local `/dev/shmem` or move/run the probe across nodes without a separately reviewed execution model. Never bypass the
DSI hash gate or executable-permission setup.

## Next milestones, in order

1. **IDEmu SSH:** forward stdin correctly, then run the complete GUI video inventory and verify streamed input/output.
2. **IDEmu HMI:** establish plugin paths and installation/recovery, then load/unload Performance Dashboard and exercise CDS.
3. **Hardware inventory:** rerun the latest read-only video collector and review selected process environments and LM libraries.
4. **IDEmu video:** provide Screen/LayerManager/Cinemo services, collect read-only geometry, then require separate approval for
   any playback or surface-modification test.
5. **MOST:** establish a safe execution environment and test against software/emulated DSI before considering live hardware.

## Safety and private evidence

- Never run `/sbin/shutdown` or a reset command from diagnostics. A head-unit reset uses the ZGW/diagnostic path only.
- The inventory must remain read-only: no mounts, service control, playback, MMR attach, surface changes or io-nme SET.
- Evo app installation stays disabled until install, removal, interruption, recovery and repeat-install tests pass.
- Keep BMW/QNX binaries and raw logs under ignored `local/`. Redact VINs, serial numbers, MAC addresses and Wi-Fi credentials
  before sharing logs publicly.
- Useful local evidence: `local/evo-hmi-libs/`, `local/evo-dsi-libs/`, and
  `local/nbt-evo-video-inventory-20261220-002622.log`.
- `docs/EVO-QNX-COMMAND-HANDOFF.md` is a user-maintained detailed handoff. Check its ownership/status before editing or staging.

## Validation baseline

At `0dd66ea`, host tests, code checks and 159/159 Manager tests passed; the Linux AppImage was built and launch-tested. External
ARM QNX checks covered the probe's argument/missing-library paths, QNX `pidin` syntax and selected-environment filtering.
The Windows/x86 QNX Manager suite was not run locally because its QNX SDP was unavailable. Host/emulator success is not proof of
real Evo HMI, CDS, LayerManager, DCE, MOST or DME behavior.
