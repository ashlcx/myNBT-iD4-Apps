// SPDX-License-Identifier: GPL-3.0-only
// the observer is uploaded only after its ARM layout and the unit's DSI bytes match
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { createMostDiagnostics, DSI_PATHS, PROGRAM } = require('#nbt/most-diagnostics');
const { helper } = require('#tools/fake-sport');

function executable(machine = 40) {
  return helper('nbt_most_probe', 'NBT_MOST_PROBE\0nbt_most_probe\0', {
    machine,
    libraries: ['libstdc++.so.6', 'libm.so.2', 'libc.so.3'],
    symbols: ['dlopen', 'dlsym', 'clock_gettime'],
  });
}

async function setup(t, bytes = executable()) {
  const root = await fs.mkdtemp(join(tmpdir(), 'mynbt-most-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(join(root, 'most-probe'), { recursive: true });
  await fs.writeFile(join(root, 'most-probe', 'nbt_most_probe'), bytes);
  return root;
}

function session(dsi, { tools = true } = {}) {
  const commands = [];
  return {
    commands,
    starts: [],
    async execute(command, options) {
      commands.push({ command, options });
      if (command.startsWith('for name in chmod mv')) {
        const paths = tools ? 'chmod=/proc/boot/chmod\nmv=/proc/boot/mv\n' : '';
        return { code: 0, stdout: Buffer.from(paths) };
      }
      if (command.startsWith('cat ')) return { code: 0, stdout: dsi };
      return { code: 0, stdout: Buffer.alloc(0) };
    },
    async start(command, onData) {
      this.starts.push({ command, onData });
      return { done: Promise.resolve({ code: 0 }), stop() {} };
    },
  };
}

test('a matching DSI library gates upload and raw streaming', async t => {
  const payload = await setup(t);
  const dsi = Buffer.from('audited test DSI');
  const remote = session(dsi);
  const tool = createMostDiagnostics(payload, { dsiHash: createHash('sha256').update(dsi).digest('hex') });
  const lines = [];
  const handle = await tool.start(remote, { raw: true, onData() {}, log: line => lines.push(line) });
  assert.ok(handle.done);
  assert.equal(remote.commands[0].command, "cat '" + DSI_PATHS[0] + "'");
  assert.match(remote.commands[1].command, /^for name in chmod mv/);
  assert.equal(remote.commands[2].command, "cat > '" + PROGRAM + ".tmp'");
  assert.deepEqual(remote.commands[2].options.stdin, executable());
  assert.equal(remote.commands[3].command,
    "'/proc/boot/chmod' 700 '" + PROGRAM + ".tmp' && '/proc/boot/mv' '" + PROGRAM + ".tmp' '" + PROGRAM + "'");
  assert.equal(remote.starts[0].command,
    "NBT_DSI_LIB='" + DSI_PATHS[0] + "' '" + PROGRAM + "' --raw");
  assert.ok(lines.some(line => line.includes('DSI library matched')));
});

test('missing QNX chmod or mv refuses before upload', async t => {
  const payload = await setup(t);
  const dsi = Buffer.from('audited test DSI');
  const remote = session(dsi, { tools: false });
  const tool = createMostDiagnostics(payload, { dsiHash: createHash('sha256').update(dsi).digest('hex') });
  await assert.rejects(tool.start(remote), /chmod or mv is unavailable/);
  assert.equal(remote.commands.length, 2);
  assert.ok(remote.commands.every(({ command }) => !command.startsWith('cat >')));
  assert.equal(remote.starts.length, 0);
});

test('a different DSI library is read-only and refuses to run', async t => {
  const payload = await setup(t);
  const remote = session(Buffer.from('different firmware'));
  const tool = createMostDiagnostics(payload);
  await assert.rejects(tool.start(remote, { raw: false, onData() {}, log() {} }), /does not match/);
  assert.equal(remote.commands.length, DSI_PATHS.length);
  assert.ok(remote.commands.every(({ command }) => command.startsWith('cat ')));
  assert.equal(remote.starts.length, 0);
});

test('a non-ARM or missing bundled probe never reaches SSH', async t => {
  const payload = await setup(t, executable(3));
  const remote = session(Buffer.alloc(0));
  const tool = createMostDiagnostics(payload);
  await assert.rejects(tool.start(remote, { raw: false, onData() {}, log() {} }), /expected an ARM executable/);
  assert.equal(remote.commands.length, 0);
  const empty = createMostDiagnostics(join(payload, 'missing'));
  await assert.rejects(empty.start(remote, { raw: false, onData() {}, log() {} }), /not bundled/);
  assert.equal(remote.commands.length, 0);
});
