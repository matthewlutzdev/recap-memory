#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

const HELP = `Recap Memory: one memory for the AI agents on your computer.

  npx recap-memory connect            Sign in once and connect the agents found here
  npx recap-memory connect cursor     Only this one
  npx recap-memory init               In a project: tell its agents to use the memory
  npx recap-memory status             What is signed in and connected

  npx recap-memory ask "how do we deploy?"
  npx recap-memory remember "We never deploy on Fridays"

  A memory in one file, without an account and without internet:
  npx recap-memory brain check FILE   Is it a valid .brain file, and what is in it
  npx recap-memory brain ask FILE "where do we live?"
  npx recap-memory brain add FILE "We never deploy on Fridays"
  npx recap-memory brain add FILE "Honesty first" --aspect values       Who you are
  npx recap-memory brain attach FILE photo.jpg "Our garden gate"     A picture, a document or code
  npx recap-memory brain unpack FILE FOLDER   Take the pictures and files out
  npx recap-memory brain convert OLD NEW      From .json to .brain
  npx recap-memory brain mcp FILE     A local MCP server for any agent. --read-only: it cannot add
  npx recap-memory brain speed       How fast the search is on this computer
  npx recap-memory brain save FILE    Your online memories as a file (needs the sign-in)

  npx recap-memory login              Only sign in
  npx recap-memory disconnect [agent] Take it out of one agent, or of all
  npx recap-memory logout             Forget the sign-in on this computer

Agents: claude-code, codex, cursor, vscode, gemini, opencode, windsurf, lmstudio

  --as NAME     Use a sign-in of its own, so that an agent can see other brains than the rest
  --key         With login: paste an access key instead of using the browser
  --yes         Do not ask before connecting

The memory itself is online at recapmemory.com, encrypted, with the key held by the service.`;

const err = (t) => console.error(t), clean = (t) => String(t ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\n/g, "\n  ");
class Wrong extends Error {}

async function main() {
  let o; try { o = parseArgs({ allowPositionals: true, options: { as: { type: "string" }, key: { type: "boolean" }, yes: { type: "boolean", short: "y" }, "read-only": { type: "boolean" }, aspect: { type: "string" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" } } }); } catch (e) { throw new Wrong(e.message); }
  const { values: v, positionals: [what = "help", ...rest] } = o;
  if (v.version) return console.log(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version);
  if (v.help || what === "help") return console.log(HELP);
  const { NAME, forget, keep, profiles, savedKey } = await import("../lib/keys.js"), profile = v.as ?? process.env.RECAP_PROFILE ?? "default";
  if (!NAME.test(profile)) throw new Wrong("A name may have small letters, digits and hyphens.");
  if (what === "mcp") return (await import("../lib/bridge.js")).bridge({ profile });

  if (what === "brain") return brain(rest, v);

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
    if (bad) process.exitCode = 1; return;
  }
  if (what === "disconnect") { for (const id of rest.length ? rest : Object.keys(AGENTS).filter(found)) try { err(`${AGENTS[id].label}: ${disconnect(id) ? "disconnected" : "was not connected"}`); } catch (e) { process.exitCode = 1; err(`${AGENTS[id].label}: ${e.message}`); } return; }
  throw new Wrong(`There is no command called ${clean(what)}.`);
}

async function brain([how, file, ...more], v) {
  const said = more.join(" ").trim();
  if (how === "speed") {
    const { speed } = await import("../lib/brain.js"), { cpus } = await import("node:os"), ms = (x) => `${x < 10 ? x.toFixed(1) : Math.round(x)} ms`.padStart(10);
    console.log(`${"Memories".padStart(9)}  First search  Every next one`); for (const r of speed()) console.log(`${r.memories.toLocaleString("en").padStart(9)}  ${ms(r.first).padStart(12)}  ${ms(r.after).padStart(14)}`);
    return console.log(`\n${clean(cpus()[0]?.model ?? "This computer").trim()}, Node ${process.versions.node}. Made-up memories, no internet.`);
  }
  if (!["check", "ask", "add", "attach", "unpack", "convert", "mcp", "save"].includes(how) || !file) throw new Wrong("Write: brain check, ask, add, attach, unpack, convert, mcp or save, and then the file. Or: brain speed.");
  if (["ask", "add", "attach", "unpack", "convert"].includes(how) && !said) throw new Wrong(`Write something after the file.`);
  const { ASPECTS, FORMAT, addTo, attach, newBrain, readBrain, searchBrain, serveBrain, store, unpack } = await import("../lib/brain.js");
  if (how === "mcp") return serveBrain(file, { readOnly: v["read-only"] });
  if (v.aspect !== undefined && !ASPECTS.includes(v.aspect)) throw new Wrong(`--aspect can be: ${ASPECTS.join(", ")}.`);
  if (how === "add") return err(addTo(file, said, new Date(), { aspect: v.aspect }) ? "Remembered." : "That was in it already.");
  if (how === "attach") return err(({ code: "The code is in it now.", file: "It is in the brain now." })[attach(file, more[0], more.slice(1).join(" "))] ?? "That was in it already.");
  if (how === "unpack") { const names = unpack(file, more[0]); return err(names.length ? `Wrote ${names.map(clean).join(", ")} to ${more[0]}.` : "There are no pictures or files in it."); }
  if (how === "ask") { console.log(searchBrain(readBrain(file), said).map((m) => `- ${clean(m.text)}  (${[m.date, m.chat !== undefined && `${m.who === "user" ? "you" : clean(m.model || "AI")}, in “${clean(m.chat)}”`, m.file && clean(m.file)].filter(Boolean).join(", ") || "memory"})`).join("\n") || "Nothing about this."); return; }
  if (how === "check") { const b = readBrain(file), chats = b.conversations ?? []; return console.log(`Valid. ${b.memories.length} memories and ${chats.length} chats with ${chats.reduce((n, c) => n + (c.messages?.length ?? 0), 0)} messages.${b.files?.length ? ` ${b.files.length} file${b.files.length === 1 ? "" : "s"} beside them.` : ""}`); }
  const { existsSync } = await import("node:fs");
  if (how === "convert") { if (existsSync(more[0]) && !v.yes) throw new Wrong(`${more[0]} exists. Choose another name, or add --yes to replace it.`); const b = readBrain(file); b.format = FORMAT; store(more[0], b); return err(`Wrote ${more[0]}.`); }
  if (existsSync(file) && !v.yes) throw new Wrong(`${file} exists. Choose another name, or add --yes to replace it.`);
  const { RecapMemory } = await import("../lib/client.js"), me = new RecapMemory({ profile: v.as }), all = new Map();
  for (let offset = 0; offset !== null;) { const r = await me.list({ limit: 100, offset, sort: "oldest", include_outdated: true }); for (const m of r.memories) all.set(m.id, m); offset = r.next_offset ?? null; }
  store(file, { ...newBrain(), created_at: undefined, exported_at: new Date().toISOString(), memories: [...all.values()].map((m) => Object.fromEntries(["id", "content", "kind", "topic", "tags", "brain", "project", "status", "date", "valid_to"].filter((k) => m[k] != null && m[k] !== "" && !(Array.isArray(m[k]) && !m[k].length)).map((k) => [k, m[k]]))) });
  err(`Saved ${all.size} memories in ${file}. The file is not encrypted, so keep it private. For your chats as well, open recapmemory.com/export.`);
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
