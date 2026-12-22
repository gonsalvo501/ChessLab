import { Chess } from "../vendor/chess.js";
import { PIECE_SVGS, PIECE_VALUES } from "./pieces.js";
import { sanToEs, parseAndTestMove, formatUci, pvUciToSanEs } from "./notation.js";
import { lookupOpening, detectOpeningName, getBookSize } from "./openings.js";
import { StockfishEngine } from "./engine.js";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const START_COUNTS = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const UNICODE_CAPTURED = {
  w: { q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
  b: { q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" },
};

// Estado de la aplicación
const state = {
  game: new Chess(),
  fenHistory: [],
  redoStack: [],
  flipped: false,
  role: "w", // "w" | "b" | "both"
  alwaysAnalyze: false,
  selectedSquare: null,
  legalTargets: [],
  lastMove: null, // { from, to }
  depth: 16,
  engineState: "loading",
  // Recomendación actual
  currentBook: null,
  engineLines: [],
  engineBestUci: null,
  engineDepth: 0,
  engineNps: 0,
  sourceMode: "waiting", // "waiting" | "book" | "stockfish"
  bestMoveUci: null,
  hoveredArrowUci: null,
  // Drag
  drag: null,
  pendingPromotion: null,
};

state.fenHistory = [state.game.fen()];

// Referencias DOM
const dom = {
  engineDot: document.getElementById("engineDot"),
  engineStatusText: document.getElementById("engineStatusText"),
  evalBar: document.getElementById("evalBar"),
  evalScore: document.getElementById("evalScore"),
  evalCaption: document.getElementById("evalCaption"),
  topSwatch: document.getElementById("topSwatch"),
  topLabel: document.getElementById("topLabel"),
  topRole: document.getElementById("topRole"),
  topCaptured: document.getElementById("topCaptured"),
  bottomSwatch: document.getElementById("bottomSwatch"),
  bottomLabel: document.getElementById("bottomLabel"),
  bottomRole: document.getElementById("bottomRole"),
  bottomCaptured: document.getElementById("bottomCaptured"),
  board: document.getElementById("board"),
  arrowOverlay: document.getElementById("arrowOverlay"),
  promoOverlay: document.getElementById("promoOverlay"),
  promoChoices: document.getElementById("promoChoices"),
  btnUndo: document.getElementById("btnUndo"),
  btnRedo: document.getElementById("btnRedo"),
  btnFlip: document.getElementById("btnFlip"),
  btnNew: document.getElementById("btnNew"),
  btnAnalyze: document.getElementById("btnAnalyze"),
  moveForm: document.getElementById("moveForm"),
  moveInput: document.getElementById("moveInput"),
  moveFeedback: document.getElementById("moveFeedback"),
  turnChip: document.getElementById("turnChip"),
  roleButtons: Array.from(document.querySelectorAll(".seg-btn")),
  alwaysAnalyze: document.getElementById("alwaysAnalyze"),
  sourceBadge: document.getElementById("sourceBadge"),
  openingBanner: document.getElementById("openingBanner"),
  recMove: document.getElementById("recMove"),
  recCoords: document.getElementById("recCoords"),
  recEval: document.getElementById("recEval"),
  recSummary: document.getElementById("recSummary"),
  btnApplyBest: document.getElementById("btnApplyBest"),
  engineMetrics: document.getElementById("engineMetrics"),
  pvList: document.getElementById("pvList"),
  bookInfo: document.getElementById("bookInfo"),
  depthSelect: document.getElementById("depthSelect"),
  movesHistory: document.getElementById("movesHistory"),
  btnCopyFen: document.getElementById("btnCopyFen"),
  btnCopyPgn: document.getElementById("btnCopyPgn"),
  btnLoadModal: document.getElementById("btnLoadModal"),
  loadModal: document.getElementById("loadModal"),
  loadTextarea: document.getElementById("loadTextarea"),
  loadError: document.getElementById("loadError"),
  btnCloseModal: document.getElementById("btnCloseModal"),
  btnCancelLoad: document.getElementById("btnCancelLoad"),
  btnConfirmLoad: document.getElementById("btnConfirmLoad"),
};

dom.bookInfo.textContent = `Libro: ${getBookSize()} pos.`;

// Inicializar motor Stockfish 19 WASM
const engine = new StockfishEngine({
  onStatus: ({ state: s, text }) => {
    state.engineState = s;
    setEngineIndicator(s, text);
    if (s === "ready") {
      evaluatePosition();
    }
  },
  onUpdate: (data) => {
    if (data.fen !== state.game.fen()) return;
    state.engineLines = data.lines;
    state.engineDepth = data.depth;
    state.engineNps = data.nps;
    if (data.lines.length > 0) {
      state.engineBestUci = data.lines[0].bestUci;
      if (state.sourceMode !== "book") {
        state.sourceMode = "stockfish";
        state.bestMoveUci = data.lines[0].bestUci;
      } else {
        // Mantener mejor jugada calculada si el libro no tiene continuación
        state.bestMoveUci = state.currentBook?.moves?.[0]?.uci || data.lines[0].bestUci;
      }
    }
    setEngineIndicator("thinking", `Calculando prof. ${data.depth}/${state.depth}...`);
    renderAssistant();
    renderArrows();
    renderEvalBar();
  },
  onBestMove: (data) => {
    if (data.fen !== state.game.fen()) return;
    state.engineLines = data.lines;
    state.engineDepth = data.depth;
    state.engineNps = data.nps;
    if (data.bestUci) {
      state.engineBestUci = data.bestUci;
    } else if (data.lines.length > 0) {
      state.engineBestUci = data.lines[0].bestUci;
    }
    state.sourceMode = data.lines.length > 0 ? "stockfish" : state.currentBook?.moves?.length ? "book" : "waiting";
    state.bestMoveUci = state.engineBestUci || state.currentBook?.moves?.[0]?.uci || null;
    setEngineIndicator("ready", "Stockfish 19 listo");
    renderAssistant();
    renderArrows();
    renderEvalBar();
  },
  onError: (msg) => {
    setEngineIndicator("error", "Error de motor");
    setFeedback(msg, "error");
  },
});

function setEngineIndicator(mode, text) {
  dom.engineDot.className = `status-dot ${mode}`;
  dom.engineStatusText.textContent = text;
}

function setFeedback(text, kind = "") {
  dom.moveFeedback.textContent = text;
  dom.moveFeedback.className = `move-feedback${kind ? " " + kind : ""}`;
}

function shouldAutoAnalyze() {
  if (state.game.isGameOver()) return false;
  if (state.role === "both") return true;
  if (state.alwaysAnalyze) return true;
  return state.game.turn() === state.role;
}

function isUsersTurn() {
  if (state.role === "both") return true;
  return state.game.turn() === state.role;
}

// Ejecuta una jugada validada y actualiza todo
function commitMove(moveInput, { fromHistory = false } = {}) {
  let move;
  try {
    move = state.game.move(moveInput);
  } catch {
    return false;
  }
  if (!move) return false;

  if (!fromHistory) {
    state.redoStack = [];
  }
  state.fenHistory.push(state.game.fen());
  state.lastMove = { from: move.from, to: move.to };
  state.selectedSquare = null;
  state.legalTargets = [];
  state.hoveredArrowUci = null;

  clearAnalysisCache();
  renderAll();

  const who = move.color === "w" ? "Blancas" : "Negras";
  if (state.game.isCheckmate()) {
    setFeedback(`¡Jaque mate! Ganan las ${who}.`, "ok");
  } else if (state.game.isStalemate()) {
    setFeedback("Tablas por ahogado.", "");
  } else if (state.game.isDraw()) {
    setFeedback("Tablas.", "");
  } else if (state.game.isCheck()) {
    setFeedback(`${who} jugaron ${sanToEs(move.san)} — ¡Jaque!`, "ok");
  } else {
    setFeedback(`${who} jugaron ${sanToEs(move.san)}.`, "");
  }

  evaluatePosition();
  return true;
}

function clearAnalysisCache() {
  state.currentBook = null;
  state.engineLines = [];
  state.engineBestUci = null;
  state.engineDepth = 0;
  state.engineNps = 0;
  state.sourceMode = "waiting";
  state.bestMoveUci = null;
  state.hoveredArrowUci = null;
}

function evaluatePosition({ force = false } = {}) {
  if (state.game.isGameOver()) {
    engine.stop();
    renderAssistant();
    renderArrows();
    renderEvalBar();
    return;
  }

  const fen = state.game.fen();
  const bookHit = lookupOpening(fen);
  state.currentBook = bookHit && bookHit.moves.length > 0 ? bookHit : null;

  if (!force && !shouldAutoAnalyze()) {
    engine.stop();
    state.sourceMode = "waiting";
    state.bestMoveUci = null;
    renderAssistant();
    renderArrows();
    renderEvalBar();
    return;
  }

  // Mostrar respuesta instantánea del libro mientras Stockfish profundiza
  if (state.currentBook) {
    state.sourceMode = "book";
    state.bestMoveUci = state.currentBook.moves[0].uci;
  } else {
    state.sourceMode = "stockfish";
    state.bestMoveUci = null;
  }

  renderAssistant();
  renderArrows();

  if (engine.ready) {
    setEngineIndicator("thinking", `Analizando prof. 1/${state.depth}...`);
  }
  engine.analyze({ fen, depth: state.depth, multiPv: 3 });
}

function undoMove() {
  const undone = state.game.undo();
  if (!undone) return;
  state.redoStack.push(undone);
  state.fenHistory.pop();
  const hist = state.game.history({ verbose: true });
  state.lastMove = hist.length ? { from: hist[hist.length - 1].from, to: hist[hist.length - 1].to } : null;
  state.selectedSquare = null;
  state.legalTargets = [];
  clearAnalysisCache();
  renderAll();
  setFeedback(`Se deshizo ${sanToEs(undone.san)}.`);
  evaluatePosition();
}

function redoMove() {
  const move = state.redoStack.pop();
  if (!move) return;
  commitMove({ from: move.from, to: move.to, promotion: move.promotion }, { fromHistory: true });
}

function resetGame() {
  engine.stop();
  state.game = new Chess();
  state.fenHistory = [state.game.fen()];
  state.redoStack = [];
  state.lastMove = null;
  state.selectedSquare = null;
  state.legalTargets = [];
  clearAnalysisCache();
  renderAll();
  setFeedback("Nueva partida lista.");
  evaluatePosition();
}

function applyBestMove() {
  const uci = state.bestMoveUci;
  if (!uci || state.game.isGameOver()) return;
  commitMove({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci[4] || undefined,
  });
}

// Renderizado completo
function renderAll() {
  renderStrips();
  renderBoard();
  renderArrows();
  renderHistory();
  renderAssistant();
  renderEvalBar();
  dom.btnUndo.disabled = state.game.history().length === 0;
  dom.btnRedo.disabled = state.redoStack.length === 0;
  dom.turnChip.textContent = state.game.isGameOver()
    ? "Partida terminada"
    : `Turno: ${state.game.turn() === "w" ? "Blancas" : "Negras"}`;
}

function computeCaptured() {
  const present = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  const mat = { w: 0, b: 0 };
  for (const row of state.game.board()) {
    for (const sq of row) {
      if (!sq) continue;
      if (sq.type !== "k") {
        present[sq.color][sq.type] += 1;
        mat[sq.color] += PIECE_VALUES[sq.type];
      }
    }
  }
  const capturedBy = { w: [], b: [] };
  for (const type of ["q", "r", "b", "n", "p"]) {
    const missingBlack = Math.max(0, START_COUNTS[type] - present.b[type]);
    const missingWhite = Math.max(0, START_COUNTS[type] - present.w[type]);
    for (let i = 0; i < missingBlack; i++) capturedBy.w.push(UNICODE_CAPTURED.b[type]);
    for (let i = 0; i < missingWhite; i++) capturedBy.b.push(UNICODE_CAPTURED.w[type]);
  }
  return {
    capturedBy,
    diffWhite: mat.w - mat.b,
  };
}

function renderStrips() {
  const topColor = state.flipped ? "w" : "b";
  const bottomColor = state.flipped ? "b" : "w";
  const { capturedBy, diffWhite } = computeCaptured();

  const applyStrip = (color, swatch, label, roleEl, capEl) => {
    swatch.className = `color-swatch ${color}`;
    label.textContent = color === "w" ? "Blancas" : "Negras";
    if (state.role === "both") {
      roleEl.textContent = "Análisis";
      roleEl.className = "role-tag";
    } else if (state.role === color) {
      roleEl.textContent = "Tú";
      roleEl.className = "role-tag";
    } else {
      roleEl.textContent = "Rival";
      roleEl.className = "role-tag rival";
    }

    const diff = color === "w" ? diffWhite : -diffWhite;
    const piecesStr = capturedBy[color].join("");
    capEl.innerHTML = piecesStr + (diff > 0 ? `<span class="material-plus">+${diff}</span>` : "");
  };

  applyStrip(topColor, dom.topSwatch, dom.topLabel, dom.topRole, dom.topCaptured);
  applyStrip(bottomColor, dom.bottomSwatch, dom.bottomLabel, dom.bottomRole, dom.bottomCaptured);
}

function findCheckedKingSquare() {
  if (!state.game.isCheck()) return null;
  const turn = state.game.turn();
  const board = state.game.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = board[r][f];
      if (sq && sq.type === "k" && sq.color === turn) {
        return sq.square;
      }
    }
  }
  return null;
}

