import { extname } from "node:path";
import { addCode, attachData, merge, parse } from "./brain.js";
import { fromExport } from "./exports.js";
import { isZip, unzip } from "./zip.js";

/** One way in for every kind of file, on this computer: brains, exports, Word, PowerPoint, web pages, pictures, photo albums and whole projects.
    It follows the reader of the online edition (reading.py). Nothing in a file is ever run. */
const CODE = new Set("py js jsx ts tsx go rs java kt swift c h cpp hpp cs rb php scala sh sql lua ex dart mjs cjs vue svelte css".split(" ")), DOCS = new Set("txt md mdx markdown rst csv pdf docx pptx html htm".split(" ")), SHOWN = new Set(["png", "jpg", "jpeg", "gif", "webp"]);
const LIBRARIES = /(?:^|\/)(?:node_modules|bower_components|vendor|dist|build|out|coverage|target|venv|site-packages|__pycache__)\/|\.min\.(?:js|css)$|\.d\.ts$/, MOST = 200 << 20;
const end = (n) => extname(n).slice(1).toLowerCase(), last = (n) => n.split("/").pop(), none = () => ({ memories: 0, chats: 0, files: 0 });
const plain = (t) => t.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos|nbsp));/gi, (m, h, d, n) => { if (n) return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }[n.toLowerCase()]; const c = h ? parseInt(h, 16) : +d; return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : m; });
const tidy = (t) => t.split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).filter((l) => /[\p{L}\p{N}]/u.test(l)).join("\n");

