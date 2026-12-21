import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

const CELL_SIZE = 64;
const TILES_X = 12;
const TILES_Y = 10;
const WORLD_W = TILES_X * CELL_SIZE; // 768
const WORLD_H = TILES_Y * CELL_SIZE; // 640

const SCRIPT_01_CONFIG = `// 01_chess_config.js — Board geometry, constants, and initial position
(function () {
  var NS = (globalThis.__chess = globalThis.__chess || {});

  NS.CELL = 64;
  NS.TILES_X = 12;
  NS.TILES_Y = 10;
  NS.WORLD_W = 768;
  NS.WORLD_H = 640;
  NS.BOARD_COL0 = 2; // inner 8x8 spans cols 2..9 (wx 128..640)
  NS.BOARD_ROW0 = 1; // inner 8x8 spans rows 1..8 (wy 64..576)
  NS.BOARD_X0 = NS.BOARD_COL0 * NS.CELL;
  NS.BOARD_Y0 = NS.BOARD_ROW0 * NS.CELL;

  NS.FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  NS.PIECE_LABELS = {
    k: 'King',
    q: 'Queen',
    r: 'Rook',
    b: 'Bishop',
    n: 'Knight',
    p: 'Pawn',
  };
  NS.PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
  NS.SLIDE_DURATION = 0.19;

  // Board array is indexed 0..63 where idx = row * 8 + col
  // row 0 = rank 8 (Black back rank), row 7 = rank 1 (White back rank)
  NS.idx = function (row, col) {
    return row * 8 + col;
  };
  NS.rowOf = function (idx) {
    return (idx / 8) | 0;
  };
  NS.colOf = function (idx) {
    return idx & 7;
  };
  NS.inBounds = function (row, col) {
    return row >= 0 && row < 8 && col >= 0 && col < 8;
  };
  NS.pieceColor = function (code) {
    if (!code) return null;
    return code.charAt(0);
  };
  NS.pieceType = function (code) {
    if (!code) return null;
    return code.charAt(1);
  };
  NS.otherColor = function (c) {
    return c === 'w' ? 'b' : 'w';
  };
  NS.sqName = function (idx) {
    return NS.FILES[idx & 7] + String(8 - ((idx / 8) | 0));
  };

  NS.sqToWorld = function (idx, flipped) {
    var r = (idx / 8) | 0;
    var c = idx & 7;
    var vr = flipped ? 7 - r : r;
    var vc = flipped ? 7 - c : c;
    return {
      x: NS.BOARD_X0 + (vc + 0.5) * NS.CELL,
      y: NS.BOARD_Y0 + (vr + 0.5) * NS.CELL,
    };
  };

  NS.worldToSq = function (wx, wy, flipped) {
    var vc = Math.floor((wx - NS.BOARD_X0) / NS.CELL);
    var vr = Math.floor((wy - NS.BOARD_Y0) / NS.CELL);
    if (vc < 0 || vc >= 8 || vr < 0 || vr >= 8) return -1;
    var r = flipped ? 7 - vr : vr;
    var c = flipped ? 7 - vc : vc;
    return r * 8 + c;
  };

  NS.createInitialBoard = function () {
    var b = new Array(64);
    for (var i = 0; i < 64; i++) b[i] = null;
    var back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (var c = 0; c < 8; c++) {
      b[c] = 'b' + back[c];
      b[8 + c] = 'bp';
      b[48 + c] = 'wp';
      b[56 + c] = 'w' + back[c];
    }
    return b;
  };

  NS.spriteForPiece = function (code) {
    if (!code) return null;
    return 'chess_' + code.charAt(0) + '_' + code.charAt(1);
  };
})();
`;

