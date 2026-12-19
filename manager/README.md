# myNBT – iDrive 4 Apps

[![Latest release](https://img.shields.io/github/v/release/Kammelleon/myNBT-iD4-Apps?label=release&include_prereleases)](https://github.com/Kammelleon/myNBT-iD4-Apps/releases)
[![License](https://img.shields.io/badge/license-GPL--3.0%20%2B%20attribution-blue)](#credits-and-license)
[![Head unit](https://img.shields.io/badge/BMW-NBT%20%C2%B7%20iDrive%204-0066b1)](#requirements)
[![Platform](https://img.shields.io/badge/QNX-6.5%20x86-555)](#building)

Custom pages for the original BMW NBT head unit (iDrive 4, F-series 2013–2016), running on the head unit itself,
without a phone. Each app adds its own page to the iDrive menu, with its own layout, graphics and texts, driven by
the iDrive controller like any stock page and filled with live data from the car.

<img src="../docs/images/boost-and-torque.png" width="760" alt="Boost and Torque page on the NBT screen: 1.28 bar and 520 Nm">

<sub>The Boost and Torque page in iDrive's own HMI (shown here in the NBT emulator). All apps:
[Available apps](#available-apps).</sub>

[![Apps](https://img.shields.io/badge/Apps-0969da?style=for-the-badge&logo=bmw&logoColor=white)](#available-apps)
[![Install](https://img.shields.io/badge/Install-2ea44f?style=for-the-badge&logo=githubactions&logoColor=white)](#install)
[![Make your own](https://img.shields.io/badge/Make%20your%20own-8250df?style=for-the-badge&logo=readme&logoColor=white)](#make-your-own-page)
[![Troubleshooting](https://img.shields.io/badge/Troubleshooting-bf8700?style=for-the-badge&logo=stackoverflow&logoColor=white)](#troubleshooting)
[![Report a problem](https://img.shields.io/badge/Report%20a%20problem-cf222e?style=for-the-badge&logo=github&logoColor=white)](../../../issues/new)

## Features

| | |
|---|---|
| **Own look** | Any layout, dials, needles, images and texts, in 11 iDrive languages |
| **Stock controls** | Opens from the iDrive menu, works with the controller, <kbd>BACK</kbd> and <kbd>MENU</kbd> as usual |
| **Live car data** | Engine values over the MOST diagnostic tunnel (DIDs, like ISTA reads them) and CDS values from iDrive |
| **Light on the head unit** | Pages use CDS directly and refresh their gauges only while visible. Boost uses a separate reader |
| **Startup guard** | A page that does not survive two minutes after loading is not loaded again: no boot loops |
| **One app to manage them** | myNBT Apps Manager finds the head unit, installs, updates and removes packages in their own folders |

## Available apps

| App | Where | What it shows | Data |
|---|---|---|---|
| [**Boost and Torque**](#boost-and-torque) | **Vehicle information > Boost** | Two dials: boost in bar (0 to 2.0) and engine torque in Nm (0 to 640) | Boost from the DME over MOST (DIDs 4205 and 4201); torque from CDS `engine.torque` |
| [**Performance**](#performance) | **Vehicle information > Performance** | N55 RPM, speed, torque, coolant and oil | CDS |
| [**Acceleration Timer**](#acceleration-timer) | **Vehicle information > Acceleration** | 0–100, 100–200 and 80–120 km/h times with last and best results | Road speed from CDS |
| [**Trip and Fuel**](../apps/trip-and-fuel/README.md) | **Vehicle information > Trip and Fuel** | Consumption, range, tank, trip averages, odometer, temperatures and battery charge | CDS |
| [**G-Force**](../apps/g-force/README.md) | **Vehicle information > G-Force** | Lateral and longitudinal g with peaks, throttle, steering and brake | CDS |

### Boost and Torque

<img src="../docs/images/boost-and-torque.png" width="760" alt="Boost and Torque page: 1.28 bar boost and 520 Nm torque">

Boost pressure in bar on the left dial, engine torque in Nm on the right. The dials move with the car's values a few
times a second while the page is on screen. Details: [apps/boost-and-torque](../apps/boost-and-torque/README.md).

### Performance

<img src="../docs/images/performance-boost.png" width="760" alt="Performance Dashboard page in iDrive with coolant and oil on the right">

The preview illustrates the instruments. iDrive supplies the page background, header and flag toolbar.
The default scales cover 8000 RPM and 600 Nm. See the [app guide](../apps/boost-sport/README.md)
for scale settings, startup protection and unverified hardware behavior.

### Acceleration Timer

<img src="../docs/images/acceleration-timer.png" width="760" alt="Acceleration page in iDrive with a timed run, the speed trace and last and best times">

Stop until the page reads **READY**, then accelerate: the page times 0–100, 100–200 and 80–120 km/h and keeps the
last and best time of each while the head unit runs. It installs separately from Performance; both can be
installed together. See the
[app guide](../apps/acceleration-timer/README.md) for timing accuracy and limits.

### Android Auto and CarPlay

One app installs both: Android Auto starts with an Android phone, CarPlay with an iPhone, both over USB. It comes from the
releases of [valinet/nbt-aacp](https://github.com/valinet/nbt-aacp): the Manager lists them, says when a newer one than
yours is out, downloads the one you pick, checks it against GitHub's checksum and installs it. **Download for later**
keeps a version on the PC for installing in the car without the internet, and an older version can be picked when a
new one makes trouble. Details: [apps/android-auto-and-carplay](../apps/android-auto-and-carplay/README.md).

## myNBT Apps Manager

<img src="../docs/images/apps-manager.png" width="760" alt="myNBT Apps Manager start screen with the connection form and the apps">

A small Windows or Linux app that installs, updates and removes the apps on the head unit over the ENET cable. The Windows
version runs without installing; Linux uses an AppImage. **Head unit type** selects the app catalog and is fixed for the
whole SSH session. It defaults to **NBT (iDrive 4, x86)**. There are no installable NBT Evo apps yet. Evo diagnostics are
separate: a build containing `payload/most-probe/nbt_most_probe` enables **MOST Diagnostics**, and the packaged shell
collectors enable **Android Auto Video Inventory**. Classic installers remain NBT-only.

- **Finds the head unit:** the magnifier in the address field searches the ENET network (169.254.x.x) on SSH ports
  22 and 31. With several network ports on the PC, pick the one the cable is in, or leave it on **Automatic**.
- **Shows each app** with a picture of its page, whether it is installed, and **Install**, **Update** or **Uninstall**.
- **Checks before it writes:** it makes sure the head unit has everything the app needs, copies the files, reads them
  back and arms the [startup guard](#features). Nothing is written until you tick the two boxes of the note.
- **MOST Diagnostics on a matching Evo:** checks the audited DSI library hash before writing, locates `chmod` and `mv` in
  `/proc/boot`, `/bin` or `/usr/bin`, and refuses before upload if either is unavailable. It stages the probe in temporary
  memory, and provides Start/Stop, optional raw events, live output and log saving. No Evo app installation is enabled.
- **Android Auto Video Inventory:** streams the existing framework inventory and a read-only Cinemo/Screen/LayerManager/MMR
  inventory, with live output, cancellation and local log saving. Shell `echo` and absolute `/proc/boot` tool fallbacks
  tolerate the reduced Evo command environment; missing utilities remain `NOT_COLLECTED`. It uploads nothing and never plays
  video, changes a surface or writes an io-nme option. Without an approved native GET-only helper, io-nme options are
  explicitly `NOT_COLLECTED`.
- **Says what went wrong** in plain words, with the full details in the log.
- **Tools** per app: refreshing the status and saving the logs.
- **Updates itself:** it says when a newer version is out and puts it in place once you agree.

### Updates of the Manager

The Linux AppImage does not update itself: download its newer release by hand. The Windows portable Manager updates as follows.

Versions up to 1.1.1 can't update themselves: download the next one by hand from the [releases](../../../releases) page.
From then on the Manager asks GitHub for a newer version each time it starts. Without the internet it says nothing.

1. **Download now** gets the new version in the background and checks its size and its checksum against GitHub's.
   Nothing is downloaded before that.
2. **Restart now** opens the new version and closes the old one. The button waits while the Manager works on the head
   unit. With **Later** the download is kept, and the next start offers the restart again.
3. The new version takes the place of the old file, so one Manager is left.

The file keeps its name and folder, so shortcuts and a name you gave it stay valid. If the name has a version number in
it, that number stays the old one; the version that runs is in the window's title.

The old file stays until the new version's window is open. If anything fails before that, the old version goes on
working and the notice links to the releases page.

## Install

> [!CAUTION]
> Only for the original NBT (iDrive 4). **Not** for CIC (iDrive 3), NBT Evo (iDrive 5 and 6) or EntryNav.

> [!WARNING]
> Experimental software that runs inside the head unit's iDrive. Installing or using it may cause unexpected
> restarts or loss of other functions. Read the [disclaimer](#disclaimer) before you start.

### Requirements

- [ ] **BMW with the original NBT** (shows up as **HU_NBT** in coding tools).
- [ ] **SSH root access to the NBT**, unlocked once (for example with a feature code, or through the debug serial port).
- [ ] **An ENET cable** from the laptop to the OBD port, with the ignition on. The NBT is normally at `169.254.199.99`.
- [ ] **A Windows or Linux PC** for **myNBT Apps Manager**, the installer app.

### Steps

1. **Download** `myNBT-Apps-Manager-<version>.exe` for Windows or `myNBT-Apps-Manager-<version>.AppImage` for Linux from
   the [releases](../../../releases) page, or build one as in [Building](#building). Make the AppImage executable and open it.
2. **Connect:** enter the root password and select **Connect**. If the address is not the usual `169.254.199.99`, the
   magnifier in the address field searches the ENET network for the head unit on ports 22 and 31. If the PC has
   several network ports, pick the one the ENET cable is in under **Network adapter**; **Automatic** uses the one with a
   169.254 address.
3. **Select the app** in the list, read the note, tick both boxes and select **Install** (**Update** when it is
   already there). The app checks first that
   your head unit has everything the page needs, then copies the files and arms the startup guard.
4. **Restart the head unit.** iDrive loads the page on the next start.
   - On that first start the page checks itself for **2 minutes**, and a message on the screen counts them down. It
     may wait behind BMW's welcome screen. Don't turn off the ignition until then. If the head unit restarts sooner,
     the page is not loaded again until you install it once more.

**Removing** ? Select **Uninstall**, restart the head unit and reconnect to finish removing the files.
If the local restart helper is missing, restart manually. A manual restart also clears an abandoned Manager
lock. Wait for any other Manager to finish before restarting.

## Usage

Open **MENU → Vehicle information → Boost**. The dials move as soon as the page is on screen; leave it with <kbd>BACK</kbd> or
<kbd>MENU</kbd> as on any iDrive page.

| Dial | Range | Step of the needle |
|---|---|---|
| **Boost (bar)** | 0 to 2.0 bar | 0.05 bar |
| **Torque (Nm)** | 0 to 640 Nm | 16 Nm |

The number in the middle is the exact value; the needle moves in the steps above. A dial shows `--` and rests at zero
when its value is missing or older than two seconds.

The dials refresh every 150 ms. Under **Tools** the Apps Manager refreshes the app's status and saves the logs. Details:
[apps/boost-and-torque/README.md](../apps/boost-and-torque/README.md).

## Troubleshooting

**Boost is not in the Vehicle information menu.** The startup guard may have turned the page off after an early restart, or a
`disable_aacp.txt` file is on a USB stick in the car. The app then shows **Turned off**; select **Update** to install it again.

**The boost dial shows `--`.** The reader gets no answer from the engine. **Save logs** under **Tools** and look at
the reader log.

**The torque dial shows `--`.** iDrive sends no `engine.torque` yet; the page subscribes three seconds after start.
Save the logs: the page log shows the first value it got.

## Make your own page

Every app has a folder in `apps/`. A page that gets all its data from CDS needs no reader.

| Part | Where it runs | What it does |
|---|---|---|
| **Page** (`page/`) | inside iDrive (`HmiMain3D`), as a shared library | registers the page with iDrive's HMI framework, reacts to focus, subscribes to car data from CDS, swaps images and texts in the page's models |
| **Layout and art** (`page/page_layout.py`, `page/dial_images.py`) | on the PC, at build time | the page's XML and manifest, generated images and the texts in every language |
| **Optional reader** (`reader/`) | on the head unit, as a separate process | reads values the page cannot subscribe to (here: boost over MOST) and writes them to small records in `/fs/ram3` |
| **Installer** (`installer/`) | in the Windows installer app, over SSH | the app's entry in the Apps Manager: its files, the framework check, install, uninstall and diagnostics |

The Boost page reads pressure records from RAM, so a failing reader cannot take iDrive down with it, and the reader asks the car only
while the page is on screen. [Boost and Torque](../apps/boost-and-torque/README.md) describes each part in detail and
is the template for new pages.

```
apps/<name>/        page/, installer/, README and optional reader/ with ram_files.h
platform/idrive/    shared PluginApp declarations, startup guard and logging
platform/most-dsi/  MOST and DSI client used by readers
manager/            myNBT Apps Manager, the Windows installer app
tools/build/        QNX toolchain lookup and ELF helper
tools/ci/           packing of the private build inputs for GitHub Actions
```

## Building

You need the QNX SDP 6.5.0 (`qcc`, `ntox86-g++`), Python 3 with Pillow, Node.js 24, and the head unit's
`libAppFramework.A.so` and `libCoreFramework.A.so` copied from your own NBT into `local/hmi-libs/` (they are not part of
this repository).

```powershell
python tools/build/build_manager_payload.py
npm ci
npm run dist
```

`build_manager_payload.py` builds and stages the apps, runs each production loader and records the
revision and checksums in `build/manager-bundles.json`. `npm run dist` repeats the checks before packaging.
Rebuild after changing revisions or staged files. `npm start` runs the app from source.

On Linux, `npm run dist:linux` packages the same validated Classic app payload as
`build/installer/myNBT-Apps-Manager-<version>.AppImage`. The AppImage does not update itself; download a newer release
manually. To include Evo MOST Diagnostics, first stage the audited ARM probe as described in
[the Evo guide](../tools/evo/README.md#mostdsi-probe-over-ssh). Evo app installation remains disabled.

Tests: `tools/test/run_host_tests.sh` (Linux or the `qnx-open-host` container) and `npm test`.

### Test on real QNX

`npm run test:qnx` starts QNX 6.5 in an emulator and runs every workflow of the Apps Manager against it over SSH, with
the built apps and two real releases of the phone package. A command that is missing on the head unit, refuses an option
or answers in another way than expected fails the test. It needs Windows and:

- the QNX SDP 6.5.0 in `C:/QNX650`, or its folder in `NBT_QNX650`;
- QEMU: the full path of `qemu-system-x86_64` or `qemu-system-i386` in `NBT_QEMU`, unless `qemu-system-i386` is on the PATH;
- the apps built by `build_manager_payload.py`;
- two release packages (`.zip`) of the phone project in `build/phone-packages`, or their folder in `NBT_PHONE_PACKAGES`.

The machine has only the commands the head unit has ([commands.txt](tools/qnx/commands.txt)) and the same kind of file
system. Every command it got, with its exit code and error output, is in `build/qnx/<test>/commands.json`.

It does not cover what needs the car: the programs from the SDP stand in for the head unit's own copies, iDrive does not
run, and the restart through the car's gateway is not sent.

### Demo mode

`npm run demo` opens the Apps Manager with a pretend head unit, so every screen can be tried without a car. Nothing is
sent over the network. The **Demo** menu switches what the pretend head unit does: which apps it has installed, what
the search finds, whether Connect works, whether install and uninstall succeed or fail, which network adapters the PC
has, whether a newer Apps Manager is out, and a slow speed to watch each install step. A red **DEMO** badge stays in
the corner.

## Credits and license

- Created by **Kamil Bugla** ([Kammelleon](https://github.com/Kammelleon)).
- The MOST and DSI client comes from **NBT-AAD** by nanaisu
  ([Sq00ky/Supra-iDrive6-Android-Auto](https://github.com/Sq00ky/Supra-iDrive6-Android-Auto)).

Licensed under the [GNU GPL version 3](../LICENSE-GPL-3.0.txt) with an **author attribution** term: every copy and every
work based on it must keep

> Based on myNBT-iD4-Apps by Kamil Bugla (Kammelleon), https://github.com/Kammelleon

The MOST and DSI client stays under the
[PolyForm Noncommercial License 1.0.0](../LICENSE-PolyForm-Noncommercial-1.0.0.md), so the readers built with it may
only be used for noncommercial purposes. Which file is under which license: [LICENSE.md](../LICENSE.md) and [NOTICE.md](../NOTICE.md).

Required Notice: Copyright (c) 2026 nanaisu - NBT-AAD (https://github.com/Sq00ky/Supra-iDrive6-Android-Auto)

## Disclaimer

**Unofficial, experimental hobby project.** It is not affiliated with, authorised by or endorsed by BMW AG or Harman.
BMW, iDrive and NBT are trademarks of their owners and are named only to say which systems the project works with.

**No warranty.** The software is provided "as is", without warranty of any kind. It runs inside the head unit's
iDrive and may cause restarts, loss of functions or, in the worst case, a head unit that needs specialist repair.
Installing and using it is at your own risk. Keep your eyes on the road: don't operate the head unit in a way that
distracts you from driving.