function renderBoard() {
  const boardArr = state.game.board();
  const checkedSq = findCheckedKingSquare();
  const legalMap = new Map(state.legalTargets.map((m) => [m.to, m]));

  dom.board.innerHTML = "";
  for (let vr = 0; vr < 8; vr++) {
    for (let vf = 0; vf < 8; vf++) {
      const r = state.flipped ? 7 - vr : vr;
      const f = state.flipped ? 7 - vf : vf;
      const rank = 8 - r;
      const file = FILES[f];
      const squareName = file + rank;
      const isLight = (r + f) % 2 === 0;

      const cell = document.createElement("div");
      cell.className = `square ${isLight ? "light" : "dark"}`;
      cell.dataset.square = squareName;
      cell.setAttribute("role", "gridcell");

      if (state.lastMove && (state.lastMove.from === squareName || state.lastMove.to === squareName)) {
        cell.classList.add("last-move");
      }
      if (state.selectedSquare === squareName) {
        cell.classList.add("selected");
      }
      if (checkedSq === squareName) {
        cell.classList.add("in-check");
      }

      if (vf === 0) {
        const rankLabel = document.createElement("span");
        rankLabel.className = "coord coord-rank";
        rankLabel.textContent = String(rank);
        cell.appendChild(rankLabel);
      }
      if (vr === 7) {
        const fileLabel = document.createElement("span");
        fileLabel.className = "coord coord-file";
        fileLabel.textContent = file;
        cell.appendChild(fileLabel);
      }

      const piece = boardArr[r][f];
      if (piece) {
        const pEl = document.createElement("div");
        pEl.className = "piece";
        pEl.dataset.square = squareName;
        pEl.innerHTML = PIECE_SVGS[piece.color + piece.type.toUpperCase()];
        cell.appendChild(pEl);
      }

      const legalMove = legalMap.get(squareName);
      if (legalMove) {
        const marker = document.createElement("span");
        marker.className = piece || legalMove.flags.includes("e") ? "legal-ring" : "legal-dot";
        cell.appendChild(marker);
      }

      dom.board.appendChild(cell);
    }
  }
}

