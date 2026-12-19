// SPDX-License-Identifier: GPL-3.0-only
// live SSH output stays unbuffered and Stop signals only its own channel
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { start } = require('#nbt/ssh-exec');

test('stream command output and terminate the remote process', async () => {
  const stream = new EventEmitter();
  stream.stderr = new EventEmitter();
  stream.end = () => {};
  stream.close = () => stream.emit('close', -1);
  const signals = [];
  stream.signal = signal => {
    signals.push(signal);
    stream.emit('exit', 0);
    stream.emit('close', 0);
  };
  const client = { exec: (command, callback) => callback(null, stream) };
  const chunks = [];
  const process = await start(client, 'probe --raw', chunk => chunks.push(chunk.toString()));
  stream.emit('data', Buffer.from('out\n'));
  stream.stderr.emit('data', Buffer.from('err\n'));
  process.stop();
  process.stop();
  assert.deepEqual(await process.done, { code: 0 });
  assert.deepEqual(chunks, ['out\n', 'err\n']);
  assert.deepEqual(signals, ['TERM']);
});

test('a streaming command can receive a script on standard input', async () => {
  const stream = new EventEmitter();
  stream.stderr = new EventEmitter();
  let input;
  stream.end = value => { input = value; };
  const client = { exec: (_command, callback) => callback(null, stream) };
  const process = await start(client, 'sh -s', undefined, Buffer.from('echo read-only\n'));
  assert.equal(input.toString(), 'echo read-only\n');
  stream.emit('close', 0);
  assert.deepEqual(await process.done, { code: 0 });
});

test('an SSH channel error is reported before startup', async () => {
  const client = { exec: (_command, callback) => callback(new Error('refused')) };
  await assert.rejects(start(client, 'probe', () => {}), /SSH error: refused/);
});

test('a closed stream has no synthetic failure status and cannot be signaled again', async () => {
  const stream = new EventEmitter();
  stream.stderr = new EventEmitter();
  stream.end = () => {};
  let signals = 0;
  stream.signal = () => { signals += 1; };
  const client = { exec: (_command, callback) => callback(null, stream) };
  const process = await start(client, 'probe');
  stream.emit('close');
  assert.deepEqual(await process.done, { code: null });
  process.stop();
  assert.equal(signals, 0);
});