const SCRIPT_02_RULES = `// 02_chess_rules.js — Standard chess legality, castling, en passant, promotion, draws
(function () {
  var NS = (globalThis.__chess = globalThis.__chess || {});

  var KNIGHT_DELTAS = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  var KING_DELTAS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1],
  ];
  var BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  var ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  NS.clonePos = function (pos) {
    return {
      board: pos.board.slice(),
      turn: pos.turn,
      castling: {
        wk: pos.castling.wk,
        wq: pos.castling.wq,
        bk: pos.castling.bk,
        bq: pos.castling.bq,
      },
      enPassant: pos.enPassant,
      halfmove: pos.halfmove,
      fullmove: pos.fullmove,
    };
  };

  NS.createInitialPos = function () {
    return {
      board: NS.createInitialBoard(),
      turn: 'w',
      castling: { wk: true, wq: true, bk: true, bq: true },
      enPassant: -1,
      halfmove: 0,
      fullmove: 1,
    };
  };

  NS.positionKey = function (pos) {
    var s = '';
    for (var i = 0; i < 64; i++) {
      s += pos.board[i] ? pos.board[i] : '..';
    }
    var c =
      (pos.castling.wk ? 'K' : '') +
      (pos.castling.wq ? 'Q' : '') +
      (pos.castling.bk ? 'k' : '') +
      (pos.castling.bq ? 'q' : '');
    // Only include enPassant when a pawn can actually capture there (per FIDE threefold rule)
    var ep = -1;
    if (pos.enPassant >= 0) {
      var epR = (pos.enPassant / 8) | 0;
      var epC = pos.enPassant & 7;
      var attackerR = pos.turn === 'w' ? epR + 1 : epR - 1;
      var attackerCode = pos.turn + 'p';
      if (attackerR >= 0 && attackerR < 8) {
        if (epC > 0 && pos.board[attackerR * 8 + epC - 1] === attackerCode) ep = pos.enPassant;
        if (epC < 7 && pos.board[attackerR * 8 + epC + 1] === attackerCode) ep = pos.enPassant;
      }
    }
    return s + '|' + pos.turn + '|' + c + '|' + ep;
  };

  NS.findKing = function (board, color) {
    var target = color + 'k';
    for (var i = 0; i < 64; i++) {
      if (board[i] === target) return i;
    }
    return -1;
  };

  NS.isSquareAttacked = function (board, sq, byColor) {
    var r = (sq / 8) | 0;
    var c = sq & 7;

    // Pawns
    var pawnDir = byColor === 'w' ? 1 : -1;
    var pr = r + pawnDir;
    var pawnCode = byColor + 'p';
    if (pr >= 0 && pr < 8) {
      if (c > 0 && board[pr * 8 + c - 1] === pawnCode) return true;
      if (c < 7 && board[pr * 8 + c + 1] === pawnCode) return true;
    }

    // Knights
    var knightCode = byColor + 'n';
    for (var i = 0; i < 8; i++) {
      var nr = r + KNIGHT_DELTAS[i][0];
      var nc = c + KNIGHT_DELTAS[i][1];
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr * 8 + nc] === knightCode) {
        return true;
      }
    }

    // King
    var kingCode = byColor + 'k';
    for (var k = 0; k < 8; k++) {
      var kr = r + KING_DELTAS[k][0];
      var kc = c + KING_DELTAS[k][1];
      if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8 && board[kr * 8 + kc] === kingCode) {
        return true;
      }
    }

    // Bishop / Queen diagonals
    var bCode = byColor + 'b';
    var qCode = byColor + 'q';
    for (var d = 0; d < 4; d++) {
      var dr = BISHOP_DIRS[d][0];
      var dc = BISHOP_DIRS[d][1];
      var rr = r + dr;
      var cc = c + dc;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        var p = board[rr * 8 + cc];
        if (p) {
          if (p === bCode || p === qCode) return true;
          break;
        }
        rr += dr;
        cc += dc;
      }
    }

    // Rook / Queen orthogonals
    var rCode = byColor + 'r';
    for (var rd = 0; rd < 4; rd++) {
      var rdr = ROOK_DIRS[rd][0];
      var rdc = ROOK_DIRS[rd][1];
      var rrr = r + rdr;
      var ccc = c + rdc;
      while (rrr >= 0 && rrr < 8 && ccc >= 0 && ccc < 8) {
        var rp = board[rrr * 8 + ccc];
        if (rp) {
          if (rp === rCode || rp === qCode) return true;
          break;
        }
        rrr += rdr;
        ccc += rdc;
      }
    }

    return false;
  };

  NS.isInCheck = function (board, color) {
    var kSq = NS.findKing(board, color);
    if (kSq < 0) return false;
    return NS.isSquareAttacked(board, kSq, NS.otherColor(color));
  };

  NS.applyMoveToPos = function (pos, move) {
    var next = NS.clonePos(pos);
    var b = next.board;
    var piece = b[move.from];
    var color = piece.charAt(0);
    var type = piece.charAt(1);
    var captured = move.enPassant ? (NS.otherColor(color) + 'p') : b[move.to];

    b[move.from] = null;
    if (move.enPassant) {
      var capSq = color === 'w' ? move.to + 8 : move.to - 8;
      b[capSq] = null;
    }
    b[move.to] = move.promo ? (color + move.promo) : piece;

    // Castling rook move
    if (move.castle === 'wk') {
      b[61] = b[63];
      b[63] = null;
    } else if (move.castle === 'wq') {
      b[59] = b[56];
      b[56] = null;
    } else if (move.castle === 'bk') {
      b[5] = b[7];
      b[7] = null;
    } else if (move.castle === 'bq') {
      b[3] = b[0];
      b[0] = null;
    }

    // Update castling rights
    if (piece === 'wk') {
      next.castling.wk = false;
      next.castling.wq = false;
    } else if (piece === 'bk') {
      next.castling.bk = false;
      next.castling.bq = false;
    }
    if (move.from === 63 || move.to === 63) next.castling.wk = false;
    if (move.from === 56 || move.to === 56) next.castling.wq = false;
    if (move.from === 7 || move.to === 7) next.castling.bk = false;
    if (move.from === 0 || move.to === 0) next.castling.bq = false;

    // En passant target square
    if (type === 'p' && Math.abs(((move.to / 8) | 0) - ((move.from / 8) | 0)) === 2) {
      next.enPassant = (move.from + move.to) >> 1;
    } else {
      next.enPassant = -1;
    }

    // Halfmove & fullmove clocks
    if (type === 'p' || captured) next.halfmove = 0;
    else next.halfmove += 1;
    if (color === 'b') next.fullmove += 1;

    next.turn = NS.otherColor(color);
    return next;
  };

  function generatePseudoMoves(pos, color) {
    var moves = [];
    var b = pos.board;
    var enemy = NS.otherColor(color);

    for (var sq = 0; sq < 64; sq++) {
      var p = b[sq];
      if (!p || p.charAt(0) !== color) continue;
      var type = p.charAt(1);
      var r = (sq / 8) | 0;
      var c = sq & 7;

      if (type === 'p') {
        var dir = color === 'w' ? -1 : 1;
        var startRow = color === 'w' ? 6 : 1;
        var promoRow = color === 'w' ? 0 : 7;
        var r1 = r + dir;
        if (r1 >= 0 && r1 < 8) {
          var oneSq = r1 * 8 + c;
          if (!b[oneSq]) {
            if (r1 === promoRow) {
              moves.push({ from: sq, to: oneSq, promo: 'q' });
              moves.push({ from: sq, to: oneSq, promo: 'r' });
              moves.push({ from: sq, to: oneSq, promo: 'b' });
              moves.push({ from: sq, to: oneSq, promo: 'n' });
            } else {
              moves.push({ from: sq, to: oneSq });
              if (r === startRow) {
                var twoSq = (r + dir * 2) * 8 + c;
                if (!b[twoSq]) moves.push({ from: sq, to: twoSq });
              }
            }
          }
          // Diagonal captures & en passant
          for (var dc = -1; dc <= 1; dc += 2) {
            var nc = c + dc;
            if (nc < 0 || nc >= 8) continue;
            var capSq = r1 * 8 + nc;
            var tgt = b[capSq];
            if (tgt && tgt.charAt(0) === enemy) {
              if (r1 === promoRow) {
                moves.push({ from: sq, to: capSq, promo: 'q', capture: true });
                moves.push({ from: sq, to: capSq, promo: 'r', capture: true });
                moves.push({ from: sq, to: capSq, promo: 'b', capture: true });
                moves.push({ from: sq, to: capSq, promo: 'n', capture: true });
              } else {
                moves.push({ from: sq, to: capSq, capture: true });
              }
            } else if (capSq === pos.enPassant) {
              moves.push({ from: sq, to: capSq, capture: true, enPassant: true });
            }
          }
        }
      } else if (type === 'n') {
        for (var ni = 0; ni < 8; ni++) {
          var nr = r + KNIGHT_DELTAS[ni][0];
          var nc2 = c + KNIGHT_DELTAS[ni][1];
          if (nr < 0 || nr >= 8 || nc2 < 0 || nc2 >= 8) continue;
          var nSq = nr * 8 + nc2;
          var nt = b[nSq];
          if (!nt) moves.push({ from: sq, to: nSq });
          else if (nt.charAt(0) === enemy) moves.push({ from: sq, to: nSq, capture: true });
        }
      } else if (type === 'b' || type === 'r' || type === 'q') {
        var dirs = type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : BISHOP_DIRS.concat(ROOK_DIRS);
        for (var di = 0; di < dirs.length; di++) {
          var dr = dirs[di][0];
          var dc2 = dirs[di][1];
          var rr = r + dr;
          var cc = c + dc2;
          while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
            var sSq = rr * 8 + cc;
            var st = b[sSq];
            if (!st) {
              moves.push({ from: sq, to: sSq });
            } else {
              if (st.charAt(0) === enemy) moves.push({ from: sq, to: sSq, capture: true });
              break;
            }
            rr += dr;
            cc += dc2;
          }
        }
      } else if (type === 'k') {
        for (var ki = 0; ki < 8; ki++) {
          var kr = r + KING_DELTAS[ki][0];
          var kc = c + KING_DELTAS[ki][1];
          if (kr < 0 || kr >= 8 || kc < 0 || kc >= 8) continue;
          var kSq = kr * 8 + kc;
          var kt = b[kSq];
          if (!kt) moves.push({ from: sq, to: kSq });
          else if (kt.charAt(0) === enemy) moves.push({ from: sq, to: kSq, capture: true });
        }

        // Castling
        if (color === 'w' && sq === 60 && !NS.isSquareAttacked(b, 60, 'b')) {
          if (
            pos.castling.wk &&
            b[63] === 'wr' &&
            !b[61] &&
            !b[62] &&
            !NS.isSquareAttacked(b, 61, 'b') &&
            !NS.isSquareAttacked(b, 62, 'b')
          ) {
            moves.push({ from: 60, to: 62, castle: 'wk' });
          }
          if (
            pos.castling.wq &&
            b[56] === 'wr' &&
            !b[59] &&
            !b[58] &&
            !b[57] &&
            !NS.isSquareAttacked(b, 59, 'b') &&
            !NS.isSquareAttacked(b, 58, 'b')
          ) {
            moves.push({ from: 60, to: 58, castle: 'wq' });
          }
        } else if (color === 'b' && sq === 4 && !NS.isSquareAttacked(b, 4, 'w')) {
          if (
            pos.castling.bk &&
            b[7] === 'br' &&
            !b[5] &&
            !b[6] &&
            !NS.isSquareAttacked(b, 5, 'w') &&
            !NS.isSquareAttacked(b, 6, 'w')
          ) {
            moves.push({ from: 4, to: 6, castle: 'bk' });
          }
          if (
            pos.castling.bq &&
            b[0] === 'br' &&
            !b[3] &&
            !b[2] &&
            !b[1] &&
            !NS.isSquareAttacked(b, 3, 'w') &&
            !NS.isSquareAttacked(b, 2, 'w')
          ) {
            moves.push({ from: 4, to: 2, castle: 'bq' });
          }
        }
      }
    }
    return moves;
  }

  NS.generateLegalMoves = function (pos) {
    var color = pos.turn;
    var pseudo = generatePseudoMoves(pos, color);
    var legal = [];
    for (var i = 0; i < pseudo.length; i++) {
      var m = pseudo[i];
      var next = NS.applyMoveToPos(pos, m);
      if (!NS.isInCheck(next.board, color)) {
        legal.push(m);
      }
    }
    return legal;
  };

  NS.generateLegalMovesFrom = function (pos, fromSq) {
    var all = NS.generateLegalMoves(pos);
    var out = [];
    for (var i = 0; i < all.length; i++) {
      if (all[i].from === fromSq) out.push(all[i]);
    }
    return out;
  };

  NS.isInsufficientMaterial = function (board) {
    var wMinor = [];
    var bMinor = [];
    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (!p) continue;
      var t = p.charAt(1);
      if (t === 'k') continue;
      if (t === 'p' || t === 'r' || t === 'q') return false;
      var r = (i / 8) | 0;
      var c = i & 7;
      var entry = { t: t, sqColor: (r + c) & 1 };
      if (p.charAt(0) === 'w') wMinor.push(entry);
      else bMinor.push(entry);
    }
    if (wMinor.length === 0 && bMinor.length === 0) return true;
    if (wMinor.length === 1 && bMinor.length === 0) return true;
    if (bMinor.length === 1 && wMinor.length === 0) return true;
    if (
      wMinor.length === 1 &&
      bMinor.length === 1 &&
      wMinor[0].t === 'b' &&
      bMinor[0].t === 'b' &&
      wMinor[0].sqColor === bMinor[0].sqColor
    ) {
      return true;
    }
    return false;
  };

  NS.evaluateGameStatus = function (pos, repCounts) {
    var legal = NS.generateLegalMoves(pos);
    var inCheck = NS.isInCheck(pos.board, pos.turn);

    if (legal.length === 0) {
      if (inCheck) {
        return {
          over: true,
          outcome: 'checkmate',
          winner: NS.otherColor(pos.turn),
          inCheck: true,
          legalCount: 0,
        };
      }
      return {
        over: true,
        outcome: 'stalemate',
        winner: null,
        inCheck: false,
        legalCount: 0,
      };
    }

    if (pos.halfmove >= 100) {
      return { over: true, outcome: 'fifty_move', winner: null, inCheck: inCheck, legalCount: legal.length };
    }
    if (NS.isInsufficientMaterial(pos.board)) {
      return { over: true, outcome: 'insufficient', winner: null, inCheck: inCheck, legalCount: legal.length };
    }
    if (repCounts) {
      var k = NS.positionKey(pos);
      if ((repCounts[k] || 0) >= 3) {
        return { over: true, outcome: 'threefold', winner: null, inCheck: inCheck, legalCount: legal.length };
      }
    }

    return { over: false, outcome: 'playing', winner: null, inCheck: inCheck, legalCount: legal.length };
  };
})();
`;

