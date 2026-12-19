# SPDX-License-Identifier: GPL-3.0-only
"""Find the QNX SDP 6.5.0 toolchain and its license, and set up the environment qcc needs."""
import os
import shutil
from pathlib import Path

REPOSITORY = Path(__file__).resolve().parents[2]
WINDOWS = os.name == "nt"

# compiler options shared by the app builds: gcc 4.4.2 for Classic x86 QNX
C_FLAGS = ["-V4.4.2,gcc_ntox86"]
CXX_FLAGS = ["-V4.4.2,gcc_ntox86_cpp", "-lang-c++", "-O1", "-Wall", "-D_QNX_SOURCE", "-Wc,-std=gnu++0x"]


def _bin_dir(sdp):
    return sdp / "host" / ("win32" if WINDOWS else "linux") / "x86" / "usr" / "bin"


def sdp_root():
    """NBT_QNX650 when set, else C:/QNX650 when it has qcc, else local/QNX650 (a copy, as in CI)."""
    if os.environ.get("NBT_QNX650"):
        return Path(os.environ["NBT_QNX650"])
    installed = Path("C:/QNX650")
    if WINDOWS and shutil.which("qcc", path=str(_bin_dir(installed))):
        return installed
    return REPOSITORY / "local" / "QNX650"


def license_root():
    """QNX_CONFIGURATION when set, else the QNX installer's folder when it holds license/, else local/qnxconfig."""
    if os.environ.get("QNX_CONFIGURATION"):
        return Path(os.environ["QNX_CONFIGURATION"])
    if WINDOWS:
        for folder in (Path("C:/Program Files (x86)/QNX Software Systems"), Path("C:/Program Files/QNX Software Systems")):
            if (folder / "license").is_dir():
                return folder
    return REPOSITORY / "local" / "qnxconfig"


def tool(name):
    """Full path of a toolchain program (subprocess on Windows does not search a PATH set at run time)."""
    found = shutil.which(name, path=str(_bin_dir(sdp_root())))
    if not found:
        raise SystemExit("%s not found in %s" % (name, _bin_dir(sdp_root())))
    return found


def target_cpu():
    cpu = os.environ.get("NBT_QNX_CPU", "x86")
    if cpu not in ("x86", "armv7"):
        raise SystemExit("NBT_QNX_CPU must be x86 or armv7, not %s" % cpu)
    return cpu


def cpu_tool(name):
    """QNX compiler/binutils program for the selected CPU, without its target prefix."""
    prefixes = {"x86": "ntox86-", "armv7": "ntoarmv7-"}
    return tool(prefixes[target_cpu()] + name)


def use_toolchain():
    """Point QNX_HOST, QNX_TARGET, QNX_CONFIGURATION and PATH at the toolchain for this process and its children."""
    sdp, licenses = sdp_root(), license_root()
    print("toolchain %s, license %s" % (sdp, licenses), flush=True)
    host = sdp / "host" / ("win32" if WINDOWS else "linux") / "x86"
    os.environ["QNX_CONFIGURATION"] = licenses.as_posix()
    os.environ["QNX_HOST"] = host.as_posix()
    os.environ["QNX_TARGET"] = (sdp / "target" / "qnx6").as_posix()
    os.environ["PATH"] = str(host / "usr" / "bin") + os.pathsep + os.environ.get("PATH", "")
