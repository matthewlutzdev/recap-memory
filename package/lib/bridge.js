import { createInterface } from "node:readline";
import { safeSite, SITE } from "./client.js";
import { savedKey } from "./keys.js";

/** Speaks MCP with an agent over standard input and output, and passes everything on to Recap Memory with your sign-in. The agent never sees the key. */
export async function bridge({ profile, input = process.stdin, output = process.stdout } = {}) {
  let session = "", version = "", path = "/all";       // the memory, and the services you connected if you allowed them. A server without them only has /mcp
  const say = (m) => output.write(JSON.stringify(m) + "\n");
  const who = () => {           // read again each time, so that a new sign-in counts at once
    const saved = process.env.RECAP_KEY ? null : savedKey(profile), key = process.env.RECAP_KEY || saved?.key;
    return key ? { key, site: safeSite(saved?.site || process.env.RECAP_SITE || SITE) } : null;
  };
  async function pass(m) {
    const asks = m.id !== undefined && m.method !== undefined, no = (message, code = -32000) => { if (asks) say({ jsonrpc: "2.0", id: m.id, error: { code, message } }); };
    try {
      const me = who();
      if (!me) return no("Recap Memory is not signed in. Run in a terminal: npx recap-memory login");
      const send = () => fetch(me.site + path, { method: "POST", redirect: "error", signal: AbortSignal.timeout(60000), body: JSON.stringify(m), headers: { Authorization: `Bearer ${me.key}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(version && m.method !== "initialize" && { "MCP-Protocol-Version": version }), ...(session && { "Mcp-Session-Id": session }) } });
      let r = await send();
      if (path === "/all" && (r.status === 404 || r.status === 405)) { await r.body?.cancel(); path = "/mcp"; r = await send(); }
      if (r.status === 401) { await r.body?.cancel(); return no("The sign-in for Recap Memory has ended. Run in a terminal: npx recap-memory login"); }
      if (r.status === 429) { await r.body?.cancel(); return no(`Too many requests to Recap Memory. Try again in ${Number(r.headers.get("retry-after")) || 60} seconds.`); }
      session = r.headers.get("mcp-session-id") || session;
      const text = await r.text(); if (!text.trim()) return r.ok ? undefined : no(`Recap Memory answered with an error (${r.status}).`);
      const parts = (r.headers.get("content-type") ?? "").includes("text/event-stream") ? text.split(/\r?\n\r?\n/).map((e) => e.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n")).filter(Boolean) : [text];
      for (const p of parts) {
        const said = JSON.parse(p); if (said?.jsonrpc !== "2.0") return no(typeof said?.error === "string" ? said.error : `Recap Memory answered with an error (${r.status}).`);
        if (m.method === "initialize" && said.result?.protocolVersion) version = said.result.protocolVersion;
        if (said.id === null || said.id === undefined ? said.method : asks) say(said);
      }
    } catch (e) { no(e.name === "TimeoutError" ? "Recap Memory did not answer in time." : e instanceof SyntaxError ? "Recap Memory gave an answer that could not be read." : "Recap Memory could not be reached. Check your internet connection."); }
  }
  const open = new Set(); let first = Promise.resolve();
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    let m; try { m = JSON.parse(line); } catch { say({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Not valid JSON" } }); continue; }
    const job = first.then(() => pass(m)); if (m.method === "initialize") first = job;
    open.add(job); job.finally(() => open.delete(job));
  }
  await Promise.all(open);
}
