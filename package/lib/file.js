/** The .brain format for your own program: import { readBrain, writeBrain } from "recap-memory/brain" */
export { addMemory, sourceOf, ASPECTS, FORMAT, LEVELS, SCHEMA, newBrain, problems, readBrain, searchBrain, fileOf, unpack } from "./brain.js";
import { createHash } from "node:crypto";
import { problems, store } from "./brain.js";

/** Writes plain JSON, or a ZIP if there are files. `files` holds the bytes: id -> Buffer. What was in the brain when it was read stays in it. */
export function writeBrain(path, brain, files = {}) {
  const beside = new Map();
  for (const [id, bytes] of files instanceof Map ? files : Object.entries(files)) {
    const f = (brain.files ?? []).find((x) => x.id === id); if (!f) throw new Error(`The brain has no file with the id "${id}".`);
    const data = Buffer.from(bytes), end = /\.([a-z0-9]{1,8})$/i.exec(f.name ?? "")?.[1]?.toLowerCase() ?? "bin"; f.sha256 = createHash("sha256").update(data).digest("hex"); f.size = data.length; f.path = `files/${f.sha256.slice(0, 16)}.${end}`; beside.set(f.path, data);
  }
  const wrong = problems(brain); if (wrong.length) throw new Error(wrong.slice(0, 5).join(" "));
  store(path, brain, beside);
}
