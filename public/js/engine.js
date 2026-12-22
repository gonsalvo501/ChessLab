// Controlador UCI para Stockfish 19 WASM en Web Worker (100% local)

export class StockfishEngine {
  constructor({ onStatus, onUpdate, onBestMove, onError } = {}) {
    this.onStatus = onStatus || (() => {});
    this.onUpdate = onUpdate || (() => {});
    this.onBestMove = onBestMove || (() => {});
    this.onError = onError || (() => {});

    this.worker = null;
    this.ready = false;
    this.variant = null;
    this.multithreaded = false;
    this.threads = 1;

    this.searching = false;
    this.waitingReadyAfterInit = false;
    this.currentSearch = null;
    this.pendingSearch = null;
    this.pvLines = new Map();
    this.lastDepth = 0;
    this.lastNps = 0;
    this.stopFallbackTimer = null;
    this.multiPv = 3;
    this.searchCounter = 0;
  }

  getScriptPath() {
    const canThread = Boolean(window.crossOriginIsolated);
    return {
      script: canThread
        ? "./vendor/stockfish/stockfish-19-lite.js"
        : "./vendor/stockfish/stockfish-19-lite-single.js",
      multithreaded: canThread,
      label: canThread ? "Stockfish 19 (multihilo)" : "Stockfish 19",
    };
  }

  init() {
    this.terminate();

    const info = this.getScriptPath();
    this.variant = "lite";
    this.multithreaded = info.multithreaded;
    this.ready = false;
    this.searching = false;
    this.currentSearch = null;
    this.pendingSearch = null;
    this.pvLines.clear();

    this.onStatus({
      state: "loading",
      text: `Cargando ${info.label}...`,
      variant: this.variant,
      multithreaded: info.multithreaded,
    });

    try {
      this.worker = new Worker(info.script);
    } catch (err) {
      this.onError(`No se pudo iniciar el motor WASM: ${err.message}`);
      return;
    }

    this.worker.onmessage = (event) => {
      const line = typeof event.data === "string" ? event.data.trim() : "";
      if (line) this._handleLine(line);
    };

    this.worker.onerror = (err) => {
      this.onStatus({ state: "error", text: "Error al cargar el motor" });
      this.onError(`Error del worker de Stockfish: ${err.message || "desconocido"}`);
    };

    this.waitingReadyAfterInit = true;
    this._send("uci");
  }

  _send(cmd) {
    if (this.worker) {
      this.worker.postMessage(cmd);
    }
  }

  _handleLine(line) {
    if (line === "uciok") {
      if (this.multithreaded) {
        const hw = Number(navigator.hardwareConcurrency) || 2;
        this.threads = Math.max(1, Math.min(4, hw - 1));
        this._send(`setoption name Threads value ${this.threads}`);
        this._send("setoption name Hash value 32");
      } else {
        this.threads = 1;
        this._send("setoption name Hash value 16");
      }
      this._send(`setoption name MultiPV value ${this.multiPv}`);
      this._send("isready");
      return;
    }

    if (line === "readyok") {
      if (this.waitingReadyAfterInit) {
        this.waitingReadyAfterInit = false;
        this.ready = true;
        this.onStatus({
          state: "ready",
          text: `Stockfish 19 listo${this.threads > 1 ? ` (${this.threads} hilos)` : ""}`,
          variant: this.variant,
          threads: this.threads,
          multithreaded: this.multithreaded,
        });
        if (this.pendingSearch) {
          const next = this.pendingSearch;
          this.pendingSearch = null;
          this._startSearch(next);
        }
      }
      return;
    }

    if (line.startsWith("bestmove")) {
      if (this.stopFallbackTimer) {
        clearTimeout(this.stopFallbackTimer);
        this.stopFallbackTimer = null;
      }

      const finished = this.currentSearch;
      this.searching = false;
      this.currentSearch = null;

      if (this.pendingSearch) {
        const next = this.pendingSearch;
        this.pendingSearch = null;
        this._startSearch(next);
        return;
      }

      const parts = line.split(/\s+/);
      const bestUci = parts[1] && parts[1] !== "(none)" ? parts[1] : null;
      if (finished) {
        const lines = this._sortedLines();
        this.onBestMove({
          id: finished.id,
          fen: finished.fen,
          turn: finished.turn,
          bestUci,
          lines,
          depth: this.lastDepth,
          nps: this.lastNps,
        });
      }
      return;
    }

    if (line.startsWith("info ") && this.searching && this.currentSearch && !this.pendingSearch) {
      const parsed = this._parseInfo(line, this.currentSearch.turn);
      if (!parsed) return;

      const prev = this.pvLines.get(parsed.multipv);
      // Conservar la evaluación más profunda si llega una línea parcial
      if (!prev || parsed.depth >= prev.depth || parsed.multipv !== prev.multipv) {
        this.pvLines.set(parsed.multipv, parsed);
      }
      if (parsed.depth > this.lastDepth) this.lastDepth = parsed.depth;
      if (parsed.nps) this.lastNps = parsed.nps;

      // Emitir cuando llegan líneas con pv válida
      this.onUpdate({
        id: this.currentSearch.id,
        fen: this.currentSearch.fen,
        turn: this.currentSearch.turn,
        depth: this.lastDepth,
        nps: this.lastNps,
        lines: this._sortedLines(),
      });
    }
  }

