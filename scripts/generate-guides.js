const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const SITE = "https://gonsalvo501.github.io/ChessLab";
const TODAY = "2026-12-23";
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public", "aperturas");

const EN_TO_ES = { K: "R", Q: "D", R: "T", B: "A", N: "C" };
function sanToEs(san) {
  if (san.startsWith("O-O")) return san;
  return san.replace(/^([KQRBN])/, (m) => EN_TO_ES[m] || m);
}

function formatMoveListEs(ChessClass, moves) {
  const g = new ChessClass();
  const out = [];
  for (let i = 0; i < moves.length; i++) {
    const m = g.move(moves[i]);
    if (!m) throw new Error(`Jugada ilegal en guía: ${moves[i]} (${moves.join(" ")})`);
    if (i % 2 === 0) out.push(`${i / 2 + 1}. ${sanToEs(m.san)}`);
    else out.push(sanToEs(m.san));
  }
  return { text: out.join(" "), game: g };
}

function extractPieceSvgBodies() {
  const src = fs.readFileSync(path.join(ROOT, "public", "js", "pieces.js"), "utf8");
  const bodies = {};
  const re = /(\b[wb][KQRBNP]):\s*wrap\(`([\s\S]*?)`\)/g;
  let m;
  while ((m = re.exec(src))) {
    bodies[m[1]] = m[2]
      .replace(/\$\{W_FILL\}/g, "#f8f9fa")
      .replace(/\$\{W_STROKE\}/g, "#1e293b")
      .replace(/\$\{B_FILL\}/g, "#1e293b")
      .replace(/\$\{B_STROKE\}/g, "#0f172a")
      .replace(/\$\{B_DETAIL\}/g, "#cbd5e1")
      .trim();
  }
  return bodies;
}

