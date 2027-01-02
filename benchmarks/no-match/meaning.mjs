// The same for the search by meaning, with the questions of ../home-search. Needs Ollama:  node meaning.mjs embeddinggemma nomic-embed-text
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { searchBrain } from "../../package/lib/brain.js"; import { meaning } from "../../package/lib/meaning.js";
const P = new URL("../../", import.meta.url).pathname;
const { facts, groups } = JSON.parse(readFileSync(P+"benchmarks/home-search/questions.json")), john = JSON.parse(readFileSync(P+"brain-format/examples/john-doe.brain"));
const full={...john,memories:[...john.memories,...facts]}; const file=join(mkdtempSync(join(tmpdir(),"cal-")),"b.brain"); writeFileSync(file,JSON.stringify(full));
for (const model of process.argv.slice(2)) { const m=meaning(file,()=>full,{url:"http://127.0.0.1:11434",model}); await m.work(); if(m.state().error) throw new Error(m.state().error);
 let n=0,right=0,rightWeak=0,goneWeak=0,gone0=0,enough; for (const l of Object.values(groups)) for (const [q,i] of l) { n++; const near=await m.near(q); enough=near?.enough; const o={limit:1,chats:false,near}, a=searchBrain(full,q,o)[0], b=searchBrain({...full,memories:full.memories.filter(x=>x!==facts[i])},q,o)[0]; if(a?.text===facts[i]){right++; if(a.weak)rightWeak++;} if(!b)gone0++; else if(b.weak)goneWeak++; }
 console.log({model,enough,n,right,rightWeak,goneWeak,goneNothing:gone0}); m.stop(); }
