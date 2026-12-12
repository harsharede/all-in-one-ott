// Local test server: serves public/ and the addon, reading data from out/data.
//   node scripts/dev.mjs   (then open http://localhost:7311)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
process.env.DATA_DIR ||= join(ROOT, "out", "data");
const { default: handler } = await import("../api/index.js");
const port = Number(process.env.PORT || 7311);
createServer(async (req, res) => {
  const p = new URL(req.url, "http://x").pathname;
  if (/^\/[\w.-]+\.(png|jpg|svg)$/.test(p)) {
    try {
      const body = await readFile(join(ROOT, "public", p));
      res.setHeader("Content-Type", p.endsWith(".png") ? "image/png" : p.endsWith(".svg") ? "image/svg+xml" : "image/jpeg");
      return res.end(body);
    } catch {}
  }
  handler(req, res);
}).listen(port, () => console.log(`http://localhost:${port}`));
