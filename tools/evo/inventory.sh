#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Collect read-only NBT Evo HMI platform details over SSH.
set -u

show_directory() {
    if test -d "$1"; then
        echo "--- $1"
        ls -l "$1"
    fi
}

show_library() {
    if test -f "$1"; then
        ls -l "$1"
        for directory in /proc/boot /bin /usr/bin; do
            if test -x "$directory/cksum"; then
                "$directory/cksum" "$1"
                return
            fi
        done
        echo "CKSUM_NOT_COLLECTED $1"
    fi
}

echo "=== SYSTEM ==="
uname -a

echo "=== HMI DIRECTORIES ==="
for path in \
    /opt/hmi \
    /opt/hmi/ID4 \
    /opt/hmi/ID5 \
    /net/hu-omap/opt/hmi \
    /net/hu-omap/opt/hmi/ID4 \
    /net/hu-omap/opt/hmi/ID5 \
    /net/hu-omap/fs/sda0/opt/hmi \
    /net/hu-omap/fs/sda0/opt/hmi/ID4 \
    /var/opt/hmi/data \
    /var/opt/hmi/data/ID5
do
    show_directory "$path"
done

echo "=== FRAMEWORK LIBRARIES ==="
for path in \
    /opt/hmi/lib/libAppFramework.A.so \
    /opt/hmi/lib/libCoreFramework.A.so \
    /opt/hmi/ID4/lib/libAppFramework.A.so \
    /opt/hmi/ID4/lib/libCoreFramework.A.so \
    /opt/hmi/ID5/lib/libAppFramework.A.so \
    /opt/hmi/ID5/lib/libCoreFramework.A.so \
    /net/hu-omap/opt/hmi/lib/libAppFramework.A.so \
    /net/hu-omap/opt/hmi/lib/libCoreFramework.A.so \
    /net/hu-omap/opt/hmi/ID4/lib/libAppFramework.A.so \
    /net/hu-omap/opt/hmi/ID4/lib/libCoreFramework.A.so \
    /net/hu-omap/opt/hmi/ID5/lib/libAppFramework.A.so \
    /net/hu-omap/opt/hmi/ID5/lib/libCoreFramework.A.so \
    /net/hu-omap/fs/sda0/opt/hmi/ID4/lib/libAppFramework.A.so \
    /net/hu-omap/fs/sda0/opt/hmi/ID4/lib/libCoreFramework.A.so
do
    show_library "$path"
done

echo "=== PLUGIN DIRECTORIES ==="
for path in \
    /var/opt/hmi/data/rw/Plugins \
    /var/opt/hmi/data/ID5/Plugins \
    /opt/hmi/ID5/data/ro/Plugins
do
    show_directory "$path"
done

echo "=== DISPLAY ==="
show_directory /dev/screen
