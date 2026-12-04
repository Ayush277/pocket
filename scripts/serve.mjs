// A small static server for checking the production build locally.
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const root = resolve("out");
const port = Number(process.env.PORT) || 3211;
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
// Send the same security headers as the host, so problems show up here first.
const security = Object.fromEntries(JSON.parse(readFileSync("vercel.json", "utf8")).headers[0].headers.map((h) => [h.key, h.value]));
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
  res.writeHead(found ? 200 : 404, { ...security, "content-type": types[extname(path)] ?? "application/octet-stream", "cache-control": "no-cache" });
  // A rebuild can remove a file while it is being served; drop that request, not the server.
  createReadStream(path).on("error", () => res.destroy()).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
