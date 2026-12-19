# NBT Evo ID4 on a Linux laptop

This is the experimental ARMv7 build path for early NBT Evo hardware showing the ID4 interface. All five native dashboard
pages have ARM builds; Android Auto/CarPlay is separate and excluded. The Manager's installers still target the original
x86 NBT and do not install Evo apps yet. Current results, blockers and next milestones are tracked in
[the Evo status handoff](../docs/NBT-EVO-STATUS.md).

## Laptop quick start

You need Git, Docker, Bash, OpenSSH, `setsid` and `cksum`. Docker builds the pinned GCC 8.5/QNX 6.5 ARM toolchain; review
its QNX licensing requirements below before using it. Clone your fork and enter it:

```sh
git clone git@github.com:ashlcx/myNBT-iD4-Apps.git
cd myNBT-iD4-Apps
./tools/evo/toolchain.sh setup
```

Connect the laptop to the car with ENET, turn the ignition on and collect the inventory and your unit's own framework
libraries. Replace `EVO_IP` with the Evo's actual SSH address:

```sh
./tools/evo/collect.sh root@EVO_IP
```

Then build the complete ARM Performance Dashboard:

```sh
./tools/evo/toolchain.sh python3 apps/boost-sport/build.py --fw local/evo-hmi-libs
```

The package is `build/boost-sport-armv7/page/BoostSport.zip`. Do not copy its Classic x86 counterpart to an Evo.
The detailed collection, outputs and validation are below.

To run the Linux Manager UI from this checkout, use Node.js 24:

```sh
npm ci
npm start
```

