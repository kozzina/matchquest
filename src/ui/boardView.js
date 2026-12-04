// Вид поля: canvas-рендер, анимации и ввод (свайп + тап-тап).
// Логику не дублирует: ход считает game.js, а здесь проигрываются шаги каскада
// (steps из resolveBoard) — что снято, что упало, что досыпалось.
import { findPossibleMove } from "../board.js";
import { tr } from "../i18n.js";
import { renderTileSprites, TILE_STYLE } from "./tiles.js";

const HINT_DELAY_MS = 5000;
const SWAP_MS = 150;
const POP_MS = 220;

// --- изинги ---
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
function easeOutBounce(t) {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createBoardView(canvas, opts) {
  const { tileImages, onMove, onStep, onSettled, onHint } = opts;
  const ctx = canvas.getContext("2d");

  let board = null;
  let sprites = []; // sprites[y][x] = { c, x, y, scale, alpha }
  let tileCanvases = [];
  let layout = { size: 0, pad: 0, gap: 0, cell: 0, dpr: 1 };
  let enabled = false;
  let busy = false;
  let selected = null;
  let hint = null;
  let lastInput = performance.now();
  const tweens = new Set();
  const particles = [];
  const texts = [];

  // ---------- раскладка ----------
  function resize(cssSize) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = board ? board.width : 7;
    const pad = cssSize * 0.025;
    const gap = cssSize * 0.01;
    const cell = (cssSize - pad * 2 - gap * (w - 1)) / w;
    layout = { size: cssSize, pad, gap, cell, dpr };
    canvas.style.width = canvas.style.height = cssSize + "px";
    canvas.width = canvas.height = Math.round(cssSize * dpr);
    tileCanvases = renderTileSprites(tileImages, cell * dpr);
  }

  const cellX = (x) => layout.pad + x * (layout.cell + layout.gap);
  const cellY = (y) => layout.pad + y * (layout.cell + layout.gap);

  // Центр клетки в координатах страницы — для «летящих» иконок ресурсов.
  function cellToClient(x, y) {
    const r = canvas.getBoundingClientRect();
    const k = r.width / layout.size;
    return {
      x: r.left + (cellX(x) + layout.cell / 2) * k,
      y: r.top + (cellY(y) + layout.cell / 2) * k,
      size: layout.cell * k,
    };
  }

  // ---------- твины ----------
  function tween(ms, fn) {
    return new Promise((resolve) => {
      tweens.add({ start: performance.now(), ms, fn, resolve });
    });
  }

  // ---------- рендер ----------
  function draw(now) {
    const { dpr, size, cell } = layout;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    if (!board) return;

    // подложки клеток
    ctx.fillStyle = "rgba(255,255,255,0.38)";
    for (let y = 0; y < board.height; y++)
      for (let x = 0; x < board.width; x++) {
        roundRect(ctx, cellX(x), cellY(y), cell, cell, cell * 0.22);
        ctx.fill();
      }

    // плитки (клип по полю — новые падают «из-за края»)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, layout.pad * 0.5, size, size - layout.pad);
    ctx.clip();
    const pulse = 1 + Math.sin(now / 160) * 0.06;
    for (const row of sprites)
      for (const s of row) {
        if (!s || s.alpha <= 0) continue;
        let scale = s.scale;
        const isSel = selected && selected.x === s.gx && selected.y === s.gy;
        const isHint = hint && ((hint.a.x === s.gx && hint.a.y === s.gy) || (hint.b.x === s.gx && hint.b.y === s.gy));
        if (isSel || isHint) scale *= pulse;
        const px = cellX(s.x) + cell / 2;
        const py = cellY(s.y) + cell / 2;
        const d = cell * scale;
        ctx.globalAlpha = s.alpha;
        if (isSel) {
          ctx.fillStyle = "rgba(255,255,210,0.85)";
          roundRect(ctx, px - d / 2 - 3, py - d / 2 - 3, d + 6, d + 6, cell * 0.26);
          ctx.fill();
        }
        ctx.drawImage(tileCanvases[s.c], px - d / 2, py - d / 2, d, d);
      }
    ctx.restore();
    ctx.globalAlpha = 1;

    // частицы
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.5 + p.life / 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // всплывающий текст (+очки, «Каскад»)
    for (const t of texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2);
      ctx.font = `800 ${t.sizePx}px Nunito, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(60,30,10,0.85)";
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  let lastFrame = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    for (const tw of [...tweens]) {
      const t = Math.min(1, (now - tw.start) / tw.ms);
      tw.fn(t);
      if (t >= 1) {
        tweens.delete(tw);
        tw.resolve();
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.vy += 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 1.6;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.y -= 40 * dt;
      t.life -= dt * 0.9;
      if (t.life <= 0) texts.splice(i, 1);
    }
    // подсказка после бездействия
    if (enabled && !busy && !hint && now - lastInput > HINT_DELAY_MS) {
      hint = findPossibleMove(board);
      if (hint && onHint) onHint(); // игрок завис — сигнал директору
    }
    draw(now);
    scheduleFrame();
  }
  // В скрытой вкладке rAF не тикает — добиваем ход таймером, чтобы анимация
  // не «застывала» посреди каскада (браузер всё равно троттлит его до ~1 Гц).
  function scheduleFrame() {
    if (document.hidden) setTimeout(() => frame(performance.now()), 16);
    else requestAnimationFrame(frame);
  }
  scheduleFrame();

  // ---------- спрайты ----------
  function makeSprite(c, x, y) {
    return { c, x, y, gx: x, gy: y, scale: 1, alpha: 1 };
  }

  function buildSprites() {
    sprites = board.grid.map((row, y) => row.map((c, x) => makeSprite(c, x, y)));
  }

  // Вход на поле: фишки падают сверху волной.
  async function dropIn() {
    buildSprites();
    const all = sprites.flat();
    for (const s of all) s.y = s.gy - board.height - 1;
    await tween(650 + board.width * 30, (t) => {
      for (const s of all) {
        const delay = (s.gx * 0.04 + (board.height - s.gy) * 0.02);
        const k = Math.max(0, Math.min(1, (t - delay) / (1 - 0.4)));
        s.y = s.gy - (board.height + 1) * (1 - easeOutBounce(k));
      }
    });
  }

  function burst(x, y, c) {
    const cx = cellX(x) + layout.cell / 2;
    const cy = cellY(y) + layout.cell / 2;
    const color = TILE_STYLE[c].bottom;
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 120 + Math.random() * 180;
      particles.push({
        x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 180,
        r: layout.cell * (0.06 + Math.random() * 0.06), life: 1, color,
      });
    }
    particles.push({ x: cx, y: cy, vx: 0, vy: -60, r: layout.cell * 0.12, life: 0.8, color: "#fff8d0" });
  }

  function floatText(text, gx, gy, color = "#fff3b0", big = false) {
    texts.push({
      text, x: cellX(gx) + layout.cell / 2, y: cellY(gy) + layout.cell / 2,
      life: 1.1, color, sizePx: Math.round(layout.cell * (big ? 0.62 : 0.42)),
    });
  }

  // ---------- проигрывание хода ----------
  async function animateSwap(a, b) {
    const sa = sprites[a.y][a.x], sb = sprites[b.y][b.x];
    await tween(SWAP_MS, (t) => {
      const k = easeInOut(t);
      sa.x = a.x + (b.x - a.x) * k; sa.y = a.y + (b.y - a.y) * k;
      sb.x = b.x + (a.x - b.x) * k; sb.y = b.y + (a.y - b.y) * k;
    });
    sprites[a.y][a.x] = sb; sprites[b.y][b.x] = sa;
    sa.gx = b.x; sa.gy = b.y; sb.gx = a.x; sb.gy = a.y;
  }

  async function playStep(step, index) {
    // 1) взрыв совпавших
    const popped = step.matched.map(({ x, y }) => sprites[y][x]);
    try {
      onStep && onStep(step, index, cellToClient);
    } catch (err) {
      console.error(err); // эффекты не должны ломать ход
    }
    await tween(POP_MS, (t) => {
      for (const s of popped) {
        s.scale = t < 0.35 ? 1 + t * 0.6 : 1.21 * (1 - (t - 0.35) / 0.65);
        s.alpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      }
    });
    for (const { x, y, c } of step.matched) {
      burst(x, y, c);
      sprites[y][x] = null;
    }
    const mid = step.matched[Math.floor(step.matched.length / 2)];
    floatText(`+${step.matched.length * 10}`, mid.x, mid.y);
    if (index >= 1) floatText(tr(`Каскад ×${index + 1}!`, `Cascade ×${index + 1}!`), Math.floor(board.width / 2), Math.floor(board.height / 2), "#ffd25e", true);

    // 2) падение и досыпка
    const moving = [];
    for (const f of step.falls) {
      const s = sprites[f.fromY][f.x];
      sprites[f.fromY][f.x] = null;
      sprites[f.toY][f.x] = s;
      s.gy = f.toY;
      moving.push({ s, from: f.fromY, to: f.toY });
    }
    for (const sp of step.spawns) {
      const s = makeSprite(sp.c, sp.x, sp.fromY);
      s.gy = sp.toY;
      sprites[sp.toY][sp.x] = s;
      moving.push({ s, from: sp.fromY, to: sp.toY });
    }
    const maxDist = Math.max(1, ...moving.map((m) => m.to - m.from));
    await tween(160 + maxDist * 55, (t) => {
      for (const m of moving) {
        const dist = m.to - m.from;
        const k = Math.min(1, t * (maxDist / dist) ** 0.35);
        m.s.y = m.from + dist * easeOutBounce(k);
      }
    });
  }

  async function playShuffle() {
    floatText(tr("Перемешиваю!", "Shuffling!"), Math.floor(board.width / 2), Math.floor(board.height / 2), "#bfe9ff", true);
    const all = sprites.flat().filter(Boolean);
    await tween(220, (t) => all.forEach((s) => (s.scale = 1 - t)));
    buildSprites();
    const fresh = sprites.flat();
    await tween(260, (t) => fresh.forEach((s) => (s.scale = t)));
  }

  async function attempt(a, b) {
    if (busy || !enabled) return;
    busy = true;
    selected = null;
    hint = null;
    let res = null;
    try {
      await animateSwap(a, b);
      res = onMove(a, b);
      if (!res) {
        // недопустимый ход: возвращаем назад
        await animateSwap(a, b);
        return;
      }
      for (let i = 0; i < res.steps.length; i++) await playStep(res.steps[i], i);
      if (res.shuffled) {
        await wait(150);
        await playShuffle();
      }
    } catch (err) {
      console.error(err);
      if (board) buildSprites(); // восстановить картинку по реальному полю
    } finally {
      busy = false;
      lastInput = performance.now();
    }
    if (res) onSettled && onSettled(res);
  }

  // ---------- ввод ----------
  let drag = null;
  function pickCell(e) {
    const r = canvas.getBoundingClientRect();
    const k = layout.size / r.width;
    const mx = (e.clientX - r.left) * k, my = (e.clientY - r.top) * k;
    const x = Math.floor((mx - layout.pad) / (layout.cell + layout.gap));
    const y = Math.floor((my - layout.pad) / (layout.cell + layout.gap));
    if (!board || x < 0 || y < 0 || x >= board.width || y >= board.height) return null;
    return { x, y };
  }
  const adjacent = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

  canvas.addEventListener("pointerdown", (e) => {
    lastInput = performance.now();
    hint = null;
    if (!enabled || busy) return;
    const cell = pickCell(e);
    if (!cell) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { cell, sx: e.clientX, sy: e.clientY, moved: false };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || drag.moved) return;
    const r = canvas.getBoundingClientRect();
    const threshold = (layout.cell * r.width) / layout.size * 0.35;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (Math.hypot(dx, dy) < threshold) return;
    drag.moved = true;
    const dir = Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
    const to = { x: drag.cell.x + dir.x, y: drag.cell.y + dir.y };
    if (to.x >= 0 && to.y >= 0 && to.x < board.width && to.y < board.height) attempt(drag.cell, to);
  });
  canvas.addEventListener("pointerup", () => {
    if (!drag) return;
    const { cell, moved } = drag;
    drag = null;
    if (moved || busy || !enabled) return;
    if (selected && adjacent(selected, cell)) attempt(selected, cell);
    else if (selected && selected.x === cell.x && selected.y === cell.y) selected = null;
    else selected = cell;
  });
  canvas.addEventListener("pointercancel", () => (drag = null));

  return {
    resize,
    cellToClient,
    play: attempt, // для отладки/автотестов: сделать ход программно
    sync() {
      if (board) buildSprites(); // перерисовать по реальному полю без анимации
    },
    async load(newBoard) {
      board = newBoard;
      selected = null;
      hint = null;
      resize(layout.size || canvas.parentElement.clientWidth);
      await dropIn();
      lastInput = performance.now();
    },
    setEnabled(v) {
      enabled = v;
      if (!v) { selected = null; hint = null; }
    },
    clear() {
      board = null;
      sprites = [];
    },
  };
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
