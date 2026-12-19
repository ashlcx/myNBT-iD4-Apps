# SPDX-License-Identifier: GPL-3.0-only
FROM qnx65-armv7-toolchain:8.5
RUN ln -s arm-unknown-nto-qnx6.5.0eabi-gcc /opt/qnx650/host/linux/x86/usr/bin/ntoarmv7-gcc && \
    ln -s arm-unknown-nto-qnx6.5.0eabi-g++ /opt/qnx650/host/linux/x86/usr/bin/ntoarmv7-g++
RUN apt-get update && apt-get install -y --no-install-recommends python3-pil && \
    rm -rf /var/lib/apt/lists/*