  _parseInfo(line, turn) {
    // Ignorar límites inferiores/superiores sin evaluación exacta si hay dato mejor
    const tokens = line.split(/\s+/);
    let depth = 0;
    let multipv = 1;
    let nps = 0;
    let scoreType = null;
    let scoreValue = 0;
    let pv = [];
    let isBound = false;

    for (let i = 1; i < tokens.length; i++) {
      const t = tokens[i];
      if (t === "depth") {
        depth = Number(tokens[++i]) || 0;
      } else if (t === "multipv") {
        multipv = Number(tokens[++i]) || 1;
      } else if (t === "nps") {
        nps = Number(tokens[++i]) || 0;
      } else if (t === "score") {
        scoreType = tokens[++i];
        scoreValue = Number(tokens[++i]) || 0;
        const maybeBound = tokens[i + 1];
        if (maybeBound === "lowerbound" || maybeBound === "upperbound") {
          isBound = true;
          i++;
        }
      } else if (t === "pv") {
        pv = tokens.slice(i + 1);
        break;
      }
    }

    if (!scoreType || pv.length === 0 || isBound) return null;

    // Normalizar puntuación SIEMPRE a la perspectiva de las BLANCAS
    // (UCI entrega la puntuación desde el lado al que le toca mover).
    const sign = turn === "w" ? 1 : -1;
    const whiteScoreType = scoreType;
    const whiteScoreValue = scoreValue * sign;

    return {
      multipv,
      depth,
      nps,
      scoreType: whiteScoreType, // "cp" o "mate"
      scoreValue: whiteScoreValue, // desde perspectiva de Blancas
      turnScoreType: scoreType,
      turnScoreValue: scoreValue, // desde perspectiva de quien mueve
      bestUci: pv[0],
      pv,
    };
  }

  _sortedLines() {
    return Array.from(this.pvLines.values()).sort((a, b) => a.multipv - b.multipv);
  }

  analyze({ fen, depth = 16, multiPv = 3 }) {
    const turn = fen.split(" ")[1] || "w";
    const req = {
      id: ++this.searchCounter,
      fen,
      turn,
      depth,
      multiPv,
    };

    if (!this.ready) {
      this.pendingSearch = req;
      return req.id;
    }

    if (this.searching) {
      this.pendingSearch = req;
      this._send("stop");
      if (this.stopFallbackTimer) clearTimeout(this.stopFallbackTimer);
      this.stopFallbackTimer = setTimeout(() => {
        if (this.pendingSearch && this.searching) {
          this.searching = false;
          const next = this.pendingSearch;
          this.pendingSearch = null;
          this._startSearch(next);
        }
      }, 1500);
      return req.id;
    }

    this._startSearch(req);
    return req.id;
  }

  _startSearch(req) {
    this.currentSearch = req;
    this.searching = true;
    this.pvLines.clear();
    this.lastDepth = 0;
    this.lastNps = 0;

    if (req.multiPv !== this.multiPv) {
      this.multiPv = req.multiPv;
      this._send(`setoption name MultiPV value ${req.multiPv}`);
    }

    this._send(`position fen ${req.fen}`);
    this._send(`go depth ${req.depth}`);
  }

  stop() {
    this.pendingSearch = null;
    if (this.searching) {
      this._send("stop");
    }
  }

  terminate() {
    if (this.stopFallbackTimer) {
      clearTimeout(this.stopFallbackTimer);
      this.stopFallbackTimer = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.ready = false;
    this.searching = false;
    this.currentSearch = null;
    this.pendingSearch = null;
  }
}