function squareCenter(squareName) {
  const f = FILES.indexOf(squareName[0]);
  const r = 8 - Number(squareName[1]);
  const vf = state.flipped ? 7 - f : f;
  const vr = state.flipped ? 7 - r : r;
  return { x: vf * 100 + 50, y: vr * 100 + 50 };
}

function renderArrows() {
  const defs = dom.arrowOverlay.querySelector("defs");
  dom.arrowOverlay.innerHTML = "";
  if (defs) dom.arrowOverlay.appendChild(defs);

  if (state.game.isGameOver()) return;

  const toDraw = [];
  if (state.engineLines.length > 0) {
    const styles = [
      { color: "#1d5c46", marker: "head-best", width: 15, opacity: 0.9 },
      { color: "#2563eb", marker: "head-alt1", width: 11, opacity: 0.62 },
      { color: "#b45309", marker: "head-alt2", width: 9, opacity: 0.52 },
    ];
    for (let i = 0; i < Math.min(state.engineLines.length, 3); i++) {
      const uci = state.engineLines[i].bestUci;
      if (!uci) continue;
      const isHovered = state.hoveredArrowUci === uci;
      toDraw.push({
        uci,
        color: styles[i].color,
        marker: styles[i].marker,
        width: isHovered ? 18 : styles[i].width,
        opacity: state.hoveredArrowUci ? (isHovered ? 0.96 : 0.22) : styles[i].opacity,
      });
    }
  } else if (state.sourceMode === "book" && state.currentBook) {
    state.currentBook.moves.slice(0, 3).forEach((m, idx) => {
      const isHovered = state.hoveredArrowUci === m.uci;
      toDraw.push({
        uci: m.uci,
        color: idx === 0 ? "#5b46b8" : "#2563eb",
        marker: idx === 0 ? "head-book" : "head-alt1",
        width: isHovered ? 17 : idx === 0 ? 14 : 10,
        opacity: state.hoveredArrowUci ? (isHovered ? 0.95 : 0.22) : idx === 0 ? 0.88 : 0.52,
      });
    });
  }

  // Dibujar primero las secundarias para que la principal quede encima
  for (let i = toDraw.length - 1; i >= 0; i--) {
    const item = toDraw[i];
    const from = squareCenter(item.uci.slice(0, 2));
    const to = squareCenter(item.uci.slice(2, 4));
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;
    const shortenEnd = 22;
    const startOffset = 10;
    const x1 = from.x + (dx / len) * startOffset;
    const y1 = from.y + (dy / len) * startOffset;
    const x2 = to.x - (dx / len) * shortenEnd;
    const y2 = to.y - (dy / len) * shortenEnd;

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", String(x1));
    line.setAttribute("y1", String(y1));
    line.setAttribute("x2", String(x2));
    line.setAttribute("y2", String(y2));
    line.setAttribute("stroke", item.color);
    line.setAttribute("stroke-width", String(item.width));
    line.setAttribute("stroke-linecap", "round");
    line.setAttribute("stroke-opacity", String(item.opacity));
    line.setAttribute("marker-end", `url(#${item.marker})`);
    dom.arrowOverlay.appendChild(line);
  }
}

