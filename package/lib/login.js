import { spawn } from "node:child_process";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { RecapError } from "./client.js";

const random = () => randomBytes(32).toString("base64url"), same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const page = (title, text) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><body style="background:#050506;color:#eee;font:17px system-ui;display:grid;place-items:center;min-height:90vh;text-align:center"><main><h1 style="font-size:26px">${title}</h1><p style="color:#aaa">${text}</p></main>`;

export function openBrowser(url) {
  const [cmd, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  try { const p = spawn(cmd, args, { stdio: "ignore", detached: true }); p.on("error", () => {}); p.unref(); } catch { /* the address is printed as well */ }
}

async function json(url, init) {
  let r;
  try { r = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(20000), ...init }); } catch { throw new RecapError(`Could not reach ${new URL(url).origin}.`); }
  const said = await r.json().catch(() => ({}));
  if (!r.ok) throw new RecapError(typeof said.error === "string" ? `The sign-in did not work: ${said.error}` : `The sign-in did not work (${r.status}).`, r.status);
  return said;
}

/** Signs in through the browser (OAuth 2.1 with PKCE). The answer comes back to this computer only, and you choose there what may be seen. */
export async function login(site, { name = "Local agents", show = console.error, open = openBrowser, patience = 300000 } = {}) {
  const at = await json(`${site}/.well-known/oauth-authorization-server`);
  for (const k of ["authorization_endpoint", "token_endpoint", "registration_endpoint"]) if (new URL(at[k]).origin !== site) throw new RecapError("The sign-in page is not where it should be. Nothing was sent.");
  const state = random(), verifier = random();
  let settle, fail; const answer = new Promise((ok, no) => { settle = ok; fail = no; }); answer.catch(() => {});
  const server = createServer((q, r) => {
    const u = new URL(q.url, "http://127.0.0.1"), say = (code, title, text) => { r.writeHead(code, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'", "Referrer-Policy": "no-referrer", Connection: "close" }); r.end(page(title, text)); };
    if (u.pathname !== "/callback") return say(404, "Nothing here", "");
    if (!same(u.searchParams.get("state") ?? "", state) || (u.searchParams.get("iss") ?? site) !== site) return say(400, "This answer does not belong here", "Go back to the terminal and start again.");
    if (!u.searchParams.get("code")) { say(200, "Not connected", "You can close this tab."); return fail(new RecapError("You did not allow it. Nothing was connected.")); }
    say(200, "Connected", "You can close this tab and go back to the terminal."); settle(u.searchParams.get("code"));
  });
  await new Promise((ok, no) => { server.once("error", no); server.listen(0, "127.0.0.1", ok); });
  const timer = setTimeout(() => fail(new RecapError("Nobody answered in the browser, so this stopped. Run it again when you are ready.")), patience);
  try {
    const back = `http://127.0.0.1:${server.address().port}/callback`, form = { "Content-Type": "application/x-www-form-urlencoded" };
    const app = await json(at.registration_endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_name: name, redirect_uris: [back], token_endpoint_auth_method: "none" }) });
    const url = `${at.authorization_endpoint}?${new URLSearchParams({ response_type: "code", client_id: app.client_id, redirect_uri: back, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", state, resource: `${site}/mcp` })}`;
    show(`Opening your browser. If nothing happens, open this address on this computer:\n\n  ${url}\n`); open(url);
    const code = await answer;
    const t = await json(at.token_endpoint, { method: "POST", headers: form, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: app.client_id, redirect_uri: back, code_verifier: verifier }) });
    if (typeof t.access_token !== "string") throw new RecapError("The sign-in did not work.");
    return t.access_token;
  } finally { clearTimeout(timer); server.close(); server.closeAllConnections?.(); }
}
