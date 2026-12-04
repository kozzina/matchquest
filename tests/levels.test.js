import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS, levelSpec } from "../src/levels.js";
import { makeDirector, BASE } from "../src/director.js";

test("уровни разные: ходы и цель меняются от уровня к уровню", () => {
  const kinds = new Set(LEVELS.map((l) => `${l.moves}/${l.goal}`));
  assert.ok(kinds.size >= 5);
});

test("после последнего уровня круг повторяется без разминки", () => {
  assert.deepEqual(levelSpec(LEVELS.length), LEVELS[1]);
  assert.deepEqual(levelSpec(LEVELS.length * 3), levelSpec(LEVELS.length * 3));
});

test("переигровка после провала: ходы и цель те же, помогает только удача", () => {
  const director = makeDirector();
  const base = { ...BASE, ...levelSpec(3) };
  const first = director.decide({ tier: 0, recent: [] }, base);
  const lost = { won: false, movesLeft: 0, movesTotal: base.moves, progress: 0.6, luckShare: 0.2, tier: 0 };
  const retry = director.decide({ tier: 0, recent: [lost], failsInARow: 1 }, base);
  assert.equal(retry.moves, first.moves);
  assert.equal(retry.goal, first.goal);
  assert.ok(retry.spawnWeight > first.spawnWeight);
});

test("«прошёл легко» считается по доле ходов: 5 из 12 — легко, 5 из 20 — нет", () => {
  const director = makeDirector();
  const win = (movesLeft, movesTotal) => ({ won: true, movesLeft, movesTotal, progress: 1, luckShare: 0.1, tier: 0 });
  assert.ok(director.decide({ tier: 0, recent: [win(5, 12)] }).step > 0);
  assert.equal(director.decide({ tier: 0, recent: [win(5, 20)] }).step, 0);
});
