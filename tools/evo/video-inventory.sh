#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Read-only Android Auto video inventory for an NBT Evo; never changes a service, device or surface.

find_tool() {
    discovered=$(command -v "$1" 2>/dev/null)
    if test -n "$discovered" && test -x "$discovered"; then
        echo "$discovered"
        return 0
    fi
    for directory in /proc/boot /bin /usr/bin /sbin /usr/sbin /opt/sys/bin; do
        if test -x "$directory/$1"; then
            echo "$directory/$1"
            return 0
        fi
    done
    return 1
}

TEXT_LIMIT=65536
ON=$(find_tool on)
LS=$(find_tool ls)
CKSUM=$(find_tool cksum)
FILE=$(find_tool file)
DD=$(find_tool dd)
GREP=$(find_tool grep)
PIDIN=$(find_tool pidin)
TR=$(find_tool tr)
SHA256=$(find_tool sha256sum)
if test -z "$SHA256"; then SHA256=$(find_tool sha256); fi
if test -z "$SHA256"; then OPENSSL=$(find_tool openssl); fi
HOSTNAME=$(find_tool hostname)
LOCAL_HOST=NOT_COLLECTED
if test -n "$HOSTNAME"; then LOCAL_HOST=$($HOSTNAME 2>/dev/null); fi

run_tool() {
    label=$1
    shift
    echo "--- $label"
    if output=$("$@" 2>&1); then
        echo "$output"
    else
        status=$?
        echo "NOT_COLLECTED $label status=$status"
echo "$output"
    fi
}

optional_tool() {
    label=$1
    name=$2
    shift 2
    tool=$(find_tool "$name")
    if test -z "$tool"; then
        echo "MISSING_COMMAND $name"
echo "NOT_COLLECTED $label"
    else
        run_tool "$label" "$tool" "$@"
    fi
}

omap_exec() {
    case "$LOCAL_HOST" in
        *omap*) "$@"; return $? ;;
    esac
    if test -z "$ON" || test ! -d /net/hu-omap; then
        return 126
    fi
    "$ON" -f /net/hu-omap "$@"
}

show_hash() {
    if test -n "$SHA256"; then
        "$SHA256" "$1" 2>&1 || echo "NOT_COLLECTED sha256 $1"
    elif test -n "$OPENSSL"; then
        "$OPENSSL" dgst -sha256 "$1" 2>&1 || echo "NOT_COLLECTED sha256 $1"
    else
        echo "SHA256_NOT_COLLECTED $1"
    fi
}

file_info() {
    path=$1
    if test ! -f "$path" && test ! -L "$path"; then
        echo "MISSING $path"
        return 1
    fi
    if test -n "$LS"; then "$LS" -ld "$path" 2>&1; else echo 'MISSING_COMMAND ls'; fi
    if test -n "$CKSUM"; then "$CKSUM" "$path" 2>&1; else echo "CKSUM_NOT_COLLECTED $path"; fi
    show_hash "$path"
    return 0
}

path_info() {
    path=$1
    if test -f "$path" || test -L "$path"; then
        file_info "$path"
    elif test -e "$path"; then
        if test -n "$LS"; then "$LS" -ld "$path" 2>&1; else echo 'MISSING_COMMAND ls'; fi
    else
        echo "MISSING $path"
        return 1
    fi
    return 0
}

glob_info() {
    pattern=$1
    found=0
    for path in $pattern; do
        if test -e "$path" || test -L "$path"; then
            found=1
            path_info "$path"
        fi
    done
    if test "$found" -eq 0; then echo "MISSING $pattern"; fi
}

show_directory() {
    if test -d "$1"; then
        echo "--- DIRECTORY $1"
        if test -n "$LS"; then "$LS" -la "$1" 2>&1; else echo 'MISSING_COMMAND ls'; fi
    else
        echo "MISSING $1"
    fi
}

