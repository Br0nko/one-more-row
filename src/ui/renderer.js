import { DEFAULTS } from '../core/config.js';
import { darkInfo, fuseInfo, landingPreview, pressInfo } from '../core/game.js';
import { shapeCells } from '../core/pieces.js';
import { activeCells } from '../core/rotation.js';
import { bossScene, GHOST } from './backdrop.js';
import { heatScene } from './heat.js';
import { PALETTE } from './palette.js';
import { restart } from './tally.js';
import { drawBackGhost, drawBlock, drawDefeat, drawGhost, drawSymbol } from './sprites.js';

const BLOCK = 16;
const MINI = 8;
const SYMBOL = 12; // Symbol der Fähigkeit in der Vorschau, einmal je Stein
const SYMBOL_GAP = 3;
const IGNITE_TIME = 150; // ms, bis ein gezündeter Block verschwunden ist
const FRAME = 4; // CSS-Pixel Automatenrahmen je Seite, siehe .cabinet

const dpr = () => window.devicePixelRatio || 1;

/** Setzt die Leinwand auf ganze Gerätepixel und gibt einen skalierten Kontext zurück. */
export function prepare(canvas, width, height, scale) {
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.style.width = `${canvas.width / dpr()}px`;
  canvas.style.height = `${canvas.height / dpr()}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return ctx;
}

/** Größter ganzzahliger Faktor, mit dem width × height in die Box passt. */
const fitScale = (box, width, height) => Math.max(
  1,
  Math.floor(Math.min((box.width * dpr()) / width, (box.height * dpr()) / height)),
);

/** Maße eines Steins in Grundausrichtung, in Blöcken. */
function extent(shape) {
  const cells = shapeCells(shape);
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  return {
    width: Math.max(...xs) - minX + 1,
    height: Math.max(...ys) - minY + 1,
    cells: cells.map(([x, y]) => [x - minX, y - minY]),
  };
}

/** Ein einzelner Stein auf eigener Leinwand, etwa `cssCell` Pixel je Block. */
export function drawPiece(canvas, piece, cssCell) {
  const { width, height, cells } = extent(piece.shape);
  const scale = Math.max(1, Math.round((cssCell * dpr()) / MINI));
  // Reichen die Gerätepixel, dann mit den feinen Symbolen des Feldes, bei gleicher Größe
  const size = scale % 2 ? MINI : BLOCK;
  const ctx = prepare(canvas, width * size, height * size, (scale * MINI) / size);
  for (const [x, y] of cells) drawBlock(ctx, x * size, y * size, piece, size);
}

/** Stand der Presse; während der Auswertung zeigt state.press noch den von vor dem Ablegen. */
export const pressOf = (state) => state.press ?? pressInfo(state) ?? { rows: 0, left: 0 };

/** Stand des Stromausfalls, ebenso. */
const darkOf = (state) => state.dark ?? darkInfo(state);
/** Im Dunkeln sieht man nur, wo der Stein landet. Sobald er liegt, ist wieder Licht. */
export const isDark = (state) => state.active !== null && darkOf(state)?.left === 1;

/** Gesunkene Decke, gehört hinter die Steine: Was schon so hoch liegt, bleibt zu sehen. */
export function drawCeiling(ctx, state, width) {
  for (let y = 0; y < pressOf(state).rows * BLOCK; y += BLOCK) {
    ctx.fillStyle = PALETTE.haze;
    ctx.fillRect(0, y, width, BLOCK);
    ctx.fillStyle = PALETTE.steel;
    ctx.fillRect(0, y, width, 1);
    for (let x = 6; x < width; x += BLOCK) ctx.fillRect(x, y + 6, 4, 4);
  }
}

/** Presse und Stromausfall: ein Licht je Stein bis zur nächsten Störung, vor den Steinen. */
export function drawCountdown(ctx, state, width) {
  const every = state.config.pressEvery || state.config.darkEvery;
  if (!every) return;
  const { rows } = pressOf(state);
  const { left } = darkOf(state) ?? pressOf(state);
  const edge = rows * BLOCK;
  ctx.fillStyle = PALETTE.black;
  ctx.fillRect(0, edge, width, 5);
  for (let i = 0; i < every; i++) {
    ctx.fillStyle = PALETTE[i >= left ? 'haze' : left === 1 ? 'red' : 'yellow'];
    ctx.fillRect(3 + i * 8, edge + 1, 5, 3);
  }
}

/** Was die Szene eines Bosses vom Feld wissen muss. */
const backdropView = (state, width, height, flash) => ({
  width, height, flash, top: (state.config.hiddenRows + pressOf(state).rows) * BLOCK, side: state.config.wall, tollRows: state.config.tollRows,
  left: (darkOf(state) && state.active ? darkOf(state) : state.press ?? pressInfo(state) ?? state.fuse ?? fuseInfo(state))?.left ?? null,
});

/** Einfache Rechtecke aus backdrop.js und heat.js. */
export function drawMarks(ctx, marks) {
  for (const { x, y, w, h, color, alpha } of marks) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = PALETTE[color];
    ctx.fillRect(x, y, w, h);
  }
  ctx.globalAlpha = 1;
}

/** Der Boss hinter den Steinen, siehe backdrop.js. */
export function drawBoss(ctx, state, time, width, height, flash, lift = 0) {
  const { ghost, marks } = bossScene(state.boss, time, { ...backdropView(state, width, height, flash), lift });
  drawBackGhost(ctx, state.boss, ghost, GHOST.pixel);
  drawMarks(ctx, marks);
}

/** Gesperrte Spalten des Bosses „Mauer“, links oder rechts neben dem Feld. */
export function drawWalls(ctx, { cols, wall, wallCols }, height) {
  for (let i = 0; i < wallCols; i++) drawWall(ctx, wall === 'left' ? -BLOCK * (i + 1) : (cols + i) * BLOCK, height);
}

/** Eine Spalte versetzte Ziegel. */
function drawWall(ctx, left, height) {
  ctx.fillStyle = PALETTE.dusk;
  ctx.fillRect(left, 0, BLOCK, height);
  ctx.fillStyle = PALETTE.steel;
  for (let y = 0; y < height; y += 8) {
    const joint = (y / 8) % 2 ? 4 : 10;
    ctx.fillRect(left, y, joint, 7);
    ctx.fillRect(left + joint + 1, y, BLOCK - joint - 1, 7);
  }
}

export function createRenderer({ field, cabinet, board, hold, next }) {
  let ctx = null;
  let scale = 1;
  let offset = 0; // Blockpixel links vom Feld, wenn dort die Mauer steht

  /** Passt die Leinwand an Fenster und Pixeldichte an. */
  function layout(state) {
    const { cols, wall, wallCols } = state.config;
    const width = (cols + wallCols) * BLOCK;
    offset = wall === 'left' ? BLOCK * wallCols : 0;
    const height = state.board.length * BLOCK;
    const area = field.getBoundingClientRect();
    scale = fitScale(
      { width: area.width - 2 * FRAME, height: area.height - 2 * FRAME }, width, height,
    );
    ctx = prepare(board, width, height, scale);

    // Rahmen so platzieren, dass die Leinwand genau auf Gerätepixeln liegt
    const snap = (start, space, size) =>
      Math.round((start + (space - size) / 2) * dpr()) / dpr() - start - FRAME;
    cabinet.style.left = `${snap(area.left, area.width, board.width / dpr())}px`;
    cabinet.style.top = `${snap(area.top, area.height, board.height / dpr())}px`;
  }

  /**
   * Zeichnet das Feld. fx: lit (Map "x,y" → ms seit dem Zünden), dust (Teilchen),
   * flash (Deckkraft), whiteHot (gezündete Blöcke weiß aufleuchten lassen),
   * drop (Map "x,y" → Reihen, die ein fallender Sandblock noch über dem Ziel ist),
   * glow ({ cells, alpha } hebt Zellen hervor),
   * trail ({ lines, color, alpha }: Fallspur), slide (je Reihe, wie viele Reihen sie noch über dem Ziel ist),
   * dark (so viele Reihen von unten sind erloschen), beam (Lichtstreifen in dieser Reihe von unten),
   * heat ({ level, time }: Combo-Flamme, siehe heat.js),
   * bossTime (Zeit für den Boss im Hintergrund, null = ohne),
   * defeat ({ from, age }: Boss seit age ms besiegt, from ist seine letzte bossTime).
   */
  function paint(state, { lit, dust, flash, whiteHot, drop, glow, trail, slide, dark, beam, heat, bossTime, defeat }) {
    const { cols, tollRows } = state.config;
    const pressed = pressOf(state).rows;
    const hiddenRows = state.config.hiddenRows + pressed; // sinkt die Decke, sinken die Startreihen mit
    const width = cols * BLOCK;
    const height = state.board.length * BLOCK;
    const unlit = isDark(state);
    ctx.setTransform(scale, 0, 0, scale, offset * scale, 0);
    ctx.fillStyle = PALETTE.black;
    ctx.fillRect(0, 0, width, height);
    drawWalls(ctx, state.config, height);
    ctx.fillStyle = PALETTE.wine;
    for (const y of tollRows) ctx.fillRect(0, y * BLOCK, width, BLOCK);
    if (state.boss && bossTime !== null) drawBoss(ctx, state, bossTime, width, height, whiteHot);
    ctx.fillStyle = PALETTE.dusk;
    for (let y = hiddenRows; !unlit && y < state.board.length; y++) {
      for (let x = 0; x < cols; x++) ctx.fillRect(x * BLOCK + 7, y * BLOCK + 7, 2, 2);
    }
    ctx.fillStyle = PALETTE.night;
    if (!unlit) ctx.fillRect(0, 0, width, hiddenRows * BLOCK);
    drawCeiling(ctx, state, width);
    const { flames, embers } = heatScene(heat.time, heat.level, { width, height, top: hiddenRows * BLOCK });
    drawMarks(ctx, embers);

    if (trail) {
      ctx.globalAlpha = trail.alpha;
      ctx.fillStyle = PALETTE[trail.color];
      for (const [x, from, to] of trail.lines) ctx.fillRect(x * BLOCK + 3, from * BLOCK, BLOCK - 7, (to - from) * BLOCK);
      ctx.globalAlpha = 1;
    }

    const ghost = landingPreview(state);
    const doomed = new Set(ghost?.blasted.map(({ x, y }) => `${x},${y}`));
    state.board.forEach((row, y) => {
      row.forEach((block, x) => {
        if (!block || unlit) return;
        // Startzone abgedunkelt; blass ist, was die Bombe gleich sprengt
        ctx.globalAlpha = doomed.has(`${x},${y}`) ? 0.25 : y < hiddenRows ? 0.45 : 1;
        const age = lit.get(`${x},${y}`);
        const lift = Math.round((drop?.get(`${x},${y}`) ?? slide?.[y] ?? 0) * BLOCK);
        if (state.board.length - y <= dark) drawBlock(ctx, x * BLOCK, y * BLOCK, { color: 'haze' });
        else if (age === undefined) drawBlock(ctx, x * BLOCK, y * BLOCK - lift, block);
        else drawIgnited(x, y, block, age, whiteHot);
      });
    });
    ctx.globalAlpha = 1;

    if (glow) {
      ctx.globalAlpha = glow.alpha;
      ctx.fillStyle = PALETTE.white;
      for (const [x, y] of glow.cells) ctx.fillRect(x * BLOCK, y * BLOCK, BLOCK - 1, BLOCK - 1);
      ctx.globalAlpha = 1;
    }

    if (beam !== null) {
      ctx.fillStyle = PALETTE.white;
      for (const [i, alpha] of [0.4, 0.2, 0.1].entries()) {
        ctx.globalAlpha = alpha;
        ctx.fillRect(0, (state.board.length - 1 - beam + i) * BLOCK, width, BLOCK);
      }
      ctx.globalAlpha = 1;
    }

    // gestrichelte Grenze zwischen Startzone und Feld
    ctx.fillStyle = PALETTE.steel;
    for (let x = 0; x < width; x += 8) ctx.fillRect(x + 2, hiddenRows * BLOCK - 1, 4, 1);

    // Zollreihen bleiben auch unter Blöcken erkennbar
    ctx.fillStyle = PALETTE.yellow;
    for (const y of tollRows) {
      for (const x of [0, width - 2]) ctx.fillRect(x, y * BLOCK + 1, 2, BLOCK - 3);
    }

    if (state.active) {
      const { piece } = state.active;
      // Solange Reihen nachrutschen, läge der Schatten über ihnen
      if (!slide) for (const [x, y] of ghost.cells) drawGhost(ctx, x * BLOCK, y * BLOCK, ghost.piece);
      if (!unlit) for (const [x, y] of activeCells(state.active)) drawBlock(ctx, x * BLOCK, y * BLOCK, piece);
    }

    drawMarks(ctx, flames);
    drawCountdown(ctx, state, width);

    // besiegt: jetzt vor den Steinen, damit man es auch bei hohem Stapel sieht
    if (defeat) {
      const { ghost: pose } = bossScene(state.boss, defeat.from, backdropView(state, width, height, whiteHot));
      drawDefeat(ctx, state.boss, pose, GHOST.pixel, defeat.age, whiteHot && defeat.age < 100);
    }

    for (const p of dust) {
      ctx.fillStyle = PALETTE[p.color];
      ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2);
    }
    if (flash > 0) {
      ctx.globalAlpha = flash;
      ctx.fillStyle = PALETTE.white;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
  }

  /** Ein gezündeter Block leuchtet auf und schrumpft weg. */
  function drawIgnited(x, y, { color }, age, whiteHot) {
    const inset = Math.floor((age / IGNITE_TIME) * (BLOCK / 2));
    if (inset >= BLOCK / 2) return;
    ctx.fillStyle = PALETTE[whiteHot ? 'white' : color];
    ctx.fillRect(x * BLOCK + inset, y * BLOCK + inset, BLOCK - 2 * inset, BLOCK - 2 * inset);
  }

  /** Stein samt Symbol in Blockpixeln. beside: Symbol rechts daneben, sonst darunter. */
  function pictureSize({ shape, ability }, beside) {
    const { width, height } = extent(shape);
    const [w, h] = [width * MINI, height * MINI];
    if (!ability) return { width: w, height: h };
    return beside
      ? { width: w + SYMBOL_GAP + SYMBOL, height: Math.max(h, SYMBOL) }
      : { width: Math.max(w, SYMBOL), height: h + SYMBOL_GAP + SYMBOL };
  }

  /** Fachgröße: mindestens 4 × 2 Blöcke, größer nur, wenn das Deck es braucht. So springt in der Runde nichts. */
  function slotSize(deck, beside) {
    const sizes = deck.map((piece) => pictureSize(piece, beside));
    return {
      width: Math.max(4 * MINI, ...sizes.map((s) => s.width)),
      height: Math.max(2 * MINI, ...sizes.map((s) => s.height)),
    };
  }

  /** Steine mittig in gleich große Fächer zeichnen, waagerecht oder senkrecht. */
  function drawSlots(canvas, pieces, count, deck) {
    const box = canvas.parentElement.getBoundingClientRect();
    const style = getComputedStyle(canvas.parentElement);
    // Auf dem Handy ist die Überschrift der Vorschau unsichtbar und nimmt keinen Platz
    const label = canvas.previousElementSibling;
    const top = getComputedStyle(label).position === 'absolute'
      ? box.top + parseFloat(style.paddingTop) : label.getBoundingClientRect().bottom;
    const inner = {
      width: box.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 2,
      height: box.bottom - top - parseFloat(style.paddingBottom) - parseFloat(getComputedStyle(canvas).marginTop) - 3,
    };
    // die Anordnung nehmen, in der die Steine am größten werden, im Zweifel Symbole daneben
    const layouts = [true, false].flatMap((beside) => {
      const { width: slotW, height: slotH } = slotSize(deck, beside);
      return [false, true].map((vertical) => {
        const gap = vertical ? 4 : 2;
        const width = vertical ? slotW : count * slotW + (count - 1) * gap;
        const height = vertical ? count * slotH + (count - 1) * gap : slotH;
        const room = Math.min(inner.width / width, inner.height / height);
        return { beside, vertical, gap, slotW, slotH, width, height, room, steps: Math.floor(room * dpr()) };
      });
    });
    const { beside, vertical, gap, slotW, slotH, width, height } = layouts
      .reduce((best, next) => (next.steps > best.steps || (next.beside === best.beside && next.room > best.room) ? next : best));
    const scale = Math.min(fitScale(inner, width, height), Math.max(1, Math.round(3 * dpr())));
    const slots = prepare(canvas, width, height, scale);
    pieces.forEach((piece, i) => {
      if (!piece) return;
      const shape = extent(piece.shape);
      const size = pictureSize(piece, beside);
      const w = shape.width * MINI;
      const h = shape.height * MINI;
      const left = (vertical ? 0 : i * (slotW + gap)) + Math.floor((slotW - size.width) / 2);
      const upper = (vertical ? i * (slotH + gap) : 0) + Math.floor((slotH - size.height) / 2);
      const ox = beside ? left : left + Math.floor((size.width - w) / 2);
      const oy = beside ? upper + Math.floor((size.height - h) / 2) : upper;
      // Blöcke hier einfarbig: Ein Symbol je Stein ist lesbar, vier winzige sind es nicht
      for (const [x, y] of shape.cells) drawBlock(slots, ox + x * MINI, oy + y * MINI, { color: piece.color, rusty: piece.rusty }, MINI);
      if (!piece.ability) return;
      drawSymbol(slots, piece.ability, beside ? ox + w + SYMBOL_GAP : left + Math.floor((size.width - SYMBOL) / 2),
        beside ? upper + Math.floor((size.height - SYMBOL) / 2) : oy + h + SYMBOL_GAP);
    });
    // Stromausfall: verdeckte Plätze bleiben als dunkle Fächer sichtbar
    slots.fillStyle = PALETTE.dusk;
    for (let i = pieces.length; i < count; i++) {
      slots.fillRect(
        (vertical ? 0 : i * (slotW + gap)) + slotW / 2 - 12, (vertical ? i * (slotH + gap) : 0) + slotH / 2 - 4, 24, 8,
      );
    }
  }

  return {
    layout,
    /** Feldzelle [x, y] unter einem Punkt im Fenster, sonst null. */
    cellAt(clientX, clientY) {
      const box = board.getBoundingClientRect();
      const cell = (scale * BLOCK) / dpr();
      const x = Math.floor((clientX - box.left) / cell - offset / BLOCK);
      const y = Math.floor((clientY - box.top) / cell);
      const inside = clientX >= box.left && clientX < box.right && clientY >= box.top && clientY < box.bottom;
      return inside ? [x, y] : null;
    },
    /** Platz in der Vorschau unter einem Punkt im Fenster, sonst null. */
    previewAt(clientX, clientY, count = DEFAULTS.preview) {
      const box = next.getBoundingClientRect();
      const vertical = box.height > box.width;
      const part = vertical ? (clientY - box.top) / box.height : (clientX - box.left) / box.width;
      const index = Math.floor(part * count);
      return index >= 0 && index < count ? index : null;
    },
    paint,
    /** Verschiebt das Feld samt Rahmen um ganze Blockpixel. */
    shake(distance) {
      cabinet.style.transform = distance ? `translateY(${(distance * scale) / dpr()}px)` : '';
    },
    /** Rahmen glüht mit der Combo; grown: gerade gewachsen. */
    glow(level, grown = false) {
      cabinet.dataset.heat = level;
      cabinet.classList.remove('surge');
      if (grown) restart(cabinet, 'surge');
    },
    /** Kantenlänge eines Blocks in CSS-Pixeln. */
    get cellSize() { return (scale * BLOCK) / dpr(); },
    drawPanels(state) {
      drawSlots(hold, [state.held], 1, state.deck);
      drawSlots(next, state.queue, DEFAULTS.preview, state.deck);
    },
  };
}
