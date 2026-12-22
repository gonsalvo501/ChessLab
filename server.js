const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const STOCKFISH_DIR = path.join(ROOT, "node_modules", "stockfish", "bin");
const CHESS_JS_FILE = path.join(ROOT, "node_modules", "chess.js", "dist", "esm", "chess.js");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

function isInside(parent, target) {
  const rel = path.relative(parent, target);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function resolveRequestPath(urlPath) {
  let cleanPath;
  try {
    cleanPath = decodeURIComponent(urlPath.split("?")[0]);
  } catch {
    return null;
  }

  if (cleanPath === "/") {
    return path.join(PUBLIC_DIR, "index.html");
  }

  if (cleanPath === "/vendor/chess.js") {
    return CHESS_JS_FILE;
  }

  if (cleanPath.startsWith("/vendor/stockfish/")) {
    const rel = cleanPath.slice("/vendor/stockfish/".length);
    const full = path.resolve(STOCKFISH_DIR, rel);
    return isInside(STOCKFISH_DIR, full) ? full : null;
  }

  const rel = cleanPath.replace(/^\/+/, "");
  const full = path.resolve(PUBLIC_DIR, rel);
  return isInside(PUBLIC_DIR, full) ? full : null;
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
    return;
  }

  const filePath = resolveRequestPath(req.url || "/");
  if (!filePath) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";

    const headers = {
      "Content-Type": contentType,
      "Content-Length": stats.size,
      // Requerido para Stockfish WASM multihilo (SharedArrayBuffer)
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Cache-Control": ext === ".wasm" ? "public, max-age=86400" : "no-cache",
    };

    res.writeHead(200, headers);
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Asistente de Ajedrez local listo en http://${HOST}:${PORT}`);
  console.log("Presiona Ctrl+C para detener el servidor.");
});