small_text() {
    path=$1
    echo "--- TEXT $path"
    if test -z "$FILE" || test -z "$DD" || test -z "$LS"; then
        echo "TEXT_NOT_COLLECTED $path file_dd_or_ls_missing"
        return
    fi
    description=$($FILE "$path" 2>/dev/null)
    case "$description" in
        *text*|*Text*|*XML*|*JSON*|*empty*) ;;
        *) echo "SKIPPED_BINARY $path $description"; return ;;
    esac
    details=$($LS -Ll "$path" 2>/dev/null)
    set -- $details
    size=$5
    case "$size" in
        ''|*[!0-9]*) size=0 ;;
    esac
    $DD if="$path" bs=$TEXT_LIMIT count=1 2>/dev/null
    echo
    if test "$size" -gt "$TEXT_LIMIT"; then
        echo "OUTPUT_TRUNCATED $path limit=$TEXT_LIMIT size=$size"
    fi
}

metadata_dir() {
    directory=$1
    show_directory "$directory"
    if test ! -d "$directory"; then return; fi
    found=0
    for path in "$directory"/*version* "$directory"/*build* "$directory"/*release* "$directory"/*info*; do
        if test -f "$path"; then
            found=1
            small_text "$path"
        fi
    done
    if test "$found" -eq 0; then echo "MISSING_METADATA $directory"; fi
}

selected_environment() {
    found=0
    set -f
    for assignment in $1; do
        case "$assignment" in
            LD_LIBRARY_PATH=*|MM_INIT=*|GRAPHICS_ROOT=*|SCREEN_ROOT=*|LM_INTERFACE=*|ILM_INTERFACE=*)
                echo "$assignment"
                found=1
                ;;
        esac
    done
    set +f
    if test "$found" -eq 0; then echo 'ENV_NOT_FOUND'; fi
}

pids_for() {
    name=$1
    echo "$PROCESS_ARGS" | while read -r pid arguments; do
        set -- $arguments
        command=${1##*/}
        case "$pid" in ''|*[!0-9]*) continue ;; esac
        if test "$command" = "$name"; then echo "$pid"; fi
    done
}

processes() {
    node=$1
    echo "=== PROCESSES NODE $node ==="
    if test -z "$PIDIN"; then
        echo 'MISSING_COMMAND pidin'
echo "NOT_COLLECTED processes_$node"
        return
    fi
    run_tool "pidin $node" node_exec "$node" "$PIDIN"
    if PROCESS_ARGS=$(node_exec "$node" "$PIDIN" arguments 2>&1); then
        echo "--- pidin arguments $node" "$PROCESS_ARGS"
    else
        echo "NOT_COLLECTED pidin_arguments_$node"
echo "$PROCESS_ARGS"
        return
    fi
    for name in HmiMain3D io-nme io-media-cinemo Cinemo screen LayerManagerService mm-renderer \
        mdev_streamer acpd mdnsd
    do
        pids=$(pids_for "$name")
        if test -z "$pids"; then echo "PROCESS_NOT_FOUND $node $name"; continue; fi
        for pid in $pids; do
            echo "PROCESS_MATCH $node $name pid=$pid"
            run_tool "pidin $node $pid arguments" node_exec "$node" "$PIDIN" -p "$pid" arguments
            run_tool "pidin $node $pid mapinfo" node_exec "$node" "$PIDIN" -p "$pid" mapinfo
            if environment=$(node_exec "$node" "$PIDIN" -p "$pid" environment 2>&1); then
                echo "--- selected environment $node $pid"
                selected_environment "$environment"
            else
                echo "ENV_NOT_COLLECTED $node $pid"
            fi
        done
    done
}

node_exec() {
    node=$1
    shift
    if test "$node" = hu-omap; then omap_exec "$@"; else "$@"; fi
}

pps_directory() {
    directory=$1
    show_directory "$directory"
    if test ! -d "$directory"; then return; fi
    for path in "$directory"/* "$directory"/*/*; do
        case "${path##*/}" in
            *status*|*info*|*information*) if test -f "$path"; then small_text "$path"; fi ;;
        esac
    done
}

