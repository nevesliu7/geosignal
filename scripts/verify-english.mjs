import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const ignored = new Set(["node_modules", ".next", ".git"]);
const binary = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf", ".lock"]);
const failures = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (!binary.has(path.extname(entry.name).toLowerCase())) {
      const content = await readFile(file, "utf8");
      if (/[\u3400-\u9fff]/u.test(content)) failures.push(path.relative(process.cwd(), file));
    }
  }
}

await walk(process.cwd());
if (failures.length) {
  console.error(`Non-English Han characters found in: ${failures.join(", ")}`);
  process.exit(1);
}
console.info("English-only repository check passed.");

