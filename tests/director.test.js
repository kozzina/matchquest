import test from "node:test";
import assert from "node:assert/strict";
import { heuristicBrain, makeDirector, paramsForTier, luckForTier, TIERS, MIN_TIER, MAX_TIER, MAX_STEP } from "../src/director.js";

// Сводка уровня по умолчанию: уверенная победа «впритык», без подсказок.
const lvl = (o = {}) => ({ won: true, movesLeft: 3, progress: 1, luckShare: 0.2, thinkSec: 2, hints: 0, invalid: 0, ...o });
const loss = (o = {}) => lvl({ won: false, movesLeft: 0, progress: 0.6, ...o });
const decide = (signals) => makeDirector().decide({ tier: 0, failsInARow: 0, ...signals });

test("лестница: чем выше ступень, тем реже падает цель; ходы и цель не меняются", () => {
  for (let t = MIN_TIER; t < MAX_TIER; t++) {
    assert.ok(TIERS[t].spawnWeight > TIERS[t + 1].spawnWeight, `ступень ${t}`);
    assert.deepEqual([paramsForTier(t).moves, paramsForTier(t).goal], [paramsForTier(0).moves, paramsForTier(0).goal]);
  }
  assert.equal(TIERS[0].spawnWeight, 1, "ступень 0 — честный случай");
});

test("старт без истории — базовая ступень", () => {
  const p = decide({ recent: [] });
  assert.equal(p.tier, 0);
  assert.equal(p.kind, "start");
});

test("провал: помощь тем больше, чем сильнее не дотянул; ходы и цель не трогаем", () => {
  const near = decide({ recent: [loss({ progress: 0.95 })], failsInARow: 1 });
  const far = decide({ recent: [loss({ progress: 0.3 })], failsInARow: 1 });
  assert.ok(near.step < 0 && far.step < near.step, `${near.step} / ${far.step}`);
  assert.ok(far.spawnWeight > near.spawnWeight && near.spawnWeight > 1);
  assert.deepEqual([near.moves, near.goal], [far.moves, far.goal]);
});

test("второй провал подряд — помогает сильнее, но не больше предела за раз", () => {
  const once = decide({ recent: [loss()], failsInARow: 1 });
  const twice = decide({ recent: [loss(), loss()], failsInARow: 2 });
  assert.ok(twice.step < once.step);
  assert.ok(decide({ recent: [loss({ progress: 0 }), loss({ progress: 0 })], failsInARow: 2 }).step >= -MAX_STEP);
});

test("удача плавная: дробная ступень даёт промежуточный вес", () => {
  assert.equal(luckForTier(0), 1);
  const w = luckForTier(-0.5);
  assert.ok(w > TIERS[0].spawnWeight && w < TIERS[-1].spawnWeight);
});

test("победа с помощью директора — помощь понемногу снимается", () => {
  const p = decide({ tier: -1, recent: [lvl({ movesLeft: 3, tier: -1 })] });
  assert.ok(p.step > 0 && p.step <= 0.25);
});

test("лёгкая победа своими силами — добавляет вызов", () => {
  const p = decide({ recent: [lvl({ movesLeft: 9 })] });
  assert.ok(p.step > 0);
  assert.ok(decide({ recent: [lvl({ movesLeft: 7 })] }).step < p.step, "чем больше запас, тем сильнее");
  assert.ok(p.spawnWeight < TIERS[0].spawnWeight);
});

test("лёгкая победа на каскадах — это удача, не усложняет", () => {
  const p = decide({ recent: [lvl({ movesLeft: 9, luckShare: 0.6 })] });
  assert.equal(p.step, 0);
  assert.match(p.reason, /удача/);
});

test("лёгкая победа на каскадах, когда директор сам помогал, — помощь больше не нужна", () => {
  const p = decide({ tier: -2, recent: [lvl({ movesLeft: 9, luckShare: 0.6, tier: -2 })] });
  assert.ok(p.step > 0);
});

test("лёгкая победа, но с подсказками или долгими паузами — не давит", () => {
  assert.equal(decide({ recent: [lvl({ movesLeft: 9, hints: 3 })] }).step, 0);
  assert.equal(decide({ recent: [lvl({ movesLeft: 9, thinkSec: 8 })] }).step, 0);
});

test("победа впритык — в потоке, держит", () => {
  assert.equal(decide({ recent: [lvl({ movesLeft: 2 })] }).step, 0);
});

test("новая игра продолжает со ступени из истории", () => {
  const p = decide({ tier: 1, carried: true, recent: [lvl({ movesLeft: 2 })] });
  assert.equal(p.tier, 1);
  assert.match(p.reason, /прошлым играм/);
});

test("ступени не выходят за лестницу, даже если мозг ошибся", () => {
  const wild = () => ({ kind: "challenge", step: 99, reason: "LLM сошла с ума" });
  const p = makeDirector(wild).decide({ tier: MAX_TIER, recent: [] });
  assert.equal(p.tier, MAX_TIER);
  assert.equal(p.step, 0);
  assert.equal(makeDirector(wild).decide({ tier: 0, recent: [] }).step, MAX_STEP);
  assert.equal(makeDirector(() => null).decide({ tier: 5, recent: [] }).tier, MAX_TIER);
  assert.deepEqual([paramsForTier(-9).tier, paramsForTier(9).tier], [MIN_TIER, MAX_TIER]);
});

test("мозг сменный: директор использует переданный", () => {
  const brain = () => ({ kind: "ease", step: -1, reason: "тест" });
  assert.equal(makeDirector(brain).decide({ tier: 0, recent: [] }).reason, "тест");
  assert.equal(heuristicBrain({ recent: [] }).kind, "start");
});
