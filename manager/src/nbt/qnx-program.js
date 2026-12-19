// SPDX-License-Identifier: GPL-3.0-only
// QNX executable layout and dependencies of a page's helper programs
const { InstallError } = require('#nbt/errors');

const elf32le = Buffer.from([0x7f, 69, 76, 70, 1, 1, 1]);
const LOAD = 1, DYNAMIC = 2, INTERP = 3;

function requireLayout(condition, reason) {
  if (!condition) throw new Error(reason);
}

function segments(data, machine = 3) {
  const u16 = at => data.readUInt16LE(at);
  const u32 = at => data.readUInt32LE(at);
  requireLayout(data.length >= 52 && data.subarray(0, 7).equals(elf32le), 'expected a 32-bit little-endian ELF');
  requireLayout([3, 40].includes(machine) && u16(16) === 2 && u16(18) === machine && u32(20) === 1 && u16(40) === 52,
    machine === 40 ? 'expected an ARM executable' : 'expected an i386 executable');
  const ph = u32(28), count = u16(44);
  requireLayout(ph >= 52 && u16(42) === 32 && ph + count * 32 <= data.length, 'invalid program headers');
  const sh = u32(32), sections = u16(48);
  requireLayout(sh >= 52 && u16(46) === 40 && sections && sh + sections * 40 <= data.length, 'invalid section table');
  const symbols = [];
  for (let i = sh; i < sh + sections * 40; i += 40) {
    if (u32(i + 4) !== 8) requireLayout(u32(i + 16) + u32(i + 20) <= data.length, 'truncated section');
    if (u32(i + 4) === 11) symbols.push(i);
  }
  requireLayout(symbols.length === 1, 'expected a dynamic symbol table');
  const headers = [];
  for (let i = ph; i < ph + count * 32; i += 32) {
    const type = u32(i), start = u32(i + 4), addr = u32(i + 8), size = u32(i + 16);
    requireLayout(start + size <= data.length, 'truncated program segment');
    if (type === LOAD) requireLayout(size <= u32(i + 20), 'invalid segment size');
    headers.push({ type, start, addr, size, flags: u32(i + 24) });
  }
  const loads = headers.filter(h => h.type === LOAD);
  const entry = u32(24);
  requireLayout(entry && loads.some(h => (h.flags & 1) && entry >= h.addr && entry < h.addr + h.size),
    'entry point outside executable code');
  const interp = headers.filter(h => h.type === INTERP);
  const dynamic = headers.filter(h => h.type === DYNAMIC);
  requireLayout(interp.length === 1 && dynamic.length === 1, 'missing or duplicate interpreter or dynamic segment');
  const { start, size } = interp[0];
  const loader = data.toString('latin1', start, start + size);
  requireLayout(/^\/(?:usr\/)?lib\/ldqnx\.so\.2\0$/.test(loader), 'expected the QNX loader');
  return { loads, dynamic: dynamic[0], symbols: symbols[0] };
}

function imports(data, symbols, start, table) {
  const link = data.readUInt32LE(symbols + 24);
  const names = data.readUInt32LE(32) + 40 * link;
  requireLayout(link < data.readUInt16LE(48) && data.readUInt32LE(names + 4) === 3 &&
    data.readUInt32LE(names + 16) === start, 'inconsistent dynamic string table');
  const from = data.readUInt32LE(symbols + 16), size = data.readUInt32LE(symbols + 20);
  requireLayout(data.readUInt32LE(symbols + 36) === 16 && size % 16 === 0, 'invalid symbol table');
  const namesUsed = new Set();
  for (let pos = from; pos < from + size; pos += 16) {
    if (data.readUInt16LE(pos + 14) !== 0 || data[pos + 12] >> 4 !== 1) continue;
    const index = data.readUInt32LE(pos);
    const end = table.indexOf(0, index);
    requireLayout(end > index, 'invalid import name');
    namesUsed.add(table.toString('latin1', index, end));
  }
  return namesUsed;
}

function dependencies(data, { loads, dynamic, symbols }) {
  const offsets = [];
  let strings, size, terminated = false;
  const end = dynamic.start + dynamic.size;
  requireLayout(dynamic.size % 8 === 0, 'invalid dynamic segment size');
  for (let at = dynamic.start; at < end; at += 8) {
    const tag = data.readUInt32LE(at), value = data.readUInt32LE(at + 4);
    if (!tag) { terminated = true; break; }
    if (tag === 1) offsets.push(value);
    if (tag === 5) strings = value;
    if (tag === 10) size = value;
  }
  const segment = loads.find(h => strings >= h.addr && strings + size <= h.addr + h.size);
  requireLayout(terminated && segment && size, 'invalid dynamic string table');
  const start = segment.start + strings - segment.addr;
  const table = data.subarray(start, start + size);
  const libraries = offsets.map(offset => {
    const stop = table.indexOf(0, offset);
    requireLayout(stop > offset, 'invalid library name');
    return table.toString('latin1', offset, stop);
  });
  return { libraries, imports: imports(data, symbols, start, table) };
}

// contracts: program name -> { libraries, imports, marks }; marks are strings the program must contain
function validateHelpers(files, contracts) {
  for (const [file, contract] of Object.entries(contracts)) {
    const data = files[file];
    try {
      requireLayout(Buffer.isBuffer(data), 'missing executable');
      const { libraries, imports } = dependencies(data, segments(data, contract.machine ?? 3));
      requireLayout(libraries.length === contract.libraries.length &&
        contract.libraries.every(name => libraries.includes(name)), 'unexpected runtime libraries');
      requireLayout(contract.imports.every(name => imports.has(name)), 'missing runtime symbols');
      requireLayout(contract.marks.every(mark => data.includes(mark)), 'wrong helper for this app');
    } catch (error) {
      throw new InstallError('Invalid ' + file + ': ' + error.message);
    }
  }
}

module.exports = { validateHelpers };