function formatScore(scoreType, scoreValue) {
  if (scoreType === "mate") {
    const sign = scoreValue > 0 ? "+" : "-";
    return `${sign}M${Math.abs(scoreValue)}`;
  }
  const pawns = scoreValue / 100;
  if (Math.abs(pawns) < 0.05) return "0.0";
  return `${pawns > 0 ? "+" : ""}${pawns.toFixed(1)}`;
}

function describePosition(scoreType, scoreValue) {
  if (scoreType === "mate") {
    return scoreValue > 0
      ? `Mate forzado para Blancas en ${Math.abs(scoreValue)} jugada${Math.abs(scoreValue) === 1 ? "" : "s"}.`
      : `Mate forzado para Negras en ${Math.abs(scoreValue)} jugada${Math.abs(scoreValue) === 1 ? "" : "s"}.`;
  }
  const pawns = scoreValue / 100;
  const abs = Math.abs(pawns);
  const leader = pawns > 0 ? "Blancas" : "Negras";
  if (abs < 0.3) return "Posición prácticamente igualada.";
  if (abs < 1.0) return `Ligera ventaja para ${leader}.`;
  if (abs < 2.5) return `Ventaja clara para ${leader}.`;
  if (abs < 5.0) return `Ventaja decisiva para ${leader}.`;
  return `Posición completamente ganadora para ${leader}.`;
}

