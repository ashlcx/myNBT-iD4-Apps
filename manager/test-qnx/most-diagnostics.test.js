// SPDX-License-Identifier: GPL-3.0-only
// Evo MOST diagnostics commands against real QNX. ARM execution is covered by the ARM QNX emulator.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const { join, resolve } = require('node:path');
const { after, before, test } = require('node:test');
const { createMostDiagnostics } = require('../src/nbt/most-diagnostics');
const { helper } = require('../tools/fake-sport');
const { startMachine } = require('../tools/qnx/machine');

const ROOT = resolve(__dirname, '../..');
const DSI = '/opt/sys/lib/libsys_dsi_colibry.gpp.so.8';
const PROBE = '/dev/shmem/nbt_most_probe';
let machine;
let payload;
let probe;

before(async () => {
  payload = await fs.mkdtemp(join(os.tmpdir(), 'nbt-most-qnx-'));
  await fs.mkdir(join(payload, 'most-probe'), { recursive: true });
  probe = helper('nbt_most_probe', 'NBT_MOST_PROBE\0nbt_most_probe\0', {
    machine: 40,
    libraries: ['libstdc++.so.6', 'libm.so.2', 'libc.so.3'],
    symbols: ['dlopen', 'dlsym', 'clock_gettime'],
  });
  await fs.writeFile(join(payload, 'most-probe/nbt_most_probe'), probe);
  machine = await startMachine(join(ROOT, 'build/qnx/most-diagnostics'));
});

after(async () => {
  machine?.stop();
  await fs.rm(payload, { recursive: true, force: true });
});

async function run(command, stdin) {
  const result = await machine.session.execute(command, {
    stdin: stdin === undefined ? undefined : Buffer.from(stdin),
    check: false,
  });
  assert.equal(result.code, 0, `${command}\n${result.stderr}`);
  return result;
}

test('missing or different DSI refuses before writing to QNX', async () => {
  await run("rm -f '/dev/shmem/nbt_most_probe' '/dev/shmem/nbt_most_probe.tmp'");
  await assert.rejects(createMostDiagnostics(payload).start(machine.session),
    /MOST diagnostic library is not a supported build/);
  for (const path of [`${PROBE}.tmp`, PROBE]) {
    const result = await machine.session.execute(`test ! -f '${path}'`, { check: false });
    assert.equal(result.code, 0, path);
  }
});

test('matching DSI permits upload, permissions, rename and a streaming exec result', async () => {
  const dsi = 'QNX test DSI library\n';
  const hash = crypto.createHash('sha256').update(dsi).digest('hex');
  await run('mkdir -p /opt/sys/lib');
  await run(`cat > '${DSI}'`, dsi);
  const diagnostics = createMostDiagnostics(payload, { dsiHash: hash });
  const running = await diagnostics.start(machine.session);
  const result = await running.done;
  assert.notEqual(result.code, 0, 'an ARM executable must not run on the x86 QNX test machine');
  const uploaded = await run(`cat '${PROBE}'`);
  assert.deepEqual(uploaded.stdout, probe);
  assert.equal(uploaded.stderr.toString(), '');
  await run(`test -x '${PROBE}'`);
  await running.stop();

  const sleeping = machine.session.start('sleep 30');
  await new Promise(resolve => setImmediate(resolve));
  await sleeping.stop();
  assert.notEqual((await sleeping.done).code, 0);
  await run(`rm -f '${DSI}' '${PROBE}'`);
});
