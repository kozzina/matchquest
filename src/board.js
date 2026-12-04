// Чистая логика поля match-3. Без DOM — тестируется через `node --test`.
// Рендер и ввод живут отдельно (src/main.js), поэтому эту логику можно
// переносить на любой движок без изменений.

export const EMPTY = -1;

// Детерминированный ГПСЧ (mulberry32): один и тот же seed -> одно и то же поле.
// Нужно для воспроизводимости и будущей проверки проходимости уровня.
export function createRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Поле, заполненное случайно, но БЕЗ стартовых матчей.
export function makeBoard(width, height, numColors, rng) {
  const grid = [];
  for (let y = 0; y < height; y++) grid.push(new Array(width).fill(EMPTY));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let color;
      let guard = 0;
      do {
        color = Math.floor(rng() * numColors);
        guard++;
      } while (guard < 50 && createsImmediateMatch(grid, x, y, color));
      grid[y][x] = color;
    }
  }
  const board = { width, height, numColors, grid, rng };
  // Стартовое поле обязано иметь ход — иначе игрок упрётся сразу.
  if (!findPossibleMove(board)) return makeBoard(width, height, numColors, rng);
  return board;
}

// Проверяем только уже заполненные соседи — слева и сверху.
function createsImmediateMatch(grid, x, y, color) {
  if (x >= 2 && grid[y][x - 1] === color && grid[y][x - 2] === color) return true;
  if (y >= 2 && grid[y - 1][x] === color && grid[y - 2][x] === color) return true;
  return false;
}

// Утилита для тестов и отладки: собрать поле из готовой матрицы.
export function boardFromGrid(grid, numColors = 5, seed = 1) {
  return {
    width: grid[0].length,
    height: grid.length,
    numColors,
    grid: grid.map((row) => row.slice()),
    rng: createRng(seed),
  };
}

export function inBounds(board, x, y) {
  return x >= 0 && y >= 0 && x < board.width && y < board.height;
}

export function areAdjacent(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

// Возвращает Set ключей "x,y" всех фишек в матчах 3+ (горизонт/вертикаль).
export function findMatches(board) {
  const { grid, width, height } = board;
  const matched = new Set();

  // горизонтали
  for (let y = 0; y < height; y++) {
    let runStart = 0;
    for (let x = 1; x <= width; x++) {
      const same =
        x < width && grid[y][x] !== EMPTY && grid[y][x] === grid[y][runStart];
      if (!same) {
        if (x - runStart >= 3)
          for (let k = runStart; k < x; k++) matched.add(k + "," + y);
        runStart = x;
      }
    }
  }
  // вертикали
  for (let x = 0; x < width; x++) {
    let runStart = 0;
    for (let y = 1; y <= height; y++) {
      const same =
        y < height && grid[y][x] !== EMPTY && grid[y][x] === grid[runStart][x];
      if (!same) {
        if (y - runStart >= 3)
          for (let k = runStart; k < y; k++) matched.add(x + "," + k);
        runStart = y;
      }
    }
  }
  return matched;
}

function clearCells(board, cells) {
  for (const key of cells) {
    const [x, y] = key.split(",").map(Number);
    board.grid[y][x] = EMPTY;
  }
}

// Цвет новой фишки, упавшей сверху. Скрытый рычаг директора сложности:
// board.spawn = { color, weight } — вес цвета цели среди новых фишек
// (1 — честный случай, >1 — цель «везёт» чаще и чаще даёт каскады, <1 — реже).
// Ходы и цель игрок видит, поэтому их не трогаем; удачу в досыпке — не видно.
export function spawnColor(board) {
  const { numColors, rng, spawn } = board;
  if (!spawn || spawn.weight === 1) return Math.floor(rng() * numColors);
  const total = spawn.weight + (numColors - 1);
  let r = rng() * total;
  if (r < spawn.weight) return spawn.color;
  r -= spawn.weight;
  const other = Math.floor(r); // 0..numColors-2 среди остальных цветов
  return other >= spawn.color ? other + 1 : other;
}

// Гравитация + досыпка с записью перемещений — для анимации падения.
// falls: фишки, сдвинувшиеся вниз; spawns: новые фишки (fromY < 0 — «над полем»).
function collapseWithMoves(board) {
  const { grid, width, height } = board;
  const falls = [];
  const spawns = [];
  for (let x = 0; x < width; x++) {
    let writeY = height - 1;
    for (let y = height - 1; y >= 0; y--) {
      const c = grid[y][x];
      if (c === EMPTY) continue;
      if (writeY !== y) {
        grid[writeY][x] = c;
        grid[y][x] = EMPTY;
        falls.push({ x, fromY: y, toY: writeY, c });
      }
      writeY--;
    }
    const missing = writeY + 1; // сколько пустых сверху
    for (let y = writeY; y >= 0; y--) {
      const c = spawnColor(board);
      grid[y][x] = c;
      spawns.push({ x, fromY: y - missing, toY: y, c });
    }
  }
  return { falls, spawns };
}

// Схлопывает матчи с каскадами, пока они есть. Возвращает сводку хода
// и шаги каскада (что снято, что упало, что досыпалось) — их проигрывает рендер.
export function resolveBoard(board) {
  let totalCleared = 0;
  let cascades = 0;
  const clearedByColor = new Array(board.numColors).fill(0);
  const steps = [];
  while (true) {
    const m = findMatches(board);
    if (m.size === 0) break;
    totalCleared += m.size;
    cascades++;
    const matched = [];
    for (const key of m) {
      const [x, y] = key.split(",").map(Number);
      const c = board.grid[y][x];
      if (c >= 0) clearedByColor[c]++;
      matched.push({ x, y, c });
    }
    clearCells(board, m);
    steps.push({ matched, ...collapseWithMoves(board) });
  }
  return { totalCleared, cascades, clearedByColor, steps };
}

export function swapCells(board, a, b) {
  const t = board.grid[a.y][a.x];
  board.grid[a.y][a.x] = board.grid[b.y][b.x];
  board.grid[b.y][b.x] = t;
}

// Пытается поменять две соседние фишки. Если матча нет — откатывает и
// возвращает null (ход не считается). Иначе схлопывает и возвращает сводку.
export function trySwap(board, a, b) {
  if (!inBounds(board, a.x, a.y) || !inBounds(board, b.x, b.y)) return null;
  if (!areAdjacent(a, b)) return null;
  swapCells(board, a, b);
  if (findMatches(board).size === 0) {
    swapCells(board, a, b); // откат
    return null;
  }
  return resolveBoard(board);
}

// Ищет любой ход, дающий матч. null — тупик (нужно перемешать).
// Возвращает пару клеток — её же используем для подсказки игроку.
export function findPossibleMove(board) {
  const { width, height } = board;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const a = { x, y };
        const b = { x: x + dx, y: y + dy };
        if (!inBounds(board, b.x, b.y)) continue;
        swapCells(board, a, b);
        const ok = findMatches(board).size > 0;
        swapCells(board, a, b);
        if (ok) return { a, b };
      }
  return null;
}

// Перемешивает фишки (тот же набор цветов), пока не будет поля без готовых
// матчей и хотя бы с одним ходом. Страховка: если не вышло — новое поле.
export function shuffleBoard(board) {
  const { grid, width, height, rng } = board;
  const pool = grid.flat();
  for (let attempt = 0; attempt < 100; attempt++) {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) grid[y][x] = pool[y * width + x];
    if (findMatches(board).size === 0 && findPossibleMove(board)) return board;
  }
  const fresh = makeBoard(width, height, board.numColors, rng);
  board.grid = fresh.grid;
  return board;
}
