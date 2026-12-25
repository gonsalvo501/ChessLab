const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const rawArg = process.argv[2];

if (!rawArg || rawArg === "--help" || rawArg === "-h") {
  console.log("Uso: npm run set-domain -- https://tudominio.es");
  console.log("Actualiza canonical, Open Graph, robots.txt, README, guias y sitemap.xml.");
  process.exit(rawArg ? 0 : 1);
}

let parsed;
try {
  parsed = new URL(rawArg);
} catch {
  console.error(`URL invalida: ${rawArg}. Usa por ejemplo https://tudominio.es`);
  process.exit(1);
}

if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
  console.error("La URL debe empezar por https:// o http://");
  process.exit(1);
}

const nextSite = rawArg.replace(/\/+$/, "");

const guidesScriptPath = path.join(root, "scripts", "generate-guides.js");
const guidesScript = fs.readFileSync(guidesScriptPath, "utf8");
const match = guidesScript.match(/const SITE = "([^"]+)";/);
if (!match) {
  console.error("No se encontro `const SITE = ...` en scripts/generate-guides.js");
  process.exit(1);
}

const prevSite = match[1];
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const prevRe = new RegExp(escapeRegex(prevSite), "g");

const filesToUpdate = [
  "scripts/generate-guides.js",
  "public/index.html",
  "public/robots.txt",
  "README.md",
];

let changedCount = 0;
for (const rel of filesToUpdate) {
  const full = path.join(root, rel);
  const before = fs.readFileSync(full, "utf8");
  const after = before.replace(prevRe, nextSite);
  if (after !== before) {
    fs.writeFileSync(full, after, "utf8");
    changedCount++;
    console.log(`Actualizado: ${rel}`);
  }
}

console.log(`Regenerando guias y sitemap.xml para ${nextSite}...`);
execFileSync(process.execPath, [guidesScriptPath], { stdio: "inherit" });

console.log(`Recompilando dist/...`);
execFileSync(process.execPath, [path.join(root, "scripts", "build-pages.js")], { stdio: "inherit" });

console.log("");
console.log(`Listo (${changedCount} archivos actualizados: ${prevSite} -> ${nextSite}).`);
console.log("Siguientes pasos para Cloudflare Pages:");
console.log("  1. Revisa `git diff` y haz `git push origin main`.");
console.log("  2. En Cloudflare Pages conecta el repo con build `npm run build` y salida `dist`.");
console.log("  3. Anade tu dominio propio en Custom domains de Cloudflare Pages.");
console.log("  4. Verifica el dominio en Google Search Console y envia `/sitemap.xml`.");
