#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

const HELP = `Recap Memory: one memory for the AI agents on your computer.

  npx recap-memory connect            Sign in once and connect the agents found here
  npx recap-memory connect cursor     Only this one
  npx recap-memory init               In a project: tell its agents to use the memory
  npx recap-memory status             What is signed in and connected

  npx recap-memory auto on [FILE]    Claude Code and Codex: every chat is saved and what fits is looked up, by itself.
                                     --past: the chats already on this computer too. auto: how it is going. auto off

  npx recap-memory ask "how do we deploy?"
  npx recap-memory remember "We never deploy on Fridays"

  A memory in one file, without an account and without internet:
  npx recap-memory home [FILE]        Your own dashboard: memory, vault, encryption, MCP server, docs
  npx recap-memory brain check FILE   Is it a valid .brain file, and what is in it
  npx recap-memory brain ask FILE "where do we live?"
  npx recap-memory brain add FILE "We never deploy on Fridays"
  npx recap-memory brain add FILE "Honesty first" --aspect values       Who you are
  npx recap-memory brain attach FILE photo.jpg "Our garden gate"     A picture, a document or code
  npx recap-memory brain unpack FILE FOLDER   Take the pictures and files out
  npx recap-memory brain import FILE EXPORT   Take in a ChatGPT or Claude export, or another .brain
  npx recap-memory brain lock FILE    Encrypt it with a password. unlock: take the password off
  npx recap-memory brain convert OLD NEW      From .json to .brain
  npx recap-memory brain mcp FILE     A local MCP server for any agent. --read-only: it cannot add
  npx recap-memory brain speed       How fast the search is on this computer
  npx recap-memory brain sync FILE    Keep a file and your online memories in step. It asks first. --pull, --push: one way
  npx recap-memory brain save FILE    Your online memories as a file (needs the sign-in)
  npx recap-memory brain fetch FILE https://github.com/you/app      A public project or a web page

  For a home server or NAS. They go on until you stop them, and only read your folders:
  npx recap-memory home FILE --watch FOLDER       Whatever lands in the folder goes into the file
  npx recap-memory send FOLDER                    ... or into your online memory. Needs a key: RECAP_KEY
  npx recap-memory backup FOLDER                  Your online memories as a file, every night. Keeps 14

  npx recap-memory login              Only sign in
  npx recap-memory disconnect [agent] Take it out of one agent, or of all
  npx recap-memory logout             Forget the sign-in on this computer

Agents: claude-code, codex, cursor, vscode, gemini, opencode, windsurf, lmstudio

  --as NAME     Use a sign-in of its own, so that an agent can see other brains than the rest
  --key         With login: paste an access key instead of using the browser
  --yes         Do not ask before connecting
  --port, --host, --quiet   With home: another port, another address of this computer, no browser

The memory itself is online at recapmemory.com, encrypted, with the key held by the service.`;

const err = (t) => console.error(t), clean = (t) => String(t ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\n/g, "\n  ");
class Wrong extends Error {}