function renderBoardSvg(game, pieceBodies, flipped = false) {
  const board = game.board();
  const hist = game.history({ verbose: true });
  const last = hist[hist.length - 1] || null;
  const files = "abcdefgh";
  const parts = [`<svg viewBox="0 0 360 360" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Diagrama de tablero">`];

  for (let vr = 0; vr < 8; vr++) {
    for (let vf = 0; vf < 8; vf++) {
      const r = flipped ? 7 - vr : vr;
      const f = flipped ? 7 - vf : vf;
      const sq = files[f] + (8 - r);
      const isLight = (r + f) % 2 === 0;
      let fill = isLight ? "#edece6" : "#4b7358";
      if (last && (last.from === sq || last.to === sq)) {
        fill = isLight ? "#d7e39c" : "#749c52";
      }
      const x = vf * 45;
      const y = vr * 45;
      parts.push(`<rect x="${x}" y="${y}" width="45" height="45" fill="${fill}"/>`);
      const piece = board[r][f];
      if (piece) {
        const key = piece.color + piece.type.toUpperCase();
        parts.push(`<g transform="translate(${x} ${y})">${pieceBodies[key]}</g>`);
      }
    }
  }
  parts.push(`</svg>`);
  return parts.join("");
}

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const GUIDES = [
  {
    slug: "apertura-italiana",
    title: "Apertura Italiana",
    eco: "C50–C54",
    side: "w",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4"],
    shortDesc: "Desarrollo rápido del alfil hacia f7 y control del centro desde la tercera jugada.",
    metaDesc: "Aprende la Apertura Italiana en español: planes típicos, variantes como Giuoco Piano y Ataque Fegatello, y tablero interactivo con Stockfish 19.",
    intro: "La Apertura Italiana desarrolla rápido el alfil de casillas blancas apuntando directamente a f7, el punto más débil del enroque negro al principio de la partida.",
    whitePlans: [
      "Enrocar pronto y preparar el golpe central con c3 y d4.",
      "Mantener presión sobre f7 con el alfil en c4 y, en líneas tranquilas, maniobrar con Cbd2-f1-g3.",
      "En el Giuoco Pianissimo (c3 y d3), construir una posición sólida sin debilidades antes de abrir el centro.",
    ],
    blackPlans: [
      "Responder con 3...Ac5 (Giuoco Piano) para desarrollar al mismo ritmo y vigilar d4.",
      "O jugar 3...Cf6 (Dos Caballos), contraatacando el peón de e4 desde el primer momento.",
      "Completar el desarrollo con d6, enroque corto y presión sobre e4.",
    ],
    mistakes: [
      "Comer en e4 demasiado pronto antes de asegurar el rey o resolver la clavada en la columna e.",
      "Ignorar el salto Cg5 cuando juegas 3...Cf6: si no conoces 4...d5, el ataque sobre f7 cuesta mucho material.",
    ],
    variants: [
      { name: "Giuoco Piano", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3"] },
      { name: "Defensa de los Dos Caballos", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "d3", "Bc5"] },
      { name: "Ataque Fried Liver (Fegatello)", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5", "d5", "exd5", "Nxd5", "Nxf7"] },
    ],
  },
  {
    slug: "apertura-espanola",
    title: "Apertura Española (Ruy López)",
    eco: "C60–C99",
    side: "w",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bb5"],
    shortDesc: "Presión posicional duradera sobre el caballo de c6 y el peón central de e5.",
    metaDesc: "Guía práctica de la Apertura Española (Ruy López): Defensa Morphy, Variante del Cambio, Berlinesa y análisis interactivo con Stockfish 19.",
    intro: "La Ruy López es una de las aperturas más estudiadas del ajedrez. En lugar de atacar f7 de inmediato, el alfil presiona al defensor del peón central e5.",
    whitePlans: [
      "Enrocar rápido, jugar Te1 y preparar c3 con d4 para dominar el centro.",
      "Tras 3...a6 4.Aa4, conservar la pareja de alfiles y retirar el alfil a b3-c2 si las negras avanzan b5.",
      "En la Variante del Cambio (4.Axc6), buscar una estructura mejor en el final gracias a los peones doblados negros.",
    ],
    blackPlans: [
      "Expulsar el alfil con 3...a6 (Defensa Morphy) y desarrollar con Cf6 y Ae7.",
      "En la Defensa Berlinesa (3...Cf6), entrar en un final técnico muy sólido.",
      "Mantener el centro firme con d6 cuando las blancas coloquen la torre en e1.",
    ],
    mistakes: [
      "Jugar 4.Axc6 dxc6 5.Cxe5? pensando que ganas peón: 5...Dd4 recupera el peón atacando caballo y e4 a la vez.",
      "Dejar que el alfil blanco se quede atrapado tras a6-b5 y c5-c4 por falta de retirada en b3.",
    ],
    variants: [
      { name: "Defensa Morphy (línea cerrada)", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7", "Re1", "b5", "Bb3", "d6", "c3", "O-O"] },
      { name: "Variante del Cambio", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Bxc6", "dxc6", "O-O"] },
      { name: "Defensa Berlinesa", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "O-O", "Nxe4", "d4"] },
    ],
  },
  {
    slug: "defensa-siciliana",
    title: "Defensa Siciliana",
    eco: "B20–B99",
    side: "b",
    moves: ["e4", "c5"],
    shortDesc: "La respuesta más combativa contra 1.e4: lucha asimétrica por la casilla d4.",
    metaDesc: "Guía en español de la Defensa Siciliana: Najdorf, Dragón, Sveshnikov y Alapin. Analiza cada variante en el tablero interactivo de ChessLab.",
    intro: "Con 1...c5, las negras rompen la simetría desde la primera jugada y cambian un peón lateral por el peón central d de las blancas si estas abren la columna.",
    whitePlans: [
      "En la Siciliana Abierta (Cf3 y d4), aprovechar la ventaja de espacio y desarrollo para atacar al rey negro.",
      "En variantes cerradas o con 2.c3 (Alapin), evitar la teoría más afilada y conservar un centro estable.",
      "Vigilar la columna c abierta y los sacrificios típicos en e6 o d5.",
    ],
    blackPlans: [
      "Generar contrajuego en el flanco de dama usando la columna c semiabierta.",
      "Preparar la ruptura central con d5 cuando sea segura.",
      "Elegir un esquema claro según el estilo: Najdorf (flexibilidad), Dragón (ataque con Ag7) o Sveshnikov (actividad inmediata).",
    ],
    mistakes: [
      "Retrasar el desarrollo moviendo demasiados peones en el flanco de dama mientras el rey sigue en el centro.",
      "Descuidar el control de d5 y permitir que un caballo blanco se instale ahí sin oposición.",
    ],
    variants: [
      { name: "Siciliana Najdorf", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6", "Be3", "e5", "Nb3"] },
      { name: "Siciliana Dragón", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "g6", "Be3", "Bg7", "f3", "O-O", "Qd2"] },
      { name: "Siciliana Alapin (2.c3)", moves: ["e4", "c5", "c3", "d5", "exd5", "Qxd5", "d4"] },
      { name: "Siciliana Sveshnikov", moves: ["e4", "c5", "Nf3", "Nc6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "e5", "Ndb5", "d6"] },
    ],
  },
  {
    slug: "gambito-de-dama",
    title: "Gambito de Dama",
    eco: "D06–D69",
    side: "w",
    moves: ["d4", "d5", "c4"],
    shortDesc: "Desafía el centro negro con el peón c para ganar espacio y control posicional.",
    metaDesc: "Aprende el Gambito de Dama Declinado, Aceptado y la Defensa Eslava. Planes clave, trampas básicas y tablero con Stockfish 19.",
    intro: "Aunque se llama gambito, no es un sacrificio real: si las negras capturan en c4, las blancas suelen recuperar el peón con facilidad y quedarse con un centro fuerte.",
    whitePlans: [
      "Mantener presión sobre d5 y desarrollar los caballos a c3 y f3.",
      "Preparar el ataque de minorías en el flanco de dama (b4-b5) cuando la estructura lo permita.",
      "Ante el Gambito Aceptado, ocupar el centro con e4 o e3 y recuperar c4 con el alfil.",
    ],
    blackPlans: [
      "Sostener d5 con 2...e6 (Declinado) o 2...c6 (Eslava), liberando luego la posición con c5 o e5.",
      "En el Declinado, resolver la salida del alfil de c8 antes de quedar pasivo.",
      "Si se juega el Aceptado (2...dxc4), no aferrarse al peón extra a costa de retrasar el desarrollo.",
    ],
    mistakes: [
      "Intentar defender el peón de c4 con ...b5 en el Gambito Aceptado: tras a4 las negras suelen perder material o estructura.",
      "Encerrar definitivamente el alfil de c8 sin un plan claro de ruptura.",
    ],
    variants: [
      { name: "Gambito de Dama Declinado", moves: ["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Bg5", "Be7", "e3", "O-O", "Nf3"] },
      { name: "Gambito de Dama Aceptado", moves: ["d4", "d5", "c4", "dxc4", "Nf3", "Nf6", "e3", "e6", "Bxc4", "c5"] },
      { name: "Defensa Eslava", moves: ["d4", "d5", "c4", "c6", "Nf3", "Nf6", "Nc3", "dxc4", "a4", "Bf5"] },
    ],
  },
  {
    slug: "defensa-francesa",
    title: "Defensa Francesa",
    eco: "C00–C19",
    side: "b",
    moves: ["e4", "e6", "d4", "d5"],
    shortDesc: "Bloqueo sólido del centro con contragolpe inmediato sobre d4 mediante c5.",
    metaDesc: "Defensa Francesa en español: Variante del Avance, Tarrasch y Winawer. Estructuras, planes típicos y análisis interactivo.",
    intro: "La Francesa acepta un pequeño problema temporal (el alfil de casillas claras en c8 queda detrás del peón e6) a cambio de una cadena central muy resistente y un plan claro de ataque contra d4.",
    whitePlans: [
      "Conservar la ventaja de espacio cuando cierras el centro con e5.",
      "En la Variante del Avance, defender d4 con c3 y vigilar la casilla b4.",
      "Atacar el flanco de rey negro donde suelen apuntar los peones avanzados.",
    ],
    blackPlans: [
      "Presionar la base de la cadena blanca (d4) con ...c5, ...Cc6 y ...Db6.",
      "Cambiar o activar el alfil de c8 en cuanto la posición se abra (o con ...Ad7-b5 / ...b6-Aa6).",
      "En la Winawer (3...Ab4), provocar concesiones estructurales en el flanco de dama blanco.",
    ],
    mistakes: [
      "Jugar pasivo y no preparar ...c5 a tiempo, permitiendo que las blancas organicen un ataque cómodo en el flanco de rey.",
      "Debilitar g7 demasiado pronto tras e5 sin calcular la entrada de la dama blanca en g4.",
    ],
    variants: [
      { name: "Variante del Avance", moves: ["e4", "e6", "d4", "d5", "e5", "c5", "c3", "Nc6", "Nf3"] },
      { name: "Variante Tarrasch", moves: ["e4", "e6", "d4", "d5", "Nd2", "Nf6", "e5", "Nfd7"] },
      { name: "Variante Winawer", moves: ["e4", "e6", "d4", "d5", "Nc3", "Bb4", "e5", "c5"] },
    ],
  },
  {
    slug: "defensa-caro-kann",
    title: "Defensa Caro-Kann",
    eco: "B10–B19",
    side: "b",
    moves: ["e4", "c6", "d4", "d5"],
    shortDesc: "Solidez de la Francesa pero dejando libre el alfil de casillas claras desde el inicio.",
    metaDesc: "Guía de la Defensa Caro-Kann: Variante Clásica y del Avance, planes de ambos bandos y tablero interactivo con Stockfish 19.",
    intro: "Al preparar ...d5 con ...c6 en lugar de ...e6, las negras mantienen abierta la diagonal del alfil de c8 y suelen sacarlo a f5 antes de cerrar la cadena.",
    whitePlans: [
      "En el Avance (3.e5), ganar espacio y molestar al alfil de f5 con h4 o Cf3-h4.",
      "En la línea Clásica (3.Cc3 dxe4 4.Cxe4), aprovechar el dominio de espacio y la actividad de piezas.",
      "Buscar finales o medio juegos con mayor movilidad en el centro.",
    ],
    blackPlans: [
      "Desarrollar el alfil de casillas claras fuera de la cadena de peones (...Af5) antes de jugar ...e6.",
      "Ruptura típica con ...c5 para desafiar el centro blanco.",
      "Confiar en una estructura muy sólida que aguanta bien hasta el final.",
    ],
    mistakes: [
      "Dejar atrapado el alfil en f5 tras g4-h4-h5 sin haber preparado una retirada (...h6 o ...e6).",
      "Jugar ...c5 con el rey todavía en el centro cuando las blancas pueden abrir líneas rápido.",
    ],
    variants: [
      { name: "Variante Clásica", moves: ["e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4", "Bf5", "Ng3", "Bg6"] },
      { name: "Variante del Avance", moves: ["e4", "c6", "d4", "d5", "e5", "Bf5", "Nf3", "e6"] },
    ],
  },
  {
    slug: "sistema-londres",
    title: "Sistema Londres",
    eco: "D00–D02",
    side: "w",
    moves: ["d4", "d5", "Bf4"],
    shortDesc: "Esquema práctico y sólido para Blancas con alfil fuera de la cadena y pirámide e3-c3-d4.",
    metaDesc: "Aprende el Sistema Londres en español: estructura base, ideas contra d5 y Cf6, errores típicos y análisis en ChessLab.",
    intro: "El Sistema Londres prioriza la simplicidad y la estructura: las blancas sacan el alfil a f4 antes de jugar e3, formando un triángulo muy difícil de romper con c3, d4 y e3.",
    whitePlans: [
      "Colocar el alfil en f4 (y retirarlo a g3 o h2 si lo atacan con ...Ch5 o ...Ad6).",
      "Sostener d4 con c3 y e3, desarrollar Cf3 y Cbd2, y decidir el plan según dónde enroque el rival.",
      "Vigilar el salto de caballo a e5 como base de ataque en el flanco de rey.",
    ],
    blackPlans: [
      "Atacar rápido el punto b2 (debilitado al salir el alfil de c1) con ...c5 y ...Db6.",
      "Desafiar el alfil de f4 con ...Ad6 o ...Ch5.",
      "Ganar espacio en el flanco de dama si las blancas juegan demasiado automático.",
    ],
    mistakes: [
      "Colocar las piezas en piloto automático ante ...c5 y ...Db6 sin defender b2 (por ejemplo, con Db3 o c3/Dc2).",
      "Permitir ...Ch5 y cambiar en d6 doblando sin sentido los propios peones cuando empeora el centro.",
    ],
    variants: [
      { name: "Londres contra ...d5", moves: ["d4", "d5", "Bf4", "Nf6", "e3", "c5", "c3", "Nc6", "Nd2"] },
      { name: "Londres contra ...Cf6", moves: ["d4", "Nf6", "Bf4", "d5", "e3", "e6", "Nf3", "c5", "c3"] },
    ],
  },
  {
    slug: "defensa-india-de-rey",
    title: "Defensa India de Rey",
    eco: "E60–E99",
    side: "b",
    moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7"],
    shortDesc: "Contragolpe dinámico con fianchetto en g7 y ataque lateral al rey blanco.",
    metaDesc: "Defensa India de Rey en español: ideas estratégicas, ruptura ...e5 y carreras de ataque en flancos opuestos con Stockfish 19.",
    intro: "En la India de Rey, las negras permiten que las blancas ocupen el centro con peones para luego atacarlo desde los costados con el alfil en g7 y las rupturas ...e5 o ...c5.",
    whitePlans: [
      "Construir el centro amplio con e4, Cf3 y Ae2, y enrocar corto.",
      "Avanzar en el flanco de dama (c5, cxd6, Tc1) para llegar antes que el ataque negro.",
      "Mantener controlado el punto d5 si las negras cierran con ...e5.",
    ],
    blackPlans: [
      "Enrocar pronto y preparar la ruptura ...e5 (o ...c5).",
      "Cuando el centro se cierra con d5, lanzar la avalancha ...f5-f4, ...g5 y ...Cf6-h5/g6 contra el rey blanco.",
      "Aprovechar la gran diagonal del alfil en g7 si el centro se abre.",
    ],
    mistakes: [
      "Retrasar el enroque o jugar sin decidir entre ...e5 y ...c5 mientras las blancas consolidan el centro.",
      "Dejar inactivo el alfil de casillas negras sin preparar el avance ...f5.",
    ],
    variants: [
      { name: "Línea Clásica con ...e5", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "Nf3", "O-O", "Be2", "e5"] },
      { name: "Defensa Grünfeld (relacionada)", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "d5", "cxd5", "Nxd5", "e4", "Nxc3", "bxc3", "Bg7"] },
    ],
  },
];

function headCommon({ title, desc, canonical, jsonLd }) {
  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(desc)}" />
    <meta name="robots" content="index, follow" />
    <meta name="theme-color" content="#1d5c46" />
    <link rel="canonical" href="${canonical}" />
    <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
    <link rel="manifest" href="../manifest.webmanifest" />

    <meta property="og:type" content="article" />
    <meta property="og:locale" content="es_ES" />
    <meta property="og:site_name" content="ChessLab" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(desc)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:image" content="${SITE}/og-image.png" />

    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(title)}" />
    <meta name="twitter:description" content="${esc(desc)}" />
    <meta name="twitter:image" content="${SITE}/og-image.png" />

    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Instrument+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" crossorigin="anonymous" />
    <link rel="stylesheet" href="./guides.css" />
  </head>`;
}

const topbar = `<header class="topbar">
      <a href="../" class="brand" aria-label="ChessLab, inicio">
        <svg class="brand-mark" viewBox="0 0 28 28" aria-hidden="true">
          <rect width="28" height="28" rx="6" fill="#1d5c46"/>
          <rect x="6" y="6" width="8" height="8" fill="#edece6"/>
          <rect x="14" y="14" width="8" height="8" fill="#edece6"/>
          <rect x="14" y="6" width="8" height="8" fill="#4b7358"/>
          <rect x="6" y="14" width="8" height="8" fill="#4b7358"/>
        </svg>
        <span class="brand-name">ChessLab</span>
      </a>
      <nav class="top-links" aria-label="Navegación">
        <a href="./" class="nav-link">Aperturas</a>
        <a href="../" class="btn btn-primary">Abrir tablero</a>
      </nav>
    </header>`;

const footer = `<footer class="footer">
      <span>ChessLab — Estudio de ajedrez abierto en el navegador con Stockfish 19 (WASM).</span>
      <a href="https://github.com/gonsalvo501/ChessLab" target="_blank" rel="noopener noreferrer">Código en GitHub</a>
    </footer>`;

(async () => {
  const { Chess } = await import(pathToFileURL(path.join(ROOT, "node_modules", "chess.js", "dist", "esm", "chess.js")).href);
  const pieceBodies = extractPieceSvgBodies();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // Generar cada guía individual
  for (const g of GUIDES) {
    const { text: movesEs, game } = formatMoveListEs(Chess, g.moves);
    const svg = renderBoardSvg(game, pieceBodies, g.side === "b");
    const canonical = `${SITE}/aperturas/${g.slug}.html`;
    const playUrl = `../?moves=${encodeURIComponent(g.moves.join(","))}&role=${g.side}`;

    const variantItems = g.variants
      .map((v) => {
        const vt = formatMoveListEs(Chess, v.moves).text;
        const vUrl = `../?moves=${encodeURIComponent(v.moves.join(","))}&role=${g.side}`;
        return `<li class="variant-row">
            <div>
              <div class="variant-name">${esc(v.name)}</div>
              <div class="variant-moves">${esc(vt)}</div>
            </div>
            <a href="${vUrl}" class="btn">Analizar</a>
          </li>`;
      })
      .join("\n");

    const related = GUIDES.filter((o) => o.slug !== g.slug)
      .slice(0, 3)
      .map((o) => {
        const ot = formatMoveListEs(Chess, o.moves).text;
        return `<a href="./${o.slug}.html" class="opening-link">
          <span class="opening-link-title">${esc(o.title)}</span>
          <span class="opening-link-moves">${esc(ot)}</span>
          <span class="opening-link-desc">${esc(o.shortDesc)}</span>
        </a>`;
      })
      .join("\n");

    const jsonLd = [
      {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: `${g.title}: guía, planes y variantes`,
        description: g.metaDesc,
        inLanguage: "es",
        dateModified: TODAY,
        mainEntityOfPage: canonical,
        publisher: { "@type": "Organization", name: "ChessLab", url: `${SITE}/` },
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "ChessLab", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Aperturas", item: `${SITE}/aperturas/` },
          { "@type": "ListItem", position: 3, name: g.title, item: canonical },
        ],
      },
    ];

    const html = `${headCommon({
      title: `${g.title} — Guía, planes y variantes | ChessLab`,
      desc: g.metaDesc,
      canonical,
      jsonLd,
    })}
  <body>
    ${topbar}
    <main class="container">
      <nav class="breadcrumbs" aria-label="Migas de pan">
        <a href="../">ChessLab</a>
        <span>/</span>
        <a href="./">Aperturas</a>
        <span>/</span>
        <span>${esc(g.title)}</span>
      </nav>

      <section class="guide-hero">
        <div>
          <h1>${esc(g.title)}</h1>
          <p class="lead">${esc(g.intro)}</p>
          <div class="moves-strip">
            <code class="moves-code">${esc(movesEs)}</code>
            <span class="eco-tag">ECO ${esc(g.eco)}</span>
          </div>
          <div class="hero-actions">
            <a href="${playUrl}" class="btn btn-primary">Abrir en el tablero</a>
            <a href="./" class="btn">Ver todas las aperturas</a>
          </div>
        </div>
        <figure class="diagram-wrap">
          ${svg}
          <figcaption class="diagram-caption">Posición tras ${esc(movesEs)}</figcaption>
        </figure>
      </section>

      <article class="guide-body">
        <h2>Planes habituales para Blancas</h2>
        <ul>${g.whitePlans.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>

        <h2>Planes habituales para Negras</h2>
        <ul>${g.blackPlans.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>

        <h2>Errores frecuentes</h2>
        <ul>${g.mistakes.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>

        <h2>Variantes para probar en Stockfish 19</h2>
        <p>Pulsa Analizar en cualquier línea para cargar la posición exacta en ChessLab y comprobar las tres mejores continuaciones.</p>
        <ul class="variants-list">
          ${variantItems}
        </ul>
      </article>

      <section class="related-section">
        <h2>Otras guías de aperturas</h2>
        <div class="opening-grid">
          ${related}
        </div>
      </section>
    </main>
    ${footer}
  </body>
</html>
`;
    fs.writeFileSync(path.join(OUT_DIR, `${g.slug}.html`), html, "utf8");
    console.log(`Generated aperturas/${g.slug}.html`);
  }

  // Generar índice /aperturas/
  const indexCards = GUIDES.map((g) => {
    const gt = formatMoveListEs(Chess, g.moves).text;
    return `<a href="./${g.slug}.html" class="opening-link">
      <span class="opening-link-title">${esc(g.title)}</span>
      <span class="opening-link-moves">${esc(gt)} · ${esc(g.eco)}</span>
      <span class="opening-link-desc">${esc(g.shortDesc)}</span>
    </a>`;
  }).join("\n");

  const indexCanonical = `${SITE}/aperturas/`;
  const indexJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Guías de aperturas de ajedrez en español",
    url: indexCanonical,
    inLanguage: "es",
    description: "Índice de aperturas clásicas de ajedrez con planes, errores frecuentes y acceso directo al tablero interactivo de ChessLab.",
  };

  const indexHtml = `${headCommon({
    title: "Guías de aperturas de ajedrez en español | ChessLab",
    desc: "Estudia las aperturas de ajedrez más jugadas (Italiana, Española, Siciliana, Gambito de Dama, Francesa, Caro-Kann, Londres e India de Rey) con tablero interactivo y Stockfish 19.",
    canonical: indexCanonical,
    jsonLd: indexJsonLd,
  })}
  <body>
    ${topbar}
    <main class="container">
      <nav class="breadcrumbs" aria-label="Migas de pan">
        <a href="../">ChessLab</a>
        <span>/</span>
        <span>Aperturas</span>
      </nav>
      <header class="index-header">
        <h1>Guías de aperturas de ajedrez</h1>
        <p class="lead">Cada guía resume las ideas de ambos bandos, errores comunes y enlaces que cargan la línea directamente en el tablero de ChessLab para analizarla con Stockfish 19.</p>
      </header>
      <div class="opening-grid">
        ${indexCards}
      </div>
    </main>
    ${footer}
  </body>
</html>
`;
  fs.writeFileSync(path.join(OUT_DIR, "index.html"), indexHtml, "utf8");
  console.log("Generated aperturas/index.html");

  // Actualizar sitemap.xml con todas las URLs
  const urls = [
    { loc: `${SITE}/`, priority: "1.0" },
    { loc: `${SITE}/aperturas/`, priority: "0.9" },
    ...GUIDES.map((g) => ({ loc: `${SITE}/aperturas/${g.slug}.html`, priority: "0.8" })),
  ];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>
`;
  fs.writeFileSync(path.join(ROOT, "public", "sitemap.xml"), sitemap, "utf8");
  console.log(`Updated sitemap.xml with ${urls.length} URLs.`);
})();