function renderEvalBar() {
  if (state.game.isCheckmate()) {
    const whiteWon = state.game.turn() === "b";
    dom.evalBar.style.setProperty("--black-pct", whiteWon ? "0%" : "100%");
    dom.evalScore.textContent = whiteWon ? "1-0" : "0-1";
    dom.evalScore.className = `eval-score${whiteWon ? "" : " on-dark"}`;
    dom.evalCaption.textContent = "Mate";
    return;
  }

  const topLine = state.engineLines[0];
  if (!topLine) {
    dom.evalBar.style.setProperty("--black-pct", "50%");
    dom.evalScore.textContent = "0.0";
    dom.evalScore.className = "eval-score";
    dom.evalCaption.textContent = state.sourceMode === "book" ? "Teoría" : "Igualado";
    return;
  }

  let whitePct = 50;
  if (topLine.scoreType === "mate") {
    whitePct = topLine.scoreValue > 0 ? 100 : 0;
  } else {
    // Curva sigmoide suave para mapear centipeones a porcentaje visual
    whitePct = 50 + 50 * Math.tanh(topLine.scoreValue / 420);
  }
  const blackPct = Math.max(2, Math.min(98, 100 - whitePct));
  if (topLine.scoreType === "mate") {
    dom.evalBar.style.setProperty("--black-pct", topLine.scoreValue > 0 ? "0%" : "100%");
  } else {
    dom.evalBar.style.setProperty("--black-pct", `${blackPct.toFixed(1)}%`);
  }

  const formatted = formatScore(topLine.scoreType, topLine.scoreValue);
  dom.evalScore.textContent = formatted;
  const darkFavored = topLine.scoreValue < -20 || (topLine.scoreType === "mate" && topLine.scoreValue < 0);
  dom.evalScore.className = `eval-score${darkFavored ? " on-dark" : ""}`;
  dom.evalCaption.textContent =
    topLine.scoreType === "mate"
      ? "Mate"
      : Math.abs(topLine.scoreValue) < 30
      ? "Igualado"
      : topLine.scoreValue > 0
      ? "Blancas"
      : "Negras";
}

function uciToSanEs(uci) {
  if (!uci || uci.length < 4) return "—";
  const clone = new Chess(state.game.fen());
  try {
    const m = clone.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] || undefined,
    });
    return m ? sanToEs(m.san) : uci;
  } catch {
    return uci;
  }
}

