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
setsid -w ssh \
    -o PreferredAuthentications=password \
    -o PubkeyAuthentication=no \
    -o NumberOfPasswordPrompts=1 \
    -o HostKeyAlgorithms=+ssh-rsa \
    -o PubkeyAcceptedAlgorithms=+ssh-rsa \
    "$HOST" 'sh -s' < "$ROOT/tools/evo/inventory.sh" > "$OUT"
printf 'Inventory saved to %s\n' "$OUT"
