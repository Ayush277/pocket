// A small static server for checking the production build locally.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const root = resolve("out");
const port = Number(process.env.PORT) || 3211;
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".wasm": "application/wasm", ".gz": "application/gzip", ".mp4": "video/mp4", ".txt": "text/plain", ".png": "image/png", ".ico": "image/x-icon" };

createServer((req, res) => {
  let path;
  try {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    path = normalize(join(root, base && url.startsWith(base) ? url.slice(base.length) : url));
  } catch {
    path = root;
  }
  if (!path.startsWith(root)) path = root;
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, "index.html");
  const found = existsSync(path);
  if (!found) path = join(root, "404.html");
  res.writeHead(found ? 200 : 404, { "content-type": types[extname(path)] ?? "application/octet-stream", "cache-control": "no-cache" });
  createReadStream(path).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
