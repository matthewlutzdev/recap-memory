import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { folder } from "./keys.js";

const ENTRY = "recapmemory", here = dirname(dirname(fileURLToPath(import.meta.url))), win = process.platform === "win32";
const settings = () => process.platform === "darwin" ? join(homedir(), "Library", "Application Support") : win ? process.env.APPDATA || join(homedir(), "AppData", "Roaming") : process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
const home = (...p) => join(homedir(), ...p);

/** Agents with a file of settings, and those that come with a command for it. `list` is where servers stand in the file. */
export const AGENTS = {
  "claude-code": { label: "Claude Code", cli: "claude", add: (run) => ["mcp", "add", "--scope", "user", ENTRY, "--", ...run], drop: ["mcp", "remove", "--scope", "user", ENTRY], has: ["mcp", "get", ENTRY] },
  codex: { label: "Codex", cli: "codex", add: (run) => ["mcp", "add", ENTRY, "--", ...run], drop: ["mcp", "remove", ENTRY], has: ["mcp", "get", ENTRY] },
  cursor: { label: "Cursor", dir: () => home(".cursor"), file: "mcp.json", list: "mcpServers" },
  vscode: { label: "VS Code", dir: () => join(settings(), "Code", "User"), file: "mcp.json", list: "servers", entry: (command, args) => ({ type: "stdio", command, args }) },
  gemini: { label: "Gemini CLI", dir: () => home(".gemini"), file: "settings.json", list: "mcpServers" },
  opencode: { label: "OpenCode", dir: () => join(process.env.XDG_CONFIG_HOME || home(".config"), "opencode"), file: "opencode.json", list: "mcp", entry: (command, args) => ({ type: "local", command: [command, ...args], enabled: true }) },
  windsurf: { label: "Windsurf", dir: () => home(".codeium", "windsurf"), file: "mcp_config.json", list: "mcpServers" },
  lmstudio: { label: "LM Studio", dir: () => home(".lmstudio"), file: "mcp.json", list: "mcpServers" },
};

/** The full path of a program, without the folders that npx adds for a moment. */
function find(name) {
  for (const d of (process.env.PATH ?? "").split(delimiter)) {
    if (!d || /[\\/](_npx|node_modules)[\\/]/.test(d + "/")) continue;
    for (const end of win ? [".exe", ".cmd"] : [""]) { const p = join(d, name + end); try { if (statSync(p).isFile()) return p; } catch { /* not here */ } }
  }
  return "";
}
/** Node by a path that outlives its next update, where there is one. Apps started from the Dock or menu often do not know PATH. */
function node() { const p = find("node"); try { if (p && realpathSync(p) === realpathSync(process.execPath)) return p; } catch { /* use the one that runs now */ } return process.execPath; }

/** Keeps a copy of this package at a fixed place. Agents start that one: nothing is downloaded when they start, and it changes only when you say so. */
export function settle() {
  const to = join(folder(), "app"), next = `${to}.${process.pid}.new`;
  if (here === to) return to;
  mkdirSync(folder(), { recursive: true, mode: 0o700 }); rmSync(next, { recursive: true, force: true }); mkdirSync(next, { mode: 0o700 });
  for (const p of ["bin", "lib", "package.json"]) cpSync(join(here, p), join(next, p), { recursive: true });
  rmSync(to, { recursive: true, force: true }); renameSync(next, to);
  return to;
}
export const start = (profile) => [node(), join(folder(), "app", "bin", "recap-memory.js"), "mcp", ...(profile === "default" ? [] : ["--as", profile])];

const use = (a, args) => { const p = find(a.cli); return spawnSync(win && p.endsWith(".cmd") ? `"${p}"` : p, win && p.endsWith(".cmd") ? args.map((x) => `"${x}"`) : args, { encoding: "utf8", shell: win && p.endsWith(".cmd"), timeout: 60000, stdio: ["ignore", "pipe", "pipe"] }); };
const path = (a) => join(a.dir(), a.file);
export function load(a) {
  let text = ""; try { text = readFileSync(path(a), "utf8").replace(/^\uFEFF/, ""); } catch (e) { if (e.code !== "ENOENT") throw e; }
  let all; try { all = text.trim() ? JSON.parse(text) : {}; } catch { all = null; }
  const list = all && typeof all === "object" && !Array.isArray(all) ? all[a.list] ?? {} : null;
  if (!list || typeof list !== "object" || Array.isArray(list)) throw new Error(`${path(a)} has comments or a layout this program does not know, so it was left alone.`);
  return { all, list };
}
export function store(a, all) {
  let p = path(a), mode = 0o600; try { p = realpathSync(p); mode = statSync(p).mode & 0o777; if (!existsSync(`${p}.before-recapmemory`)) copyFileSync(p, `${p}.before-recapmemory`); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const next = `${p}.${process.pid}.new`;
  try { writeFileSync(next, JSON.stringify(all, null, 2) + "\n", { mode, flag: "wx" }); renameSync(next, p); } finally { rmSync(next, { force: true }); }
}

export const found = (id) => { const a = AGENTS[id]; return a.cli ? !!find(a.cli) : existsSync(a.dir()); };
export function connected(id) { const a = AGENTS[id]; if (!found(id)) return false; return a.cli ? use(a, a.has).status === 0 : Object.hasOwn(load(a).list, ENTRY); }
/** What to paste by hand, if the file cannot be changed. */
export function byHand(id, profile = "default") { const a = AGENTS[id], [command, ...args] = start(profile); return a.cli ? [a.cli, ...a.add([command, ...args])].map((x) => /[^\w./:@=-]/.test(x) ? JSON.stringify(x) : x).join(" ") : JSON.stringify({ [ENTRY]: a.entry?.(command, args) ?? { command, args } }, null, 2); }

export function connect(id, profile = "default") {
  const a = AGENTS[id], [command, ...args] = start(profile);
  if (a.cli) {
    if (use(a, a.has).status === 0) use(a, a.drop);
    const r = use(a, a.add([command, ...args])); if (r.status !== 0) throw new Error(`${a.label} said: ${(r.stderr || r.stdout || r.error?.message || "nothing").trim().slice(0, 300)}`);
    return;
  }
  const { all, list } = load(a); all[a.list] = { ...list, [ENTRY]: a.entry?.(command, args) ?? { command, args } }; store(a, all);
}
export function disconnect(id) {
  const a = AGENTS[id]; if (!connected(id)) return false;
  if (a.cli) return use(a, a.drop).status === 0;
  const { all, list } = load(a); delete list[ENTRY]; all[a.list] = list; store(a, all); return true;
}
