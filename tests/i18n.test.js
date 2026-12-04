import test from "node:test";
import assert from "node:assert/strict";

// Язык читается при загрузке модулей, поэтому английский включаем до импорта.
// node --test запускает каждый файл отдельным процессом — остальные тесты идут на русском.
globalThis.document = { documentElement: { lang: "en" } };
const { LANG } = await import("../src/i18n.js");
const { TASKS, CHAPTERS, FIRST_LEVEL, BRANCH_INFO } = await import("../src/run.js");
const { LEVEL_LINES } = await import("../src/lines.js");
const { makeDirector } = await import("../src/director.js");

const CYRILLIC = /[А-Яа-яЁё]/;
function strings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

test("английская версия включается и в сюжете не остаётся русского текста", () => {
  assert.equal(LANG, "en");
  const all = strings([TASKS, CHAPTERS, FIRST_LEVEL, BRANCH_INFO, LEVEL_LINES]);
  assert.ok(all.length > 100);
  for (const s of all) assert.ok(!CYRILLIC.test(s), `русский текст в английской версии: ${s}`);
});

test("решения директора по-английски на всех ветках правил", () => {
  const director = makeDirector();
  const level = (over) => ({ won: true, movesLeft: 4, movesTotal: 16, progress: 1, luckShare: 0.1, thinkSec: 2, hints: 0, tier: 0, ...over });
  const cases = [
    { recent: [] },
    { recent: [level({ won: false, movesLeft: 0, progress: 0.9 })], failsInARow: 1 },
    { recent: [level({ won: false, movesLeft: 0, progress: 0.3 })], failsInARow: 2 },
    { recent: [level({ movesLeft: 9, luckShare: 0.7 })] },
    { recent: [level({ movesLeft: 9, hints: 3, thinkSec: 8 })] },
    { recent: [level({ movesLeft: 9 })] },
    { recent: [level({ tier: -1 })], tier: -1 },
    { recent: [level({ movesLeft: 1 })], carried: true },
  ];
  for (const signals of cases) {
    const { reason } = director.decide({ tier: 0, ...signals });
    assert.ok(reason && !CYRILLIC.test(reason), `русский текст в решении: ${reason}`);
  }
});