The **Head unit type** selector is present, but this build has no Evo app installer, so Evo is deliberately refused.
For a Classic-payload AppImage, see [the Manager's build guide](../../manager/README.md#building). Building the ARM
package does not produce or require an AppImage.

## Collect the inventory

The standalone collector does not install anything, change mounts, stop processes or restart the head unit.
Run from the repository root, replacing `EVO_IP` with the head unit's address:

```sh
mkdir -p local
ssh root@EVO_IP 'sh -s' < tools/evo/inventory.sh > local/evo-inventory.txt
```

For a single-command run with the unit's public root password, use the wrapper (Bash, OpenSSH, `setsid` and `cksum` required):

```sh
./tools/evo/collect.sh root@EVO_IP
```

It defaults to the `root@nbt-evo` SSH alias when no host is given, uses OpenSSH askpass instead of `sshpass`, and leaves host-key
checking enabled. The inventory goes to `local/evo-inventory.txt`. When it finds a complete framework pair, the wrapper immediately
streams both libraries to `local/evo-hmi-libs/` with SSH `cat` and verifies their checksums; no SCP or SFTP server is needed.

Provide `local/evo-inventory.txt` together with the `NBTevo_...` version shown on the navigation system's software-version
screen. Check any diagnostic output for private information before sharing it.

## Copy the framework libraries manually

The wrapper does this automatically. For troubleshooting, set `HMI` to a directory containing both libraries, then copy them
without uploading anything to the head unit:

```sh
mkdir -p local/evo-hmi-libs
HMI=/net/hu-omap/opt/hmi/ID5/lib

ssh root@EVO_IP "cat $HMI/libAppFramework.A.so" > local/evo-hmi-libs/libAppFramework.A.so
ssh root@EVO_IP "cat $HMI/libCoreFramework.A.so" > local/evo-hmi-libs/libCoreFramework.A.so
```

For a unit that reports the Classic location instead, use `HMI=/opt/hmi/lib`. For the ID4 layout behind `hu-omap`, use the
mounted-runtime path printed by the inventory, such as `HMI=/net/hu-omap/fs/sda0/opt/hmi/ID4/lib`. The explicit path avoids
resolving the absolute `lib` symlink on `hu-jacinto`; the listing also contains a duplicate under `repository/istep`.
Keep the libraries and inventory in `local/`; it is git-ignored because BMW/QNX binaries and private diagnostic data must not be committed.

## ARM build container

The native dashboard pages can be cross-compiled for QNX 6.5 ARMv7 on Linux. This uses GCC 8.5 from the
external [luka-dev/qnx65-armv7-toolchain](https://github.com/luka-dev/qnx65-armv7-toolchain), pinned to commit `9c5340a`.
The source is cloned into git-ignored `local/`; it is not vendored. Review the external project's QNX licensing requirements
before using it.

Docker and Git are required on the host. Set up the pinned image once:

```sh
./tools/evo/toolchain.sh setup
```

Build the Performance Dashboard's power and health panel objects:

```sh
./tools/evo/toolchain.sh python3 apps/boost-sport/screens/power/build.py
./tools/evo/toolchain.sh python3 apps/boost-sport/screens/health/build.py
```

Outputs are `build/power-armv7/power_panel.o` and `build/boost-sport-armv7/health/health.o`. Classic x86 outputs keep their
existing paths. Other commands can run in the same container through `toolchain.sh`.

With the two collected ID4 framework libraries in `local/evo-hmi-libs/`, build the complete Performance page:

```sh
./tools/evo/toolchain.sh python3 apps/boost-sport/build.py --fw local/evo-hmi-libs
```

The package is `build/boost-sport-armv7/page/BoostSport.zip`; its extracted files are in `page/payload/`. The build checks
every undefined symbol against the collected ID4 frameworks and the QNX ARM runtime. This early ID4 framework exports the
same `PluginApp` constructor as Classic, so it needs no ID5 RHMI constructor adapter.

Build the other native dashboard pages with:

```sh
./tools/evo/toolchain.sh python3 apps/acceleration-timer/build.py --fw local/evo-hmi-libs
./tools/evo/toolchain.sh python3 apps/g-force/build.py --fw local/evo-hmi-libs
./tools/evo/toolchain.sh python3 apps/trip-and-fuel/build.py --fw local/evo-hmi-libs
./tools/evo/toolchain.sh python3 apps/boost-and-torque/page/build.py \
  --fw local/evo-hmi-libs --out build/boost-and-torque-armv7/page
```

Their packages are respectively `AccelerationTimer.zip`, `GForce.zip`, `TripAndFuel.zip` and `BoostAndTorque.zip` under
`build/<app>-armv7/page/`. Each package contains the ARM `pluginAppInfo` library, XML and resources; Classic x86 outputs keep
their existing paths. The build's symbol check rejects unresolved imports.

All ARM packages omit the unverified MOST/DSI helper programs and use CDS page data only. In particular, Trip and Fuel has
no `nbt_trip` cluster-distance helper, and Boost and Torque has no `nbt_boost`, so boost pressure is unavailable. Android
Auto/CarPlay is not part of this build path.

These are build artifacts, not yet Manager-installable Evo apps. The inventory must establish the Evo plugin/runtime paths,
and every page still needs a controlled real-unit load test. Do not install ARM objects or Classic plugins on an Evo.

## MOST/DSI probe over SSH

`nbt_most_probe` is a small diagnostic executable whose input and output use the existing SSH session. It opens no network
listener. It reports DSI attachment, MOST registration/link state, message and routing counters, malformed frames,
segmentation loss and the first message headers. `--raw` also logs every raw DSI event; that is noisy and can record private
vehicle data.

Build it on Linux and stage it for the Apps Manager:

```sh
./tools/evo/toolchain.sh python3 tools/evo/build_most_probe.py --payload build/payload
npm start
```

The output is `build/most-probe-armv7/nbt_most_probe`; the staged copy is `build/payload/most-probe/nbt_most_probe`.
Build an AppImage with `npm run dist:linux` after staging it. In the Manager, select **NBT Evo**, connect, then use **MOST
Diagnostics → Install / Start capture**. Stop ends the remote process; Save log writes the captured output to a local file.

The Manager uploads only to temporary `/dev/shmem`, and only after the unit's `libsys_dsi_colibry.gpp.so.8` matches the audited
NBTevo_3D1511 library's SHA256 `85c87c9ef51b29d3540ac695f250c8869ecb69155784d14309fac8714b4a8cfb`. That library is in
PSDZdata payload `swfl_0000271a` versions 001_056_001 and 001_060_001. Its CDSIClient/CDSIConnection/CDSIOStream sizes,
fields and client vtable slots were checked against the shim. A missing or different library is a hard stop before any write.
This check is specific to that firmware, not permission to run the probe against another Evo. Before upload, the Manager also
locates QNX `chmod` and `mv` in `/proc/boot`, `/bin` or `/usr/bin` and uses their absolute paths. If either is unavailable it
stops before writing; it does not substitute the dynamic linker or bypass executable-permission setup.

For a newly collected library, `--dsi local/PATH/libsys_dsi_colibry.gpp.so.8` checks required exports, but a symbol match alone
is not sufficient: object offsets and vtable slots still need review. Do not bypass the Manager's firmware hash gate. The
service role/version defaults are diagnostic assumptions; use the resulting log to establish them rather than changing them
blindly.

The build checks its QNX runtime imports. It has passed QNX 6.5 ARM tests for argument handling and a clean exit when no DSI
library exists, but not a real DSI attachment or MOST network. The probe registers a client and subscribes to DME `06/F0`
device-control traffic; it sends no DME measurement or diagnostic request. Enable raw events only when needed because the
log is large and can contain private vehicle data.

## Android Auto video inventory

The **Android Auto Video Inventory** panel is available for an Evo SSH session without compiling or staging a native helper.
Select **NBT Evo**, connect, then choose **Collect**. Cancel terminates the remote shell; Save log stores the visible output
locally. The Manager packages `tools/evo/inventory.sh` and `tools/evo/video-inventory.sh` and streams them to `sh -s`; it does
not upload a file.

The collector retains the framework/plugin checks and adds firmware metadata, OMAP process/library inspection, selected
environment variables, device/PPS presence, Cinemo Screen/DCE configuration, display and LayerManager queries, the optional
007 MMR path, and DSI/A2I checksums. It runs only the seven documented LayerManager `get` queries and QNX `use` on NmeCmdLine.
Missing files and commands are reported as `MISSING`/`NOT_COLLECTED`. Output uses shell `echo`; tool lookup includes
`command -v` and absolute `/proc/boot` paths, so a reduced Evo PATH or an external `printf` failure does not discard the
inventory. Text files are capped, binary files are skipped, and io-nme options remain `NME_OPTIONS_NOT_COLLECTED` until a
separately reviewed native GET-only helper exists. An interrupted log with `cannot execute` errors is evidence of a command
failure, not proof that the corresponding video hardware or service is absent.

It performs no playback, mounts, service control, file writes, surface modifications, MMR attachment or io-nme SET. The log
can contain private vehicle/network data: keep it local and redact VINs, serial numbers, MAC addresses and Wi-Fi credentials
before sharing. Host missing-file execution and shell/unit tests do not establish actual Evo geometry or firmware support.

## Test

`npm run test:qnx` runs the collector against QNX 6.5 with present, absent and empty paths. The emulator setup is described
in [the Manager's guide](../../manager/README.md#test-on-real-qnx).
