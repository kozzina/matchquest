import test from "node:test";
import assert from "node:assert/strict";
import {
  boardFromGrid,
  makeBoard,
  createRng,
  trySwap,
  findMatches,
  findPossibleMove,
  shuffleBoard,
  EMPTY,
} from "../src/board.js";
import { newGame, playSwap } from "../src/game.js";

// Проигрываем шаги каскада на копии поля — должны прийти к тому же итогу.
// Это гарантирует, что анимация рендера показывает ровно то, что посчитала логика.
function replay(grid, steps) {
  const g = grid.map((r) => r.slice());
  for (const s of steps) {
    for (const { x, y } of s.matched) g[y][x] = EMPTY;
    // падения идут снизу вверх внутри колонки — применяем в порядке записи
    for (const f of s.falls) {
      assert.equal(g[f.fromY][f.x], f.c, "падает та фишка, что лежала");
      g[f.toY][f.x] = f.c;
      g[f.fromY][f.x] = EMPTY;
    }
    for (const sp of s.spawns) {
      assert.ok(sp.fromY < 0, "новые фишки появляются над полем");
      assert.equal(g[sp.toY][sp.x], EMPTY);
      g[sp.toY][sp.x] = sp.c;
    }
  }
  return g;
}

test("шаги каскада воспроизводят итоговое поле", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const b = makeBoard(7, 7, 5, createRng(seed));
    const mv = findPossibleMove(b);
    assert.ok(mv, "у стартового поля есть ход");
    const before = b.grid.map((r) => r.slice());
    // делаем обмен вручную на снимке, как это сделает trySwap
    const t = before[mv.a.y][mv.a.x];
    before[mv.a.y][mv.a.x] = before[mv.b.y][mv.b.x];
    before[mv.b.y][mv.b.x] = t;
    const res = trySwap(b, mv.a, mv.b);
    assert.ok(res && res.steps.length === res.cascades);
    assert.deepEqual(replay(before, res.steps), b.grid);
  }
});

test("тупик распознаётся, перемешивание даёт ход и сохраняет набор фишек", () => {
  const b = boardFromGrid(
    [
      [0, 1, 2, 3],
      [1, 2, 3, 0],
      [2, 3, 0, 1],
      [3, 0, 1, 2],
    ],
    4
  );
  // в шахматке-диагонали из 4 цветов нет ни одного хода
  assert.equal(findPossibleMove(b), null);
  const before = b.grid.flat().sort().join();
  shuffleBoard(b);
  assert.ok(findPossibleMove(b), "после перемешивания есть ход");
  assert.equal(findMatches(b).size, 0, "без готовых матчей");
  assert.equal(b.grid.flat().sort().join(), before, "те же фишки");
});

test("уровень выигран, когда собрано нужное число фишек цели", () => {
  const game = newGame({ width: 7, height: 7, numColors: 5, moves: 30, rng: createRng(7), goal: { color: 1, count: 3 } });
  let guard = 0;
  while (game.status === "playing" && guard++ < 30) {
    const mv = findPossibleMove(game.board);
    playSwap(game, mv.a, mv.b);
  }
  assert.notEqual(game.status, "playing");
  if (game.status === "won") assert.ok(game.collected >= 3);
});
