// Drawing the depth. The board is one canvas: floor, raised walls with a lit
// top face, chalk, pickups, sentries, the bearer and a lantern glow that
// dims (never hides) the uncharted dark — you can always see the maze's
// shape, but only charted corridors are bright, and only charted corridors
// appear on the minimap. That split is the game: eyes see, map remembers.

import { cellKey } from './maze.js';
import { lanternRadius } from './state.js';

export function boardGeometry(canvas, maze) {
  const pad = 14;
  const cell = Math.min((canvas.width - pad * 2) / maze.cols,
                        (canvas.height - pad * 2) / maze.rows);
  return {
    cell, pad,
    ox: (canvas.width - cell * maze.cols) / 2,
    oy: (canvas.height - cell * maze.rows) / 2,
  };
}

function cellCenter(geo, x, y) {
  return { cx: geo.ox + (x + 0.5) * geo.cell, cy: geo.oy + (y + 0.5) * geo.cell };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBoard(ctx, canvas, run, nowMs) {
  const level = run.level;
  const { maze, def } = level;
  const theme = def.theme;
  const geo = boardGeometry(canvas, maze);
  const t = nowMs / 1000;

  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const bg = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, 80,
                                      canvas.width / 2, canvas.height / 2, 620);
  bg.addColorStop(0, '#171b33');
  bg.addColorStop(1, '#0a0c18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (level.shake > 0) {
    const s = level.shake * 14;
    ctx.translate(Math.sin(nowMs * 0.09) * s, Math.cos(nowMs * 0.11) * s * 0.7);
  }

  drawFloor(ctx, geo, run, theme);
  drawChalk(ctx, geo, run);
  drawTraps(ctx, geo, run, t);
  drawWalls(ctx, geo, run, theme);
  drawLanternLight(ctx, geo, run, theme);
  // Things worth finding glow through the dim: the exit and the keys must
  // stay findable even before their corridor is charted.
  drawExit(ctx, geo, run, theme, t);
  drawPickups(ctx, geo, run, theme, t);
  drawSentries(ctx, geo, run, t);
  drawPlayer(ctx, geo, run, theme, t);
  if (level.flash > 0) {
    ctx.fillStyle = `rgba(255,70,70,${(level.flash * 0.5).toFixed(3)})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.restore();
  return geo;
}

function isCharted(run, x, y) {
  return run.level.explored.has(cellKey(x, y));
}

function drawFloor(ctx, geo, run, theme) {
  const { maze } = run.level;
  for (let x = 0; x < maze.cols; x++) {
    for (let y = 0; y < maze.rows; y++) {
      const px = geo.ox + x * geo.cell, py = geo.oy + y * geo.cell;
      const charted = isCharted(run, x, y);
      ctx.fillStyle = (x + y) % 2 === 0 ? theme.floorA : theme.floorB;
      ctx.globalAlpha = charted ? 1 : 0.55;
      ctx.fillRect(px, py, geo.cell + 0.5, geo.cell + 0.5);
      ctx.globalAlpha = 1;
    }
  }
  // Entrance marker: where a sentry sends you back to.
  const s = cellCenter(geo, maze.start.x, maze.start.y);
  ctx.strokeStyle = 'rgba(255,233,176,.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.cx, s.cy, geo.cell * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffe9b0';
  ctx.font = `bold ${Math.max(10, geo.cell * 0.3)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('⌂', s.cx, s.cy + 1);
}

function drawChalk(ctx, geo, run) {
  ctx.fillStyle = 'rgba(242,234,216,.55)';
  for (const key of run.level.chalk) {
    const [x, y] = key.split(',').map(Number);
    const c = cellCenter(geo, x, y);
    ctx.beginPath();
    ctx.arc(c.cx, c.cy, Math.max(2, geo.cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  // The queued click-to-walk route, dotted so intent is visible.
  ctx.fillStyle = 'rgba(127,212,255,.9)';
  for (const cell of run.level.queue) {
    const c = cellCenter(geo, cell.x, cell.y);
    ctx.beginPath();
    ctx.arc(c.cx, c.cy, Math.max(2.5, geo.cell * 0.1), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWalls(ctx, geo, run, theme) {
  const { maze } = run.level;
  const thick = Math.max(5, geo.cell * 0.17);
  // Shadow pass first, then the wall body, then a lit top edge: three cheap
  // passes that make corridors read as carved stone instead of a grid.
  for (const pass of ['shadow', 'body', 'top']) {
    for (let x = 0; x < maze.cols; x++) {
      for (let y = 0; y < maze.rows; y++) {
        const w = maze.walls[x][y];
        const px = geo.ox + x * geo.cell, py = geo.oy + y * geo.cell;
        const charted = isCharted(run, x, y);
        ctx.globalAlpha = charted ? 1 : 0.62;
        const segments = [];
        if (w.up) segments.push([px, py, px + geo.cell, py]);
        if (w.left) segments.push([px, py, px, py + geo.cell]);
        if (x === maze.cols - 1 && w.right) segments.push([px + geo.cell, py, px + geo.cell, py + geo.cell]);
        if (y === maze.rows - 1 && w.down) segments.push([px, py + geo.cell, px + geo.cell, py + geo.cell]);
        for (const [x1, y1, x2, y2] of segments) {
          ctx.beginPath();
          if (pass === 'shadow') {
            ctx.strokeStyle = 'rgba(0,0,0,.55)';
            ctx.lineWidth = thick + 4;
            ctx.moveTo(x1 + 2, y1 + 4); ctx.lineTo(x2 + 2, y2 + 4);
          } else if (pass === 'body') {
            ctx.strokeStyle = theme.wall;
            ctx.lineWidth = thick;
            ctx.lineCap = 'round';
            ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
          } else {
            ctx.strokeStyle = theme.wallTop;
            ctx.lineWidth = Math.max(2, thick * 0.38);
            ctx.lineCap = 'round';
            ctx.moveTo(x1, y1 - thick * 0.22); ctx.lineTo(x2, y2 - thick * 0.22);
          }
          ctx.stroke();
        }
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawExit(ctx, geo, run, theme, t) {
  const { maze } = run.level;
  const c = cellCenter(geo, maze.exit.x, maze.exit.y);
  const open = run.level.exitOpen;
  const pulse = 1 + Math.sin(t * 3.2) * 0.08;
  const r = geo.cell * 0.42 * pulse;
  const glow = ctx.createRadialGradient(c.cx, c.cy, 2, c.cx, c.cy, r * 2.1);
  glow.addColorStop(0, open ? 'rgba(87,217,119,.85)' : 'rgba(120,130,170,.5)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(c.cx, c.cy, r * 2.1, 0, Math.PI * 2); ctx.fill();
  // Portal arch.
  ctx.strokeStyle = open ? '#57d977' : '#8b96c9';
  ctx.lineWidth = Math.max(3, geo.cell * 0.1);
  ctx.beginPath();
  ctx.arc(c.cx, c.cy + geo.cell * 0.28, r * 0.78, Math.PI, 0);
  ctx.lineTo(c.cx + r * 0.78, c.cy + geo.cell * 0.36);
  ctx.moveTo(c.cx - r * 0.78, c.cy + geo.cell * 0.28);
  ctx.lineTo(c.cx - r * 0.78, c.cy + geo.cell * 0.36);
  ctx.stroke();
  ctx.fillStyle = open ? '#d8ffe2' : '#aab4e2';
  ctx.font = `bold ${Math.max(10, geo.cell * 0.3)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(open ? 'EXIT' : '🔒', c.cx, c.cy + geo.cell * 0.05);
  if (!open) {
    ctx.font = `${Math.max(9, geo.cell * 0.24)}px Georgia, serif`;
    ctx.fillText(`${run.level.keysHeld}/${maze.keys.length} keys`, c.cx, c.cy + geo.cell * 0.52);
  }
}

function drawPickups(ctx, geo, run, theme, t) {
  const { maze } = run.level;
  for (const gem of maze.gems) {
    if (gem.taken) continue;
    const c = cellCenter(geo, gem.x, gem.y);
    const bob = Math.sin(t * 2.6 + gem.x * 1.7 + gem.y) * geo.cell * 0.05;
    const r = geo.cell * 0.2;
    ctx.save();
    ctx.translate(c.cx, c.cy + bob);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#5fd4ff';
    ctx.shadowColor = '#5fd4ff'; ctx.shadowBlur = 10;
    ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.fillRect(-r / 3, -r / 3, r / 1.6, r / 1.6);
    ctx.restore();
  }
  for (const key of maze.keys) {
    if (key.taken) continue;
    const c = cellCenter(geo, key.x, key.y);
    const bob = Math.sin(t * 3 + key.x) * geo.cell * 0.06;
    ctx.save();
    ctx.translate(c.cx, c.cy + bob);
    ctx.shadowColor = '#ffd93b'; ctx.shadowBlur = 16;
    ctx.strokeStyle = '#ffd93b';
    ctx.lineWidth = Math.max(3, geo.cell * 0.09);
    ctx.beginPath(); ctx.arc(-geo.cell * 0.12, 0, geo.cell * 0.16, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(geo.cell * 0.02, 0); ctx.lineTo(geo.cell * 0.3, 0);
    ctx.moveTo(geo.cell * 0.2, 0); ctx.lineTo(geo.cell * 0.2, geo.cell * 0.14);
    ctx.moveTo(geo.cell * 0.3, 0); ctx.lineTo(geo.cell * 0.3, geo.cell * 0.18);
    ctx.stroke();
    ctx.restore();
    label(ctx, c.cx, c.cy - geo.cell * 0.42, 'KEY', '#ffd93b', geo);
  }
  const icons = { compass: '✦', bright: '☀', hourglass: '⧗', heart: '♥' };
  for (const tool of maze.tools) {
    if (tool.taken) continue;
    const c = cellCenter(geo, tool.x, tool.y);
    ctx.save();
    ctx.shadowColor = theme.accent; ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(20,24,48,.9)';
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 2;
    roundRect(ctx, c.cx - geo.cell * 0.3, c.cy - geo.cell * 0.3, geo.cell * 0.6, geo.cell * 0.6, 8);
    ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = theme.accent;
    ctx.font = `${geo.cell * 0.42}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(icons[tool.kind] ?? '?', c.cx, c.cy + 1);
    ctx.restore();
  }
}

function label(ctx, x, y, text, color, geo) {
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.max(9, geo.cell * 0.24)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function drawTraps(ctx, geo, run, t) {
  for (const trap of run.level.maze.traps) {
    const c = cellCenter(geo, trap.x, trap.y);
    const charted = isCharted(run, trap.x, trap.y);
    ctx.save();
    ctx.globalAlpha = trap.sprung ? 0.45 : charted ? 0.95 : 0.5;
    ctx.strokeStyle = trap.sprung ? '#7a6a8a' : '#c792ff';
    ctx.lineWidth = Math.max(2, geo.cell * 0.07);
    const r = geo.cell * 0.3;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + (trap.sprung ? 0 : Math.sin(t * 2 + i) * 0.05);
      ctx.beginPath();
      ctx.moveTo(c.cx, c.cy);
      ctx.lineTo(c.cx + Math.cos(a) * r, c.cy + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.fillStyle = trap.sprung ? '#7a6a8a' : '#e3c2ff';
    ctx.beginPath(); ctx.arc(c.cx, c.cy, geo.cell * 0.08, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawSentries(ctx, geo, run, t) {
  for (const sentry of run.level.maze.sentries) {
    const c = cellCenter(geo, sentry.px, sentry.py);
    const r = geo.cell * 0.34;
    const stunned = sentry.stun > 0;
    ctx.save();
    ctx.shadowColor = '#ff5a5a'; ctx.shadowBlur = stunned ? 2 : 16;
    const body = ctx.createRadialGradient(c.cx - r * 0.3, c.cy - r * 0.4, r * 0.2, c.cx, c.cy, r);
    body.addColorStop(0, stunned ? '#8a7a7a' : '#ff8a7a');
    body.addColorStop(1, stunned ? '#4a4040' : '#8f1f2e');
    ctx.fillStyle = body;
    ctx.beginPath();
    // Hooded blob with a wavy hem, so it never reads as a second player.
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const wobble = 1 + Math.sin(a * 5 + t * 6 + sentry.phase) * 0.07;
      const x = c.cx + Math.cos(a) * r * wobble;
      const y = c.cy + Math.sin(a) * r * wobble;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    // Eyes track the bearer: a sentry that can see you looks like it.
    const player = run.level.player;
    const look = Math.atan2(player.py - sentry.py, player.px - sentry.px);
    for (const side of [-1, 1]) {
      const ex = c.cx + side * r * 0.34 + Math.cos(look) * r * 0.14;
      const ey = c.cy - r * 0.12 + Math.sin(look) * r * 0.14;
      ctx.fillStyle = stunned ? '#d8d0d0' : '#fff3c4';
      ctx.beginPath(); ctx.arc(ex, ey, r * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2b0a10';
      ctx.beginPath(); ctx.arc(ex + Math.cos(look) * r * 0.08, ey + Math.sin(look) * r * 0.08, r * 0.1, 0, Math.PI * 2); ctx.fill();
    }
    if (stunned) label(ctx, c.cx, c.cy - r * 1.5, '✶ ✶', '#d8d0d0', geo);
    ctx.restore();
  }
}

function drawPlayer(ctx, geo, run, theme, t) {
  const player = run.level.player;
  let c = cellCenter(geo, player.px, player.py);
  if (player.bump > 0) {
    const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[player.facing];
    const k = Math.sin((player.bump / 0.16) * Math.PI) * geo.cell * 0.1;
    c = { cx: c.cx + dir[0] * k, cy: c.cy + dir[1] * k };
  }
  const r = geo.cell * 0.36;
  const blink = player.invulnerable > 0 && Math.floor(t * 9) % 2 === 0;
  ctx.save();
  ctx.globalAlpha = blink ? 0.45 : 1;
  // Cloak.
  const cloak = ctx.createRadialGradient(c.cx - r * 0.3, c.cy - r * 0.5, r * 0.2, c.cx, c.cy, r * 1.15);
  cloak.addColorStop(0, '#3d7ab5');
  cloak.addColorStop(1, '#173a5e');
  ctx.fillStyle = cloak;
  ctx.beginPath(); ctx.arc(c.cx, c.cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7fd4ff'; ctx.lineWidth = 2; ctx.stroke();
  // Hood and face.
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(c.cx, c.cy - r * 0.18, r * 0.46, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#24507e'; ctx.lineWidth = r * 0.34;
  ctx.beginPath(); ctx.arc(c.cx, c.cy - r * 0.18, r * 0.58, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[player.facing];
  ctx.fillStyle = '#241b30';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(c.cx + side * r * 0.18 + dir[0] * r * 0.14,
            c.cy - r * 0.18 + dir[1] * r * 0.14, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
  // The lantern itself, swung toward the facing side.
  const lx = c.cx + dir[0] * r * 0.95 + (dir[1] !== 0 ? r * 0.55 : 0);
  const ly = c.cy + r * 0.42 + dir[1] * r * 0.4;
  ctx.shadowColor = theme.glow; ctx.shadowBlur = 22;
  ctx.fillStyle = '#ffb84d';
  roundRect(ctx, lx - r * 0.2, ly - r * 0.26, r * 0.4, r * 0.52, 4);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(lx, ly, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawLanternLight(ctx, geo, run, theme) {
  const player = run.level.player;
  const c = cellCenter(geo, player.px, player.py);
  const radius = lanternRadius(run) * geo.cell;
  // Dim everything, then punch the lantern's circle back out with a warm
  // radial gradient. Uncharted walls stay faintly visible beneath it.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.arc(c.cx, c.cy, radius, 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(5,6,16,.42)';
  ctx.fill('evenodd');
  const warm = ctx.createRadialGradient(c.cx, c.cy, 4, c.cx, c.cy, radius);
  warm.addColorStop(0, 'rgba(255,196,96,.30)');
  warm.addColorStop(0.55, 'rgba(255,176,77,.12)');
  warm.addColorStop(1, 'rgba(255,176,77,0)');
  ctx.fillStyle = warm;
  ctx.beginPath(); ctx.arc(c.cx, c.cy, radius, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// The minimap: only charted cells exist here. Walls between charted cells
// are drawn; markers appear once their cell is charted (the exit is always
// hinted as a faint ring, because "worth finding" beats "impossible").
export function drawMinimap(ctx, canvas, run) {
  const { maze } = run.level;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const pad = 8;
  const cell = Math.min((canvas.width - pad * 2) / maze.cols, (canvas.height - pad * 2) / maze.rows);
  const ox = (canvas.width - cell * maze.cols) / 2;
  const oy = (canvas.height - cell * maze.rows) / 2;
  const at = (x, y) => ({ px: ox + x * cell, py: oy + y * cell });

  ctx.fillStyle = '#11142c';
  ctx.fillRect(ox - 3, oy - 3, cell * maze.cols + 6, cell * maze.rows + 6);
  for (let x = 0; x < maze.cols; x++) {
    for (let y = 0; y < maze.rows; y++) {
      if (!isCharted(run, x, y)) continue;
      const { px, py } = at(x, y);
      ctx.fillStyle = run.level.chalk.has(cellKey(x, y)) ? '#3d4678' : '#2c3360';
      ctx.fillRect(px, py, cell, cell);
    }
  }
  ctx.strokeStyle = '#aab4e2';
  ctx.lineWidth = Math.max(1.4, cell * 0.16);
  ctx.lineCap = 'round';
  for (let x = 0; x < maze.cols; x++) {
    for (let y = 0; y < maze.rows; y++) {
      if (!isCharted(run, x, y)) continue;
      const w = maze.walls[x][y];
      const { px, py } = at(x, y);
      ctx.beginPath();
      if (w.up) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (w.left) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (x === maze.cols - 1 && w.right) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (y === maze.rows - 1 && w.down) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      ctx.stroke();
    }
  }
  const dot = (x, y, color, r) => {
    const { px, py } = at(x, y);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(px + cell / 2, py + cell / 2, r, 0, Math.PI * 2); ctx.fill();
  };
  for (const gem of maze.gems) if (!gem.taken && isCharted(run, gem.x, gem.y)) dot(gem.x, gem.y, '#5fd4ff', cell * 0.16);
  for (const key of maze.keys) if (!key.taken && isCharted(run, key.x, key.y)) dot(key.x, key.y, '#ffd93b', cell * 0.3);
  for (const sentry of maze.sentries) if (isCharted(run, sentry.x, sentry.y)) dot(sentry.x, sentry.y, '#ff5a5a', cell * 0.26);
  // Exit: ring always, filled once charted or opened.
  const exitCharted = isCharted(run, maze.exit.x, maze.exit.y) || run.level.exitOpen;
  const e = at(maze.exit.x, maze.exit.y);
  ctx.strokeStyle = '#57d977'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(e.px + cell / 2, e.py + cell / 2, cell * 0.36, 0, Math.PI * 2); ctx.stroke();
  if (exitCharted) dot(maze.exit.x, maze.exit.y, '#57d977', cell * 0.24);
  dot(run.level.player.x, run.level.player.y, '#ffb84d', cell * 0.34);
  ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 1.6;
  const p = at(run.level.player.x, run.level.player.y);
  ctx.beginPath(); ctx.arc(p.px + cell / 2, p.py + cell / 2, cell * 0.42, 0, Math.PI * 2); ctx.stroke();
}

export function drawCompass(ctx, canvas, run, target) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const cx = canvas.width / 2, cy = canvas.height / 2, r = canvas.width / 2 - 3;
  ctx.fillStyle = '#141830';
  ctx.strokeStyle = target ? '#ffd93b' : '#39406e';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#93a0d4';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', cx, cy - r + 9);
  if (!target) {
    ctx.fillStyle = '#6d76a6';
    ctx.font = '15px Georgia, serif';
    ctx.fillText('?', cx, cy + 2);
    return;
  }
  const player = run.level.player;
  const angle = Math.atan2(target.y - player.y, target.x - player.x);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = '#ffd93b';
  ctx.beginPath();
  ctx.moveTo(r - 7, 0); ctx.lineTo(-6, -6); ctx.lineTo(-2, 0); ctx.lineTo(-6, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}
