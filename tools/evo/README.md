# NBT Evo inventory

This standalone collector identifies the HMI layout and framework libraries on an NBT Evo. It does not install anything,
change mounts, stop processes or restart the head unit. The Manager does not install Evo apps yet.

## Collect the inventory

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

The Performance screen's native panel objects can be cross-compiled for QNX 6.5 ARMv7 on Linux. This uses GCC 8.5 from the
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
same `PluginApp` constructor as Classic, so it needs no ID5 RHMI constructor adapter. The ARM package uses CDS only and omits
the unverified MOST reader.

These are build artifacts, not yet Manager-installable Evo apps. The inventory must establish the Evo plugin/runtime paths,
and the page still needs a controlled real-unit load test. Do not install ARM objects or Classic plugins on an Evo.

## Test

`npm run test:qnx` runs the collector against QNX 6.5 with present, absent and empty paths. The emulator setup is described
in [the Manager's guide](../../manager/README.md#test-on-real-qnx).
