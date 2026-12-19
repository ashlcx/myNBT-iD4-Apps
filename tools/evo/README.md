# NBT Evo inventory

This standalone collector identifies the HMI layout and framework libraries on an NBT Evo. It does not install anything,
change mounts, stop processes or restart the head unit. Evo apps are not supported yet.

## Collect the inventory

Run from the repository root, replacing `EVO_IP` with the head unit's address:

```sh
mkdir -p local
ssh root@EVO_IP 'sh -s' < tools/evo/inventory.sh > local/evo-inventory.txt
```

For a single-command run with the unit's public root password, use the wrapper (Bash, OpenSSH and `setsid` required):

```sh
./tools/evo/collect.sh root@EVO_IP
```

It defaults to the `root@nbt-evo` SSH alias when no host is given, uses OpenSSH askpass instead of `sshpass`, and leaves host-key
checking enabled. Output goes to `local/evo-inventory.txt`.

Provide `local/evo-inventory.txt` together with the `NBTevo_...` version shown on the navigation system's software-version
screen. Check any diagnostic output for private information before sharing it.

## Copy the framework libraries

The inventory prints every framework library it finds. Set `HMI` to the directory containing both libraries, then copy them
without uploading anything to the head unit:

```sh
mkdir -p local/evo-hmi-libs
HMI=/net/hu-omap/opt/hmi/ID5/lib

ssh root@EVO_IP "cat $HMI/libAppFramework.A.so" > local/evo-hmi-libs/libAppFramework.A.so
ssh root@EVO_IP "cat $HMI/libCoreFramework.A.so" > local/evo-hmi-libs/libCoreFramework.A.so
```

For a unit that reports the Classic location instead, use `HMI=/opt/hmi/lib`. For the ID4 layout behind `hu-omap`, use
`HMI=/net/hu-omap/opt/hmi/ID4/lib`; the explicit remote path avoids resolving its absolute `lib` symlink on `hu-jacinto`.
Keep the libraries and inventory in `local/`; it is git-ignored because BMW/QNX binaries and private diagnostic data must not be committed.

## Test

`npm run test:qnx` runs the collector against QNX 6.5 with present, absent and empty paths. The emulator setup is described
in [the Manager's guide](../../manager/README.md#test-on-real-qnx).