search_configs() {
    root=$1
    if test ! -d "$root"; then echo "MISSING $root"; return; fi
    if test -z "$TR"; then echo "CONFIG_SEARCH_NOT_COLLECTED $root tr_missing"; return; fi
    count=0
    for path in "$root"/* "$root"/*/* "$root"/*/*/*; do
        if test -f "$path"; then
            lower=$(echo "${path##*/}" | "$TR" '[:upper:]' '[:lower:]')
            case "$lower" in
                *screen*|*display*|*graphics*|*layer*|*ilm*)
                    count=$((count + 1))
                    if test "$count" -le 40; then small_text "$path"; fi
                    ;;
            esac
        fi
    done
    if test "$count" -eq 0; then echo "MISSING_CONFIG_NAMES $root"; fi
    if test "$count" -gt 40; then echo "OUTPUT_CAP_REACHED $root files=$count cap=40"; fi
}

carplay_ini() {
    path=$1
    if test ! -f "$path"; then echo "MISSING $path"; return; fi
    echo "--- CARPLAY VIDEO CONFIG $path"
    if test -z "$GREP"; then echo "NOT_COLLECTED $path grep_missing"; return; fi
    "$GREP" -E -i 'screen|width|height|WindowName|VideoURL|renderer|context' "$path" 2>&1 ||
        echo "NOT_COLLECTED no_video_settings $path"
}

echo '=== ANDROID AUTO VIDEO INVENTORY ==='
echo 'READ_ONLY no service control, mounts, playback, surface changes or option writes'
echo "LOCAL_NODE $LOCAL_HOST"
optional_tool 'uname local' uname -a
optional_tool 'id local' id
optional_tool 'date local' date
optional_tool 'hostname local' hostname
for path in /etc/version /etc/os-release; do
    if test -f "$path"; then small_text "$path"; fi
done
echo '=== COMMAND ENVIRONMENT LOCAL ==='
echo "SHELL_PATH ${PATH:-NOT_COLLECTED}"
for name in sh echo ls cat uname id date hostname pidin on use cksum sha256sum sha256 file find grep tr dd chmod mv tar printf; do
    discovered=$(command -v "$name" 2>/dev/null)
    if test -n "$discovered" && test -x "$discovered"; then
        echo "COMMAND $name $discovered"
        continue
    fi
    if test "$name" = echo || test "$name" = printf; then
        if test -n "$discovered"; then echo "SHELL_BUILTIN $name $discovered"; continue; fi
    fi
    if test -n "$discovered"; then echo "NOT_EXECUTABLE $name $discovered"; fi
    found=0
    for directory in /proc/boot /bin /usr/bin /sbin /usr/sbin /opt/sys/bin; do
        if test -x "$directory/$name"; then
            echo "COMMAND $name $directory/$name"
            found=1
            break
        fi
        if test -e "$directory/$name" || test -L "$directory/$name"; then
            echo "NOT_EXECUTABLE $name $directory/$name"
            found=2
        fi
    done
    if test "$found" -eq 0; then echo "MISSING_COMMAND $name"; fi
    if test "$found" -eq 2; then echo "NO_EXECUTABLE_COMMAND $name"; fi
done
for path in /dev/shmem/nbt_most_probe.tmp /dev/shmem/nbt_most_probe; do
    if test -e "$path" || test -L "$path"; then
        if test -n "$LS"; then "$LS" -l "$path" 2>&1; else echo "PRESENT $path"; fi
    else
        echo "MISSING $path"
    fi
done
echo '=== OMAP EXECUTION ==='
OMAP_IDENTITY='
hostname 2>/dev/null || uname -n
uname -a 2>/dev/null
id 2>/dev/null
date 2>/dev/null
for path in /etc/version /etc/os-release; do
    if test -f "$path"; then echo "--- TEXT $path"; cat "$path"; fi
done
echo "=== COMMAND ENVIRONMENT OMAP ==="
for name in sh echo ls cat uname id date hostname pidin use cksum sha256sum sha256 file find grep tr dd chmod mv; do
    discovered=$(command -v "$name" 2>/dev/null)
    if test -n "$discovered" && test -x "$discovered"; then
        echo "COMMAND $name $discovered"
        continue
    fi
    found=0
    for directory in /proc/boot /bin /usr/bin /sbin /usr/sbin /opt/sys/bin; do
        if test -x "$directory/$name"; then
            echo "COMMAND $name $directory/$name"
            found=1
            break
        fi
    done
    if test "$found" -eq 0; then echo "MISSING_COMMAND $name"; fi
