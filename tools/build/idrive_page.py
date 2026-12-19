# SPDX-License-Identifier: GPL-3.0-only
# build the page's iDrive library and its two BMW resource archives
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from elf_symbols import HMI_LIBS, RUNTIME_LIBS, dynamic_symbols
from first_start_notice import with_notice
import qnx_toolchain as qnx

REPOSITORY = Path(__file__).resolve().parents[2]
LANGUAGES = "de en-UK en-US es-ES es-US fr-CA fr-FR it pt pl ru".split()
IMAGE_LIMIT_BYTES = 900_000
DESCRIPTION_LIMIT_BYTES = 100_000
DESCRIPTION_LIMIT_PER_KIND = 240
IMAGES_DRAWN_PER_PAGE = 60


def build_library(args, target, sources):
    env = os.environ.copy()
    cpu = qnx.target_cpu()
    libs = [args.fw / name for name in HMI_LIBS]
    cpu_dir = "x86" if cpu == "x86" else "armle-v7"
    runtime = RUNTIME_LIBS if cpu == "x86" else ("libstdc++.so.6", "libc.so.3")
    libs += [args.sdp / "target/qnx6" / cpu_dir / "lib" / name for name in runtime]
    compiler = qnx.cpu_tool("g++")
    # ARM uses static libgcc for 64-bit arithmetic helpers absent from QNX libc.
    subprocess.run([
        compiler, "-O2", "-Wall", "-Wextra", "-Werror", "-fPIC", "-fvisibility=hidden",
        "-fno-exceptions", "-fno-rtti",
        # QNX 6.5's C++ runtime has no C++14 sized-delete entry point.
        *(["-fno-sized-deallocation"] if cpu == "armv7" else []),
        "-shared", "-nostdlib", "-Wl,-s,-z,defs",
        "-Wl,-soname," + target.name, "-I", REPOSITORY, *sources,
        *libs, *(["-lgcc"] if cpu == "armv7" else []), "-o", target,
    ], env=env, check=True)
    return qnx.cpu_tool("nm"), libs


def write_symbols(library, nm, providers, output):
    result = subprocess.check_output([nm, "-D", "-u", library], text=True)
    imports = {line.split()[-1] for line in result.splitlines() if line.strip()}
    if imports != dynamic_symbols(library.read_bytes())[0]:
        raise ValueError("Undefined symbols reported by nm and ELF differ")
    exports = [(path.name, dynamic_symbols(path.read_bytes())[1]) for path in providers]
    rows = []
    for symbol in sorted(imports):
        provider = next((name for name, names in exports if symbol in names), None)
        if provider is None:
            raise ValueError("Unresolved import: " + symbol)
        rows.append(f"{provider} {symbol}\n")
    output.write_text("".join(rows), encoding="ascii")


def check_description(xml):
    size_bytes = xml.stat().st_size
    if size_bytes >= DESCRIPTION_LIMIT_BYTES:
        raise ValueError(f"{xml.name} is {size_bytes:,} bytes. iDrive descriptions must be under "
                         f"{DESCRIPTION_LIMIT_BYTES:,} bytes or the menu entry may disappear.")
    if not xml.read_bytes().endswith(b"\n"):
        raise ValueError(f"{xml.name} must end with a newline, or iDrive drops its last state")
    root = ET.parse(xml).getroot()
    components = sum(len(group) for group in root.iter("components"))
    models = sum(node.tag.endswith("Model") for node in root.iter())
    print(f"{xml.name}: {size_bytes:,} bytes, {components} components, {models} data models")
    images = max(len(state.findall("components/image")) for states in root.iter("hmiStates") for state in states)
    if images > IMAGES_DRAWN_PER_PAGE:
        raise ValueError(f"{xml.name} places {images} images on a page. iDrive leaves out all after the "
                         f"{IMAGES_DRAWN_PER_PAGE}th, also when some are outside the screen.")
    if max(components, models) > DESCRIPTION_LIMIT_PER_KIND:
        raise ValueError(f"{xml.name} has {components} components and {models} data models. "
                         f"iDrive descriptions may contain at most {DESCRIPTION_LIMIT_PER_KIND} of each.")


def build_images(target, frames):
    largest = (0, "")
    with ZipFile(target, "w", ZIP_DEFLATED) as images:
        for image_id, frame in frames:
            name = f"{image_id}.png"
            images.writestr(name, frame)
            largest = max(largest, (len(frame), name))
    # Performance writes its description while generating frames
    check_description(target.with_name(target.name.removesuffix("_ALL_Images.zip") + ".xml"))
    size_bytes = target.stat().st_size
    print(f"{target.name}: {size_bytes:,} bytes; largest image: {largest[1]} ({largest[0]:,} bytes)")
    if size_bytes >= IMAGE_LIMIT_BYTES:
        raise ValueError(f"{target.name} exceeds {IMAGE_LIMIT_BYTES:,} bytes")


def build(page, name, sources, labels, frames, layout=None, programs=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdp", type=Path, default=qnx.sdp_root())
    parser.add_argument("--fw", type=Path, required=True, help="directory with the two Classic HMI framework libraries")
    parser.add_argument("--out", type=Path, required=True, help="destination directory for the standalone zip")
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=args.out) as temp:
        staging = Path(temp)
        library = staging / ("lib" + name + ".so")
        nm, providers = build_library(args, library, [page / source for source in sources])
        xml = staging / (name + ".xml")
        if layout is None:
            xml.write_bytes(with_notice(ET.parse(page / xml.name).getroot()))
        else:
            layout(xml)
        manifest = name + ".manifest"
        shutil.copyfile(page / manifest, staging / manifest)
        with ZipFile(staging / (name + "_ALL_Texts.zip"), "w", ZIP_DEFLATED) as texts:
            entries = "".join(f"{i}={text}\n" for i, text in enumerate(labels, 1))
            for language in LANGUAGES:
                texts.writestr(language + ".txt", f"100000={language}\n" + entries)
        images = name + "_ALL_Images.zip"
        if frames is not None:
            build_images(staging / images, frames)
        else:
            check_description(xml)
        executables = programs(args, staging) if programs is not None else ()
        package = staging / (name + ".zip")
        files = sorted(staging.iterdir())
        with ZipFile(package, "w", ZIP_DEFLATED) as result:
            for source in files:
                member = name + "/" + source.name
                if source.name in executables:
                    info = ZipInfo.from_file(source, member)
                    info.create_system = 3
                    info.external_attr = 0o100755 << 16
                    result.writestr(info, source.read_bytes(), compress_type=ZIP_DEFLATED)
                else:
                    result.write(source, member)
        symbols = staging / "symbols.txt"
        write_symbols(library, nm, providers, symbols)
        payload = args.out / "payload"
        payload.mkdir(exist_ok=True)
        if frames is None:
            (payload / images).unlink(missing_ok=True)
        for source in [*files, symbols]:
            source.replace(payload / source.name)
        package.replace(args.out / package.name)
