// Conversión flexible entre notación algebraica inglesa (SAN), española y UCI
const EN_TO_ES = {
  K: "R",
  Q: "D",
  R: "T",
  B: "A",
  N: "C",
};

const ES_TO_EN = {
  R: "K",
  D: "Q",
  T: "R",
  A: "B",
  C: "N",
};

/**
 * Convierte SAN en inglés (p. ej. "Nf3", "Qxd5+", "e8=Q") a notación española ("Cf3", "Dxd5+", "e8=D").
 */
export function sanToEs(san) {
  if (!san) return "";
  if (san.startsWith("O-O")) return san;
  return san
    .replace(/^([KQRBN])/, (m) => EN_TO_ES[m] || m)
    .replace(/=([QRBN])/, (_, p) => `=${EN_TO_ES[p] || p}`);
}

/**
 * Convierte un movimiento de notación española a posible SAN inglés.
 * Nota: "R" en español es Rey (K), pero en inglés es Torre (R); por eso el caller
 * debería probar primero el texto tal cual y luego la versión traducida.
 */
export function esToEnSan(input) {
  if (!input) return "";
  const cleaned = input.trim().replace(/0-0-0/g, "O-O-O").replace(/0-0/g, "O-O");
  if (cleaned.startsWith("O-O")) return cleaned;
  return cleaned
    .replace(/^([RDTAC])/, (m) => ES_TO_EN[m] || m)
    .replace(/=([DTAC])/, (_, p) => `=${ES_TO_EN[p] || p}`);
}

/**
 * Intenta aplicar una jugada escrita por el usuario (SAN en español/inglés o UCI "e2e4").
 * No muta la partida si falla. Devuelve el objeto Move de chess.js o null.
 */
export function parseAndTestMove(game, rawInput) {
  const input = (rawInput || "").trim();
  if (!input) return null;

  // 1. Formato UCI: e2e4, e7e8q, e2-e4
  const uciMatch = input.toLowerCase().match(/^([a-h][1-8])[-\s]?([a-h][1-8])([qrbn])?$/);
  if (uciMatch) {
    try {
      const move = game.move({
        from: uciMatch[1],
        to: uciMatch[2],
        promotion: uciMatch[3] || undefined,
      });
      if (move) {
        game.undo();
        return move;
      }
    } catch {
      // Continuar con SAN
    }
  }

  // 2. Candidatos SAN: español convertido primero solo si empieza con D/T/A/C
  //    y probar original primero en caso contrario (evita ambigüedad R = Torre/Rey).
  const normalized = input.replace(/0-0-0/g, "O-O-O").replace(/0-0/g, "O-O");
  const candidates = [];
  if (/^[DTAC]/.test(normalized) || /=[DTAC]/.test(normalized)) {
    candidates.push(esToEnSan(normalized), normalized);
  } else {
    candidates.push(normalized, esToEnSan(normalized));
  }

  for (const cand of candidates) {
    try {
      const move = game.move(cand);
      if (move) {
        game.undo();
        return move;
      }
    } catch {
      // Probar siguiente candidato
    }
  }

  return null;
}

/**
 * Formatea una cadena UCI (e2e4, e7e8q) para mostrar en español legible ("e2 → e4").
 */
export function formatUci(uci) {
  if (!uci || uci.length < 4) return "";
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promo = uci[4] ? `=${EN_TO_ES[uci[4].toUpperCase()] || uci[4].toUpperCase()}` : "";
  return `${from} → ${to}${promo}`;
}

/**
 * Convierte una secuencia UCI (pv de Stockfish) a SAN en español usando un clon de Chess.
 */
export function pvUciToSanEs(ChessClass, fen, uciMoves, maxMoves = 6) {
  const clone = new ChessClass(fen);
  const result = [];
  for (let i = 0; i < Math.min(uciMoves.length, maxMoves); i++) {
    const uci = uciMoves[i];
    if (!uci || uci.length < 4) break;
    try {
      const m = clone.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4] || undefined,
      });
      if (!m) break;
      result.push(sanToEs(m.san));
    } catch {
      break;
    }
  }
  return result;
}
