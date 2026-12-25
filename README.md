# ChessLab

Aplicación web de estudio y análisis de ajedrez que corre directamente en el navegador con un libro de aperturas en español y Stockfish 19 en WebAssembly.

Web pública: https://gonsalvo501.github.io/ChessLab/
Guías de aperturas: https://gonsalvo501.github.io/ChessLab/aperturas/

## Qué incluye

- Tablero interactivo con clic y arrastrar/soltar, jugadas legales, coronación, jaque, giro y deshacer/rehacer.
- Entrada por notación española (`Cf3`, `Dd5`, `O-O`), inglesa (`Nf3`, `Qd5`) y UCI (`e2e4`, `e7e5`).
- Libro de aperturas con 259 posiciones indexadas por posición FEN normalizada para detectar transposiciones.
- Stockfish 19 WASM ejecutándose en Web Worker con las tres mejores variantes, flechas sobre el tablero y barra de evaluación.
- Importación y copia de posiciones en FEN y PGN.
- Metadatos SEO (`canonical`, Open Graph, JSON-LD), `robots.txt` y `sitemap.xml`.

## Desarrollo local

```bash
npm install
npm start
```

Abre `http://127.0.0.1:3000`. En local, `server.js` añade las cabeceras `COOP/COEP` para habilitar Stockfish multihilo.

## Compilar la versión estática

```bash
npm run build
```

Genera `dist/` con `chess.js`, `stockfish-19-lite-single.{js,wasm}` y `stockfish-19-lite.{js,wasm}` (multihilo para Cloudflare Pages mediante `_headers`). Cada push a `main` despliega automáticamente la web en GitHub Pages mediante `.github/workflows/deploy-pages.yml`.

## Migrar a dominio propio (Cloudflare Pages)

```bash
npm run set-domain -- https://tudominio.es
```

Actualiza `canonical`, Open Graph, `robots.txt`, las guías de aperturas, `sitemap.xml` y recompila `dist/`. Después conecta el repo en Cloudflare Pages (`npm run build`, carpeta de salida `dist`).
