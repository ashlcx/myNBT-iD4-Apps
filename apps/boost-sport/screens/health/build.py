# SPDX-License-Identifier: GPL-3.0-only
# build health artwork and one relocatable QNX object
import argparse
import os
from pathlib import Path
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True

from artwork import generate

MODULE = Path(__file__).resolve().parent
ROOT = MODULE.parents[3]
SOURCES = ("health", "reading", "draw", "track")
sys.path.insert(0, str(ROOT / "tools/build"))
from qnx_toolchain import cpu_tool, target_cpu, use_toolchain

OUTPUT = ROOT / "build" / {"x86": "boost-sport/health", "armv7": "boost-sport-armv7/health"}[target_cpu()]


def prepare(folder):
    generate(folder)
    (folder / "art.S").write_text(
        "// SPDX-License-Identifier: GPL-3.0-only\n// compressed health artwork\n"
        '.section .rodata\n.balign 4\n.globl health_art\nhealth_art:\n.incbin "art.bin"\n'
        '#if defined(__linux__)\n.section .note.GNU-stack,"",@progbits\n#endif\n',
        encoding="ascii")


def compile_qnx(folder):
    use_toolchain()
    env = dict(os.environ, TMP=str(folder), TEMP=str(folder))

    def run(name, *args):
        subprocess.run([cpu_tool(name), *args], cwd=folder, env=env, check=True)

    objects = ["art.o"]
    run("gcc", "-c", "art.S", "-o", objects[0])
    for source in SOURCES:
        obj = source + ".o"
        run("gcc", "-std=c99", "-O2", "-fPIC", "-Wall", "-Wextra", "-Werror", "-I", ROOT,
            "-I", folder, "-c", MODULE / (source + ".c"), "-o", obj)
        objects.append(obj)
    run("ld", "-r", *objects, "-o", "screen.o")


def main():
    parser = argparse.ArgumentParser(description="Build the QNX tuning-health screen")
    parser.add_argument("--art-only", action="store_true")
    args = parser.parse_args()
    OUTPUT.mkdir(exist_ok=True, parents=True)
    if args.art_only:
        prepare(OUTPUT)
    else:
        with tempfile.TemporaryDirectory(dir=OUTPUT) as temp:
            folder = Path(temp)
            prepare(folder)
            compile_qnx(folder)
            (folder / "screen.o").replace(OUTPUT / "health.o")
        print(OUTPUT / "health.o")


if __name__ == "__main__":
    main()
