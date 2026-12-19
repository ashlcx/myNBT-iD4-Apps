#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# set up or run the pinned QNX ARMv7 build container
set -eu

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SOURCE=${NBT_EVO_TOOLCHAIN:-$ROOT/local/qnx65-armv7-toolchain}
REVISION=9c5340ad73a6f9b757ea6a169040179dfc633f68
IMAGE=mynbt-evo-qnx:8.5

if [ "${1:-}" = "setup" ]; then
    if [ ! -d "$SOURCE/.git" ]; then
        git clone https://github.com/luka-dev/qnx65-armv7-toolchain.git "$SOURCE"
        git -C "$SOURCE" checkout --detach "$REVISION"
    fi
    actual=$(git -C "$SOURCE" rev-parse HEAD)
    if [ "$actual" != "$REVISION" ]; then
        echo "Toolchain source is $actual; expected $REVISION" >&2
        exit 1
    fi
    "$SOURCE/host-scripts/qnx-run.sh" build 8.5
    docker build --platform=linux/amd64 -t "$IMAGE" "$ROOT/tools/evo"
    exit 0
fi

if [ "$#" -eq 0 ]; then
    echo "Usage: $0 setup | command [argument ...]" >&2
    exit 2
fi

exec docker run --rm --platform=linux/amd64 \
    -u "$(id -u):$(id -g)" -e HOME=/tmp \
    -e NBT_QNX650=/opt/qnx650 -e NBT_QNX_CPU=armv7 \
    -v "$ROOT:/src" -w /src "$IMAGE" "$@"
