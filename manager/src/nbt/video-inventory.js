// SPDX-License-Identifier: GPL-3.0-only
const { existsSync } = require('node:fs');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { InstallError } = require('./errors');

function createVideoInventory({ root = join(__dirname, '../../..') } = {}) {
  const basePath = join(root, 'tools/evo/inventory.sh');
  const videoPath = join(root, 'tools/evo/video-inventory.sh');
  return {
    available: () => existsSync(basePath) && existsSync(videoPath),
    async start(session, onData = () => {}) {
      if (!this.available()) throw new InstallError('The video inventory scripts are not packaged.');
      const [base, video] = await Promise.all([readFile(basePath, 'utf8'), readFile(videoPath, 'utf8')]);
      const script = `(\n${base.replace(/\s*$/, '')}\n)\nprintf 'EXISTING_INVENTORY_EXIT %s\\n' "$?"\n${video}`;
      return session.start('sh -s', onData, Buffer.from(script));
    },
  };
}

module.exports = { createVideoInventory };