const SCRIPT_03_AI = `// 03_chess_ai.js — 3-tier AI (Novice / Club / Master) with PST & quiescence
(function () {
  var NS = (globalThis.__chess = globalThis.__chess || {});

  // Piece-square tables from White's perspective (row 0 = rank 8, row 7 = rank 1)
  var PST = {
    p: [
       0,  0,  0,  0,  0,  0,  0,  0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
       5,  5, 10, 27, 27, 10,  5,  5,
       0,  0,  0, 24, 24,  0,  0,  0,
       5, -5,-10,  0,  0,-10, -5,  5,
       5, 10, 10,-20,-20, 10, 10,  5,
       0,  0,  0,  0,  0,  0,  0,  0,
    ],
    n: [
     -50,-40,-30,-30,-30,-30,-40,-50,
     -40,-20,  0,  0,  0,  0,-20,-40,
     -30,  0, 10, 15, 15, 10,  0,-30,
     -30,  5, 15, 20, 20, 15,  5,-30,
     -30,  0, 15, 20, 20, 15,  0,-30,
     -30,  5, 10, 15, 15, 10,  5,-30,
     -40,-20,  0,  5,  5,  0,-20,-40,
     -50,-40,-30,-30,-30,-30,-40,-50,
    ],
    b: [
     -20,-10,-10,-10,-10,-10,-10,-20,
     -10,  0,  0,  0,  0,  0,  0,-10,
     -10,  0,  5, 10, 10,  5,  0,-10,
     -10,  5,  5, 10, 10,  5,  5,-10,
     -10,  0, 10, 10, 10, 10,  0,-10,
     -10, 10, 10, 10, 10, 10, 10,-10,
     -10,  5,  0,  0,  0,  0,  5,-10,
     -20,-10,-10,-10,-10,-10,-10,-20,
    ],
    r: [
       0,  0,  0,  0,  0,  0,  0,  0,
       5, 10, 10, 10, 10, 10, 10,  5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
       0,  0,  0,  5,  5,  0,  0,  0,
    ],
    q: [
     -20,-10,-10, -5, -5,-10,-10,-20,
     -10,  0,  0,  0,  0,  0,  0,-10,
     -10,  0,  5,  5,  5,  5,  0,-10,
      -5,  0,  5,  5,  5,  5,  0, -5,
       0,  0,  5,  5,  5,  5,  0, -5,
     -10,  5,  5,  5,  5,  5,  0,-10,
     -10,  0,  5,  0,  0,  0,  0,-10,
     -20,-10,-10, -5, -5,-10,-10,-20,
    ],
    k: [
     -30,-40,-40,-50,-50,-40,-40,-30,
     -30,-40,-40,-50,-50,-40,-40,-30,
     -30,-40,-40,-50,-50,-40,-40,-30,
     -30,-40,-40,-50,-50,-40,-40,-30,
     -20,-30,-30,-40,-40,-30,-30,-20,
     -10,-20,-20,-20,-20,-20,-20,-10,
      20, 20,  0,  0,  0,  0, 20, 20,
      20, 30, 10,  0,  0, 10, 30, 20,
    ],
  };

  function evaluateBoard(board) {
    var score = 0;
    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (!p) continue;
      var c = p.charAt(0);
      var t = p.charAt(1);
      var val = NS.PIECE_VALUES[t] || 0;
      var table = PST[t];
      var pstSq = c === 'w' ? i : (((7 - ((i / 8) | 0)) << 3) | (i & 7));
      var bonus = table ? table[pstSq] : 0;
      if (c === 'w') score += val + bonus;
      else score -= val + bonus;
    }
    return score;
  }

  function moveOrderScore(board, m) {
    var s = 0;
    var victim = m.enPassant ? 'pp' : board[m.to];
    var attacker = board[m.from];
    if (victim) {
      var vv = NS.PIECE_VALUES[victim.charAt(1)] || 0;
      var av = attacker ? (NS.PIECE_VALUES[attacker.charAt(1)] || 0) : 0;
      s += 10000 + vv * 10 - av;
    }
    if (m.promo) s += 8000 + (NS.PIECE_VALUES[m.promo] || 0);
    if (m.castle) s += 500;
    return s;
  }

  function sortMoves(board, moves) {
    moves.sort(function (a, b) {
      return moveOrderScore(board, b) - moveOrderScore(board, a);
    });
  }

  var MATE_SCORE = 900000;
  var nodeCounter = 0;
  var nodeLimit = 22000;

  function quiescence(pos, alpha, beta, qDepth) {
    nodeCounter += 1;
    var standPat = evaluateBoard(pos.board);
    var colorSign = pos.turn === 'w' ? 1 : -1;
    var score = standPat * colorSign;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
    if (qDepth <= 0 || nodeCounter >= nodeLimit) return alpha;

    var legal = NS.generateLegalMoves(pos);
    var caps = [];
    for (var i = 0; i < legal.length; i++) {
      if (legal[i].capture || legal[i].promo) caps.push(legal[i]);
    }
    sortMoves(pos.board, caps);

    for (var j = 0; j < caps.length; j++) {
      if (nodeCounter >= nodeLimit) break;
      var next = NS.applyMoveToPos(pos, caps[j]);
      var val = -quiescence(next, -beta, -alpha, qDepth - 1);
      if (val >= beta) return beta;
      if (val > alpha) alpha = val;
    }
    return alpha;
  }

  function negamax(pos, depth, alpha, beta, ply, useQuiesce) {
    nodeCounter += 1;
    if (nodeCounter >= nodeLimit) {
      return evaluateBoard(pos.board) * (pos.turn === 'w' ? 1 : -1);
    }

    var legal = NS.generateLegalMoves(pos);
    if (legal.length === 0) {
      if (NS.isInCheck(pos.board, pos.turn)) {
        return -MATE_SCORE + ply;
      }
      return 0;
    }
    if (pos.halfmove >= 100 || NS.isInsufficientMaterial(pos.board)) return 0;

    if (depth <= 0) {
      if (useQuiesce) return quiescence(pos, alpha, beta, 2);
      return evaluateBoard(pos.board) * (pos.turn === 'w' ? 1 : -1);
    }

    sortMoves(pos.board, legal);

    var best = -Infinity;
    for (var i = 0; i < legal.length; i++) {
      var next = NS.applyMoveToPos(pos, legal[i]);
      var val = -negamax(next, depth - 1, -beta, -alpha, ply + 1, useQuiesce);
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }
    return best;
  }

  NS.chooseAiMove = function (pos, difficulty) {
    var legal = NS.generateLegalMoves(pos);
    if (legal.length === 0) return null;
    if (legal.length === 1) return legal[0];

    nodeCounter = 0;
    var diff = difficulty || 'club';

    if (diff === 'novice') {
      nodeLimit = 4000;
      var scored = [];
      for (var i = 0; i < legal.length; i++) {
        var nPos = NS.applyMoveToPos(pos, legal[i]);
        var s = evaluateBoard(nPos.board) * (pos.turn === 'w' ? 1 : -1);
        s += (Math.random() - 0.5) * 170;
        scored.push({ move: legal[i], score: s });
      }
      scored.sort(function (a, b) {
        return b.score - a.score;
      });
      var topK = Math.min(3, scored.length);
      return scored[(Math.random() * topK) | 0].move;
    }

    var depth = diff === 'master' ? 3 : 2;
    var useQuiesce = diff === 'master';
    nodeLimit = diff === 'master' ? 28000 : 12000;
    sortMoves(pos.board, legal);

    var bestScore = -Infinity;
    var bestMoves = [];
    for (var j = 0; j < legal.length; j++) {
      var nextPos = NS.applyMoveToPos(pos, legal[j]);
      var val = -negamax(nextPos, depth - 1, -Infinity, Infinity, 1, useQuiesce);
      if (val > bestScore + 1e-6) {
        bestScore = val;
        bestMoves = [legal[j]];
      } else if (Math.abs(bestScore) < MATE_SCORE / 2 && Math.abs(val - bestScore) <= 8) {
        bestMoves.push(legal[j]);
      }
    }
    return bestMoves[(Math.random() * bestMoves.length) | 0] || legal[0];
  };
})();
`;

