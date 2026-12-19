// SPDX-License-Identifier: GPL-3.0-only
// minimal in-memory reader ELF and zip fixtures for the Sport page package checks
const base = 0x8048000;

function segment(data, index, type, start, size, flags) {
  const values = [type, start, base + start, base + start, size, size, flags, 1];
  values.forEach((value, i) => data.writeUInt32LE(value, 52 + index * 32 + i * 4));
}

// marks are the strings the program carries; a reader carries the names of its app's RAM files
function helper(prefix = 'boost-sport', marks = prefix + '-want\0' + prefix + '-did\0', options = {}) {
  const { machine = 3, libraries = ['libc.so.3', 'libcpp.so.4', 'libm.so.2'],
    symbols = ['dlsym', 'clock_gettime', 'fcntl'] } = options;
  const data = Buffer.alloc(632);
  Buffer.from([0x7f, 69, 76, 70, 1, 1, 1]).copy(data);
  data.writeUInt16LE(2, 16);
  data.writeUInt16LE(machine, 18);
  data.writeUInt32LE(1, 20);
  data.writeUInt32LE(base + 400, 24);
  data.writeUInt32LE(52, 28);
  data.writeUInt32LE(512, 32);
  [52, 32, 3, 40, 3, 0].forEach((value, i) => data.writeUInt16LE(value, 40 + i * 2));
  segment(data, 0, 1, 0, 512, 5);
  segment(data, 1, 3, 160, data.write('/usr/lib/ldqnx.so.2\0', 160), 4);
  segment(data, 2, 2, 200, 48, 4);
  let length = 1;
  for (const [i, library] of libraries.entries()) {
    data.writeUInt32LE(1, 200 + i * 8);
    data.writeUInt32LE(length, 204 + i * 8);
    length += data.write(library + '\0', 260 + length);
  }
  for (const [i, symbol] of symbols.entries()) {
    const position = 416 + (i + 1) * 16;
    data.writeUInt32LE(length, position);
    data[position + 12] = 0x12;
    length += data.write(symbol + '\0', 260 + length);
  }
  data.writeUInt32LE(11, 552 + 4);
  data.writeUInt32LE(416, 552 + 16);
  data.writeUInt32LE(64, 552 + 20);
  data.writeUInt32LE(2, 552 + 24);
  data.writeUInt32LE(16, 552 + 36);
  data.writeUInt32LE(3, 592 + 4);
  data.writeUInt32LE(260, 592 + 16);
  data.writeUInt32LE(length, 592 + 20);
  const end = 200 + libraries.length * 8;
  [5, base + 260, 10, length].forEach((value, i) => data.writeUInt32LE(value, end + i * 4));
  data.write(marks, 350);
  return data;
}

// a stored, uncompressed zip archive
function zip(files) {
  const { crc32 } = require('node:zlib');
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    [crc32(data), data.length, data.length].forEach((value, i) => local.writeUInt32LE(value, 14 + i * 4));
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50);
    local.copy(entry, 16, 14, 30);
    entry.writeUInt32LE(offset, 42);
    parts.push(local, Buffer.from(name), data);
    directory.push(entry, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(directory.length / 2, 8);
  end.writeUInt16LE(directory.length / 2, 10);
  end.writeUInt32LE(Buffer.concat(directory).length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...directory, end]);
}

module.exports = { helper, zip };
