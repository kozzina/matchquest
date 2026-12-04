import test from "node:test";
import assert from "node:assert/strict";
import {
  newRun, currentChapter, openTasks, chapterComplete, completeTask,
  choose, advanceChapter, levelTarget, CHAPTERS, TASKS, mapPiecesOnPath,
} from "../src/run.js";
import { RECIPES } from "../src/resources.js";

const rich = () => ({ камень: 999, дерево: 999, ткань: 999 });

test("день начинается с главы «Утро в лесу» и её задач", () => {
  const run = newRun();
  assert.equal(currentChapter(run).title, "Утро в лесу");
  assert.deepEqual(openTasks(run), ["firewood", "matches"]);
});

test("у каждой задачи есть цена и последствия в сюжете", () => {
  for (const ch of Object.values(CHAPTERS))
    for (const t of ch.tasks || []) {
      assert.ok(RECIPES[t], `цена задачи ${t}`);
      assert.ok(TASKS[t].after.length > 0, `реплика после ${t}`);
    }
});

test("задача без ресурсов не выполняется и ничего не списывает", () => {
  const run = newRun();
  const inv = { дерево: 3 };
  assert.equal(completeTask(run, inv, "firewood"), false);
  assert.equal(inv.дерево, 3);
  assert.equal(chapterComplete(run), false);
});

test("полный день: лес → развилка → река → ночь", () => {
  const run = newRun();
  const inv = rich();
  assert.ok(completeTask(run, inv, "firewood"));
  assert.ok(completeTask(run, inv, "matches"));
  assert.ok(chapterComplete(run));
  advanceChapter(run);
  assert.equal(run.chapterId, "fork");
  assert.equal(chapterComplete(run), false, "развилка закрывается выбором");
  assert.ok(choose(run, "river"));
  assert.deepEqual(openTasks(run), ["boots"]);
  assert.ok(completeTask(run, inv, "boots"));
  advanceChapter(run);
  assert.equal(run.chapterId, "night");
  assert.ok(completeTask(run, inv, "campfire"));
  assert.equal(advanceChapter(run), null);
  assert.ok(run.finished);
});

test("цель уровня — ресурс, которого больше всего не хватает на задачи", () => {
  const run = newRun();
  assert.equal(levelTarget(run, {}), "дерево"); // дерево: хворост 16 + спички 4 > камень 12
  assert.equal(levelTarget(run, { дерево: 16 }), "камень");
  choose(Object.assign(run, { chapterId: "fork" }), "mountain");
  assert.equal(levelTarget(run, {}), "ткань");
});

test("сюжет держится на карте: на любой ветке её можно собрать целиком", () => {
  const maps = (lines) => (lines || []).filter((l) => l.who === "map").length;
  assert.ok(maps(CHAPTERS.forest.prologue) > 0, "завязка — обрывок карты из таверны");
  assert.ok(maps(TASKS.boots.after) > 0 && maps(TASKS.jacket.after) > 0, "кусочек на каждой ветке");
  assert.ok(maps(TASKS.campfire.after) > 0, "последний кусочек у костра");
  assert.equal(mapPiecesOnPath("river"), mapPiecesOnPath("mountain"));
  assert.equal(mapPiecesOnPath("river"), 4);
});