const SCRIPT_04_RUNTIME = `// 04_chess_runtime.js — Entity sync, smooth piece slide, rendering, input, AI loop, HUD
(function () {
  var NS = (globalThis.__chess = globalThis.__chess || {});

  function playWoodTap(api, isCapture, isCheck) {
    if (!api || !api.sfx || typeof api.sfx.tone !== 'function') return;
    if (isCheck) {
      api.sfx.tone(520, 440, 0.08, 'triangle', 0.06, 0);
      api.sfx.tone(660, 580, 0.11, 'triangle', 0.05, 0.06);
      return;
    }
    if (isCapture) {
      api.sfx.tone(240, 95, 0.09, 'triangle', 0.09, 0);
      api.sfx.tone(420, 180, 0.05, 'square', 0.035, 0.015);
    } else {
      api.sfx.tone(310, 150, 0.065, 'triangle', 0.075, 0);
    }
  }

  function makePieceEntity(id, code, sq, flipped) {
    var pt = NS.sqToWorld(sq, flipped);
    var color = code.charAt(0);
    var type = code.charAt(1);
    return {
      id: id,
      type: 'minion',
      kind: 'melee',
      team: color === 'w' ? 'blue' : 'red',
      lane: 'mid',
      x: pt.x,
      y: pt.y,
      radius: 22,
      facing: 1,
      headingAngle: 0,
      turnRate: 10,
      hp: 100,
      maxHp: 100,
      ad: 0,
      armor: 0,
      attackSpeed: 1,
      attackCooldown: 0,
      attackAnimTimer: 0,
      attackAngle: 0,
      walkAnimTimer: 0,
      idleAnimTimer: 0,
      attackRange: 0,
      sightRange: 0,
      moveSpeed: 0,
      path: [],
      lastPathGoal: null,
      attackTargetId: null,
      hitFlash: 0,
      poisonStacks: 0,
      poisonTimer: 0,
      poisonTickTimer: 0,
      slowTimer: 0,
      slowFactor: 0,
      rootTimer: 0,
      stunTimer: 0,
      customUnitId: NS.spriteForPiece(code),
      spriteKey: NS.spriteForPiece(code),
      drawWidth: 52,
      drawHeight: 52,
      disableAutoAggro: true,
      hideHpBar: true,
      hidden: false,
    };
  }

  function clearEngineUnits(api) {
    api.engine.heroes.length = 0;
    api.engine.minions.length = 0;
    api.engine.creeps.length = 0;
    api.engine.towers.length = 0;
    api.engine.projectiles.length = 0;
    api.engine.traps.length = 0;
    api.engine.zones.length = 0;
    api.engine.slashes.length = 0;
  }

  function rebuildPieceEntities(api) {
    var st = api.state;
    clearEngineUnits(api);
    st.pieceMap = new Array(64);
    for (var i = 0; i < 64; i++) {
      st.pieceMap[i] = null;
      var code = st.pos.board[i];
      if (!code) continue;
      var id = 'cp_' + (++st.pieceSeq);
      var ent = makePieceEntity(id, code, i, st.boardFlipped);
      api.engine.minions.push(ent);
      st.pieceMap[i] = id;
    }
    st.activeAnims = [];
  }

  function findMinionById(api, id) {
    var arr = api.engine.minions;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].id === id) return arr[i];
    }
    return null;
  }

  function removeMinionById(api, id) {
    var arr = api.engine.minions;
    for (var i = arr.length - 1; i >= 0; i--) {
      if (arr[i].id === id) {
        arr.splice(i, 1);
      }
    }
  }

  function centerBoardCamera(api) {
    api.setCamera(NS.WORLD_W / 2, NS.WORLD_H / 2);
  }

  function isHumanTurn(st) {
    if (!st || st.gameOver || st.pendingPromo) return false;
    if (st.mode === 'local') return true;
    return st.pos.turn === st.playerColor;
  }

  function diffLabel(diff) {
    if (diff === 'novice') return 'Novice';
    if (diff === 'master') return 'Master';
    return 'Club';
  }

  function syncHud(api) {
    var st = api.state;
    if (!st || !st.pos) return;
    var sideName = st.pos.turn === 'w' ? 'White' : 'Black';
    var modeTitle =
      st.mode === 'local'
        ? 'Local 2-Player'
        : 'vs AI · ' + diffLabel(st.difficulty);

    var statusText = sideName + ' to move';
    var statusTone = 'normal';
    if (st.gameOver) {
      if (st.outcome === 'checkmate') {
        statusText = 'Checkmate · ' + (st.winner === 'w' ? 'White' : 'Black') + ' wins';
        statusTone = 'warning';
      } else if (st.outcome === 'stalemate') {
        statusText = 'Draw · Stalemate';
      } else if (st.outcome === 'threefold') {
        statusText = 'Draw · Threefold Repetition';
      } else if (st.outcome === 'fifty_move') {
        statusText = 'Draw · 50-Move Rule';
      } else {
        statusText = 'Draw · Insufficient Material';
      }
    } else if (st.pendingPromo) {
      statusText = sideName + ' · Choose promotion';
      statusTone = 'active';
    } else if (st.mode === 'ai' && st.pos.turn !== st.playerColor) {
      statusText = 'AI thinking...';
      statusTone = 'active';
    } else if (st.inCheck) {
      statusText = sideName + ' · Check';
      statusTone = 'warning';
    }

    var modalPicker = undefined;
    if (st.pendingPromo) {
      var pc = st.pos.turn;
      modalPicker = {
        title: 'Promote Pawn',
        subtitle: 'Select a piece to continue',
        actionId: 'chess_promote',
        items: [
          { id: 'q', label: 'Queen', icon: 'chess_' + pc + '_q' },
          { id: 'r', label: 'Rook', icon: 'chess_' + pc + '_r' },
          { id: 'b', label: 'Bishop', icon: 'chess_' + pc + '_b' },
          { id: 'n', label: 'Knight', icon: 'chess_' + pc + '_n' },
        ],
      };
    }

    var gameOverActions = [];
    if (st.gameOver) {
      gameOverActions.push({ id: 'chess_play_again', label: 'Play Again', gold: true });
      gameOverActions.push({ id: 'chess_change_mode', label: 'Change Mode', gold: false });
    }

    st.__hud = {
      minimalHud: true,
      hideMinimap: true,
      hideBottomHud: true,
      modeTitle: modeTitle,
      statusText: statusText,
      statusTone: statusTone,
      topActions: [
        { id: 'chess_new_match', label: 'New Match' },
        { id: 'chess_open_setup', label: 'Mode' },
      ],
      modalPicker: modalPicker,
      gameOverActions: gameOverActions,
      summaryStats: st.gameOver
        ? [
            { label: 'Result', value: statusText },
            { label: 'Mode', value: modeTitle },
            { label: 'Moves', value: String(Math.max(1, st.pos.fullmove - (st.pos.turn === 'w' ? 1 : 0))) },
          ]
        : [],
    };
  }

  function finalizeGameOver(api) {
    var st = api.state;
    var title = 'Draw';
    var reason = 'The game ended in a draw.';
    if (st.outcome === 'checkmate') {
      var winnerName = st.winner === 'w' ? 'White' : 'Black';
      if (st.mode === 'ai') {
        title = st.winner === st.playerColor ? 'Victory' : 'Defeat';
        reason = 'Checkmate — ' + winnerName + ' wins.';
      } else {
        title = winnerName + ' Wins';
        reason = 'Checkmate on move ' + Math.max(1, st.pos.fullmove - (st.pos.turn === 'w' ? 1 : 0)) + '.';
      }
      if (api.sfx && typeof api.sfx.victory === 'function' && (st.mode === 'local' || st.winner === st.playerColor)) {
        api.sfx.victory();
      } else if (api.sfx && typeof api.sfx.defeat === 'function') {
        api.sfx.defeat();
      }
    } else if (st.outcome === 'stalemate') {
      reason = 'Stalemate — no legal moves remain.';
    } else if (st.outcome === 'threefold') {
      reason = 'Threefold repetition draw.';
    } else if (st.outcome === 'fifty_move') {
      reason = 'Fifty-move rule draw.';
    } else if (st.outcome === 'insufficient') {
      reason = 'Insufficient material to force checkmate.';
    }
    syncHud(api);
    api.endMatch(title, reason);
  }

  function executeMove(api, move) {
    var st = api.state;
    var movingPiece = st.pos.board[move.from];
    var movingType = movingPiece ? movingPiece.charAt(1) : '';
    var movingColor = movingPiece ? movingPiece.charAt(0) : 'w';
    var moverId = st.pieceMap[move.from];

    // Determine captured piece entity ID before updating board
    var capturedId = null;
    if (move.enPassant) {
      var epCapSq = movingColor === 'w' ? move.to + 8 : move.to - 8;
      capturedId = st.pieceMap[epCapSq];
      st.pieceMap[epCapSq] = null;
    } else if (st.pieceMap[move.to]) {
      capturedId = st.pieceMap[move.to];
    }

    // Apply chess rules
    st.pos = NS.applyMoveToPos(st.pos, move);
    var posKey = NS.positionKey(st.pos);
    st.repCounts[posKey] = (st.repCounts[posKey] || 0) + 1;

    // Remove captured entity
    if (capturedId) removeMinionById(api, capturedId);

    // Move piece entity smoothly
    var fromPt = NS.sqToWorld(move.from, st.boardFlipped);
    var toPt = NS.sqToWorld(move.to, st.boardFlipped);
    st.pieceMap[move.from] = null;
    st.pieceMap[move.to] = moverId;
    var ent = moverId ? findMinionById(api, moverId) : null;
    if (ent) {
      if (move.promo) {
        var promotedSprite = NS.spriteForPiece(movingColor + move.promo);
        ent.spriteKey = promotedSprite;
        ent.customUnitId = promotedSprite;
      }
      st.activeAnims.push({
        id: moverId,
        sx: ent.x,
        sy: ent.y,
        tx: toPt.x,
        ty: toPt.y,
        t: 0,
        dur: NS.SLIDE_DURATION,
        isKnight: movingType === 'n',
      });
    } else if (movingPiece) {
      var newId = 'cp_' + (++st.pieceSeq);
      var newEnt = makePieceEntity(newId, st.pos.board[move.to], move.to, st.boardFlipped);
      newEnt.x = fromPt.x;
      newEnt.y = fromPt.y;
      api.engine.minions.push(newEnt);
      st.pieceMap[move.to] = newId;
      st.activeAnims.push({
        id: newId,
        sx: fromPt.x,
        sy: fromPt.y,
        tx: toPt.x,
        ty: toPt.y,
        t: 0,
        dur: NS.SLIDE_DURATION,
        isKnight: movingType === 'n',
      });
    }

    // Castling rook slide
    if (move.castle) {
      var rFrom = -1;
      var rTo = -1;
      if (move.castle === 'wk') { rFrom = 63; rTo = 61; }
      else if (move.castle === 'wq') { rFrom = 56; rTo = 59; }
      else if (move.castle === 'bk') { rFrom = 7; rTo = 5; }
      else if (move.castle === 'bq') { rFrom = 0; rTo = 3; }
      if (rFrom >= 0 && rTo >= 0) {
        var rookId = st.pieceMap[rFrom];
        st.pieceMap[rFrom] = null;
        st.pieceMap[rTo] = rookId;
        var rEnt = rookId ? findMinionById(api, rookId) : null;
        var rToPt = NS.sqToWorld(rTo, st.boardFlipped);
        if (rEnt) {
          st.activeAnims.push({
            id: rookId,
            sx: rEnt.x,
            sy: rEnt.y,
            tx: rToPt.x,
            ty: rToPt.y,
            t: 0,
            dur: NS.SLIDE_DURATION,
            isKnight: false,
          });
        }
      }
    }

    st.lastMove = { from: move.from, to: move.to };
    st.selectedSq = -1;
    st.legalTargets = [];
    st.pendingPromo = null;

    var status = NS.evaluateGameStatus(st.pos, st.repCounts);
    st.inCheck = status.inCheck;
    st.gameOver = status.over;
    st.outcome = status.outcome;
    st.winner = status.winner;

    playWoodTap(api, Boolean(capturedId), status.inCheck);

    if (status.over) {
      st.aiTimer = 0;
      finalizeGameOver(api);
      return;
    }

    // Schedule AI think pause so player can clearly follow the board
    if (st.mode === 'ai' && st.pos.turn !== st.playerColor) {
      st.aiTimer = 0.55 + Math.random() * 0.2;
    } else {
      st.aiTimer = 0;
    }

    syncHud(api);
  }

  function initChessState(api) {
    var st = api.state;
    var mode = st.chessMode === 'local' ? 'local' : 'ai';
    var difficulty =
      st.chessDifficulty === 'novice' || st.chessDifficulty === 'master'
        ? st.chessDifficulty
        : 'club';
    var playerColor = st.chessPlayerColor === 'b' ? 'b' : 'w';

    st.mode = mode;
    st.difficulty = difficulty;
    st.playerColor = playerColor;
    st.boardFlipped = mode === 'ai' && playerColor === 'b';
    st.pos = NS.createInitialPos();
    st.repCounts = {};
    st.repCounts[NS.positionKey(st.pos)] = 1;
    st.selectedSq = -1;
    st.legalTargets = [];
    st.lastMove = null;
    st.hoverSq = -1;
    st.cursorSq = st.boardFlipped ? 11 : 52;
    st.cursorActive = false;
    st.pendingPromo = null;
    st.inCheck = false;
    st.gameOver = false;
    st.outcome = 'playing';
    st.winner = null;
    st.pieceSeq = 0;
    st.pieceMap = new Array(64);
    st.activeAnims = [];
    st.aiTimer = mode === 'ai' && playerColor === 'b' ? 0.6 : 0;

    rebuildPieceEntities(api);
    centerBoardCamera(api);
    syncHud(api);
  }

  function selectOrMoveSquare(api, sq) {
    var st = api.state;
    if (!isHumanTurn(st)) return false;
    if (sq < 0 || sq >= 64) {
      st.selectedSq = -1;
      st.legalTargets = [];
      return false;
    }

    // Check if clicking one of the legal targets for the currently selected piece
    if (st.selectedSq >= 0) {
      var matching = [];
      for (var i = 0; i < st.legalTargets.length; i++) {
        if (st.legalTargets[i].to === sq) matching.push(st.legalTargets[i]);
      }
      if (matching.length > 0) {
        if (matching.length > 1 || matching[0].promo) {
          // Open promotion picker modal
          st.pendingPromo = { from: st.selectedSq, to: sq };
          syncHud(api);
          return true;
        }
        executeMove(api, matching[0]);
        return true;
      }
    }

    // Select a friendly piece
    var p = st.pos.board[sq];
    if (p && p.charAt(0) === st.pos.turn) {
      if (st.selectedSq === sq) {
        st.selectedSq = -1;
        st.legalTargets = [];
      } else {
        st.selectedSq = sq;
        st.legalTargets = NS.generateLegalMovesFrom(st.pos, sq);
      }
      return true;
    }

    st.selectedSq = -1;
    st.legalTargets = [];
    return true;
  }

  function onMapStart(api) {
    initChessState(api);
  }

  function onRestoreMatch(api) {
    if (!api.state || !api.state.pos || !Array.isArray(api.state.pos.board)) {
      initChessState(api);
      return;
    }
    var st = api.state;
    if (!st.repCounts) st.repCounts = {};
    st.activeAnims = [];
    st.selectedSq = -1;
    st.legalTargets = [];
    st.hoverSq = -1;
    rebuildPieceEntities(api);
    centerBoardCamera(api);
    var status = NS.evaluateGameStatus(st.pos, st.repCounts);
    st.inCheck = status.inCheck;
    st.gameOver = status.over;
    st.outcome = status.outcome;
    st.winner = status.winner;
    if (!st.gameOver && st.mode === 'ai' && st.pos.turn !== st.playerColor) {
      st.aiTimer = 0.5;
    }
    syncHud(api);
  }

  function onUpdate(api, dt) {
    var st = api.state;
    if (!st || !st.pos) return { skipDefaultUpdate: true };

    centerBoardCamera(api);

    // Smooth piece slide animations
    if (st.activeAnims && st.activeAnims.length > 0) {
      for (var i = st.activeAnims.length - 1; i >= 0; i--) {
        var anim = st.activeAnims[i];
        anim.t += dt;
        var u = Math.min(1, anim.t / anim.dur);
        var ease = 1 - Math.pow(1 - u, 3);
        var ent = findMinionById(api, anim.id);
        if (ent) {
          var lift = anim.isKnight ? Math.sin(u * Math.PI) * 14 : Math.sin(u * Math.PI) * 3;
          ent.x = anim.sx + (anim.tx - anim.sx) * ease;
          ent.y = anim.sy + (anim.ty - anim.sy) * ease - lift;
        }
        if (u >= 1) {
          if (ent) {
            ent.x = anim.tx;
            ent.y = anim.ty;
          }
          st.activeAnims.splice(i, 1);
        }
      }
    }

    // AI move delay timer
    if (!st.gameOver && !st.pendingPromo && st.mode === 'ai' && st.pos.turn !== st.playerColor) {
      if (st.activeAnims.length === 0) {
        st.aiTimer -= dt;
        if (st.aiTimer <= 0) {
          var aiMove = NS.chooseAiMove(st.pos, st.difficulty);
          if (aiMove) {
            executeMove(api, aiMove);
          } else {
            var stCheck = NS.evaluateGameStatus(st.pos, st.repCounts);
            st.gameOver = true;
            st.outcome = stCheck.outcome;
            st.winner = stCheck.winner;
            finalizeGameOver(api);
          }
        }
      }
    }

    return { skipDefaultUpdate: true };
  }

  function onPointerMove(api, ev) {
    var st = api.state;
    if (!st || !st.pos) return;
    st.cursorActive = false;
    st.hoverSq = NS.worldToSq(ev.wx, ev.wy, st.boardFlipped);
  }

  function onGroundClick(api, wx, wy, button) {
    if (button !== 0) return true;
    var st = api.state;
    if (!st || !st.pos) return true;
    var sq = NS.worldToSq(wx, wy, st.boardFlipped);
    selectOrMoveSquare(api, sq);
    return true;
  }

  function onKeyDown(api, key, event) {
    var st = api.state;
    if (!st || !st.pos || st.pendingPromo || st.gameOver) return false;
    var k = String(key || '').toLowerCase();
    var r = (st.cursorSq / 8) | 0;
    var c = st.cursorSq & 7;
    var vr = st.boardFlipped ? 7 - r : r;
    var vc = st.boardFlipped ? 7 - c : c;
    var moved = false;

    if (k === 'arrowup' || k === 'w') { vr = Math.max(0, vr - 1); moved = true; }
    else if (k === 'arrowdown' || k === 's') { vr = Math.min(7, vr + 1); moved = true; }
    else if (k === 'arrowleft' || k === 'a') { vc = Math.max(0, vc - 1); moved = true; }
    else if (k === 'arrowright' || k === 'd') { vc = Math.min(7, vc + 1); moved = true; }
    else if (k === 'enter' || k === ' ') {
      st.cursorActive = true;
      selectOrMoveSquare(api, st.cursorSq);
      if (event && event.preventDefault) event.preventDefault();
      return true;
    } else if (k === 'escape') {
      if (st.selectedSq >= 0) {
        st.selectedSq = -1;
        st.legalTargets = [];
        if (event && event.preventDefault) event.preventDefault();
        return true;
      }
      return false;
    }

    if (moved) {
      var nr = st.boardFlipped ? 7 - vr : vr;
      var nc = st.boardFlipped ? 7 - vc : vc;
      st.cursorSq = nr * 8 + nc;
      st.cursorActive = true;
      if (event && event.preventDefault) event.preventDefault();
      return true;
    }
    return false;
  }

  function onHudAction(api, actionId, payload) {
    var st = api.state;
    if (!st || !st.pos) return false;
    var resolvedAction = actionId === 'top_action' && typeof payload === 'string' ? payload : actionId;

    if (actionId === 'chess_promote') {
      if (!st.pendingPromo) return true;
      var promo = payload === 'r' || payload === 'b' || payload === 'n' ? payload : 'q';
      var legal = NS.generateLegalMovesFrom(st.pos, st.pendingPromo.from);
      for (var i = 0; i < legal.length; i++) {
        if (legal[i].to === st.pendingPromo.to && legal[i].promo === promo) {
          executeMove(api, legal[i]);
          return true;
        }
      }
      st.pendingPromo = null;
      syncHud(api);
      return true;
    }

    if (resolvedAction === 'chess_new_match') {
      initChessState(api);
      return true;
    }

    return false;
  }

  function drawCornerBrackets(ctx, x, y, s, len, color, lw) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
    // Top-right
    ctx.moveTo(x + s - len, y); ctx.lineTo(x + s, y); ctx.lineTo(x + s, y + len);
    // Bottom-right
    ctx.moveTo(x + s, y + s - len); ctx.lineTo(x + s, y + s); ctx.lineTo(x + s - len, y + s);
    // Bottom-left
    ctx.moveTo(x + len, y + s); ctx.lineTo(x, y + s); ctx.lineTo(x, y + s - len);
    ctx.stroke();
  }

  function onRenderWorld(api, ctx, viewW, viewH) {
    var st = api.state;
    if (!st || !st.pos) return;

    var camX = api.engine && typeof api.engine.camX === 'number' ? api.engine.camX : NS.WORLD_W / 2;
    var camY = api.engine && typeof api.engine.camY === 'number' ? api.engine.camY : NS.WORLD_H / 2;
    var vW = typeof viewW === 'number' && viewW > 0 ? viewW : NS.WORLD_W;
    var vH = typeof viewH === 'number' && viewH > 0 ? viewH : NS.WORLD_H;

    ctx.save();
    ctx.translate(vW / 2 - camX, vH / 2 - camY);
    try {
      // Paint walnut backdrop over any outer screen margins outside 768x640 world
      var leftEdge = camX - vW / 2 - 4;
      var topEdge = camY - vH / 2 - 4;
      var rightEdge = camX + vW / 2 + 4;
      var bottomEdge = camY + vH / 2 + 4;
      ctx.fillStyle = '#261810';
      if (leftEdge < 0) ctx.fillRect(leftEdge, topEdge, -leftEdge, bottomEdge - topEdge);
      if (rightEdge > NS.WORLD_W) ctx.fillRect(NS.WORLD_W, topEdge, rightEdge - NS.WORLD_W, bottomEdge - topEdge);
      if (topEdge < 0) ctx.fillRect(leftEdge, topEdge, rightEdge - leftEdge, -topEdge);
      if (bottomEdge > NS.WORLD_H) ctx.fillRect(leftEdge, NS.WORLD_H, rightEdge - leftEdge, bottomEdge - NS.WORLD_H);

      // Subtle warm vignette frame shadow around inner 8x8 board
      ctx.strokeStyle = 'rgba(212, 164, 76, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(NS.BOARD_X0 - 1, NS.BOARD_Y0 - 1, 8 * NS.CELL + 2, 8 * NS.CELL + 2);

      // Last move highlight (subtle amber border + light corner sheen)
      if (st.lastMove) {
        var lmSquares = [st.lastMove.from, st.lastMove.to];
        for (var li = 0; li < 2; li++) {
          var lpt = NS.sqToWorld(lmSquares[li], st.boardFlipped);
          ctx.fillStyle = 'rgba(212, 164, 76, 0.14)';
          ctx.fillRect(lpt.x - NS.CELL / 2 + 1, lpt.y - NS.CELL / 2 + 1, NS.CELL - 2, NS.CELL - 2);
          ctx.strokeStyle = 'rgba(212, 164, 76, 0.72)';
          ctx.lineWidth = 2;
          ctx.strokeRect(lpt.x - NS.CELL / 2 + 2, lpt.y - NS.CELL / 2 + 2, NS.CELL - 4, NS.CELL - 4);
        }
      }

      // Check highlight ring around king in check
      if (st.inCheck) {
        var kSq = NS.findKing(st.pos.board, st.pos.turn);
        if (kSq >= 0) {
          var kpt = NS.sqToWorld(kSq, st.boardFlipped);
          ctx.strokeStyle = '#B91C1C';
          ctx.lineWidth = 3.5;
          ctx.strokeRect(kpt.x - NS.CELL / 2 + 3, kpt.y - NS.CELL / 2 + 3, NS.CELL - 6, NS.CELL - 6);
          ctx.beginPath();
          ctx.arc(kpt.x, kpt.y, NS.CELL * 0.42, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(185, 28, 28, 0.8)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }

      // Selected piece square highlight
      if (st.selectedSq >= 0) {
        var spt = NS.sqToWorld(st.selectedSq, st.boardFlipped);
        ctx.strokeStyle = '#F3D89A';
        ctx.lineWidth = 3;
        ctx.strokeRect(spt.x - NS.CELL / 2 + 2, spt.y - NS.CELL / 2 + 2, NS.CELL - 4, NS.CELL - 4);
      }

      // Legal move indicators (distinct shapes: emerald dot vs crimson corner brackets)
      var seenTargets = {};
      for (var mi = 0; mi < st.legalTargets.length; mi++) {
        var mv = st.legalTargets[mi];
        if (seenTargets[mv.to]) continue;
        seenTargets[mv.to] = true;
        var mpt = NS.sqToWorld(mv.to, st.boardFlipped);
        if (mv.capture) {
          drawCornerBrackets(ctx, mpt.x - NS.CELL / 2 + 5, mpt.y - NS.CELL / 2 + 5, NS.CELL - 10, 12, '#DC2626', 3);
        } else {
          ctx.beginPath();
          ctx.arc(mpt.x, mpt.y, 9, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(46, 139, 87, 0.88)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(244, 236, 216, 0.8)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Hover or keyboard cursor outline
      var cursorIdx = st.cursorActive ? st.cursorSq : st.hoverSq;
      if (cursorIdx >= 0 && isHumanTurn(st)) {
        var cpt = NS.sqToWorld(cursorIdx, st.boardFlipped);
        ctx.strokeStyle = 'rgba(255, 240, 200, 0.72)';
        ctx.lineWidth = 2;
        ctx.strokeRect(cpt.x - NS.CELL / 2 + 3, cpt.y - NS.CELL / 2 + 3, NS.CELL - 6, NS.CELL - 6);
      }

      // Engraved brass coordinates on oak frame rails (a-h, 1-8)
      ctx.font = 'bold 13px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#E8C882';
      for (var f = 0; f < 8; f++) {
        var fileLabel = st.boardFlipped ? NS.FILES[7 - f] : NS.FILES[f];
        var fx = NS.BOARD_X0 + (f + 0.5) * NS.CELL;
        ctx.fillText(fileLabel, fx, NS.BOARD_Y0 - 32);
        ctx.fillText(fileLabel, fx, NS.BOARD_Y0 + 8 * NS.CELL + 32);
      }
      for (var rk = 0; rk < 8; rk++) {
        var rankLabel = st.boardFlipped ? String(rk + 1) : String(8 - rk);
        var ry = NS.BOARD_Y0 + (rk + 0.5) * NS.CELL;
        ctx.fillText(rankLabel, NS.BOARD_X0 - 32, ry);
        ctx.fillText(rankLabel, NS.BOARD_X0 + 8 * NS.CELL + 32, ry);
      }
    } finally {
      ctx.restore();
    }
  }

  exports.onMapStart = onMapStart;
  exports.onRestoreMatch = onRestoreMatch;
  exports.onUpdate = onUpdate;
  exports.onPointerMove = onPointerMove;
  exports.onGroundClick = onGroundClick;
  exports.onKeyDown = onKeyDown;
  exports.onHudAction = onHudAction;
  exports.onRenderWorld = onRenderWorld;
})();
`;

