import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

/** Looks into a folder again and again, because a NAS does not tell others when something changed. It only reads: no file is moved, changed or deleted. */
const SKIP = /^(?:[.@#~]|\$RECYCLE\.BIN$|System Volume Information$|node_modules$|lost\+found$|Thumbs\.db$|desktop\.ini$)|\.(?:part|tmp|crdownload|partial)$/i, MOST = 100 << 20;

function* files(dir, depth = 0) {
  let all; try { all = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const x of all.sort((a, b) => a.name < b.name ? -1 : 1)) { if (SKIP.test(x.name)) continue; const at = join(dir, x.name); if (x.isDirectory() && depth < 12) yield* files(at, depth + 1); else if (x.isFile()) yield at; }          // links are not followed, so nothing outside the folder gets in
}

/** `give(name, data)` takes one file. If it throws with `later`, the file is tried again next time. `say` gets one line for each. */
export function watch(folder, { give, seen: at, say = () => {}, every = 30000, most = MOST } = {}) {
  const root = resolve(folder); if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`${folder} is not a folder.`);
  const real = realpathSync(root); let seen = {}, before = new Map(), busy = false, ended = false; if (existsSync(at)) try { seen = JSON.parse(readFileSync(at, "utf8")); } catch { seen = {}; } if (typeof seen[real] !== "object" || !seen[real]) seen[real] = {};
  const keep = () => { mkdirSync(dirname(at), { recursive: true, mode: 0o700 }); writeFileSync(`${at}.new`, JSON.stringify(seen), { mode: 0o600 }); renameSync(`${at}.new`, at); };
  const look = async () => {
    if (busy || ended) return 0; busy = true; let n = 0; const now = new Map();
    try {
      for (const file of files(root)) {
        let st; try { st = statSync(file); } catch { continue; } const name = relative(root, file), mark = `${st.size}:${Math.round(st.mtimeMs)}`; if (!st.size || seen[real][name] === mark) continue;
        now.set(name, mark); if (before.get(name) !== mark) continue;          // it may still be on its way: taken only when it is the same twice
        if (st.size > most) { say(`${name}: larger than ${most >> 20} MB, left out`); seen[real][name] = mark; keep(); continue; }
        try { const what = await give(name, readFileSync(file)); say(`${name}: ${what}`); n++; } catch (e) { if (e.later) { say(`${name}: ${e.message} It is tried again.`); break; } say(`${name}: ${e.message}`); }
        seen[real][name] = mark; keep(); if (ended) break;
      }
    } finally { before = now; busy = false; } return n;
  };
  const timer = setInterval(() => void look().catch((e) => say(e.message)), every); void look().catch((e) => say(e.message));
  return { look, stop: () => { ended = true; clearInterval(timer); } };
}
const later = (m) => Object.assign(new Error(m), { later: true });
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Into a file on this computer. */
export const intoBrain = (path, { take, isOpen }) => (name, data) => {
  if (!isOpen(path)) throw later("Your memory is locked.");
  const r = take(path, name.replaceAll("\\", "/").split("/").pop(), data); if (!r) return "nothing in it that can be read"; const got = [r.memories && plural(r.memories, "memory", "memories"), r.chats && plural(r.chats, "chat"), r.files && plural(r.files, "file")].filter(Boolean); return got.length ? got.join(", ") : "was in it already";
};
/** To the memory online, with a key for it. Only the folder you named, and only after you started it. */
export const online = (site, key, get = fetch) => async (name, data) => {
  let r; try { r = await get(`${site}/v1/add?name=${encodeURIComponent(name.replaceAll("\\", "/").split("/").pop())}`, { method: "POST", redirect: "error", signal: AbortSignal.timeout(300000), headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/octet-stream" }, body: data }); } catch { throw later("No connection."); }
  const said = await r.text(); if (r.ok) return said; let why = said; try { why = JSON.parse(said).error ?? said; } catch { /* not ours */ }
  if (r.status === 401) throw Object.assign(new Error("The key is not valid any more. Make a new one online, under Apps, Every day."), { later: true }); if (r.status === 429 || r.status >= 500) throw later(String(why).slice(0, 200)); throw new Error(String(why).slice(0, 300));
};
/** One run now and one each night, at three o'clock of this computer. */
export function nightly(run, say, now = () => new Date()) {
  let timer, ended = false; const next = () => { const t = now(), at = new Date(t.getFullYear(), t.getMonth(), t.getDate() + (t.getHours() >= 3 ? 1 : 0), 3); return at - t; };
  const go = async () => { try { say(await run()); } catch (e) { say(`The backup did not work: ${e.message}`); } if (!ended) timer = setTimeout(go, next()); };
  return { first: go(), stop: () => { ended = true; clearTimeout(timer); }, next };
}
