const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const publicDir = path.join(root, "public");
const distDir = path.join(root, "dist");
const vendorDir = path.join(distDir, "vendor");
const stockfishDistDir = path.join(vendorDir, "stockfish");

const chessSrc = path.join(root, "node_modules", "chess.js", "dist", "esm", "chess.js");
const stockfishBinDir = path.join(root, "node_modules", "stockfish", "bin");
const stockfishFiles = [
  "stockfish-19-lite-single.js",
  "stockfish-19-lite-single.wasm",
  "stockfish-19-lite.js",
  "stockfish-19-lite.wasm",
];

fs.rmSync(distDir, { recursive: true, force: true });
fs.cpSync(publicDir, distDir, { recursive: true });
fs.mkdirSync(stockfishDistDir, { recursive: true });

fs.copyFileSync(chessSrc, path.join(vendorDir, "chess.js"));
for (const file of stockfishFiles) {
  fs.copyFileSync(path.join(stockfishBinDir, file), path.join(stockfishDistDir, file));
}

// Evita que Jekyll ignore archivos o rutas estáticas en GitHub Pages.
fs.writeFileSync(path.join(distDir, ".nojekyll"), "");

const totalBytes = stockfishFiles.reduce(
  (sum, file) => sum + fs.statSync(path.join(stockfishDistDir, file)).size,
  fs.statSync(path.join(vendorDir, "chess.js")).size
);
console.log(`Build estática lista en dist/ (vendor: ${(totalBytes / 1024 / 1024).toFixed(2)} MB).`);
