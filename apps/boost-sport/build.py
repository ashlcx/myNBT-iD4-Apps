# SPDX-License-Identifier: GPL-3.0-only
# build the iDrive page and the native QNX reader
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / "tools/build"))
sys.path.insert(0, str(ROOT / "platform/sport-page/panel"))
sys.path.insert(0, str(HERE / "panel"))
from layout import Panel
import qnx_toolchain as qnx
from idrive_page import build_images, build_library, write_symbols, LANGUAGES

OUT = ROOT / "build" / ("boost-sport" if qnx.target_cpu() == "x86" else "boost-sport-armv7")

PROGRAMS = ("nbt_sport",)


def page(args, stage):
    shared = ROOT / "platform/sport-page"
    sources = [HERE / "page/entry.cpp", *(shared / f for f in ("page.cpp", "visit.cpp", "subscriptions.cpp", "tick.cpp"))]
    library = stage / "libBoostSport.so"
    nm, providers = build_library(args, library, sources)
    write_symbols(library, nm, providers, stage / "symbols.txt")
    build_images(stage / "BoostSport_ALL_Images.zip", Panel().generate(stage / "BoostSport.xml"))
    shutil.copyfile(HERE / "page/BoostSport.manifest", stage / "BoostSport.manifest")
    shutil.copyfile(HERE / "scales.cfg", stage / "scales.cfg")
    with ZipFile(stage / "BoostSport_ALL_Texts.zip", "w", ZIP_DEFLATED) as texts:
        for language in LANGUAGES:
            texts.writestr(language + ".txt", f"100000={language}\n1=Performance\n2=Performance Dashboard\n")


def package(stage, folder):
    payload = folder / "payload"
    payload.mkdir(exist_ok=True)
    (payload / "sport_panel").unlink(missing_ok=True)
    with ZipFile(folder / "BoostSport.zip", "w") as archive:
        for path in sorted(stage.iterdir()):
            if path.name != "symbols.txt":
                info = ZipInfo("BoostSport/" + path.name)
                info.create_system = 3
                info.external_attr = (0o100755 if path.name in PROGRAMS else 0o100644) << 16
                archive.writestr(info, path.read_bytes(), compress_type=ZIP_DEFLATED)
            path.replace(payload / path.name)


def main():
    parser = argparse.ArgumentParser()
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--hu", type=Path, help="root of the extracted NBT filesystem")
    source.add_argument("--fw", type=Path, default=ROOT / "local/hmi-libs", help="two Classic framework libraries")
    args = parser.parse_args()
    args.sdp = qnx.sdp_root()
    args.fw = (args.hu / "opt/hmi/lib" if args.hu else args.fw).resolve()
    qnx.use_toolchain()
    folder = OUT / "page"
    folder.mkdir(exist_ok=True, parents=True)
    os.environ["TMP"] = os.environ["TEMP"] = str(folder)
    # Evo's MOST reader ABI is unverified; the ARM page uses CDS only.
    if qnx.target_cpu() == "x86":
        reader = [ROOT / "platform/sport-reader/build.py", "--files", HERE / "reader/files.cpp", "--out", OUT / "reader"]
        subprocess.run([sys.executable, "-B", *reader], cwd=ROOT, check=True)
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        stage = Path(temp)
        page(args, stage)
        if qnx.target_cpu() == "x86":
            shutil.copyfile(OUT / "reader/nbt_sport", stage / "nbt_sport")
        package(stage, folder)
    print(folder / "BoostSport.zip")


if __name__ == "__main__":
    main()
