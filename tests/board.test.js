import test from "node:test";
import assert from "node:assert/strict";
import {
  boardFromGrid,
  findMatches,
  trySwap,
  makeBoard,
  createRng,
  spawnColor,
} from "../src/board.js";

test("находит горизонтальный матч из трёх", () => {
  const b = boardFromGrid([
    [1, 1, 1, 2, 3],
    [3, 4, 0, 1, 2],
    [4, 3, 2, 1, 0],
  ]);
  const m = findMatches(b);
  assert.ok(m.has("0,0") && m.has("1,0") && m.has("2,0"));
  assert.equal(m.size, 3);
});

test("находит вертикальный матч из трёх", () => {
  const b = boardFromGrid([
    [1, 4, 2],
    [1, 3, 0],
    [1, 2, 4],
  ]);
  const m = findMatches(b);
  assert.ok(m.has("0,0") && m.has("0,1") && m.has("0,2"));
});

test("на поле без совпадений матчей нет", () => {
  const b = boardFromGrid([
    [1, 2, 1],
    [2, 1, 2],
    [1, 2, 1],
  ]);
  assert.equal(findMatches(b).size, 0);
});

test("trySwap принимает ход, создающий матч, и отклоняет пустой", () => {
  // Обмен (2,0)<->(2,1) ставит три единицы в столбце 2 сверху.
  const b = boardFromGrid([
    [2, 2, 3, 4],
    [0, 0, 1, 2],
    [4, 3, 1, 0],
    [1, 2, 1, 3],
  ]);
  const ok = trySwap(b, { x: 2, y: 1 }, { x: 2, y: 2 });
  assert.ok(ok && ok.totalCleared >= 3, "ход с матчем должен сработать");

  const b2 = boardFromGrid([
    [1, 2, 1],
    [2, 1, 2],
    [1, 2, 1],
  ]);
  const bad = trySwap(b2, { x: 0, y: 0 }, { x: 1, y: 0 });
  assert.equal(bad, null, "ход без матча должен отклоняться");
});

test("makeBoard не создаёт стартовых матчей", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const b = makeBoard(8, 8, 5, createRng(seed));
    assert.equal(findMatches(b).size, 0, `seed ${seed} дал стартовый матч`);
  }
});

test("скрытая удача: вес цвета цели меняет частоту новых фишек", () => {
  const share = (weight) => {
    const board = { numColors: 5, rng: createRng(42), spawn: weight === 1 ? undefined : { color: 2, weight } };
    let hits = 0;
    for (let i = 0; i < 20000; i++) if (spawnColor(board) === 2) hits++;
    return hits / 20000;
  };
  assert.ok(Math.abs(share(1) - 1 / 5) < 0.02, "без веса — честные 20%");
  assert.ok(Math.abs(share(1.6) - 1.6 / 5.6) < 0.02, "помощь: цель падает чаще");
  assert.ok(Math.abs(share(0.8) - 0.8 / 4.8) < 0.02, "вызов: цель падает реже");
});
