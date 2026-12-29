import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Everything this package keeps on your computer is in one folder that only you can read. */
export const folder = () => process.env.RECAP_HOME || join(homedir(), ".recap-memory");
const file = () => join(folder(), "keys.json");
export const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;

export function writePrivately(path, text) {
  const next = `${path}.${process.pid}.new`;
  rmSync(next, { force: true });
  try { writeFileSync(next, text, { mode: 0o600, flag: "wx" }); renameSync(next, path); } finally { rmSync(next, { force: true }); }
}
function read() {
  try { const all = JSON.parse(readFileSync(file(), "utf8")); return all && typeof all === "object" ? all : {}; } catch (e) { if (e.code === "ENOENT") return {}; throw new Error(`${file()} cannot be read. Delete it and sign in again.`); }
}
export const profiles = () => Object.keys(read());
export function savedKey(profile) { const all = read(), k = profile || process.env.RECAP_PROFILE || "default"; return Object.hasOwn(all, k) ? all[k] : null; }
function save(all) { if (!existsSync(folder())) mkdirSync(folder(), { recursive: true, mode: 0o700 }); chmodSync(folder(), 0o700); writePrivately(file(), JSON.stringify(all, null, 2) + "\n"); }
export function keep(profile, entry) { if (!NAME.test(profile)) throw new Error("A name may have small letters, digits and hyphens."); save({ ...read(), [profile]: entry }); }
export function forget(profile) { const all = read(); if (!Object.hasOwn(all, profile)) return false; delete all[profile]; save(all); return true; }