done
'
if output=$(omap_exec sh -c "$OMAP_IDENTITY" 2>&1); then
    echo 'NODE hu-omap direct'
echo "$output"
else
    echo "OMAP_EXEC_NOT_COLLECTED status=$?"
echo "$output"
fi

echo '=== KNOWN FIRMWARE REFERENCES ==='
echo \
    'libAppFramework.A.so c05279ff1fa6a01163e3c32fc33838107e6bbf32624952aa326d6fe351b19762' \
    'libCoreFramework.A.so 437e099fe4d1ddd3041fc6979613350c7a76e40331674ab1e0d265af9e264162' \
    'libsys_dsi_colibry.gpp.so.8 85c87c9ef51b29d3540ac695f250c8869ecb69155784d14309fac8714b4a8cfb' \
    'liba2i_client.so 353ec83e19c2562c372d1eb95a79b05abc266c12ed7d76989e549be0c9d78f' \
    'NmeCmdLine fd4f3577ee5b1c184772a51519cef2659426ecced4d55eaa4916c4e0c0aaacae'

ROOTS=''
if test -d /net/hu-omap; then ROOTS="$ROOTS /net/hu-omap"; else echo 'MISSING /net/hu-omap'; fi
if test -d /net/hu-omap/fs/sda0; then ROOTS="$ROOTS /net/hu-omap/fs/sda0"; fi
for prefix in '' $ROOTS; do
    echo "=== HMI METADATA ROOT ${prefix:-/} ==="
    for path in /opt/hmi/ID4 /opt/hmi/ID4/versioninfo /opt/hmi/ID4/etc; do
        metadata_dir "$prefix$path"
    done
done
for prefix in '' /net/hu-omap; do
    if test -z "$prefix" || test -d "$prefix"; then
        metadata_dir "$prefix/fs/sda0/repository/istep/opt/hmi/ID4"
        metadata_dir "$prefix/fs/sda0/repository/istep/opt/hmi/ID4/versioninfo"
    fi
done

for prefix in '' $ROOTS; do
    echo "=== HMI FRAMEWORK HASHES ROOT ${prefix:-/} ==="
    for path in /opt/hmi/lib/libAppFramework.A.so /opt/hmi/lib/libCoreFramework.A.so \
        /opt/hmi/ID4/lib/libAppFramework.A.so /opt/hmi/ID4/lib/libCoreFramework.A.so
    do
        file_info "$prefix$path"
    done
done
for prefix in '' /net/hu-omap; do
    if test -z "$prefix" || test -d "$prefix"; then
        for path in /fs/sda0/repository/istep/opt/hmi/ID4/lib/libAppFramework.A.so \
            /fs/sda0/repository/istep/opt/hmi/ID4/lib/libCoreFramework.A.so
        do
            file_info "$prefix$path"
        done
    fi
done

processes local
processes hu-omap

DEVICE_SCRIPT='
for pattern in /dev/io-nme /dev/io-media\* /dev/screen /dev/screen/\* /dev/DisplayManager:0 \
    /dev/name/local/mdev /dev/lmgr\* /dev/layer\* /pps/services/multimedia/renderer \
    /pps/services/multimedia/renderer/context /pps/services/ilm /pps/services/layer\* /pps/services/screen\*
do
    found=0
    for path in $pattern; do
        if test -e "$path" || test -L "$path"; then found=1; ls -ld "$path"; fi
    done
    if test "$found" -eq 0; then echo "MISSING $pattern"; fi
done'
echo '=== DEVICES AND SERVICES NODE hu-omap direct ==='
if output=$(omap_exec sh -c "$DEVICE_SCRIPT" 2>&1); then
    echo "$output"
else
    echo "OMAP_DEVICES_NOT_COLLECTED status=$?"
