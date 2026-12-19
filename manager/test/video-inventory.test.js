// SPDX-License-Identifier: GPL-3.0-only
const assert = require('node:assert/strict');
const { execFile, execFileSync } = require('node:child_process');
const { promisify } = require('node:util');
const { mkdtemp, mkdir, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { test } = require('node:test');
const { createVideoInventory } = require('../src/nbt/video-inventory');

const ROOT = resolve(__dirname, '../..');
const executeFile = promisify(execFile);

test('video inventory streams both visible scripts through one read-only SSH shell', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'myNBT-video-inventory-'));
  try {
    await mkdir(join(folder, 'tools/evo'), { recursive: true });
    await writeFile(join(folder, 'tools/evo/inventory.sh'), 'set -eu\necho base\n');
    await writeFile(join(folder, 'tools/evo/video-inventory.sh'), 'echo video\n');
    let request;
    const session = { start(command, onData, stdin) {
      request = { command, stdin: stdin.toString() };
      onData(Buffer.from('inventory output'));
      return { done: Promise.resolve({ code: 0 }), stop() {} };
    } };
    const chunks = [];
    const inventory = createVideoInventory({ root: folder });
    assert.equal(inventory.available(), true);
    const process = await inventory.start(session, chunk => chunks.push(chunk.toString()));
    assert.equal(await process.done.then(result => result.code), 0);
    assert.equal(request.command, 'sh -s');
    assert.match(request.stdin, /^\(\nset -eu\necho base\n\)\n/);
    assert.match(request.stdin, /EXISTING_INVENTORY_EXIT/);
    assert.match(request.stdin, /\necho video\n$/);
    assert.deepEqual(chunks, ['inventory output']);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('missing inventory scripts fail before opening an SSH channel', async () => {
  const inventory = createVideoInventory({ root: join(tmpdir(), 'myNBT-video-inventory-absent') });
  assert.equal(inventory.available(), false);
  await assert.rejects(() => inventory.start({ start() { assert.fail('SSH must not start'); } }),
    /scripts are not packaged/);
});

test('collector contains no playback, service-control, write or surface-modification command', async () => {
  const script = await readFile(join(ROOT, 'tools/evo/video-inventory.sh'), 'utf8');
  assert.match(script, /NME_OPTIONS_NOT_COLLECTED/);
  assert.doesNotMatch(script, /0x80000501|devctl|NmeCmdLine\s+-[a-z]/i);
  assert.doesNotMatch(script, /LayerManagerControl\s+(set|create|delete|attach|play)\b/i);
  assert.doesNotMatch(script, /(^|[;|&]\s*|\$\()\s*(mount|umount|chmod|chown|rm|mv|cp|kill|slay|shutdown)\s/m);
  const queries = [...script.matchAll(/run_tool "LayerManagerControl ([^"]+)"/g)].map(match => match[1]);
  assert.equal(queries.length, 1); // one loop, with the seven explicit read-only queries in its list
  assert.match(script, /'get scene' 'get screen 0x0' 'get surfaces' 'get layers'/);
  assert.match(script, /'get surface 256'[\s\S]*'get surface 1280' 'get surface 1282'/);
  assert.match(script, /\/opt\/mm\/lib\/cinemo\/cinemo_classes\.xml/);
  assert.match(script, /CONFIG_VIDEO_DEFAULTS_NOT_LIVE_OPTIONS/);
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.build.files.includes('tools/evo/inventory.sh'));
  assert.ok(pkg.build.files.includes('tools/evo/video-inventory.sh'));
});

test('collectors tolerate a reduced command PATH without printf', async () => {
  const base = await readFile(join(ROOT, 'tools/evo/inventory.sh'), 'utf8');
  const videoPath = join(ROOT, 'tools/evo/video-inventory.sh');
  const script = await readFile(videoPath, 'utf8');
  assert.doesNotMatch(base, /\bprintf\b|set -e/);
  assert.doesNotMatch(script, /(^|[;|&]\s*|\$\()\s*printf\s/m);
  assert.match(base, /CKSUM_NOT_COLLECTED/);
  assert.match(base, /for directory in \/proc\/boot \/bin \/usr\/bin/);
  assert.match(base, /\$directory\/cksum/);
  assert.match(script, /command -v/);
  assert.match(script, /for directory in \/proc\/boot \/bin \/usr\/bin/);
  assert.match(script, /pidin arguments/);
  assert.match(script, /-p "\$pid" arguments/);
  assert.match(script, /-p "\$pid" mapinfo/);
  assert.match(script, /-p "\$pid" environment/);
  assert.doesNotMatch(script, /pidin args|-p "\$pid" libs|LM_PRESENT/);
  const { stdout, stderr } = await executeFile('/bin/sh', [videoPath], {
    env: { ...process.env, PATH: '/nonexistent' },
    maxBuffer: 2 * 1024 * 1024,
  });
  assert.match(stdout, /NME_OPTIONS_NOT_COLLECTED/);
  assert.doesNotMatch(stderr, /cannot execute|not found/i);
});

test('pidin environment filtering emits only the six approved variables', async () => {
  const script = await readFile(join(ROOT, 'tools/evo/video-inventory.sh'), 'utf8');
  const start = script.indexOf('selected_environment() {');
  const end = script.indexOf('\npids_for() {', start);
  assert.ok(start >= 0 && end > start);
  const input = '12345 proc/boot/HmiMain3D PATH=/private LD_LIBRARY_PATH=/opt/sys/lib '
    + 'SECRET=do-not-print SCREEN_ROOT=/screen GRAPHICS_ROOT=/graphics MM_INIT=mm '
    + 'LM_INTERFACE=lm ILM_INTERFACE=ilm LD_LIBRARY_PATH_EXTRA=/also-private';
  const stdout = execFileSync('/bin/sh', ['-c', script.slice(start, end) + '\nselected_environment "$PIDIN_ENV"\n'], {
    encoding: 'utf8',
    env: { ...process.env, PATH: '/nonexistent', PIDIN_ENV: input },
  });
  assert.equal(stdout, 'LD_LIBRARY_PATH=/opt/sys/lib\nSCREEN_ROOT=/screen\nGRAPHICS_ROOT=/graphics\n'
    + 'MM_INIT=mm\nLM_INTERFACE=lm\nILM_INTERFACE=ilm\n');
});
