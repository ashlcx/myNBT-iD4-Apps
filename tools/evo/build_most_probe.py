# SPDX-License-Identifier: GPL-3.0-only
# build the ARM MOST/DSI observer and audit its dynamic imports
import argparse
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / "tools/build"))
from elf_symbols import dynamic_symbols
import qnx_toolchain as qnx

DSI_EXACT = {
    "_ZN14CDSIConnectionC1Ev",
    "_ZN14CDSIConnection3addER10CDSIClient",
    "_ZN14CDSIConnection5startEv",
    "_ZN10CDSIClientC1EPKcS1_ii",
    "_ZN10CDSIClient15setNotificationEj",
    "_ZN11CDSIOStream4sendEi",
    "_ZN11CDSIOStreamD1Ev",
    "_ZTV10CDSIClient",
}
DSI_STREAM_NEW = "_ZN11CDSIOStreamC1ER11CDSIChannelP13CDSITCPSocketiN3DSI11RequestTypeENS4_7CommandEjRK8SPartyIDS9_i"
DSI_STREAM_OLD = "_ZN11CDSIOStreamC1ER11CDSIChannelR13CDSITCPSocketN3DSI11RequestTypeENS4_7CommandEjRK8SPartyIDS9_i"
DSI_WRITE_NEW = "_ZN11CDSIOStream5writeEPKvj"
DSI_WRITE_OLD = "_ZN11CDSIOStream5writeIiEEvRKT_"


def audit_dsi(path):
    exports = dynamic_symbols(path.read_bytes())[1]
    missing = set(DSI_EXACT) - exports
    if not {DSI_STREAM_NEW, DSI_STREAM_OLD} & exports:
        missing.add("CDSIOStream constructor")
    if not {DSI_WRITE_NEW, DSI_WRITE_OLD} & exports:
        missing.add("CDSIOStream write")
    if missing:
        raise SystemExit("DSI exports missing: " + ", ".join(sorted(missing)))
    print(f"{path}: required DSI symbols found; object offsets and vtable slots still need review")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dsi", type=Path, help="collected Evo libsys_dsi_colibry for an export check")
    parser.add_argument("--payload", type=Path, help="also stage the probe for the Apps Manager")
    args = parser.parse_args()
    if qnx.target_cpu() != "armv7":
        raise SystemExit("Use tools/evo/toolchain.sh; this probe currently builds only for ARMv7")
    qnx.use_toolchain()
    out = ROOT / "build/most-probe-armv7"
    out.mkdir(parents=True, exist_ok=True)
    binary = out / "nbt_most_probe"
    runtime = qnx.sdp_root() / "target/qnx6/armle-v7/lib"
    providers = [runtime / "libstdc++.so.6", runtime / "libm.so.2", runtime / "libc.so.3"]
    sources = [
        ROOT / "tools/evo/most_probe.cpp",
        ROOT / "platform/most-dsi/dsi_client.cpp",
        ROOT / "platform/most-dsi/most/client.cpp",
    ]
    subprocess.run([
        qnx.cpu_tool("g++"), "-std=gnu++11", "-O1", "-Wall", "-Wextra", "-Werror",
        "-fno-exceptions", "-fno-rtti", "-fno-sized-deallocation", "-fno-pie", "-no-pie",
        "-D_QNX_SOURCE", "-nodefaultlibs", "-I", ROOT / "platform/most-dsi", "-I", ROOT,
        *sources, *providers, "-lgcc", "-o", binary,
    ], cwd=ROOT, check=True)

    nm = qnx.cpu_tool("nm")
    output = subprocess.check_output([nm, "-D", "-u", binary], text=True)
    required = set()
    optional = set()
    for line in output.splitlines():
        if line.strip():
            kind, symbol = line.split()
            (required if kind == "U" else optional).add(symbol)
    imports = required | optional
    exports = [(path.name, dynamic_symbols(path.read_bytes())[1]) for path in providers]
    rows = []
    for symbol in sorted(imports):
        provider = next((name for name, names in exports if symbol in names), None)
        if provider is None and symbol in required:
            raise SystemExit("Unresolved runtime import: " + symbol)
        rows.append(f"{provider or 'optional'} {symbol}\n")
    (out / "symbols.txt").write_text("".join(rows), encoding="ascii")
    if args.dsi:
        audit_dsi(args.dsi.resolve())
    print(f"Built {binary} ({binary.stat().st_size} bytes); "
          f"{len(required)} required and {len(optional)} optional runtime imports checked")
    if args.payload:
        destination = args.payload.resolve() / "most-probe/nbt_most_probe"
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(binary, destination)
        print(f"Staged {destination}")


if __name__ == "__main__":
    main()
