# SPDX-License-Identifier: GPL-3.0-only
# generate chart tiles and link a relocatable QNX object
import os
from pathlib import Path
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True

from artwork import generate

MODULE = Path(__file__).resolve().parent
ROOT = MODULE.parents[3]
OBJECTS = ("power", "pull", "draw", "graph", "raster")
FLAGS = ("-std=c99", "-O2", "-fPIC", "-Wall", "-Wextra", "-Werror")

sys.path.insert(0, str(ROOT / "tools/build"))
from qnx_toolchain import cpu_tool, target_cpu, use_toolchain

OUTPUT = ROOT / "build" / {"x86": "power", "armv7": "power-armv7"}[target_cpu()]


def stage_art(folder):
    generate(folder)
    headers = folder / MODULE.relative_to(ROOT)
    headers.mkdir(parents=True, exist_ok=True)
    (folder / "power_art.h").replace(headers / "power_art.h")
    (folder / "art.S").write_text(
        '// SPDX-License-Identifier: GPL-3.0-only\n// compressed power chart tiles\n'
        '.section .rodata\n.balign 4\n.globl sport_power_art\nsport_power_art:\n.incbin "art.bin"\n'
        '#if defined(__linux__)\n.section .note.GNU-stack,"",@progbits\n#endif\n', encoding="ascii")


def compile_object(folder):
    use_toolchain()
    env = dict(os.environ, TMP=str(folder), TEMP=str(folder))

    def run(name, *args):
        subprocess.run([cpu_tool(name), *args], cwd=folder, env=env, check=True)

    run("gcc", "-c", "art.S", "-o", "art.o")
    for name in OBJECTS:
        run("gcc", *FLAGS, "-I", ROOT, "-I", folder, "-c", MODULE / (name + ".c"), "-o", name + ".o")
    run("ld", "-r", *(name + ".o" for name in OBJECTS), "art.o", "-o", "power_panel.o")


def main():
    OUTPUT.mkdir(exist_ok=True, parents=True)
    if sys.argv[1:] == ["--host-art"]:
        stage_art(OUTPUT)
        return
    with tempfile.TemporaryDirectory(dir=OUTPUT) as temp:
        folder = Path(temp)
        stage_art(folder)
        compile_object(folder)
        (folder / "power_panel.o").replace(OUTPUT / "power_panel.o")
    print(OUTPUT / "power_panel.o")


if __name__ == "__main__":
    main()
