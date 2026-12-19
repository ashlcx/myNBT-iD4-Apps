// SPDX-License-Identifier: GPL-3.0-only
// the standalone Evo collector against real QNX commands and filesystem responses
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { after, before, test } = require('node:test');
const { startMachine } = require('../tools/qnx/machine');

const ROOT = resolve(__dirname, '../..');
let machine;

before(async () => {
  const folder = join(ROOT, 'build/qnx/evo-inventory');
  await fs.rm(folder, { recursive: true, force: true });
  machine = await startMachine(folder);
});
after(() => machine?.stop());

async function run(command, stdin = '') {
  const result = await machine.session.execute(command, { stdin: Buffer.from(stdin), check: false });
  assert.equal(result.code, 0, `${command}\n${result.stderr}`);
  assert.equal(result.stderr.toString(), '', command);
  return result.stdout.toString();
}

test('existing, absent and empty HMI paths produce a clean read-only inventory', async () => {
  await run('mkdir -p /opt/hmi/ID4/lib /opt/hmi/ID5/lib /opt/hmi/ID5/data/ro/Plugins /var/opt/hmi/data/ID5/Plugins');
  await run('mkdir -p /net/hu-omap/fs/sda0/opt/hmi/ID4/lib');
  await run("cat > '/opt/hmi/ID4/lib/libAppFramework.A.so'", 'app framework\n');
  await run("cat > '/opt/hmi/ID4/lib/libCoreFramework.A.so'", 'core framework\n');
  await run("cat > '/opt/hmi/ID5/lib/libAppFramework.A.so'", 'app framework\n');
  await run("cat > '/opt/hmi/ID5/lib/libCoreFramework.A.so'", 'core framework\n');
  await run("cat > '/net/hu-omap/fs/sda0/opt/hmi/ID4/lib/libAppFramework.A.so'", 'app framework\n');
  await run("cat > '/net/hu-omap/fs/sda0/opt/hmi/ID4/lib/libCoreFramework.A.so'", 'core framework\n');

  const script = await fs.readFile(join(ROOT, 'tools/evo/inventory.sh'), 'utf8');
  const output = await run('sh -s', script);

  assert.match(output, /=== SYSTEM ===\nQNX /);
  assert.match(output, /--- \/opt\/hmi\/ID4\n/);
  assert.match(output, /[0-9]+ 14 \/opt\/hmi\/ID4\/lib\/libAppFramework\.A\.so/);
  assert.match(output, /[0-9]+ 15 \/opt\/hmi\/ID4\/lib\/libCoreFramework\.A\.so/);
  assert.match(output, /--- \/opt\/hmi\/ID5\n/);
  assert.match(output, /[0-9]+ 14 \/opt\/hmi\/ID5\/lib\/libAppFramework\.A\.so/);
  assert.match(output, /[0-9]+ 15 \/opt\/hmi\/ID5\/lib\/libCoreFramework\.A\.so/);
  assert.match(output, /--- \/opt\/hmi\/ID5\/data\/ro\/Plugins\n/);
  assert.match(output, /--- \/net\/hu-omap\/fs\/sda0\/opt\/hmi\/ID4\n/);
  assert.match(output, /[0-9]+ 14 \/net\/hu-omap\/fs\/sda0\/opt\/hmi\/ID4\/lib\/libAppFramework\.A\.so/);
  assert.match(output, /[0-9]+ 15 \/net\/hu-omap\/fs\/sda0\/opt\/hmi\/ID4\/lib\/libCoreFramework\.A\.so/);
  assert.match(output, /=== DISPLAY ===\n/);
});