echo "$output"
fi
if test -d /net/hu-omap; then
    echo '=== MMR PPS DETAILS NODE hu-omap via Qnet ==='
    pps_directory /net/hu-omap/pps/services/multimedia/renderer
    pps_directory /net/hu-omap/pps/services/multimedia/renderer/context
fi
echo '/dev/DisplayManager:0 belongs to Classic NBT and is expected to be absent on Evo.'

for prefix in '' $ROOTS; do
    echo "=== CINEMO FILES ROOT ${prefix:-/} ==="
    for path in /opt/mm/bin/NmeCmdLine /opt/mm/bin/io-nme /opt/mm/bin/io-media-cinemo /opt/mm/bin/Cinemo \
        /opt/sys/bin/NmeCmdLine /opt/sys/bin/io-nme
    do
        file_info "$prefix$path"
    done
    for path in /opt/mm/etc /opt/mm/etc/cinemo /opt/mm/lib /opt/mm/lib/cinemo /opt/sys/lib; do
        show_directory "$prefix$path"
    done
    for name in 'libNme.so*' 'libNmeSDK.so*' 'libNmeBaseClasses.so*' 'libNmeVideoDevice.so*' \
        'libNmeVideoDCE.so*' 'libNmeVideo*.so*' 'libNmeCodec*.so*'
    do
        glob_info "$prefix/opt/mm/lib/$name"
        glob_info "$prefix/opt/mm/lib/cinemo/$name"
    done
    for path in /opt/mm/etc/cinemo/cinemo_classes.xml /opt/mm/lib/cinemo/cinemo_classes.xml \
        /opt/mm/etc/cinemo/io-nme.conf /opt/mm/etc/cinemo/io-media-cinemo.conf /opt/mm/etc/cinemo_options.xml \
        /opt/mm/etc/io-nme.conf /opt/mm/etc/io-media-cinemo.conf
    do
        if test -f "$prefix$path"; then small_text "$prefix$path"; else echo "MISSING $prefix$path"; fi
    done
    if test -n "$GREP"; then
        for path in "$prefix"/opt/mm/etc/cinemo/*.xml "$prefix"/opt/mm/etc/*.xml "$prefix"/opt/mm/lib/cinemo/*.xml; do
            if test -f "$path"; then
                echo "--- CINEMO REGISTRATIONS $path"
                "$GREP" -E 'NmeDeviceScreen|NmeCreateDeviceScreen|NmeCodecDCE|NmeCreateCodecDCE' "$path" 2>&1 ||
                    echo "REGISTRATION_NOT_FOUND $path"
                case "$path" in
                    */cinemo_options.xml)
                        echo "--- CONFIG_VIDEO_DEFAULTS_NOT_LIVE_OPTIONS $path"
                        "$GREP" -E '<HardwareDecode>|<HardwareDeinterlace>|<HardwareMix>|<DeviceID>|<FrameDropThreshold>|<ExtraSurfaces>|<HmiWindowID>|<VideoWindowID>|<SubpictureWindowID>' "$path" 2>&1 ||
                            echo "VIDEO_DEFAULTS_NOT_FOUND $path"
                        ;;
                esac
            fi
        done
    else
        echo 'REGISTRATIONS_NOT_COLLECTED grep_missing'
    fi
done
USE=$(find_tool use)
for prefix in '' $ROOTS; do
    path="$prefix/opt/mm/bin/NmeCmdLine"
    if test -f "$path"; then
        if test -n "$USE"; then run_tool "embedded usage $path" "$USE" "$path"; else echo 'USAGE_NOT_COLLECTED use_missing'; fi
    fi
done

echo '=== IO-NME GLOBAL OPTIONS NODE hu-omap ==='
echo 'NME_OPTIONS_NOT_COLLECTED reason=no_native_GET_only_helper_uploaded_or_executed'
for name in Audio/Enable Video/Enable Video/HardwareDecode Video/HardwareDeinterlace Video/HardwareMix \
    Video/FrameDropThreshold Video/VideoDisplayID Plugin/Audio Plugin/AudioDevice Plugin/AudioRenderer \
    Plugin/Video Plugin/VideoDevice Plugin/VideoRenderer
