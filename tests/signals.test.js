import test from "node:test";
import assert from "node:assert/strict";
import { levelSummary, isStruggling } from "../src/signals.js";
import { loadProfile, saveProfile, recordLevel, failsAtEnd, clearProfile } from "../src/profile.js";
import { newGame, playSwap } from "../src/game.js";
import { createRng, findPossibleMove } from "../src/board.js";

const fakeGame = (o = {}) => ({
  status: "lost", movesLeft: 0, collected: 14, goal: { color: 0, count: 20 },
  stats: { direct: 8, cascade: 6, invalid: 2 }, ...o,
});

test("сводка: прогресс, доля удачи, медианная пауза", () => {
  const s = levelSummary(fakeGame(), { thinkMs: [1000, 3000, 2000, 60000], hints: 1 });
  assert.equal(s.won, false);
  assert.equal(s.progress, 0.7);
  assert.ok(Math.abs(s.luckShare - 6 / 14) < 1e-9);
  assert.equal(s.thinkSec, 2.5); // 60 с обрезаны до 20 — отошёл, а не думал
  assert.equal(s.hints, 1);
  assert.equal(s.invalid, 2);
});

test("сводка без данных интерфейса — не судим о колебаниях", () => {
  const s = levelSummary(fakeGame({ stats: { direct: 0, cascade: 0, invalid: 0 } }));
  assert.equal(s.luckShare, 0);
  assert.equal(s.thinkSec, null);
  assert.equal(isStruggling(s), false);
});

test("игра считает фишки цели: свои и каскадные", () => {
  const game = newGame({ width: 7, height: 7, numColors: 5, moves: 30, goal: { color: 0, count: 999 }, rng: createRng(7) });
  for (let i = 0; i < 20 && game.status === "playing"; i++) {
    const mv = findPossibleMove(game.board);
    playSwap(game, mv.a, mv.b);
  }
  assert.equal(game.stats.direct + game.stats.cascade, game.collected);
  assert.equal(playSwap(game, { x: 0, y: 0 }, { x: 6, y: 6 }), null); // не соседи — пустой свайп
});

function memStorage() {
  const m = {};
  return { getItem: (k) => m[k] ?? null, setItem: (k, v) => (m[k] = v), removeItem: (k) => delete m[k] };
}

test("профиль переживает перезапуск, битые данные = чистый профиль", () => {
  const st = memStorage();
  let p = loadProfile(st);
  assert.deepEqual(p, { tier: 0, levels: 0, recent: [] });
  p = recordLevel(p, 1, { won: false });
  p = recordLevel(p, 1, { won: false });
  saveProfile(st, p);
  const back = loadProfile(st);
  assert.equal(back.tier, 1);
  assert.equal(failsAtEnd(back.recent), 2);
  clearProfile(st);
  assert.equal(loadProfile(st).levels, 0);
  st.setItem("matchquest.profile.v1", "{oops");
  assert.equal(loadProfile(st).tier, 0);
  assert.equal(loadProfile({ getItem() { throw new Error("private mode"); } }).tier, 0);
});

test("профиль помнит только последние уровни", () => {
  let p = loadProfile(memStorage());
  for (let i = 0; i < 25; i++) p = recordLevel(p, 0, { won: true, i });
  assert.equal(p.levels, 25);
  assert.equal(p.recent.length, 10);
  assert.equal(p.recent[9].i, 24);
});
