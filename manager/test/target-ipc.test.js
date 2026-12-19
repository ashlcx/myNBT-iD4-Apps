// SPDX-License-Identifier: GPL-3.0-only
// A selected head-unit type is a session boundary, not just a catalog filter.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { test } = require('node:test');
const { InstallError } = require('#nbt/errors');
const { headUnitTarget, supports } = require('#nbt/targets');

const handlers = new Map();
require.cache[require.resolve('electron')] = { loaded: true, exports: {
  ipcMain: { handle: (channel, run) => handlers.set(channel, run) },
  shell: { openExternal: async () => {} } } };
const { registerHandlers } = require('#main/ipc');

const frame = {};
const event = { senderFrame: frame, sender: { mainFrame: frame, isDestroyed: () => false, send() {} } };
const call = (channel, args) => handlers.get('installer:' + channel)(event, args);
const connection = { host: '192.0.2.1', port: 22, user: 'root', password: '', localAddress: '' };

function app(id, targets, checks) {
  return { id, targets, name: id, settingsFields: null, fileCount: 0, remote: () => ({
    status: async () => { checks.push(id); return { installed: false }; },
  }) };
}

async function setup(t, entries, more = {}) {
  const userData = await fs.mkdtemp(join(tmpdir(), 'mynbt-targets-'));
  t.after(() => fs.rm(userData, { recursive: true, force: true }));
  let connections = 0;
  let restarts = 0;
  const videoInventory = { available: () => false };
  registerHandlers({ root: resolve(__dirname, '../..'), payload: '', userData,
    apps: new Map(entries.map(entry => [entry.id, entry])), downloads: {}, updates: null,
    connectHeadUnit: async () => { connections += 1; return { close() {} }; },
    manage: (_app, remote) => ({ status: () => remote.status() }),
    restart: async () => { restarts += 1; }, videoInventory, ...more });
  return { connections: () => connections, restarts: () => restarts };
}

test('target declarations default existing apps to Classic NBT', () => {
  assert.equal(headUnitTarget().id, 'nbt');
  assert.equal(headUnitTarget('nbt-evo-id4').short, 'NBT Evo');
  assert.throws(() => headUnitTarget('other'), InstallError);
  assert.equal(supports({}, 'nbt'), true);
  assert.equal(supports({}, 'nbt-evo-id4'), false);
});

test('the catalog carries targets and an unavailable target never opens SSH', async t => {
  const checks = [];
  const state = await setup(t, [app('classic', ['nbt'], checks)]);
  const initial = await call('initialize');
  assert.equal(initial.value.targets.length, 2);
  assert.deepEqual(initial.value.apps[0].targets, ['nbt']);
  const result = await call('connect', { ...connection, target: 'nbt-evo-id4' });
  assert.match(result.error, /no apps for NBT Evo/);
  assert.equal(state.connections(), 0);
  assert.deepEqual(checks, []);
});

test('a default NBT connection filters apps and rejects a cross-target operation', async t => {
  const checks = [];
  await setup(t, [app('classic', ['nbt'], checks), app('evo', ['nbt-evo-id4'], checks)]);
  const result = await call('connect', connection);
  assert.deepEqual(Object.keys(result.value), ['classic']);
  assert.deepEqual(checks, ['classic']);
  assert.match((await call('operate', { id: 'evo', operation: 'install' })).error,
    /not available for the connected head unit/);
  await call('disconnect');
});

test('an Evo-capable build still refuses the unverified restart workflow', async t => {
  const checks = [];
  const state = await setup(t, [app('classic', ['nbt'], checks), app('evo', ['nbt-evo-id4'], checks)]);
  const result = await call('connect', { ...connection, target: 'nbt-evo-id4' });
  assert.deepEqual(Object.keys(result.value), ['evo']);
  assert.deepEqual(checks, ['evo']);
  assert.match((await call('restart')).error, /not available for this head unit target/);
  assert.equal(state.restarts(), 0);
  await call('disconnect');
});

test('an Evo diagnostics-only session starts and stops its probe', async t => {
  const checks = [];
  let raw;
  let stops = 0;
  let finish;
  const diagnostics = {
    available: () => true,
    start: async (_session, options) => {
      raw = options.raw;
      return { done: new Promise(resolve => { finish = resolve; }), stop: () => { stops += 1; finish({ code: 0 }); } };
    },
  };
  await setup(t, [app('classic', ['nbt'], checks)], { diagnostics });
  assert.equal((await call('initialize')).value.mostDiagnostics, true);
  const connected = await call('connect', { ...connection, target: 'nbt-evo-id4' });
  assert.deepEqual(connected.value, {});
  assert.deepEqual(checks, []);
  assert.equal((await call('most-start', { raw: true })).error, undefined);
  assert.equal(raw, true);
  assert.equal((await call('most-start', { raw: false })).error, 'MOST diagnostics are already running.');
  await call('most-stop');
  assert.equal(stops, 1);
  await call('most-start', { raw: false });
  await call('disconnect');
  assert.equal(stops, 2);
});

test('an Evo video inventory streams, stops and disconnects cleanly', async t => {
  let stops = 0;
  let finish;
  const videoInventory = {
    available: () => true,
    start: async () => ({
      done: new Promise(resolve => { finish = resolve; }),
      stop: () => { stops += 1; finish({ code: null }); },
    }),
  };
  await setup(t, [], { videoInventory });
  assert.equal((await call('initialize')).value.videoInventory, true);
  assert.deepEqual((await call('connect', { ...connection, target: 'nbt-evo-id4' })).value, {});
  assert.equal((await call('video-start')).error, undefined);
  assert.equal((await call('video-start')).error, 'The video inventory is already running.');
  await call('video-stop');
  assert.equal(stops, 1);
  await call('video-start');
  await call('disconnect');
  assert.equal(stops, 2);
});

test('diagnostic log input is bounded before opening a save dialog', async t => {
  await setup(t, [], {
    diagnostics: { available: () => true },
    videoInventory: { available: () => true },
  });
  for (const log of ['', null, {}, 'x'.repeat(200001)]) {
    assert.match((await call('most-save', log)).error, /Invalid diagnostic log/);
  }
  for (const log of ['', null, {}, 'x'.repeat(4000001)]) {
    assert.match((await call('video-save', log)).error, /Invalid video inventory/);
  }
});