do
    echo "NOT_COLLECTED io-nme $name"
done

for prefix in '' $ROOTS; do
    echo "=== SCREEN AND LAYER FILES ROOT ${prefix:-/} ==="
    for path in /opt/sys/bin/LayerManagerControl /opt/sys/bin/LayerManagerService; do
        file_info "$prefix$path"
    done
    for name in '/usr/lib/libscreen.so*' '/opt/sys/lib/libscreen.so*' '/opt/mm/lib/libscreen.so*' \
        '/usr/lib/libilm*' '/opt/sys/lib/libilm*' '/opt/sys/lib/libLayerManager*' \
        '/opt/sys/lib/libwal_genivi.cpp-ne.so.2' '/opt/sys/lib/libwal_nvidia.so' '/opt/sys/lib/libKD.so.1'
    do
        glob_info "$prefix$name"
    done
    for path in /etc /opt/mm/etc /opt/sys/etc /var/opt/conn /var/opt/hmi; do
        echo "=== DISPLAY CONFIG SEARCH $prefix$path ==="
        search_configs "$prefix$path"
    done
done
echo '=== LAYERMANAGER READ-ONLY QUERIES NODE hu-omap direct ==='
for query in 'get scene' 'get screen 0x0' 'get surfaces' 'get layers' 'get surface 256' \
    'get surface 1280' 'get surface 1282'
do
    run_tool "LayerManagerControl $query" omap_exec /opt/sys/bin/LayerManagerControl $query
done

for prefix in '' $ROOTS; do
    echo "=== OPTIONAL 007 MMR FILES ROOT ${prefix:-/} absence is normal on 001 ==="
    for path in /opt/conn/bin/carplay/mm-renderer /opt/conn/etc/carplay/mm-renderer.conf \
        /opt/conn/etc/carplay/mm-playlist.conf /opt/conn/lib/carplay/mdev_streamer.so \
        /opt/conn/lib/carplay/ivahd_video_decoder-omap5430-dce3.so /opt/conn/lib/carplay/screen_writer.so \
        /opt/conn/lib/carplay/mmr-track-engine.so /opt/conn/lib/carplay/mmr-mmf-routing.so \
        /opt/conn/lib/carplay/libconn_carplay_video_mmr.so
    do
        file_info "$prefix$path"
    done
    for name in 'libmmrndclient.so*' 'libmmrndcore.so*' 'libmmro-mmf.so*' 'libstrm.so*'; do
        glob_info "$prefix/opt/conn/lib/carplay/$name"
    done
    if test -f "$prefix/opt/conn/etc/carplay/mm-renderer.conf"; then small_text "$prefix/opt/conn/etc/carplay/mm-renderer.conf"; fi
    if test -f "$prefix/opt/conn/etc/carplay/mm-playlist.conf"; then small_text "$prefix/opt/conn/etc/carplay/mm-playlist.conf"; fi
    carplay_ini "$prefix/var/opt/conn/carplay/carplay.ini"
    carplay_ini "$prefix/opt/conn/etc/carplay/carplay.ini"
done

for prefix in '' $ROOTS; do
    echo "=== DSI AND A2I LIBRARIES ROOT ${prefix:-/} ==="
    for path in /opt/sys/lib/libsys_dsi_colibry.gpp.so.8 /opt/sys/lib/libsys_dsi_base.gpp.so.4 \
        /opt/sys/lib/libsys_dsi_servicebroker.gpp.so.4 /opt/sys/lib/libsys_colibry.gpp.so.7 \
        /opt/sys/lib/libsys_colibry_net.gpp.so.7 /opt/sys/lib/libsys_dsi_trace.gpp.so.6 \
        /opt/sys/lib/libsys_trace_clienttrace.gpp.so.7 /opt/mm/lib/liba2i_client.so \
        /opt/mm/lib/cinemo/liba2i_client.so
    do
        file_info "$prefix$path"
    done
done
echo '=== COLLECTION COMPLETE ==='
echo 'Keep this inventory local. Redact VINs, serial numbers, MAC addresses and Wi-Fi credentials before sharing.'
