import { createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/** A locked .brain file. Nothing here is of our own making: the key comes from the password with scrypt (RFC 7914), and the file is
    encrypted with AES-256-GCM, both from Node itself. The file is one line of JSON that says how, and then the encrypted bytes.
    That line is protected too: if one letter of it changes, the file does not open. */
export const LOCKED = "recap.brain.locked/1";
const START = Buffer.from(`{"format":"${LOCKED}"`), HOW = { kdf: "scrypt", n: 1 << 17, r: 8, p: 1 }, SHORTEST = 10;
export class Locked extends Error { constructor(m = "This file is locked. It needs its password.") { super(m); this.code = "LOCKED"; } }

export const isLocked = (b) => b.length > START.length && b.subarray(0, START.length).equals(START);
export function goodPassword(p) { if (typeof p !== "string" || p.length < SHORTEST) throw new Error(`The password needs at least ${SHORTEST} characters. A few random words are good.`); if (p.length > 1000) throw new Error("This password is too long."); return p; }

const derive = (password, { salt, n, r, p }) => scryptSync(password.normalize("NFKC"), Buffer.from(salt, "base64"), 32, { N: n, r, p, maxmem: 256 * n * r });
/** A new key for a new password. It stays in memory for as long as the file is open, and is never written down. */
export function newKey(password) { const how = { ...HOW, salt: randomBytes(16).toString("base64") }; return { how, key: derive(goodPassword(password), how) }; }

function split(data) {
  const end = data.indexOf(10), bad = () => new Error("This locked file is damaged."); if (end < 0 || end > 1000) throw bad();
  let h; try { h = JSON.parse(data.subarray(0, end).toString("utf8")); } catch { throw bad(); }
  // A file from somebody else must not be able to use up all memory or time.
  if (h.format !== LOCKED || h.kdf !== "scrypt" || h.cipher !== "aes-256-gcm" || ![1 << 15, 1 << 16, 1 << 17, 1 << 18].includes(h.n) || h.r !== 8 || h.p !== 1 || typeof h.salt !== "string" || typeof h.nonce !== "string" || Buffer.from(h.salt, "base64").length !== 16 || Buffer.from(h.nonce, "base64").length !== 12 || data.length < end + 17) throw bad();
  return { h, line: data.subarray(0, end + 1), body: data.subarray(end + 1, -16), tag: data.subarray(-16) };
}
export function seal(plain, { key, how }) {
  const nonce = randomBytes(12), line = Buffer.from(JSON.stringify({ format: LOCKED, ...how, cipher: "aes-256-gcm", nonce: nonce.toString("base64") }) + "\n"), c = createCipheriv("aes-256-gcm", key, nonce);
  c.setAAD(line); const body = Buffer.concat([c.update(plain), c.final()]); return Buffer.concat([line, body, c.getAuthTag()]);
}
/** The key for a file, from its password. Throws if it is the wrong one. */
export function keyFor(data, password) { const { h } = split(data), how = { kdf: h.kdf, n: h.n, r: h.r, p: h.p, salt: h.salt }, k = { how, key: derive(String(password), how) }; unseal(data, k); return k; }
export function unseal(data, { key, how }) {
  const { h, line, body, tag } = split(data); if (how.salt !== h.salt) throw new Locked("The password of this file was changed. Unlock it again.");
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(h.nonce, "base64"), { authTagLength: 16 }); d.setAAD(line); d.setAuthTag(tag);
  try { return Buffer.concat([d.update(body), d.final()]); } catch { throw new Locked("The password is wrong, or the file is damaged."); }
}
export const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);
