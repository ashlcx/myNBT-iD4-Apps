// SPDX-License-Identifier: GPL-3.0-only
// upload and run the Evo MOST observer only with the audited DSI library
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { InstallError } = require('./errors');
const { validateHelpers } = require('./qnx-program');

const DSI_SHA256 = '85c87c9ef51b29d3540ac695f250c8869ecb69155784d14309fac8714b4a8cfb';
const DSI_PATHS = [
  '/opt/sys/lib/libsys_dsi_colibry.gpp.so.8',
  '/fs/sda0/opt/sys/lib/libsys_dsi_colibry.gpp.so.8',
  '/fs/sda0/repository/istep/opt/sys/lib/libsys_dsi_colibry.gpp.so.8',
  '/net/hu-omap/fs/sda0/opt/sys/lib/libsys_dsi_colibry.gpp.so.8',
  '/net/hu-omap/fs/sda0/repository/istep/opt/sys/lib/libsys_dsi_colibry.gpp.so.8',
];
const PROGRAM = '/dev/shmem/nbt_most_probe';
const CONTRACT = {
  machine: 40,
  libraries: ['libstdc++.so.6', 'libm.so.2', 'libc.so.3'],
  imports: ['dlopen', 'dlsym', 'clock_gettime'],
  marks: ['NBT_MOST_PROBE', 'nbt_most_probe'],
};

function createMostDiagnostics(payload, { dsiHash = DSI_SHA256 } = {}) {
  const file = join(payload, 'most-probe', 'nbt_most_probe');

  async function auditedLibrary(session) {
    let mismatch = false;
    for (const path of DSI_PATHS) {
      const { code, stdout } = await session.execute("cat '" + path + "'", { timeout: 20, maxOutput: 400000 });
      if (code !== 0) continue;
      const digest = createHash('sha256').update(stdout).digest('hex');
      if (digest === dsiHash) return path;
      mismatch = true;
    }
    throw new InstallError(mismatch ?
      'The Evo DSI library does not match the audited NBTevo_3D1511 build. The probe was not started.' :
      'The audited Evo gpp DSI library was not found. The probe was not started.');
  }

  return {
    available: () => existsSync(file),
    async start(session, { raw = false, onData = () => {}, log = () => {} } = {}) {
      if (typeof raw !== 'boolean') throw new InstallError('Invalid MOST diagnostics option.');
      if (!this.available()) throw new InstallError('The MOST probe is not bundled. Run tools/evo/build_most_probe.py.');
      const data = await fs.readFile(file);
      validateHelpers({ nbt_most_probe: data }, { nbt_most_probe: CONTRACT });
      log('Checking the Evo DSI library ...');
      const library = await auditedLibrary(session);
      log('DSI library matched: ' + library);
      await session.execute("cat > '" + PROGRAM + ".tmp'", { stdin: data, timeout: 30, check: true });
      await session.execute("chmod 700 '" + PROGRAM + ".tmp' && mv '" + PROGRAM + ".tmp' '" + PROGRAM + "'",
        { timeout: 20, check: true });
      log('Starting MOST diagnostics' + (raw ? ' with raw DSI events' : '') + ' ...');
      return session.start("NBT_DSI_LIB='" + library + "' '" + PROGRAM + "'" + (raw ? ' --raw' : ''), onData);
    },
  };
}

module.exports = { createMostDiagnostics, DSI_PATHS, DSI_SHA256, PROGRAM };
