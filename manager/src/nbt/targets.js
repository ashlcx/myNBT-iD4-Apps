// SPDX-License-Identifier: GPL-3.0-only
// head-unit choices shared by the connection form and the installer session
const { InstallError } = require('./errors');

const TARGETS = [
  { id: 'nbt', label: 'NBT (iDrive 4, x86)', short: 'NBT' },
  { id: 'nbt-evo-id4', label: 'NBT Evo (iDrive 4, ARMv7)', short: 'NBT Evo' },
];

function headUnitTarget(id = 'nbt') {
  const selected = TARGETS.find(target => target.id === id);
  if (!selected) throw new InstallError('Unknown head unit target.');
  return selected;
}

function supports(app, target) {
  return (app.targets ?? ['nbt']).includes(target);
}

module.exports = { TARGETS, headUnitTarget, supports };
