// Libro indexado por posición normalizada (FEN sin contadores) para detectar transposiciones.
import { Chess } from "../vendor/chess.js";
import { sanToEs } from "./notation.js";

const OPENING_LINES = [
  // Nodos troncales para nombres precisos
  { name: "Apertura de Peón de Rey", moves: ["e4", "e5"] },
  { name: "Apertura de Caballo de Rey", moves: ["e4", "e5", "Nf3"] },
  { name: "Apertura del Caballo de Rey (2...Cc6)", moves: ["e4", "e5", "Nf3", "Nc6"] },
  { name: "Apertura de Peón de Dama", moves: ["d4", "d5"] },
  { name: "Defensa India", moves: ["d4", "Nf6"] },

  // Aperturas Abiertas (1.e4 e5)
  { name: "Apertura Italiana", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4"] },
  { name: "Giuoco Piano", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3"] },
  { name: "Defensa de los Dos Caballos", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "d3", "Bc5"] },
  { name: "Ataque Fried Liver (Fegatello)", moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5", "d5", "exd5", "Nxd5", "Nxf7"] },
  { name: "Apertura Española (Ruy López)", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5"] },
  { name: "Ruy López: Defensa Morphy", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7", "Re1", "b5", "Bb3", "d6", "c3", "O-O"] },
  { name: "Ruy López: Variante del Cambio", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Bxc6", "dxc6", "O-O"] },
  { name: "Ruy López: Defensa Berlinesa", moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "O-O", "Nxe4", "d4"] },
  { name: "Apertura Escocesa", moves: ["e4", "e5", "Nf3", "Nc6", "d4", "exd4", "Nxd4", "Nf6", "Nc3", "Bb4"] },
  { name: "Defensa Petrov (Rusa)", moves: ["e4", "e5", "Nf3", "Nf6", "Nxe5", "d6", "Nf3", "Nxe4", "d4", "d5"] },
  { name: "Apertura Vienesa", moves: ["e4", "e5", "Nc3", "Nf6", "f4", "d5"] },
  { name: "Gambito de Rey", moves: ["e4", "e5", "f4", "exf4", "Nf3", "g5"] },
  { name: "Defensa Philidor", moves: ["e4", "e5", "Nf3", "d6", "d4", "exd4", "Nxd4", "Nf6", "Nc3"] },

  // Semiabiertas (1.e4 != e5)
  { name: "Defensa Siciliana", moves: ["e4", "c5"] },
  { name: "Siciliana Abierta", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3"] },
  { name: "Siciliana Najdorf", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6", "Be3", "e5", "Nb3"] },
  { name: "Siciliana Dragón", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "g6", "Be3", "Bg7", "f3", "O-O", "Qd2"] },
  { name: "Siciliana Clásica", moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "Nc6", "Bg5"] },
  { name: "Siciliana Sveshnikov", moves: ["e4", "c5", "Nf3", "Nc6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "e5", "Ndb5", "d6"] },
  { name: "Siciliana Alapin (c3)", moves: ["e4", "c5", "c3", "d5", "exd5", "Qxd5", "d4"] },
  { name: "Siciliana Rossolimo", moves: ["e4", "c5", "Nf3", "Nc6", "Bb5", "g6", "O-O"] },
  { name: "Defensa Francesa", moves: ["e4", "e6", "d4", "d5"] },
  { name: "Francesa: Variante del Avance", moves: ["e4", "e6", "d4", "d5", "e5", "c5", "c3", "Nc6", "Nf3"] },
  { name: "Francesa: Variante Tarrasch", moves: ["e4", "e6", "d4", "d5", "Nd2", "Nf6", "e5", "Nfd7"] },
  { name: "Francesa: Variante Winawer", moves: ["e4", "e6", "d4", "d5", "Nc3", "Bb4", "e5", "c5"] },
  { name: "Defensa Caro-Kann", moves: ["e4", "c6", "d4", "d5"] },
  { name: "Caro-Kann: Variante Clásica", moves: ["e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4", "Bf5", "Ng3", "Bg6"] },
  { name: "Caro-Kann: Variante del Avance", moves: ["e4", "c6", "d4", "d5", "e5", "Bf5", "Nf3", "e6"] },
  { name: "Defensa Escandinava", moves: ["e4", "d5", "exd5", "Qxd5", "Nc3", "Qa5", "d4", "Nf6"] },
  { name: "Defensa Alekhine", moves: ["e4", "Nf6", "e5", "Nd5", "d4", "d6", "Nf3"] },
  { name: "Defensa Pirc", moves: ["e4", "d6", "d4", "Nf6", "Nc3", "g6", "Nf3", "Bg7"] },

  // Aperturas Cerradas (1.d4)
  { name: "Gambito de Dama", moves: ["d4", "d5", "c4"] },
  { name: "Gambito de Dama Declinado", moves: ["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Bg5", "Be7", "e3", "O-O", "Nf3"] },
  { name: "Gambito de Dama Aceptado", moves: ["d4", "d5", "c4", "dxc4", "Nf3", "Nf6", "e3", "e6", "Bxc4", "c5"] },
  { name: "Defensa Eslava", moves: ["d4", "d5", "c4", "c6", "Nf3", "Nf6", "Nc3", "dxc4", "a4", "Bf5"] },
  { name: "Defensa Semieslava", moves: ["d4", "d5", "c4", "c6", "Nf3", "Nf6", "Nc3", "e6", "e3", "Nbd7"] },
  { name: "Sistema Londres", moves: ["d4", "d5", "Bf4", "Nf6", "e3", "c5", "c3", "Nc6", "Nd2"] },
  { name: "Sistema Londres (vs Cf6)", moves: ["d4", "Nf6", "Bf4", "d5", "e3", "e6", "Nf3", "c5", "c3"] },
  { name: "Defensa India de Rey", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "Nf3", "O-O", "Be2", "e5"] },
  { name: "Defensa Grünfeld", moves: ["d4", "Nf6", "c4", "g6", "Nc3", "d5", "cxd5", "Nxd5", "e4", "Nxc3", "bxc3", "Bg7"] },
  { name: "Defensa Nimzoindia", moves: ["d4", "Nf6", "c4", "e6", "Nc3", "Bb4", "Qc2", "O-O", "a3", "Bxc3+", "Qxc3"] },
  { name: "Defensa India de Dama", moves: ["d4", "Nf6", "c4", "e6", "Nf3", "b6", "g3", "Bb7", "Bg2", "Be7"] },
  { name: "Defensa Holandesa", moves: ["d4", "f5", "g3", "Nf6", "Bg2", "e6", "Nf3"] },
  { name: "Apertura Catalana", moves: ["d4", "Nf6", "c4", "e6", "g3", "d5", "Bg2", "Be7", "Nf3", "O-O", "O-O"] },

  // Flanco
  { name: "Apertura Inglesa", moves: ["c4", "e5", "Nc3", "Nf6", "Nf3", "Nc6", "g3"] },
  { name: "Apertura Inglesa (Simétrica)", moves: ["c4", "c5", "Nc3", "Nc6", "g3", "g6", "Bg2", "Bg7"] },
  { name: "Apertura Réti", moves: ["Nf3", "d5", "c4", "d4", "e3"] },
  { name: "Defensa Moderna", moves: ["e4", "g6", "d4", "Bg7", "Nc3", "d6"] },

  // Algunas respuestas prácticas desde la posición inicial
  { name: "Posición inicial", moves: ["e4"] },
  { name: "Posición inicial", moves: ["d4"] },
  { name: "Posición inicial", moves: ["c4"] },
  { name: "Posición inicial", moves: ["Nf3"] },
];

/**
 * Clave única de posición (sin reloj de medias jugadas ni número de jugada),
 * equivalente conceptual a una clave Zobrist para detectar transposiciones.
 */
export function positionKey(fen) {
  return fen.split(" ").slice(0, 4).join(" ");
}

function buildOpeningBook() {
  // key -> { names: Map<string, number>, moves: Map<string, { uci, san, sanEs, count, names }> }
  const table = new Map();

  for (const line of OPENING_LINES) {
    const game = new Chess();
    for (let i = 0; i < line.moves.length; i++) {
      const beforeKey = positionKey(game.fen());
      let move;
      try {
        move = game.move(line.moves[i]);
      } catch {
        break;
      }
      if (!move) break;

      const uci = move.from + move.to + (move.promotion || "");

      if (!table.has(beforeKey)) {
        table.set(beforeKey, {
          name: null,
          moves: new Map(),
        });
      }
      const entry = table.get(beforeKey);

      if (!entry.moves.has(uci)) {
        entry.moves.set(uci, {
          uci,
          san: move.san,
          sanEs: sanToEs(move.san),
          count: 0,
          openingName: line.name === "Posición inicial" ? null : line.name,
        });
      }
      entry.moves.get(uci).count += 1;

      const afterKey = positionKey(game.fen());
      if (!table.has(afterKey)) {
        table.set(afterKey, {
          name: null,
          moves: new Map(),
        });
      }
      if (line.name !== "Posición inicial" && i === line.moves.length - 1) {
        table.get(afterKey).name = line.name;
      }
    }
  }

  return table;
}

const BOOK = buildOpeningBook();

/**
 * Consulta el libro de aperturas para un FEN dado.
 * Devuelve { openingName, moves: [{ uci, san, sanEs, count, openingName }] } o null.
 */
export function lookupOpening(fen) {
  const entry = BOOK.get(positionKey(fen));
  if (!entry) return null;

  const moves = Array.from(entry.moves.values()).sort((a, b) => b.count - a.count);
  return {
    openingName: entry.name || null,
    moves,
  };
}

/**
 * Devuelve el nombre de la apertura más reciente alcanzada en el historial de posiciones.
 */
export function detectOpeningName(fenHistory) {
  for (let i = fenHistory.length - 1; i >= 0; i--) {
    const entry = BOOK.get(positionKey(fenHistory[i]));
    if (entry && entry.name) return entry.name;
  }
  return null;
}

export function getBookSize() {
  return BOOK.size;
}