async function main() {
  let o; try { o = parseArgs({ allowPositionals: true, options: { as: { type: "string" }, key: { type: "boolean" }, yes: { type: "boolean", short: "y" }, "read-only": { type: "boolean" }, "up-to": { type: "string" }, past: { type: "boolean" }, aspect: { type: "string" }, port: { type: "string" }, host: { type: "string" }, watch: { type: "string" }, once: { type: "boolean" }, quiet: { type: "boolean" }, pull: { type: "boolean" }, push: { type: "boolean" }, topic: { type: "string" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" } } }); } catch (e) { throw new Wrong(e.message); }
  const { values: v, positionals: [what = "help", ...rest] } = o;
  if (v.version) return console.log(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version);
  if (v.help || what === "help") return console.log(HELP);
  const { NAME, forget, keep, profiles, savedKey } = await import("../lib/keys.js"), profile = v.as ?? process.env.RECAP_PROFILE ?? "default";
  if (!NAME.test(profile)) throw new Wrong("A name may have small letters, digits and hyphens.");
  if (what === "mcp") return (await import("../lib/bridge.js")).bridge({ profile });

  if (what === "brain") return brain(rest, v);
  if (what === "home") {
    const port = v.port === undefined ? 7722 : Number(v.port); if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Wrong("--port has to be a number up to 65535.");
    const { openHome } = await import("../lib/home.js"), home = await openHome({ file: rest[0], port, host: v.host, inbox: v.watch });
    err(`Your dashboard:\n\n  ${home.url}\n\nThe end of that address is your sign-in. Do not share it.\nYour memory: ${home.file}\n${v.watch ? `Watching: ${v.watch}\n` : ""}${v.host && !/^(127\.|localhost$|::1$)/.test(v.host) ? `Others who reach ${v.host} can try to get in, and the connection is not encrypted. Use this only in a network you trust.\n` : ""}Stop with Ctrl+C.`);
    for (const stop of ["SIGINT", "SIGTERM"]) process.once(stop, () => { home.close(); setTimeout(() => process.exit(0), 200); });
    if (!v.quiet && process.stdout.isTTY) (await import("../lib/login.js")).openBrowser(home.first); return;
  }

  if (what === "send" || what === "backup") {
    const folder = rest[0]; if (!folder) throw new Wrong(`Write: ${what} and then the folder.`); const line = (t) => err(`${new Date().toISOString().slice(0, 16).replace("T", " ")}  ${clean(t)}`), { nightly, online, watch } = await import("../lib/watch.js"), { RecapMemory, SITE, safeSite } = await import("../lib/client.js"), { folder: home } = await import("../lib/home.js"); let job;
    if (what === "send") {
      const key = process.env.RECAP_KEY; if (!key) throw new Wrong("Make a key online, under Apps, Every day, and put it into RECAP_KEY."); const site = safeSite(process.env.RECAP_SITE || SITE);
      err(`Everything in ${folder} goes to ${site}, now and whenever something is added. Files stay where they are. Stop with Ctrl+C.`);
      job = watch(folder, { give: online(site, key), seen: `${home()}/sent.json`, say: line, every: v.once ? 2000 : 30000 }); if (v.once) { await new Promise((f) => setTimeout(f, 2500)); await job.look(); job.stop(); return; }
    } else {
      const { mkdirSync, readdirSync, rmSync } = await import("node:fs"), { join } = await import("node:path"); mkdirSync(folder, { recursive: true }); const me = new RecapMemory({ profile: v.as });
      const run = async () => { const name = `online-${new Date().toISOString().slice(0, 10)}.brain`, n = await saveOnline(join(folder, name), me); for (const old of readdirSync(folder).filter((x) => /^online-\d{4}-\d\d-\d\d\.brain$/.test(x)).sort().reverse().slice(14)) rmSync(join(folder, old)); return `${name}: ${n} memories`; };
      if (v.once) return line(await run()); job = nightly(run, line); err(`A copy of your online memories now and every night, in ${folder}. Stop with Ctrl+C.`);
    }
    for (const stop of ["SIGINT", "SIGTERM"]) process.once(stop, () => { job.stop(); setTimeout(() => process.exit(0), 200); }); return;
  }

  if (what === "hook" || what === "recall") { let input = ""; for await (const c of process.stdin) input += c; const said = await (await import("../lib/auto.js")).hook(rest[0], input).catch(() => ""); if (said) console.log(said); return; }          // agents run this, see lib/auto.js
  if (what === "keep") return void await (await import("../lib/auto.js")).later(rest);
  const turnOn = async (file) => {
    const { auto } = await import("../lib/auto.js"), { AGENTS: able, keep, past } = await import("../lib/chats.js");
    if (v["up-to"] !== undefined) { const { LEVELS } = await import("../lib/brain.js"); if (!file) throw new Wrong("--up-to is for a file. For the online memory, set it at recapmemory.com under Apps."); if (!LEVELS.includes(v["up-to"])) throw new Wrong(`--up-to can be: ${LEVELS.join(", ")}.`); }
    if (file) { const { lockedFile, readBrain } = await import("../lib/brain.js"); if (lockedFile(file)) throw new Wrong("This file has a password, so nothing can be saved into it by itself. Take the password off first, or use the online memory."); if (existsSync(file)) readBrain(file); }
    else if (!savedKey(profile)) throw new Wrong("Sign in first: npx recap-memory connect. Or name a file to stay offline: auto on FILE.");
    else if (!v.yes) {
      const said = `Then, without asking again:\n- Your chats with ${Object.values(able).map((a) => a.label).join(" and ")} are saved at recapmemory.com word for word${v.past ? ", also those already on this computer" : ", from now on"}. Output of tools, known kinds of keys, and anything between <private> and </private> are left out.\n- The first 500 letters of each question go there to look up what fits.`;
      if (!process.stdin.isTTY) throw new Wrong(`${said}\nAdd --yes if that is fine.`);
      const rl = createInterface({ input: process.stdin, output: process.stderr }), a = await rl.question(`${said}\nTurn it on? [y/N] `); rl.close(); if (!/^y(es)?$/i.test(a.trim())) return err("Nothing was changed.");
    }
    const names = auto(true, { file, upTo: v["up-to"], profile, ...(v.past && { since: "" }) }); err(`On for ${names.join(" and ")}${file ? ", into your file and without internet" : ""}. Start them again. From then on every chat is saved by itself after each reply.`);
    if (names.includes("Codex")) err("Codex asks you once to trust it: type /hooks there and allow the four entries of recap-memory.");
    if (v.past) { err(`Taking in ${past()} chats from this computer...`); const n = await keep(null, { all: true }); const { problem } = await import("../lib/chats.js"), p = problem(); err(p ? `${n} messages saved, then it stopped: ${p.text} It goes on by itself when you next start an agent.` : `${n} messages saved.`); }
  };
  if (what === "auto") {
    const { auto, isOn } = await import("../lib/auto.js"), { going, lastSaved, problem } = await import("../lib/chats.js");
    if (rest[0] === "on") return turnOn(rest[1]);
    if (rest[0] === "off") { const off = auto(false); return err(off.length ? `Off for ${off.join(" and ")}. What was saved stays.` : "It was not on."); }
    if (rest.length) throw new Wrong("Write: auto on, auto on FILE, auto off, or only auto to see how it is going.");
    const on = isOn(), p = problem(), last = lastSaved(); if (!on?.length) return console.log("Off. Turn it on with: npx recap-memory auto on");
    return console.log(`On for ${on.join(" and ")}, into ${going().file ?? "your online memory"}.\n${last ? `Last saved: ${new Date(last).toLocaleString()}` : "Nothing saved yet."}${p ? `\nProblem: ${clean(p.text)} It tries again by itself.` : ""}`);
  }

  const { RecapMemory, SITE, safeSite } = await import("../lib/client.js"), memory = () => new RecapMemory({ profile: v.as });
  const signIn = async () => {
    const site = safeSite(process.env.RECAP_SITE || SITE); let key;
    if (v.key) key = await secret("Paste the access key (it is not shown): ");
    else key = await (await import("../lib/login.js")).login(site, { name: profile === "default" ? "Local agents" : `Local agents, ${profile}` });
    await new RecapMemory({ key, site }).whoami(); keep(profile, { site, key, since: new Date().toISOString() }); err(`Signed in${profile === "default" ? "" : ` as ${profile}`}.`);
  };
  const words = () => { const t = rest.join(" ").trim(); if (!t) throw new Wrong(`Write something after ${what}.`); return t; };

  if (what === "login") return signIn();
  if (what === "logout") { const gone = forget(profile); return err(gone ? `Forgotten here. To end the access for good, open ${SITE}/connections` : "There was no sign-in."); }
  if (what === "ask") { const { memories } = await memory().search(words(), { limit: 8 }); return console.log(memories.map((m) => `- ${clean(m.content)}${m.date ? `  (${clean(m.date).slice(0, 10)})` : ""}`).join("\n") || "Nothing about this yet."); }
  if (what === "remember") { await memory().remember(words()); return err("Remembered."); }
  if (what === "init") { for (const r of (await import("../lib/rules.js")).init(process.cwd(), rest)) err(`${r.file}: ${r.changed ? "done" : "nothing to change"}. Agents use the tag ${r.tag} here.`); return; }

  const { AGENTS, byHand, connect, connected, disconnect, found, settle } = await import("../lib/agents.js");
  for (const id of rest) if (!Object.hasOwn(AGENTS, id)) throw new Wrong(`There is no agent called ${clean(id)}. There are: ${Object.keys(AGENTS).join(", ")}`);
  if (what === "status") {
    for (const p of profiles().length ? profiles() : [profile]) { let how; try { savedKey(p) ? (await new RecapMemory({ profile: p }).whoami(), how = "signed in") : how = "not signed in"; } catch (e) { how = e.message; } console.log(`${p}: ${how}`); }
    for (const id of Object.keys(AGENTS)) if (found(id)) { let how; try { how = connected(id) ? "connected" : "not connected"; } catch (e) { how = e.message; } console.log(`${AGENTS[id].label}: ${how}`); }
    return;
  }
  if (what === "connect") {
    const ids = rest.length ? rest : Object.keys(AGENTS).filter(found);
    if (!ids.length) throw new Wrong("No agent was found on this computer. For your own programs, run: npx recap-memory login");
    for (const id of ids) if (!found(id)) throw new Wrong(`${AGENTS[id].label} was not found here. Install it and open it once, then try again.`);
    if (!rest.length && !v.yes) {
      if (!process.stdin.isTTY) throw new Wrong(`Found: ${ids.join(", ")}. Name the ones you want, or add --yes for all.`);
      const rl = createInterface({ input: process.stdin, output: process.stderr }), said = await rl.question(`Connect ${ids.map((i) => AGENTS[i].label).join(", ")}? [Y/n] `); rl.close();
      if (!/^(|y|yes)$/i.test(said.trim())) return err("Nothing was changed.");
    }
    let ok = false; try { if (savedKey(profile)) { await new RecapMemory({ profile }).whoami(); ok = true; } } catch (e) { if (e.status !== 401) throw e; }
    if (!ok) await signIn();
    settle(); let bad = 0;
    for (const id of ids) try { connect(id, profile); err(`${AGENTS[id].label}: connected`); } catch (e) { bad++; err(`${AGENTS[id].label}: ${e.message}\nAdd this by hand:\n${byHand(id, profile)}`); }
    err("\nRestart the agents that are open. Then tell one “Remember that we never deploy on Fridays”, and ask another when you can deploy.");
    if (bad) process.exitCode = 1;
    if (ids.some((id) => ["claude-code", "codex"].includes(id)) && !(await import("../lib/auto.js")).isOn()?.length) { if (process.stdin.isTTY && !v.yes) { err("\nOne more thing: your chats can be saved by themselves, without the AI having to think of it."); await turnOn(); } else err("To save every chat by itself: npx recap-memory auto on"); } return;
  }
  if (what === "disconnect") { if (!rest.length || rest.includes("claude-code") || rest.includes("codex")) try { (await import("../lib/auto.js")).auto(false); } catch { /* said below */ } for (const id of rest.length ? rest : Object.keys(AGENTS).filter(found)) try { err(`${AGENTS[id].label}: ${disconnect(id) ? "disconnected" : "was not connected"}`); } catch (e) { process.exitCode = 1; err(`${AGENTS[id].label}: ${e.message}`); } return; }
  throw new Wrong(`There is no command called ${clean(what)}.`);
}

/** What the key may see of the online memory, as a file. It replaces the file only when everything has arrived. */
async function saveOnline(file, me) {
  const { newBrain, store } = await import("../lib/brain.js"), all = new Map(); for (let offset = 0; offset !== null;) { const r = await me.list({ limit: 100, offset, sort: "oldest", include_outdated: true }); for (const m of r.memories) all.set(m.id, m); offset = r.next_offset ?? null; }
  store(file, { ...newBrain(), created_at: undefined, exported_at: new Date().toISOString(), memories: [...all.values()].map((m) => Object.fromEntries(["id", "content", "kind", "topic", "tags", "brain", "project", "status", "date", "valid_to", "expires_at", "sensitivity"].filter((k) => m[k] != null && m[k] !== "" && !(Array.isArray(m[k]) && !m[k].length)).map((k) => [k, m[k]]))) }); return all.size;
}

async function brain([how, file, ...more], v) {
  const said = more.join(" ").trim();
  if (how === "speed") {
    const { speed } = await import("../lib/brain.js"), { cpus } = await import("node:os"), ms = (x) => `${x < 10 ? x.toFixed(1) : Math.round(x)} ms`.padStart(10);
    console.log(`${"Memories".padStart(9)}  First search  Every next one`); for (const r of speed()) console.log(`${r.memories.toLocaleString("en").padStart(9)}  ${ms(r.first).padStart(12)}  ${ms(r.after).padStart(14)}`);
    return console.log(`\n${clean(cpus()[0]?.model ?? "This computer").trim()}, Node ${process.versions.node}. Made-up memories, no internet.`);
  }
  if (!["check", "ask", "add", "attach", "unpack", "convert", "mcp", "save", "import", "lock", "unlock", "sync", "fetch"].includes(how) || !file) throw new Wrong("Write: brain check, ask, add, attach, import, unpack, convert, lock, unlock, mcp, save or sync, and then the file. Or: brain speed.");
  if (["ask", "add", "attach", "unpack", "convert"].includes(how) && !said) throw new Wrong(`Write something after the file.`);
  const { ASPECTS, FORMAT, LEVELS, addTo, attach, lockedFile, lockFile, newBrain, openLocked, readBrain, searchBrain, serveBrain, store, unlockFile, unpack } = await import("../lib/brain.js");
  if (lockedFile(file)) {
    const given = process.env.RECAP_BRAIN_PASSWORD; if (!given && how === "mcp") throw new Error("This file is locked. Use the MCP server of the dashboard (recap-memory home), or set RECAP_BRAIN_PASSWORD.");
    openLocked(file, given ?? await secret("Password: "));
  }
  if (how === "lock") { if (!process.stdin.isTTY && lockedFile(file)) throw new Wrong("It has a password already."); const one = await secret("New password, at least 10 characters: "); if (process.stdin.isTTY && one !== await secret("Once more: ")) throw new Wrong("The two are different."); lockFile(file, one); return err("Encrypted. If you forget the password, nobody can open it again."); }
  if (how === "import" || how === "fetch") {
    if (!more[0]) throw new Wrong(`Write: brain ${how} FILE ${how === "fetch" ? "LINK" : "EXPORT"}`); const { fetched, take } = await import("../lib/take.js"), { isLocked, keyFor, unseal } = await import("../lib/vault.js");
    let f; if (how === "fetch") f = await fetched(more[0]); else { let raw = readFileSync(more[0]); if (isLocked(raw)) raw = unseal(raw, keyFor(raw, await secret(`Password of ${more[0]}: `))); f = { name: more[0].split(/[\\/]/).pop(), data: raw, about: more.slice(1).join(" ") }; }
    const n = take(file, f.name, f.data, { about: f.about }); if (!n) throw new Error("There is nothing in this file that we know how to read."); return err(`Added ${n.memories} memories, ${n.chats} chats and ${n.files} files.`);
  }
  if (how === "unlock") { if (!lockedFile(file)) return err("It has no password."); unlockFile(file); return err("It has no password now. Everybody who gets the file can read it."); }
  if (v["up-to"] !== undefined && !LEVELS.includes(v["up-to"])) throw new Wrong(`--up-to can be: ${LEVELS.join(", ")}.`);
  if (how === "mcp") return serveBrain(file, { readOnly: v["read-only"], upTo: v["up-to"] });
  if (v.aspect !== undefined && !ASPECTS.includes(v.aspect)) throw new Wrong(`--aspect can be: ${ASPECTS.join(", ")}.`);
  if (how === "add") return err(addTo(file, said, new Date(), { aspect: v.aspect }) ? "Remembered." : "That was in it already.");
  if (how === "attach") return err(({ code: "The code is in it now.", file: "It is in the brain now." })[attach(file, more[0], more.slice(1).join(" "))] ?? "That was in it already.");
  if (how === "unpack") { const names = unpack(file, more[0]); return err(names.length ? `Wrote ${names.map(clean).join(", ")} to ${more[0]}.` : "There are no pictures or files in it."); }
  if (how === "ask") { console.log(searchBrain(readBrain(file), said, { upTo: "restricted" }).map((m) => `- ${clean(m.text)}  (${[m.date, m.weak && "may not fit", ["confidential", "restricted"].includes(m.sensitivity) && m.sensitivity, m.chat !== undefined && `${m.who === "user" ? "you" : clean(m.model || "AI")}, in “${clean(m.chat)}”`, m.file && clean(m.file)].filter(Boolean).join(", ") || "memory"})`).join("\n") || "Nothing about this."); return; }
  if (how === "check") { const b = readBrain(file), chats = b.conversations ?? []; return console.log(`Valid. ${b.memories.length} memories and ${chats.length} chats with ${chats.reduce((n, c) => n + (c.messages?.length ?? 0), 0)} messages.${b.files?.length ? ` ${b.files.length} file${b.files.length === 1 ? "" : "s"} beside them.` : ""}`); }
  if (how === "sync") {
    if (v.pull && v.push) throw new Wrong("Choose --pull or --push. Without either it goes both ways."); const { sync } = await import("../lib/sync.js"), { RecapMemory } = await import("../lib/client.js"), me = new RecapMemory({ profile: v.as });
    const agree = async (n) => { err(`From ${me.site} into ${file}: ${n.bring}. Not online any more, to be marked as outdated here: ${n.retire}.\nFrom ${file} to ${me.site}: ${n.send}. Changes to propose there: ${n.propose}.${n.kept ? ` Marked as private, stays here: ${n.kept}.` : ""}`); if (v.yes) return true; if (!process.stdin.isTTY) throw new Wrong("Add --yes to do it."); const rl = createInterface({ input: process.stdin, output: process.stderr }), a = await rl.question("Go on? [y/N] "); rl.close(); return /^y/i.test(a.trim()); };
    const n = await sync(file, me, { way: v.pull ? "pull" : v.push ? "push" : "both", topic: v.topic, agree }); return err(!n ? "Nothing was changed." : !(n.bring + n.retire + n.send + n.propose) ? "Both are the same already." : `Done.${n.propose ? " You decide about the proposed changes online, under Review." : ""}${n.failed ? ` ${n.failed} were refused online.` : ""}`);
  }
  
  if (how === "convert") { if (existsSync(more[0]) && !v.yes) throw new Wrong(`${more[0]} exists. Choose another name, or add --yes to replace it.`); const b = readBrain(file); b.format = FORMAT; store(more[0], b); return err(`Wrote ${more[0]}.`); }
  if (existsSync(file) && !v.yes) throw new Wrong(`${file} exists. Choose another name, or add --yes to replace it.`);
  const { RecapMemory } = await import("../lib/client.js"); err(`Saved ${await saveOnline(file, new RecapMemory({ profile: v.as }))} memories in ${file}. The file is not encrypted, so keep it private. For your chats as well, open recapmemory.com/export.`);
}

/** Reads one line without showing it, or from a pipe. */
async function secret(question) {
  const { stdin } = process; let text = "";
  if (!stdin.isTTY) { for await (const c of stdin) text += c; return text.trim(); }
  process.stderr.write(question); stdin.setRawMode(true); stdin.setEncoding("utf8");
  try { for await (const c of stdin) { for (const x of c) { if (x === "\u0003") throw new Wrong("Stopped."); if (x === "\r" || x === "\n") return text.trim(); if (x === "\u007f") text = text.slice(0, -1); else if (x >= " ") text += x; } } } finally { stdin.setRawMode(false); process.stderr.write("\n"); }
  return text.trim();
}

main().catch((e) => { err(e instanceof Wrong ? `${e.message}\nHelp: npx recap-memory help` : e.message); process.exitCode = 1; });
