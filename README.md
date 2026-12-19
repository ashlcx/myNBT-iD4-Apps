<div align="center">

<img src="manager/assets/icon.png" alt="" width="96">

# myNBT – iDrive 4 Apps

**Apps for the original BMW NBT head unit (iDrive 4): CarPlay, Android Auto, custom gauges, live data and more.**

[![Release](https://img.shields.io/github/v/release/Kammelleon/myNBT-iD4-Apps?include_prereleases&label=release)](../../releases)
[![Licence](https://img.shields.io/badge/licence-GPL--3.0%20%7C%20PolyForm%20NC-blue)](LICENSE.md)
[![Head unit](https://img.shields.io/badge/head%20unit-BMW%20NBT%20(iDrive%204)-1c69d4)](#requirements)
[![Apps Manager](https://img.shields.io/badge/Apps%20Manager-Windows%20%2B%20Linux-0078d4)](manager/README.md)

</div>

**myNBT – iDrive 4 Apps** is a collection of the best apps for the **original BMW NBT** head unit (F-series iDrive 4,
2013–2016, QNX 6.5 on x86) in one installer. The [myNBT Apps Manager](manager/README.md#mynbt-apps-manager) works like
an app store for your NBT: pick an app, then install, update or remove it in a few clicks. Apps can add, for example,
**Apple CarPlay** and **Android Auto**, **custom gauges** and **live data** from the car. Everything runs on the head
unit itself.

**Not** for CIC, EntryNav or later iDrive generations. NBT Evo installation is also unsupported. This fork additionally has
[Linux laptop instructions for experimental ARMv7 dashboard-page builds on early NBT Evo ID4](tools/evo/README.md); those
builds are not yet installable. The Manager's separate, firmware-gated MOST Diagnostics can run the diagnostic probe over SSH,
but it does not install Evo apps. See the [current Evo port status and blockers](docs/NBT-EVO-STATUS.md).

> **Important:** an unofficial, experimental hobby project. Installing it modifies your head unit and can leave it
> unusable. You do so **at your own risk**; to the extent permitted by law, the authors accept no liability. Read the
> [disclaimer](#disclaimer-and-limitation-of-liability) before you install anything.

<div align="center">

<table>
  <tr>
    <td align="center"><img src="docs/images/performance-boost.png" alt="Performance Dashboard" width="420"><br><b>Performance Dashboard</b></td>
    <td align="center"><img src="docs/images/acceleration-timer.png" alt="Acceleration" width="420"><br><b>Acceleration</b></td>
  </tr>
</table>

</div>

## myNBT Apps Manager

The [myNBT Apps Manager](manager/README.md) is an app store for your NBT: a Windows or Linux app that shows the best apps
for the head unit and installs them over the ENET cable in a few clicks.

- Finds the head unit on the ENET network and connects over SSH as root.
- Shows which apps are installed, and installs, updates or removes each one.
- **Check for updates** compares the files on the head unit with the ones in the Manager.
- Finds new versions of **Android Auto and CarPlay** on their project's GitHub page, and downloads and installs the one
  you pick.
- **Restart NBT** sends the same diagnostic reset as iDrive's own Reboot, never a shutdown.

<p align="center">
  <img src="docs/images/apps-manager.png" alt="The myNBT Apps Manager" width="820">
</p>

## Contents

- [Apps](#apps)
- [Requirements](#requirements)
- [Install](#install)
- [Android Auto and CarPlay](#android-auto-and-carplay)
- [Testers welcome](#testers-welcome)
- [Reporting problems](#reporting-problems)
- [Credits](#credits) · [License](#license) · [Disclaimer](#disclaimer-and-limitation-of-liability)

## Apps

| | |
|---|---|
| <img src="docs/images/android-auto-and-carplay.png" alt="Android Auto and CarPlay" width="420"> | **[Android Auto and CarPlay](#android-auto-and-carplay)**<br>Android Auto from an Android phone or CarPlay from an iPhone, on the USB cable or wirelessly through a bridge board. Full screen, with the iDrive controller, steering wheel, car microphone and sound. |
| <img src="docs/images/performance-boost.png" alt="Performance Dashboard" width="420"> | **[Performance Dashboard](apps/boost-sport/README.md)**<br>An instruments page in **Vehicle information**: engine speed, road speed, signed torque, coolant and oil temperatures. Reads them from iDrive's car data (CDS): `engine.RPMSpeed`, `driving.speedActual`, `engine.torque` and `engine.temperature`. |
| <img src="docs/images/acceleration-timer.png" alt="Acceleration Timer" width="420"> | **[Acceleration Timer](apps/acceleration-timer/README.md)**<br>Its own **Vehicle information** entry that times 0–100, 100–200 and 80–120 km/h, with the last and best results. Times them from the road speed in iDrive's car data (CDS `driving.speedActual`). |
| <img src="docs/images/trip-and-fuel.png" alt="Trip and Fuel" width="420"> | **[Trip and Fuel](apps/trip-and-fuel/README.md)**<br>Live fuel consumption, range, tank level, trip averages and distance, outside and cabin temperatures and battery charge from CDS. |
| <img src="docs/images/g-force.png" alt="G-Force" width="420"> | **[G-Force](apps/g-force/README.md)**<br>A four-arm g-meter with directional peaks, throttle, steering and brake contact from iDrive CDS. |
| <img src="docs/images/boost-and-torque.png" alt="Boost and torque" width="420"> | **[Boost and torque](apps/boost-and-torque/README.md)** · *N55B30 only (MEVD17.2)*<br>Boost and torque dials. Boost comes straight from the engine control unit by DID; another control unit's DIDs and scales can be entered in the Manager before installing. |

### In the car

<p align="center">
  <img src="docs/images/performance-dashboard-drive.webp" alt="The Performance Dashboard on the NBT screen while the car accelerates" width="640">
  <br><em>The Performance Dashboard on the NBT while accelerating.</em>
</p>

## Requirements

- **BMW with the original NBT.** CIC, NBT Evo and EntryNav are not supported.
- **REMOTE_HMI and TERMINAL_UI turned on in the HU_NBT coding.** The apps run as pages inside iDrive's remote HMI, so
  without these two iDrive does not load them and nothing shows up. You can code them with E-Sys or any other coding
  tool.
- **A Windows or Linux laptop** for the myNBT Apps Manager.
- **An ENET cable** from the laptop to the OBD port, with the ignition on. The NBT is usually at `169.254.199.99`,
  but sometimes it picks another `169.254.x.x` address. The Manager's search finds it on any of the laptop's network
  adapters.
- **SSH root access to the NBT.** The stock unit does not allow it, so it has to be unlocked once, for example with
  FeatureInstaller and a feature code (FC).
- **Whatever an app needs on its own**, such as a phone cable or a supported engine: see the app's section or README.

## Install

> [!WARNING]
> Experimental software that modifies the vehicle's head unit. Installation or use may cause an inoperable head unit,
> unexpected restarts, or loss of camera, parking-assistance and other functionality. Read the
> [disclaimer](#disclaimer-and-limitation-of-liability) before
> proceeding. The installer asks you to confirm this before it starts.

1. **Download the myNBT Apps Manager** (`myNBT-Apps-Manager-<version>.exe` for Windows or
   `myNBT-Apps-Manager-<version>.AppImage` for Linux) from [Releases](../../releases) and run it. Make the AppImage
   executable first. The Windows app is portable, so there is nothing to install on the laptop. Later Windows versions come
   [from the Manager itself](manager/README.md#updates-of-the-manager); Linux versions are downloaded manually.
2. **Connect the laptop** with the ENET cable and turn the ignition on.
3. **Connect to the head unit.** The magnifier in the address field searches the ENET network for it. Enter the root
   password and click **Connect**.
4. **Pick an app** and click **Install**. **Check for updates** compares the copy on the head unit with the one in
   the Manager and offers **Update** when they differ; **Uninstall** removes the app.
5. **Restart the head unit** with **Restart NBT** under Disconnect. After the restart the app shows up in iDrive,
   where its README says. A message counts down **two minutes**: an app whose head unit goes off sooner after its first
   start stays off until you install it again. **OK** hides the message, the check goes on. **Restart NBT** does not count as that. Several apps can share one restart.

## Android Auto and CarPlay

Wired **Android Auto** and **Apple CarPlay** in one app, by Valentin Radu:
[valinet/nbt-aacp](https://github.com/valinet/nbt-aacp), where its full documentation is. Plug in an Android phone and
Android Auto starts; plug in an iPhone and CarPlay starts.

This repository holds no copy of it. The Apps Manager lists that project's releases, says when a newer one is out and
installs the one you pick ([how it works](apps/android-auto-and-carplay/README.md)). The laptop needs the internet for
that. **Download for later** at home, and you can install it in the car without.

**Opening it:** the first time a phone connects after the car starts, the picture opens by itself. After that:

- **hold BACK** on any iDrive screen, or
- in **Multimedia**, pick the phone as the audio source (its row is there on cars with Online Entertainment coded).

**What you need:** a good quality USB cable that carries data, plugged into the NBT's own USB port. For wireless, a
wired-to-wireless adapter for Android Auto
([guide](https://github.com/valinet/nbt-aacp/blob/main/docs/WIRELESS.md)) or a bridge board for CarPlay
([guide](https://github.com/valinet/nbt-aacp/blob/main/docs/WIRELESS-BRIDGE.md),
[Raspberry Pi 3 A+](apps/android-auto-and-carplay/tools/wireless-bridge/README.md)).

## Testers welcome

Reports from other cars, engines, NBT software levels and phones are very welcome, whether it works or not: post a
[compatibility report](../../discussions/new?category=compatibility-reports) or write to **kamilbugla22@icloud.com**.

## Reporting problems

Save the app's logs with **Tools → Save logs** in the Apps Manager and attach them to a
[bug report](../../discussions/new?category=bug-reports) in Discussions; the form asks for the car, the NBT version and
the app. A problem in Android Auto or CarPlay itself is best reported in
[its own project](https://github.com/valinet/nbt-aacp/discussions), with those logs. How a release works on your car as a whole goes to
[Compatibility Reports](../../discussions/new?category=compatibility-reports).
The logs can contain the car's VIN and the phone's name: remove them if you do not want them public.

## Credits

- [valinet/nbt-aacp](https://github.com/valinet/nbt-aacp) by **Valentin Radu (valinet)**: Android Auto and CarPlay, as
  the Apps Manager installs them.
- [JayJay3071/nbt-android-auto](https://github.com/JayJay3071/nbt-android-auto) by **JayJay3071**: the project both
  started from, and the installer whose head unit part the Apps Manager ports.
- **NBT-AAD** by nanaisu ([Sq00ky/Supra-iDrive6-Android-Auto](https://github.com/Sq00ky/Supra-iDrive6-Android-Auto)):
  the MOST client that reads the engine control unit.

## License

The repository has parts under different licences: overview in [LICENSE.md](LICENSE.md), file by file in
[NOTICE.md](NOTICE.md).

- **Kamil Bugla's (Kammelleon) parts**: the myNBT Apps Manager, the apps Performance Dashboard, Acceleration Timer, Trip
  and Fuel, G-Force and Boost and torque, and the code they share. [GNU GPL version 3](LICENSE-GPL-3.0.txt) with an author attribution term
  (section 7(b)): every copy of these files, or of a work based on them, must keep the Required Notice below in its
  documentation and in the legal notices it shows.
- **The bridge board for wireless CarPlay** by Valentin Radu and JayJay3071: GNU GPL version 3.
- **The MOST client from NBT-AAD**, which two of the apps' readers are built with: [PolyForm Noncommercial License
  1.0.0](LICENSE-PolyForm-Noncommercial-1.0.0.md), free for private and other noncommercial use, **no commercial use**.
- **Android Auto and CarPlay** are downloaded from their own project, under its licences, for noncommercial use.

Required Notice: Based on myNBT-iD4-Apps by Kamil Bugla (Kammelleon), https://github.com/Kammelleon

Required Notice: Copyright (c) 2026 nanaisu - NBT-AAD (https://github.com/Sq00ky/Supra-iDrive6-Android-Auto)

## Disclaimer and limitation of liability

**Unofficial, experimental project.** myNBT – iDrive 4 Apps is an independent, non-commercial hobby project. It is not affiliated
with, authorised by, sponsored by or endorsed by BMW AG, Harman, Apple Inc. or Google LLC. BMW, iDrive, CarPlay and
Android Auto are trademarks of their respective owners. References to these names identify the systems with which the
project is intended to interact and do not imply official approval.

For the purposes of this notice, "Software" includes the project's source code, binaries, installers, scripts,
configuration files and accompanying documentation.

**No warranty.** To the maximum extent permitted by applicable law, the Software is provided "AS IS" and "AS AVAILABLE",
without warranties or conditions of any kind, whether express, implied or statutory, including merchantability, fitness
for a particular purpose and non-infringement. No assurance is given that the Software is error-free, secure, reliable
or compatible with any particular vehicle, head unit, firmware version, phone or other equipment, or that it will remain
compatible after updates.

**Installation and use at your own risk.** Obtaining root access and installing, updating, configuring or removing the
Software may modify the head unit beyond its original configuration. These modifications may cause instability, crashes,
loss of functionality, data loss, security vulnerabilities or permanent damage, including an inoperable ("bricked") head
unit. They may also interfere with other vehicle functions, including the reversing camera, park distance control,
displays and audible alerts.

Diagnosis, recovery, reprogramming, repair or replacement may require specialist assistance and involve substantial
costs. Modifications may also affect manufacturer warranty coverage or eligibility for manufacturer-supported service,
subject to applicable law and the relevant warranty terms.

You are responsible for deciding whether to install and use the Software and for taking appropriate precautions for your
particular setup, including backups where available. Installation and use are at your own risk to the extent permitted
by applicable law.

**Limitation of liability.** Subject to the mandatory legal protections below and to the maximum extent permitted by
applicable law, the authors, maintainers, contributors and copyright holders of this project and its upstream components
shall not be liable to you for any claim, damage, loss or expense arising out of or relating to the Software, its
installation, updating, configuration, removal, use or inability to be used, or reliance on its documentation.

This limitation includes direct, indirect, incidental, special and consequential losses; damage to a vehicle, head unit,
phone or other property; diagnosis, recovery, repair, replacement, reprogramming and towing costs; loss of use; and loss
or corruption of data. It applies regardless of the legal basis of the claim, including contract, tort (including
negligence) or otherwise, even if the possibility of such damage has been advised.

**Safety guidance.** Perform installation, updates, configuration and initial testing only while the vehicle is safely
parked. Camera images, displays and parking alerts may be unavailable, delayed or incorrect. Never rely solely on them:
check your surroundings directly and use appropriate precautions when manoeuvring. Do not operate your phone or
configure the Software while driving. If a modification affects safe vehicle operation, have the problem addressed
before driving.

**Legal compliance and third-party terms.** You are responsible for ensuring that your installation and use comply with
applicable laws and any third-party terms that apply to you. This notice does not grant permission to use third-party
proprietary software, services or trademarks beyond the rights otherwise available to you.

**No commitment to support.** Unless required by applicable law or expressly agreed in writing, no author, maintainer or
contributor undertakes to provide support, maintenance, security fixes, bug fixes, updates or continued compatibility.

**Mandatory legal protections.** Nothing in this notice excludes or limits liability for fraud or intentional
misconduct, or any other liability that cannot lawfully be excluded or limited. This includes liability for gross
negligence or death or personal injury where applicable law prohibits its exclusion or limitation. Nothing in this
notice waives any non-waivable statutory rights.

**Applicable licences.** The Software and its components remain subject to their respective licences and third-party
notices. This notice supplements those licences; it does not replace them or impose additional restrictions on the
rights they grant. If there is a conflict, the applicable licence governs the relevant component.