function renderAssistant() {
  const openingName = detectOpeningName(state.fenHistory);
  if (openingName) {
    dom.openingBanner.textContent = `Apertura: ${openingName}`;
    dom.openingBanner.classList.remove("hidden");
  } else {
    dom.openingBanner.classList.add("hidden");
  }

  if (state.game.isGameOver()) {
    dom.sourceBadge.textContent = "Fin";
    dom.sourceBadge.className = "source-tag";
    dom.recMove.textContent = state.game.isCheckmate() ? "Jaque mate" : "Tablas";
    dom.recCoords.textContent = "Pulsa Nueva partida para empezar otra.";
    dom.recEval.textContent = "—";
    dom.recEval.className = "rec-eval";
    dom.recSummary.textContent = "";
    dom.btnApplyBest.disabled = true;
    dom.engineMetrics.textContent = "—";
    dom.pvList.innerHTML = `<li class="pv-empty">La partida ha finalizado.</li>`;
    return;
  }

  if (state.sourceMode === "waiting" && !isUsersTurn() && !state.alwaysAnalyze) {
    dom.sourceBadge.textContent = "Turno rival";
    dom.sourceBadge.className = "source-tag";
    dom.recMove.textContent = "Esperando rival";
    dom.recCoords.textContent = "Mueve su pieza en el tablero o escríbela abajo.";
    dom.recEval.textContent = "—";
    dom.recEval.className = "rec-eval";
    dom.recSummary.textContent =
      "Cuando registres la jugada del rival, calcularé tu mejor respuesta.";
    dom.btnApplyBest.disabled = true;
    dom.engineMetrics.textContent = "En pausa";
    dom.pvList.innerHTML = `<li class="pv-empty">Activa el cálculo en turno rival o pulsa Analizar posición.</li>`;
    return;
  }

  const hasEngine = state.engineLines.length > 0;
  const hasBook = Boolean(state.currentBook && state.currentBook.moves.length > 0);

  if (hasEngine) {
    dom.sourceBadge.textContent = hasBook ? "Libro + Stockfish 19" : "Stockfish 19";
    dom.sourceBadge.className = "source-tag stockfish";
  } else if (hasBook) {
    dom.sourceBadge.textContent = "Libro";
    dom.sourceBadge.className = "source-tag book";
  } else {
    dom.sourceBadge.textContent = "Calculando";
    dom.sourceBadge.className = "source-tag";
  }

  const bestUci = state.bestMoveUci;
  if (bestUci) {
    dom.recMove.textContent = uciToSanEs(bestUci);
    dom.recCoords.textContent = `Mover: ${formatUci(bestUci)}`;
    dom.btnApplyBest.disabled = false;
  } else {
    dom.recMove.textContent = "...";
    dom.recCoords.textContent = "Analizando mejores variantes...";
    dom.btnApplyBest.disabled = true;
  }

  if (hasEngine) {
    const top = state.engineLines[0];
    const scoreTxt = formatScore(top.scoreType, top.scoreValue);
    dom.recEval.textContent = scoreTxt;
    dom.recEval.className = `rec-eval ${
      top.scoreValue > 20 || (top.scoreType === "mate" && top.scoreValue > 0)
        ? "pos"
        : top.scoreValue < -20 || (top.scoreType === "mate" && top.scoreValue < 0)
        ? "neg"
        : ""
    }`;
    dom.recSummary.textContent = describePosition(top.scoreType, top.scoreValue);
    const knps = state.engineNps ? `${(state.engineNps / 1000).toFixed(0)} kN/s` : "";
    dom.engineMetrics.textContent = `Prof. ${state.engineDepth}/${state.depth}${knps ? ` · ${knps}` : ""}`;
  } else if (hasBook) {
    dom.recEval.textContent = "Libro";
    dom.recEval.className = "rec-eval";
    dom.recSummary.textContent = "Jugada teórica recomendada de la base de aperturas (Stockfish profundizando...).";
    dom.engineMetrics.textContent = "Consulta hash";
  } else {
    dom.recEval.textContent = "—";
    dom.recEval.className = "rec-eval";
    dom.recSummary.textContent = "";
    dom.engineMetrics.textContent = "Buscando...";
  }

  // Lista Top 3
  dom.pvList.innerHTML = "";
  if (hasEngine) {
    state.engineLines.slice(0, 3).forEach((line, idx) => {
      const sanList = pvUciToSanEs(Chess, state.game.fen(), line.pv, 6);
      const li = document.createElement("li");
      li.className = "pv-item";
      li.title = "Haz clic para aplicar esta jugada";

      const scoreCls =
        line.scoreValue > 20 || (line.scoreType === "mate" && line.scoreValue > 0)
          ? "pos"
          : line.scoreValue < -20 || (line.scoreType === "mate" && line.scoreValue < 0)
          ? "neg"
          : "eq";

      li.innerHTML = `
        <span class="pv-rank r${idx + 1}">${idx + 1}</span>
        <span class="pv-move">${sanList[0] || uciToSanEs(line.bestUci)}</span>
        <span class="pv-score ${scoreCls}">${formatScore(line.scoreType, line.scoreValue)}</span>
        <span class="pv-line">${sanList.slice(1).join(" ") || formatUci(line.bestUci)}</span>
      `;
      li.addEventListener("mouseenter", () => {
        state.hoveredArrowUci = line.bestUci;
        renderArrows();
      });
      li.addEventListener("mouseleave", () => {
        state.hoveredArrowUci = null;
        renderArrows();
      });
      li.addEventListener("click", () => {
        commitMove({
          from: line.bestUci.slice(0, 2),
          to: line.bestUci.slice(2, 4),
          promotion: line.bestUci[4] || undefined,
        });
      });
      dom.pvList.appendChild(li);
    });
  } else if (hasBook) {
    state.currentBook.moves.slice(0, 3).forEach((m, idx) => {
      const li = document.createElement("li");
      li.className = "pv-item";
      li.title = "Haz clic para aplicar esta jugada de apertura";
      li.innerHTML = `
        <span class="pv-rank book">${idx + 1}</span>
        <span class="pv-move">${m.sanEs}</span>
        <span class="pv-score eq">Teoría</span>
        <span class="pv-line">${m.openingName || formatUci(m.uci)}</span>
      `;
      li.addEventListener("mouseenter", () => {
        state.hoveredArrowUci = m.uci;
        renderArrows();
      });
      li.addEventListener("mouseleave", () => {
        state.hoveredArrowUci = null;
        renderArrows();
      });
      li.addEventListener("click", () => {
        commitMove({
          from: m.uci.slice(0, 2),
          to: m.uci.slice(2, 4),
          promotion: m.uci[4] || undefined,
        });
      });
      dom.pvList.appendChild(li);
    });
  } else {
    dom.pvList.innerHTML = `<li class="pv-empty">Esperando primera evaluación de Stockfish...</li>`;
  }
}

function renderHistory() {
  const history = state.game.history();
  if (history.length === 0) {
    dom.movesHistory.innerHTML = `<span class="muted">Aún no hay jugadas.</span>`;
    return;
  }

  dom.movesHistory.innerHTML = "";
  for (let i = 0; i < history.length; i += 2) {
    const pair = document.createElement("span");
    pair.className = "move-pair";
    const num = Math.floor(i / 2) + 1;
    const wMove = sanToEs(history[i]);
    const bMove = history[i + 1] ? sanToEs(history[i + 1]) : "";
    const wLatest = i === history.length - 1 ? " latest" : "";
    const bLatest = i + 1 === history.length - 1 ? " latest" : "";
    pair.innerHTML = `<span class="move-num">${num}.</span><span class="move-san${wLatest}">${wMove}</span>${
      bMove ? `<span class="move-san${bLatest}">${bMove}</span>` : ""
    }`;
    dom.movesHistory.appendChild(pair);
  }
  dom.movesHistory.scrollTop = dom.movesHistory.scrollHeight;
}