function buildTerrainGrid(): string[] {
  const rows: string[] = [];
  for (let r = 0; r < TILES_Y; r++) {
    let line = '';
    for (let c = 0; c < TILES_X; c++) {
      const inBoardCol = c >= 2 && c <= 9;
      const inBoardRow = r >= 1 && r <= 8;
      if (inBoardCol && inBoardRow) {
        const br = r - 1;
        const bc = c - 2;
        line += (br + bc) % 2 === 0 ? 'i' : 'o';
      } else if ((r === 0 || r === 9) && (c === 1 || c === 10)) {
        line += 'c';
      } else if ((r === 0 || r === 9) && inBoardCol) {
        line += 'h';
      } else if ((c === 1 || c === 10) && inBoardRow) {
        line += 'v';
      } else {
        line += 't';
      }
    }
    rows.push(line);
  }
  return rows;
}

function buildCustomUnits() {
  const pieces: Array<{ type: 'k' | 'q' | 'r' | 'b' | 'n' | 'p'; label: string }> = [
    { type: 'k', label: 'King' },
    { type: 'q', label: 'Queen' },
    { type: 'r', label: 'Rook' },
    { type: 'b', label: 'Bishop' },
    { type: 'n', label: 'Knight' },
    { type: 'p', label: 'Pawn' },
  ];
  const defs = [];
  for (const color of ['w', 'b'] as const) {
    const colorName = color === 'w' ? 'Ivory' : 'Ebony';
    const previewColor = color === 'w' ? '#eadcc2' : '#3f2d22';
    const team: 'blue' | 'red' = color === 'w' ? 'blue' : 'red';
    for (const p of pieces) {
      defs.push({
        id: `chess_${color}_${p.type}`,
        label: `${colorName} ${p.label}`,
        spriteKey: `chess_${color}_${p.type}`,
        paletteKind: 'minion' as const,
        unitTab: 'minions' as const,
        kindHint: `${colorName} chess ${p.label.toLowerCase()}`,
        defaultRadius: 22,
        drawSize: 52,
        previewColor,
        team,
      });
    }
  }
  return defs;
}

