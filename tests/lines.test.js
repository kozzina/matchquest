import test from "node:test";
import assert from "node:assert/strict";
import { LEVEL_LINES, pickLine } from "../src/lines.js";
import { CHAPTERS, FIRST_LEVEL } from "../src/run.js";

test("реплика уровня подставляет цель и не повторяется дважды подряд", () => {
  const seq = [0, 0, 0].map(() => pickLine("start", { goal: 18, res: "дерева" }, () => 0).text);
  assert.ok(seq[0].includes("18") && seq[0].includes("дерева"));
  assert.notEqual(seq[0], seq[1]);
  assert.notEqual(seq[1], seq[2]);
});

test("в каждой главе с задачами Джейку есть что сказать в сцене", () => {
  for (const [id, ch] of Object.entries(CHAPTERS)) {
    if (ch.tasks) assert.ok(ch.idle.length >= 3, `болтовня в главе ${id}`);
    assert.ok(ch.intro.length >= 2, `вступление главы ${id}`);
  }
  assert.ok(FIRST_LEVEL.length > 0);
  for (const pool of Object.values(LEVEL_LINES)) assert.ok(pool.length >= 2);
});