// Interacción con el tablero (clic + arrastrar y soltar)
function selectSquare(sq) {
  const piece = state.game.get(sq);
  if (piece && piece.color === state.game.turn()) {
    state.selectedSquare = sq;
    state.legalTargets = state.game.moves({ square: sq, verbose: true });
    renderBoard();
    return true;
  }
  state.selectedSquare = null;
  state.legalTargets = [];
  renderBoard();
  return false;
}

function attemptMove(from, to) {
  const matching = state.game.moves({ square: from, verbose: true }).filter((m) => m.to === to);
  if (matching.length === 0) return false;

  const needsPromo = matching.some((m) => Boolean(m.promotion));
  if (needsPromo) {
    openPromotionPicker(from, to, state.game.turn());
    return true;
  }
  return commitMove({ from, to });
}

function openPromotionPicker(from, to, color) {
  state.pendingPromotion = { from, to };
  dom.promoChoices.innerHTML = "";
  for (const p of ["q", "r", "b", "n"]) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "promo-btn";
    btn.innerHTML = PIECE_SVGS[color + p.toUpperCase()];
    btn.addEventListener("click", () => {
      dom.promoOverlay.classList.add("hidden");
      const { from: f, to: t } = state.pendingPromotion;
      state.pendingPromotion = null;
      commitMove({ from: f, to: t, promotion: p });
    });
    dom.promoChoices.appendChild(btn);
  }
  dom.promoOverlay.classList.remove("hidden");
}

function squareFromPoint(clientX, clientY) {
  const el = document.elementFromPoint(clientX, clientY);
  const sqEl = el?.closest?.(".square");
  return sqEl ? sqEl.dataset.square : null;
}

dom.board.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || state.game.isGameOver() || state.pendingPromotion) return;
  const sqEl = e.target.closest(".square");
  if (!sqEl) return;
  const sq = sqEl.dataset.square;

  // Si ya hay una casilla seleccionada y es un destino legal -> mover por clic
  if (state.selectedSquare && state.selectedSquare !== sq) {
    if (attemptMove(state.selectedSquare, sq)) {
      e.preventDefault();
      return;
    }
  }

  const piece = state.game.get(sq);
  if (!piece || piece.color !== state.game.turn()) {
    state.selectedSquare = null;
    state.legalTargets = [];
    renderBoard();
    return;
  }

  e.preventDefault();
  selectSquare(sq);

  const pieceEl = dom.board.querySelector(`.piece[data-square="${sq}"]`);
  state.drag = {
    from: sq,
    color: piece.color,
    type: piece.type,
    startX: e.clientX,
    startY: e.clientY,
    moved: false,
    ghost: null,
    sourceEl: pieceEl,
  };
});

window.addEventListener("pointermove", (e) => {
  if (!state.drag) return;
  const dist = Math.hypot(e.clientX - state.drag.startX, e.clientY - state.drag.startY);
  if (!state.drag.moved && dist > 6) {
    state.drag.moved = true;
    const ghost = document.createElement("div");
    ghost.className = "drag-ghost";
    ghost.innerHTML = PIECE_SVGS[state.drag.color + state.drag.type.toUpperCase()];
    document.body.appendChild(ghost);
    state.drag.ghost = ghost;
    if (state.drag.sourceEl) state.drag.sourceEl.classList.add("dragging");
  }
  if (state.drag.ghost) {
    state.drag.ghost.style.left = `${e.clientX}px`;
    state.drag.ghost.style.top = `${e.clientY}px`;
  }
});

window.addEventListener("pointerup", (e) => {
  if (!state.drag) return;
  const d = state.drag;
  state.drag = null;

  if (d.ghost) d.ghost.remove();
  if (d.sourceEl) d.sourceEl.classList.remove("dragging");

  if (d.moved) {
    const targetSq = squareFromPoint(e.clientX, e.clientY);
    if (targetSq && targetSq !== d.from) {
      attemptMove(d.from, targetSq);
    }
  }
});

// Controles y eventos de UI
dom.btnUndo.addEventListener("click", undoMove);
dom.btnRedo.addEventListener("click", redoMove);
dom.btnFlip.addEventListener("click", () => {
  state.flipped = !state.flipped;
  renderAll();
});
dom.btnNew.addEventListener("click", resetGame);
dom.btnAnalyze.addEventListener("click", () => evaluatePosition({ force: true }));
dom.btnApplyBest.addEventListener("click", applyBestMove);

dom.roleButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const role = btn.dataset.role;
    state.role = role;
    dom.roleButtons.forEach((b) => b.classList.toggle("active", b === btn));
    if (role === "b") state.flipped = true;
    if (role === "w") state.flipped = false;
    renderAll();
    evaluatePosition();
  });
});

dom.alwaysAnalyze.addEventListener("change", (e) => {
  state.alwaysAnalyze = e.target.checked;
  evaluatePosition();
});

dom.depthSelect.addEventListener("change", (e) => {
  state.depth = Number(e.target.value) || 16;
  evaluatePosition({ force: shouldAutoAnalyze() || state.engineLines.length > 0 });
});