async function main() {
  const atlasJsonPath = path.resolve(process.cwd(), 'assets/chess-sprite-collection.json');
  const atlasPngPath = path.resolve(process.cwd(), 'assets/chess-sprite-collection.png');
  const thumbPath = path.resolve(process.cwd(), 'assets/chess-thumb.png');

  const atlasLayout = JSON.parse(fs.readFileSync(atlasJsonPath, 'utf8'));
  const atlasImageDataUrl = `data:image/png;base64,${fs.readFileSync(atlasPngPath).toString('base64')}`;
  const thumbDataUrl = `data:image/png;base64,${fs.readFileSync(thumbPath).toString('base64')}`;

  const scripts: Record<string, string> = {
    '01_chess_config.js': SCRIPT_01_CONFIG,
    '02_chess_rules.js': SCRIPT_02_RULES,
    '03_chess_ai.js': SCRIPT_03_AI,
    '04_chess_runtime.js': SCRIPT_04_RUNTIME,
  };

  const zip = new JSZip();
  for (const [name, content] of Object.entries(scripts)) {
    zip.file(name, content);
  }
  const scriptsZipRaw = await zip.generateAsync({
    type: 'base64',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
  const scriptsZip = `data:application/zip;base64,${scriptsZipRaw}`;

  const blankGrid = Array.from({ length: TILES_Y }, () => '.'.repeat(TILES_X));

  const chessMap = {
    version: 1,
    id: 'chess_oak_ivory',
    name: 'Carved Oak Chess',
    description:
      'Classic chess on a warm carved oak and ivory tabletop. Play against three AI tiers or share the board locally.',
    thumbSprite: 'chess-thumb',
    customSprites: {
      'chess-thumb': thumbDataUrl,
    },
    world: {
      cellSize: CELL_SIZE,
      tilesX: TILES_X,
      tilesY: TILES_Y,
      width: WORLD_W,
      height: WORLD_H,
    },
    settings: {
      gameSpeedMultiplier: 1.0,
      initialMatchTime: 0,
      initialWaveTimer: 999,
      initialHeroGold: 0,
      startingHeroLevel: 1,
      passiveGoldAmount: 0,
      passiveGoldInterval: 10,
      shopInteractRange: 100,
      maxHeroItems: 0,
      recallDuration: 3.0,
      respawnTimeScale: 1.0,
      goldMineCaptureTime: 3.0,
      goldMineCooldown: 99,
      goldMineBonusGold: 0,
      goldMineBonusXp: 0,
      towerMaxHp: 1000,
      towerAd: 0,
      towerArmor: 0,
      towerAttackRange: 100,
      cameraMode: 'follow',
      mirrorAxis: 'diagonal_point',
      allowMouseMove: false,
      allowWasdMove: false,
      physicsEnabled: false,
      gravityEnabled: false,
      gravityStrength: 980,
      jumpImpulse: 420,
      fogOfWar: false,
      fogAutotileSetId: 'fog_auto',
      editGame: false,
    },
    goldMine: {
      captureRadius: 0,
      ringRadius: 0,
    },
    lane: {
      start: { x: WORLD_W / 2, y: WORLD_H / 2 },
      end: { x: WORLD_W / 2, y: WORLD_H / 2 },
      halfWidth: 400,
    },
    buildings: {
      fountains: {
        blue: { x: 0, y: 0, radius: 40, pathfindingRadius: 20, deleted: true },
        red: { x: WORLD_W, y: WORLD_H, radius: 40, pathfindingRadius: 20, deleted: true },
      },
      forges: {
        blue: { x: 0, y: 0, radius: 24, deleted: true },
        red: { x: WORLD_W, y: WORLD_H, radius: 24, deleted: true },
      },
      towers: {
        blue: { x: 0, y: 0, radius: 24, deleted: true },
        red: { x: WORLD_W, y: WORLD_H, radius: 24, deleted: true },
      },
      landmarks: [],
    },
    propDrawSizes: {},
    terrainLegend: [
      { character: 't', id: 'chess_walnut0', pattern: 'random', variants: ['chess_walnut1'] },
      { character: 'i', id: 'chess_ivory0', pattern: 'random', variants: ['chess_ivory1'] },
      { character: 'o', id: 'chess_oak0', pattern: 'random', variants: ['chess_oak1'] },
      { character: 'h', id: 'chess_frame_h', pattern: 'random', variants: [] },
      { character: 'v', id: 'chess_frame_v', pattern: 'random', variants: [] },
      { character: 'c', id: 'chess_frame_c', pattern: 'random', variants: [] },
    ],
    terrain: buildTerrainGrid(),
    propsLegend: [],
    props: blankGrid,
    debrisLegend: [],
    debris: blankGrid,
    camps: [],
    paths: [],
    pathfinding: {
      cellSize: CELL_SIZE,
      laneBoundaryDistance: 1200,
      heroClearance: 16,
      enforceLaneBoundary: false,
    },
    actions: [],
    scriptsZip,
    heroConfigs: {},
    shopItems: [],
    creepTemplates: {},
    minionTemplates: {},
    customUnits: buildCustomUnits(),
    audioSamples: [],
    soundtrack: { activeSongId: null, autoPlayInGame: false, songs: [] },
    atlasLayout,
    atlasImageDataUrl,
    controlBindings: {
      keyboard: [
        { action: 'moveUp', label: 'Move Cursor Up', group: 'Character Movement', defaultKey: 'arrowup' },
        { action: 'moveDown', label: 'Move Cursor Down', group: 'Character Movement', defaultKey: 'arrowdown' },
        { action: 'moveLeft', label: 'Move Cursor Left', group: 'Character Movement', defaultKey: 'arrowleft' },
        { action: 'moveRight', label: 'Move Cursor Right', group: 'Character Movement', defaultKey: 'arrowright' },
        { action: 'stop', label: 'Deselect Piece', group: 'Character Movement', defaultKey: 's' },
        { action: 'attackMove', label: 'Select / Move Piece', group: 'Combat & Abilities', defaultKey: ' ' },
        { action: 'abilityQ', label: 'Cycle Piece', group: 'Combat & Abilities', defaultKey: 'q' },
        { action: 'abilityW', label: 'Show Legal Moves', group: 'Combat & Abilities', defaultKey: 'w' },
        { action: 'abilityE', label: 'Flip Board', group: 'Combat & Abilities', defaultKey: 'e' },
        { action: 'abilityR', label: 'Special / Castle Hint', group: 'Combat & Abilities', defaultKey: 'r' },
        { action: 'recall', label: 'New Match', group: 'Interface', defaultKey: 'b' },
        { action: 'shop', label: 'Mode Menu', group: 'Interface', defaultKey: 'i' },
      ],
      gamepad: [
        { action: 'attackMove', label: 'Select / Move Piece', group: 'Combat & Abilities', defaultButton: 0 },
        { action: 'abilityQ', label: 'Cycle Piece', group: 'Combat & Abilities', defaultButton: 2 },
        { action: 'abilityW', label: 'Show Legal Moves', group: 'Combat & Abilities', defaultButton: 3 },
        { action: 'abilityE', label: 'Flip Board', group: 'Combat & Abilities', defaultButton: 1 },
        { action: 'abilityR', label: 'Special / Castle Hint', group: 'Combat & Abilities', defaultButton: 5 },
        { action: 'stop', label: 'Deselect Piece', group: 'Combat & Abilities', defaultButton: 4 },
        { action: 'recall', label: 'New Match', group: 'Interface & Utility', defaultButton: 7 },
        { action: 'shop', label: 'Mode Menu', group: 'Interface & Utility', defaultButton: 6 },
        { action: 'pause', label: 'Pause Match', group: 'Interface & Utility', defaultButton: 9 },
      ],
    },
    uiFlow: {
      screens: [
        {
          id: 'choose_chess_mode',
          label: 'Chess Setup',
          category: 'menu',
          scope: 'map',
          componentName: 'ChessSetupMenu.tsx',
          phase: 'CHESS_SETUP',
          visible: true,
          x: 590,
          y: 90,
          width: 196,
          height: 86,
          signals: [
            'start_match_pressed',
            'mode_changed',
            'difficulty_changed',
            'color_changed',
            'back_pressed',
          ],
          methods: ['open_screen', 'set_mode', 'set_difficulty', 'set_color'],
          params: {
            gamepadScope: 'chess-setup',
            defaultMode: 'ai',
            defaultDifficulty: 'club',
            defaultColor: 'w',
          },
        },
        {
          id: 'in_game',
          label: 'Chess Board HUD',
          category: 'gameplay',
          scope: 'map',
          componentName: 'GameHud.tsx',
          phase: 'PLAYING',
          visible: true,
          x: 870,
          y: 165,
          width: 210,
          height: 92,
          signals: ['pause_pressed', 'options_pressed', 'match_ended'],
          methods: ['start_match', 'resume_match', 'restore_match', 'restart_match'],
          params: {
            hudSyncIntervalMs: 80,
            minimapInteractive: false,
            autoPauseOnBlur: true,
          },
        },
        {
          id: 'pause_modal',
          label: 'Pause Menu Modal',
          category: 'modal',
          scope: 'map',
          componentName: 'GameHud.tsx (Pause)',
          phase: 'PAUSED',
          visible: true,
          x: 1185,
          y: 280,
          width: 196,
          height: 86,
          signals: [
            'resume_pressed',
            'restart_pressed',
            'save_pressed',
            'options_pressed',
            'main_menu_pressed',
            'back_to_editor_pressed',
          ],
          methods: ['open_modal', 'close_modal'],
          params: {
            gamepadScope: 'modal',
            closeOnEsc: true,
            pausesSimulation: true,
          },
        },
        {
          id: 'game_over_modal',
          label: 'Game Over Modal',
          category: 'modal',
          scope: 'map',
          componentName: 'GameHud.tsx (End)',
          phase: 'GAME_OVER',
          visible: true,
          x: 1185,
          y: 410,
          width: 196,
          height: 86,
          signals: ['play_again_pressed', 'main_menu_pressed', 'back_to_editor_pressed'],
          methods: ['open_modal', 'close_modal'],
          params: {
            gamepadScope: 'modal',
            closeOnEsc: false,
          },
        },
        {
          id: 'options_modal',
          label: 'Options Modal',
          category: 'modal',
          scope: 'map',
          componentName: 'OptionsModal.tsx',
          visible: true,
          x: 1185,
          y: 540,
          width: 196,
          height: 86,
          signals: ['prefs_updated', 'bindings_updated', 'close_pressed'],
          methods: ['open_options', 'close_options'],
          params: {
            gamepadScope: 'options',
            closeOnEsc: true,
            defaultTab: 'graphics',
          },
        },
      ],
      connections: [
        {
          id: 'conn-choosemap-chess',
          sourceId: 'choose_map',
          signal: 'map_load',
          targetId: 'choose_chess_mode',
          method: 'open_screen',
          enabled: true,
        },
        {
          id: 'conn-chesssetup-start',
          sourceId: 'choose_chess_mode',
          signal: 'start_match_pressed',
          targetId: 'in_game',
          method: 'start_match',
          enabled: true,
          transition: {
            type: 'dip',
            durationMs: 380,
            easing: 'ease_in_out',
            color: '#1b110b',
            holdRatio: 0.12,
          },
        },
        {
          id: 'conn-chesssetup-back',
          sourceId: 'choose_chess_mode',
          signal: 'back_pressed',
          targetId: 'choose_map',
          method: 'open_screen',
          enabled: true,
          condition: '!isEditorTest',
        },
        {
          id: 'conn-chesssetup-editor',
          sourceId: 'choose_chess_mode',
          signal: 'back_pressed',
          targetId: 'map_editor',
          method: 'return_to_editor',
          enabled: true,
          condition: 'isEditorTest',
        },
        {
          id: 'conn-ingame-pause',
          sourceId: 'in_game',
          signal: 'pause_pressed',
          targetId: 'pause_modal',
          method: 'open_modal',
          enabled: true,
        },
        {
          id: 'conn-ingame-options',
          sourceId: 'in_game',
          signal: 'options_pressed',
          targetId: 'options_modal',
          method: 'open_options',
          enabled: true,
        },
        {
          id: 'conn-ingame-gameover',
          sourceId: 'in_game',
          signal: 'match_ended',
          targetId: 'game_over_modal',
          method: 'open_modal',
          enabled: true,
        },
        {
          id: 'conn-pause-resume',
          sourceId: 'pause_modal',
          signal: 'resume_pressed',
          targetId: 'in_game',
          method: 'resume_match',
          enabled: true,
        },
        {
          id: 'conn-pause-restart',
          sourceId: 'pause_modal',
          signal: 'restart_pressed',
          targetId: 'in_game',
          method: 'restart_match',
          enabled: true,
        },
        {
          id: 'conn-pause-options',
          sourceId: 'pause_modal',
          signal: 'options_pressed',
          targetId: 'options_modal',
          method: 'open_options',
          enabled: true,
        },
        {
          id: 'conn-pause-menu',
          sourceId: 'pause_modal',
          signal: 'main_menu_pressed',
          targetId: 'start_menu',
          method: 'return_to_menu',
          enabled: true,
        },
        {
          id: 'conn-gameover-again',
          sourceId: 'game_over_modal',
          signal: 'play_again_pressed',
          targetId: 'in_game',
          method: 'restart_match',
          enabled: true,
        },
        {
          id: 'conn-gameover-menu',
          sourceId: 'game_over_modal',
          signal: 'main_menu_pressed',
          targetId: 'start_menu',
          method: 'return_to_menu',
          enabled: true,
        },
      ],
    },
  };

  const outPath = path.resolve(process.cwd(), 'maps/chessMap.json');
  fs.writeFileSync(outPath, JSON.stringify(chessMap, null, 2) + '\n', 'utf8');
  console.log(
    `Generated ${outPath} (${Math.round(fs.statSync(outPath).size / 1024)}KB) with ${Object.keys(scripts).length} scripts`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
