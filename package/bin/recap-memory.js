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
  let o; try { o = parseArgs({ allowPositionals: true, options: { as: { type: "string" }, key: { type: "boolean" }, yes: { type: "boolean", short: "y" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" } } }); } catch (e) { throw new Wrong(e.message); }
  const { values: v, positionals: [what = "help", ...rest] } = o;
  if (v.version) return console.log(JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version);
  if (v.help || what === "help") return console.log(HELP);
  const { NAME, forget, keep, profiles, savedKey } = await import("../lib/keys.js"), profile = v.as ?? process.env.RECAP_PROFILE ?? "default";
  if (!NAME.test(profile)) throw new Wrong("A name may have small letters, digits and hyphens.");
  if (what === "mcp") return (await import("../lib/bridge.js")).bridge({ profile });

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

/** Reads one line without showing it, or from a pipe. */
async function secret(question) {
  const { stdin } = process; let text = "";
  if (!stdin.isTTY) { for await (const c of stdin) text += c; return text.trim(); }
  process.stderr.write(question); stdin.setRawMode(true); stdin.setEncoding("utf8");
  try { for await (const c of stdin) { for (const x of c) { if (x === "\u0003") throw new Wrong("Stopped."); if (x === "\r" || x === "\n") return text.trim(); if (x === "\u007f") text = text.slice(0, -1); else if (x >= " ") text += x; } } } finally { stdin.setRawMode(false); process.stderr.write("\n"); }
  return text.trim();
}

main().catch((e) => { err(e instanceof Wrong ? `${e.message}\nHelp: npx recap-memory help` : e.message); process.exitCode = 1; });