dom.moveForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const raw = dom.moveInput.value.trim();
  if (!raw) return;
  const move = parseAndTestMove(state.game, raw);
  if (!move) {
    setFeedback(`Jugada no válida o ilegal: «${raw}». Prueba p. ej. e4, Cf3, O-O o e7e5.`, "error");
    return;
  }
  dom.moveInput.value = "";
  commitMove({ from: move.from, to: move.to, promotion: move.promotion });
});

dom.btnCopyFen.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(state.game.fen());
    setFeedback("FEN copiado al portapapeles.", "ok");
  } catch {
    setFeedback("No se pudo copiar el FEN.", "error");
  }
});

dom.btnCopyPgn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(state.game.pgn());
    setFeedback("PGN copiado al portapapeles.", "ok");
  } catch {
    setFeedback("No se pudo copiar el PGN.", "error");
  }
});

// Modal cargar FEN / PGN
function openLoadModal() {
  dom.loadError.textContent = "";
  dom.loadTextarea.value = "";
  dom.loadModal.classList.remove("hidden");
  dom.loadTextarea.focus();
}
function closeLoadModal() {
  dom.loadModal.classList.add("hidden");
}
dom.btnLoadModal.addEventListener("click", openLoadModal);
dom.btnCloseModal.addEventListener("click", closeLoadModal);
dom.btnCancelLoad.addEventListener("click", closeLoadModal);
dom.loadModal.addEventListener("click", (e) => {
  if (e.target === dom.loadModal) closeLoadModal();
});
dom.btnConfirmLoad.addEventListener("click", () => {
  const text = dom.loadTextarea.value.trim();
  if (!text) {
    dom.loadError.textContent = "Pega un FEN o PGN válido.";
    return;
  }

  let loaded = false;
  const candidate = new Chess();

  // Intentar como FEN primero
  try {
    candidate.load(text);
    loaded = true;
  } catch {
    // Probar como PGN
  }

  if (!loaded) {
    try {
      candidate.loadPgn(text);
      loaded = true;
    } catch (err) {
      dom.loadError.textContent = `No se pudo interpretar el FEN ni el PGN: ${err.message}`;
      return;
    }
  }

  state.game = candidate;
  const replay = new Chess();
  state.fenHistory = [replay.fen()];
  const verbose = candidate.history({ verbose: true });
  for (const m of verbose) {
    replay.move({ from: m.from, to: m.to, promotion: m.promotion });
    state.fenHistory.push(replay.fen());
  }
  if (verbose.length === 0) {
    state.fenHistory = [candidate.fen()];
  }
  state.redoStack = [];
  state.lastMove = verbose.length
    ? { from: verbose[verbose.length - 1].from, to: verbose[verbose.length - 1].to }
    : null;
  state.selectedSquare = null;
  state.legalTargets = [];
  clearAnalysisCache();
  closeLoadModal();
  renderAll();
  setFeedback("Posición cargada correctamente.", "ok");
  evaluatePosition();
});

// Atajos de teclado
window.addEventListener("keydown", (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    undoMove();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
    e.preventDefault();
    redoMove();
  } else if (e.key.toLowerCase() === "f") {
    state.flipped = !state.flipped;
    renderAll();
  } else if (e.code === "Space" && !dom.btnApplyBest.disabled) {
    e.preventDefault();
    applyBestMove();
  }
});

// Carga opcional por URL (?moves=e4,e5,Nf3 o ?fen=...) para enlazar desde las guías de aperturas
function loadInitialPositionFromQuery() {
  const params = new URLSearchParams(window.location.search);
  const movesParam = params.get("moves");
  const fenParam = params.get("fen");
  const roleParam = params.get("role");

  if (roleParam === "w" || roleParam === "b" || roleParam === "both") {
    state.role = roleParam;
    dom.roleButtons.forEach((b) => b.classList.toggle("active", b.dataset.role === roleParam));
    if (roleParam === "b") state.flipped = true;
    if (roleParam === "w") state.flipped = false;
  }

  if (movesParam) {
    const candidate = new Chess();
    const fens = [candidate.fen()];
    const list = movesParam.split(",").map((s) => s.trim()).filter(Boolean);
    for (const raw of list) {
      const m = parseAndTestMove(candidate, raw);
      if (!m) break;
      candidate.move({ from: m.from, to: m.to, promotion: m.promotion });
      fens.push(candidate.fen());
    }
    const verbose = candidate.history({ verbose: true });
    if (verbose.length > 0) {
      state.game = candidate;
      state.fenHistory = fens;
      state.lastMove = { from: verbose[verbose.length - 1].from, to: verbose[verbose.length - 1].to };
      const opening = detectOpeningName(state.fenHistory);
      if (opening) setFeedback(`Posición cargada: ${opening}.`, "ok");
      return;
    }
  }

  if (fenParam) {
    try {
      const candidate = new Chess(fenParam);
      state.game = candidate;
      state.fenHistory = [candidate.fen()];
      setFeedback("Posición FEN cargada.", "ok");
    } catch {
      // Ignorar FEN inválido en la URL y mantener la posición inicial.
    }
  }
}

loadInitialPositionFromQuery();
renderAll();
engine.init();
