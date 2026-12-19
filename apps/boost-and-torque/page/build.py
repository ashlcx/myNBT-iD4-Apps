# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / "tools" / "build"))
from idrive_page import build
import qnx_toolchain as qnx
from dial_images import draw_frame
from page_layout import SPLIT_SIZE, TEXTS


if __name__ == "__main__":
    qnx.use_toolchain()
    frames = [(55000 + step, draw_frame(step)) for step in range(41)]
    frames += [(55100 + step, draw_frame(step, SPLIT_SIZE)) for step in range(41)]
    build(HERE, "BoostAndTorque", ["page.cpp", "dial_refresh.cpp", "torque_subscription.cpp"],
          TEXTS, frames)
