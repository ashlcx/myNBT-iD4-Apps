// SPDX-License-Identifier: GPL-3.0-only
// The read-only video inventory must finish on stock QNX when every optional Evo service is absent.
const assert = require('node:assert/strict');
const { join, resolve } = require('node:path');
const { after, before, test } = require('node:test');
const { createVideoInventory } = require('../src/nbt/video-inventory');
const { startMachine } = require('../tools/qnx/machine');

const ROOT = resolve(__dirname, '../..');
let machine;

before(async () => {
  const folder = join(ROOT, 'build/qnx/video-inventory');
  machine = await startMachine(folder);
});
after(() => machine?.stop());

test('missing OMAP, Cinemo, MMR and LayerManager support does not abort collection', async () => {
  const inventory = createVideoInventory({ root: ROOT });
  const chunks = [];
  const process = await inventory.start(machine.session, chunk => chunks.push(chunk.toString()));
  const result = await process.done;
  const output = chunks.join('');
  assert.equal(result.code, 0, output);
  assert.match(output, /=== SYSTEM ===/);
  assert.match(output, /=== ANDROID AUTO VIDEO INVENTORY ===/);
  assert.match(output, /=== COMMAND ENVIRONMENT LOCAL ===/);
  assert.match(output, /COMMAND ls /);
  assert.match(output, /--- pidin arguments local/);
  assert.doesNotMatch(output, /invalid shorthand/);
  assert.match(output, /OMAP_EXEC_NOT_COLLECTED/);
  assert.match(output, /NME_OPTIONS_NOT_COLLECTED/);
  assert.match(output, /NOT_COLLECTED io-nme Video\/HardwareDecode/);
  assert.match(output, /MISSING \/opt\/mm\/bin\/NmeCmdLine/);
  assert.match(output, /=== COLLECTION COMPLETE ===/);
  assert.doesNotMatch(output, /sh: .*(not found|cannot execute)/);
});
