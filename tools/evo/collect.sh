#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-only
# Run the read-only collector with OpenSSH askpass; no sshpass dependency.
set -euo pipefail

if [[ ${EVO_INVENTORY_ASKPASS:-} == 1 ]]; then
    printf '%s\n' 'ts&SK412'
    exit 0
fi

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
HOST=${1:-root@nbt-evo}
OUT="$ROOT/local/evo-inventory.txt"
mkdir -p "$ROOT/local"
umask 077

export EVO_INVENTORY_ASKPASS=1
export SSH_ASKPASS="$ROOT/tools/evo/collect.sh"
export SSH_ASKPASS_REQUIRE=force

ssh_run() {
    setsid -w ssh \
        -o PreferredAuthentications=password \
        -o PubkeyAuthentication=no \
        -o NumberOfPasswordPrompts=1 \
        -o HostKeyAlgorithms=+ssh-rsa \
        -o PubkeyAcceptedAlgorithms=+ssh-rsa \
        "$HOST" "$@"
}

ssh_run 'sh -s' < "$ROOT/tools/evo/inventory.sh" > "$OUT"
printf 'Inventory saved to %s\n' "$OUT"

HMI=
candidate=
app_sum=
app_size=
core_sum=
core_size=
while read -r sum size path rest; do
    [[ $sum =~ ^[0-9]+$ && $size =~ ^[0-9]+$ && -z ${rest:-} ]] || continue
    if [[ $path == */libAppFramework.A.so ]]; then
        candidate=${path%/*}
        app_sum=$sum
        app_size=$size
    elif [[ -n $candidate && $path == "$candidate/libCoreFramework.A.so" ]]; then
        HMI=$candidate
        core_sum=$sum
        core_size=$size
        break
    fi
done < "$OUT"

if [[ -z $HMI ]]; then
    printf 'No complete framework library pair found; nothing downloaded.\n'
    exit 0
fi

DEST="$ROOT/local/evo-hmi-libs"
mkdir -p "$DEST"
for name in libAppFramework.A.so libCoreFramework.A.so; do
    if [[ $name == libAppFramework.A.so ]]; then
        expected="$app_sum $app_size"
    else
        expected="$core_sum $core_size"
    fi
    part="$DEST/.$name.part"
    if ! ssh_run "cat '$HMI/$name'" > "$part"; then
        rm -f "$part"
        exit 1
    fi
    read -r actual_sum actual_size _ < <(cksum "$part")
    if [[ "$actual_sum $actual_size" != "$expected" ]]; then
        rm -f "$part"
        printf 'Checksum mismatch for %s; keeping any existing download.\n' "$name" >&2
        exit 1
    fi
    mv "$part" "$DEST/$name"
done
printf 'Framework libraries saved to %s\n' "$DEST"
