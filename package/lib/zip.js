import { crc32 as fast, deflateRawSync, inflateRawSync } from "node:zlib";

/** Just enough ZIP for a .brain file, so that this package needs nothing else. */
let table; const slow = (b) => { table ??= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }); let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const crc = fast ?? slow;                                    // Node has its own since 20.15
export const isZip = (b) => b.length > 3 && b.readUInt32LE(0) === 0x04034b50;

/** Name -> a function that gives the bytes. Nothing is unpacked before somebody asks for it. */
export function unzip(b, most = 512 << 20) {
  const bad = (why) => { throw new Error(`This file is damaged: ${why}.`); };
  let e = b.length - 22; while (e >= Math.max(0, b.length - 65557) && b.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0 || b.readUInt32LE(e) !== 0x06054b50) bad("the list of what is in it is missing");
  const out = new Map(); let at = b.readUInt32LE(e + 16);
  for (let n = b.readUInt16LE(e + 10); n > 0; n--) {
    if (at + 46 > b.length || b.readUInt32LE(at) !== 0x02014b50) bad("the list of what is in it is broken");
    const flags = b.readUInt16LE(at + 8), how = b.readUInt16LE(at + 10), sum = b.readUInt32LE(at + 16), packed = b.readUInt32LE(at + 20), size = b.readUInt32LE(at + 24), l = b.readUInt16LE(at + 28), from = b.readUInt32LE(at + 42), name = b.toString("utf8", at + 46, at + 46 + l);
    at += 46 + l + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
    out.set(name, () => {
      if (flags & 1) bad(`${name} has a password`); if (size > most) bad(`${name} is too large`); if (from + 30 > b.length || b.readUInt32LE(from) !== 0x04034b50) bad(`${name} is not where it should be`);
      const start = from + 30 + b.readUInt16LE(from + 26) + b.readUInt16LE(from + 28), raw = b.subarray(start, start + packed); let data;
      if (how === 0) data = raw; else if (how === 8) try { data = inflateRawSync(raw, { maxOutputLength: Math.max(1, size) }); } catch { bad(`${name} cannot be unpacked`); } else bad(`${name} is packed in a way this program does not know`);
      if (data.length !== size || crc(data) !== sum) bad(`${name} has changed`);
      return data;
    });
  }
  return out;
}

/** Packs text smaller, and leaves pictures and sound as they are, because they are packed already. */
export function zip(files) {
  const parts = [], list = []; let at = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name), small = /\.(json|txt|md|csv|svg)$/i.test(name) ? deflateRawSync(data) : data, how = small.length < data.length ? 8 : 0, body = how ? small : data, sum = crc(data);
    const h = Buffer.alloc(30), c = Buffer.alloc(46); h.writeUInt32LE(0x04034b50, 0); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4);
    for (const [b, i] of [[h, 4], [c, 6]]) { b.writeUInt16LE(20, i); b.writeUInt16LE(0x800, i + 2); b.writeUInt16LE(how, i + 4); b.writeUInt16LE(0x21, i + 8); b.writeUInt32LE(sum, i + 10); b.writeUInt32LE(body.length, i + 14); b.writeUInt32LE(data.length, i + 18); b.writeUInt16LE(n.length, i + 22); }
    c.writeUInt32LE(at, 42); parts.push(h, n, body); list.push(c, n); at += 30 + n.length + body.length;
  }
  if (at > 0xfffffffe || files.length > 65000) throw new Error("This is too much for one file.");
  const end = Buffer.alloc(22), dir = Buffer.concat(list); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}