/** The words of a Word or PowerPoint file, or null if it is something else. */
function office(has) {
  const words = (xml, ns) => { const t = xml.toString("utf8"); if (t.length > 40 << 20 || t.includes("<!DOCTYPE")) throw new Error("This document could not be read. Save it as a PDF."); return tidy(plain(t.split(`</${ns}:p>`).map((p) => [...p.matchAll(ns === "w" ? /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br)\b/g : /<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map((m) => m[1] ?? (m[2] === "br" ? "\n" : " ")).join("")).join("\n"))); };
  if (has.has("word/document.xml")) return words(has.get("word/document.xml")(), "w");
  const slides = [...has.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
  return slides.length ? slides.map((n, i) => `# Slide ${i + 1}\n${words(has.get(n)(), "a")}`).join("\n\n") : null;
}
/** The words of a web page, and its title. */
export function page(raw) {
  let t = raw.toString("utf8").slice(0, 8 << 20); const title = tidy(plain(/<title[^>]*>([^<]*)/i.exec(t)?.[1] ?? "")).replaceAll("\n", " ").slice(0, 200);
  for (const k of ["script", "style", "noscript", "template", "svg", "nav", "footer", "aside", "form", "button"]) { let out = "", at = 0; for (const low = t.toLowerCase();;) { const a = low.indexOf(`<${k}`, at); if (a < 0) { out += t.slice(at); break; } out += t.slice(at, a); const b = low.indexOf(`</${k}`, a); if (b < 0) { const c = low.indexOf(">", a); if (c < 0) break; at = c + 1; } else at = b + k.length + 3; } t = out; }
  const low = t.toLowerCase(), a = low.indexOf("<main"), b = low.lastIndexOf("</main"), flat = (x) => tidy(plain(x.replace(/<title[^>]*>[^<]*/gi, " ").replace(/<(?:p|div|section|article|br|li|tr|h[1-6]|blockquote|pre|ul|ol|table)\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, " "))), main = a >= 0 && b > a ? flat(t.slice(a, b)) : "";
  return { title, text: main.length > 200 ? main : flat(t) };
}

/** Google Photos puts a small file beside each picture that says when it was taken, who is on it and what you wrote. */
function album(path, has, now) {
  const said = new Map(), n = none();
  for (const [name, get] of has) if (end(name) === "json") try { const d = JSON.parse(get()); if (typeof d?.title === "string" && d.photoTakenTime) said.set(name.slice(0, name.lastIndexOf("/") + 1) + d.title, d); } catch { /* not one of those */ }
  for (const [name, get] of has) {
    if (!SHOWN.has(end(name)) || name.startsWith("__MACOSX")) continue;
    const d = said.get(name) ?? {}, when = new Date(d.photoTakenTime?.timestamp * 1000), ok = !Number.isNaN(+when), folder = name.split("/").at(-2), who = (Array.isArray(d.people) ? d.people : []).map((p) => p?.name).filter((x) => typeof x === "string");
    const words = `Photo${ok ? ` from ${when.toISOString().slice(0, 10)}` : ""}${who.length ? ` with ${who.slice(0, 20).join(", ")}` : ""}${folder ? `, ${folder}` : ""}: ${(typeof d.description === "string" && d.description.trim()) || last(name)}`;
    if (attachData(path, last(name), get(), words.slice(0, 2000), ok ? when : now)) { n.files++; n.memories++; }
  }
  return n;
}

/** Takes a file in, whatever it is, and says what came of it. Null: nothing that we can read. `about` are the words of the owner. */
export function take(path, name, data, { about = "", now = new Date() } = {}) {
  const e = end(name), put = (n, d, text = about) => { const r = attachData(path, n, d, text, now), out = none(); if (r === "code") out.memories = 1; else if (r) out.files = 1; return out; };
  if (e === "brain") return merge(path, parse(data, "This file"));
  if (isZip(data)) {
    const has = unzip(data, MOST); if (has.has("brain.json")) return merge(path, parse(data, "This file"));
    if (has.has("[Content_Types].xml")) { const t = office(has); if (!t) throw new Error("There are no words in this document, or it is an Excel file. Save it as CSV or PDF."); return put(`${name}.txt`, Buffer.from(t), about || name); }
    const from = fromExport(data, name); if (from) return merge(path, from);
    const all = [...has].filter(([n]) => !n.endsWith("/") && !n.split("/").some((p) => p.startsWith(".") || p === "__MACOSX")), code = all.filter(([n]) => CODE.has(end(n)) && !LIBRARIES.test(n)), texts = all.filter(([n]) => DOCS.has(end(n)) && !LIBRARIES.test(n)); let size = 0;
    const open = (get) => { const d = get(); if ((size += d.length) > MOST) throw new Error("This is more than 200 MB when it is unpacked. Take a part of it."); return d; };
    if (code.length) { const n = addCode(path, code.slice(0, 20000).map(([file, get]) => [file.replace(/^([^/]+)-(?:HEAD|main|master)\//, "$1/"), open(get).toString("utf8")]), now), read = texts.filter(([n]) => /\.(md|mdx|markdown|txt|rst)$/i.test(n)).slice(0, 200);
      return { ...none(), memories: n, files: read.reduce((k, [file, get]) => { const d = open(get); return k + (d.length && attachData(path, `${file.replaceAll("/", " ")}${/\.(md|txt)$/i.test(file) ? "" : ".txt"}`, d, "", now) ? 1 : 0); }, 0) }; }
    if (!texts.length) return all.some(([n]) => SHOWN.has(end(n))) ? album(path, new Map(all.map(([n, get]) => [n, () => open(get)])), now) : null;
    const n = none(); for (const [file, get] of texts.slice(0, 2000)) { const r = take(path, last(file), open(get), { about: about || file, now }); if (r) for (const k in n) n[k] += r[k]; } return n;
  }
  if (e === "html" || e === "htm") { const p = page(data); if (!p.text) throw new Error("There are no words on this page."); return put(`${(p.title || name).replace(/[\\/:*?"<>|]/g, " ").slice(0, 80)}.txt`, Buffer.from(p.text), about || p.title); }
  if (["", "json", "jsonl", "ndjson"].includes(e)) { const head = data.subarray(0, 4000).toString(), from = /"format"\s*:\s*"recap\.brain\//.test(head) ? parse(data, "This file") : fromExport(data, name); return from ? merge(path, from) : null; }
  if (CODE.has(e)) return { ...none(), memories: addCode(path, [[name, data.toString("utf8")]], now, about) };
  return put(name, data, about || (SHOWN.has(e) ? `Photo: ${name}` : ""));
}

const NOT = /^(?:features|orgs|topics|sponsors|marketplace|settings)$/;
/** What a link leads to, as a file. Only when you ask for it: nothing else here goes out to the internet. */
export async function fetched(link, get = fetch) {
  const t = String(link).trim(); let u; try { u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); } catch { throw new Error("This is not a link."); }
  const m = ["github.com", "www.github.com"].includes(u.hostname) && /^\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/(tree|blob)\/(.+))?\/?$/.exec(u.pathname), project = m && !NOT.test(m[1]) && m[3] !== "blob";
  const at = !m || NOT.test(m[1]) ? u.href : m[3] === "blob" ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[4]}` : `https://codeload.github.com/${m[1]}/${m[2]}/zip/${m[3] ? `refs/heads/${m[4]}` : "HEAD"}`;
  let r, data; try { r = await get(at, { signal: AbortSignal.timeout(60000), headers: { "User-Agent": "recap-memory", Accept: "text/html,text/plain,*/*;q=0.5" } }); const parts = []; let n = 0; if (r.ok) for await (const c of r.body) { if ((n += c.length) > (project ? MOST : 20 << 20)) throw new Error("large"); parts.push(c); } data = Buffer.concat(parts); } catch (e) { throw new Error(e.message === "large" ? "This is too large. Download it, then choose the file." : "This address did not answer. Is this computer online?"); }
  if (!r.ok) throw new Error(project && r.status === 404 ? "This project is private or does not exist. On GitHub, press Code, then Download ZIP, and drop that file here." : `This page cannot be read from here (answer ${r.status}). Save it as a PDF and drop that here.`);
  if (project) return { name: `${m[2]}.zip`, data, about: "" };
  const kind = (r.headers.get("content-type") ?? "").split(";")[0].trim(), file = decodeURIComponent(last(u.pathname)), day = new Date().toISOString().slice(0, 10);
  if (kind === "text/html") { const p = page(data); if (p.text.length < 40) throw new Error("There are hardly any words on this page. Save it as a PDF and drop that here."); return { name: "page.html", data, about: `Saved web page: ${p.title || u.hostname} (${u.href.split("#")[0]}), ${day}` }; }
  const ext = { "text/plain": "txt", "text/markdown": "md", "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" }[kind]; if (!ext) throw new Error("Only pages, text, PDFs and pictures can be saved from a link.");
  return { name: extname(file) ? file : `${file || "page"}.${ext}`, data, about: `Saved from ${u.href.split("#")[0]}, ${day}` };
}
