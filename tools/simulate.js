// Симуляция баланса: боты разного навыка играют уровни, считаем винрейт и запас ходов.
// Нужна, чтобы подбирать шкалу удачи и правила директора не «на глаз»: node tools/simulate.js
import { createRng, findMatches, swapCells, inBounds } from "../src/board.js";
import { newGame, playSwap } from "../src/game.js";
import { BASE, makeDirector, paramsForTier, fmtTier, MIN_TIER, MAX_TIER } from "../src/director.js";
import { levelSummary } from "../src/signals.js";
import { recordLevel, failsAtEnd } from "../src/profile.js";
import { LEVELS, levelSpec } from "../src/levels.js";

// Бот «средний игрок»: с вероятностью skill берёт ход с максимумом фишек цели,
// иначе — случайный допустимый ход (люди не видят всё поле).
function pickMove(game, rng, skill) {
  const b = game.board;
  const moves = [];
  for (let y = 0; y < b.height; y++)
    for (let x = 0; x < b.width; x++)
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const a = { x, y }, c = { x: x + dx, y: y + dy };
        if (!inBounds(b, c.x, c.y)) continue;
        swapCells(b, a, c);
        const m = findMatches(b);
        let target = 0;
        for (const k of m) {
          const [mx, my] = k.split(",").map(Number);
          if (b.grid[my][mx] === game.goal.color) target++;
        }
        swapCells(b, a, c);
        if (m.size) moves.push({ a, c, target, size: m.size });
      }
  if (rng() < skill) moves.sort((p, q) => q.target - p.target || q.size - p.size);
  else moves.sort(() => rng() - 0.5);
  return moves[0];
}

function playLevel(seed, moves, goal, skill, spawnWeight = 1) {
  const rng = createRng(seed);
  const game = newGame({ ...BASE, moves, rng, spawnWeight, goal: { color: seed % 3, count: goal } });
  while (game.status === "playing") {
    const m = pickMove(game, rng, skill);
    playSwap(game, m.a, m.c);
  }
  return game;
}

// 1) Лестница: винрейт и запас ходов на каждой ступени для слабого/среднего/сильного бота.
const N = 300;
const SKILLS = [0.3, 0.5, 0.8];
console.log(`ЛЕСТНИЦА УДАЧИ — обычный уровень: ${BASE.moves} ходов, собрать ${BASE.goal} (винрейт / запас ходов):`);
for (let t = MIN_TIER; t <= MAX_TIER; t++) {
  const { moves, goal, spawnWeight } = paramsForTier(t);
  const cells = SKILLS.map((skill) => {
    let wins = 0, left = 0;
    for (let i = 0; i < N; i++) {
      const g = playLevel(1000 + i, moves, goal, skill, spawnWeight);
      if (g.status === "won") { wins++; left += g.movesLeft; }
    }
    return `skill ${skill}: ${String(Math.round((wins / N) * 100)).padStart(3)}% / ${(wins ? left / wins : 0).toFixed(1)}`;
  });
  console.log(`  ступень ${fmtTier(t).padStart(2)} (удача ×${spawnWeight}) | ${cells.join(" | ")}`);
}

// 2) Уровни как есть: базовая доля побед каждого уровня из levels.js без помощи директора.
console.log(`\nУРОВНИ (без директора, винрейт слабый / средний / сильный):`);
LEVELS.forEach(({ moves, goal }, i) => {
  const rates = SKILLS.map((skill) => {
    let wins = 0;
    for (let k = 0; k < N; k++) if (playLevel(1000 + k, moves, goal, skill).status === "won") wins++;
    return `${String(Math.round((wins / N) * 100)).padStart(3)}%`;
  });
  console.log(`  ${String(i + 1).padStart(2)}. ${moves} ходов / ${goal} | ${rates.join(" / ")}`);
});

// 3) Путь игрока: бот играет две «игры» по 12 попыток, директор ведёт его по шкале удачи,
// память переносится между играми. Как в игре: проиграл — переигрывает тот же уровень. Колебания (паузы, подсказки) у слабого бота
// имитируем — в игре их видит только интерфейс. Усредняем по JOURNEYS прогонам.
const JOURNEYS = 40;
const ATTEMPTS = 12;
const behaviorOf = (skill) => (skill < 0.4 ? { thinkMs: [7000, 8000], hints: 2 } : { thinkMs: [2500], hints: 0 });
console.log(`\nПУТЬ ИГРОКА (${JOURNEYS} прогонов × 2 игры × ${ATTEMPTS} попыток, память между играми):`);
for (const skill of SKILLS) {
  const director = makeDirector();
  const stat = [0, 1].map(() => ({ wins: 0, tierSum: 0, reached: 0 }));
  let example = [];
  for (let j = 0; j < JOURNEYS; j++) {
    let profile = { tier: 0, levels: 0, recent: [] };
    const path = [];
    for (let day = 0; day < 2; day++) {
      let levelNo = 0;
      for (let k = 0; k < ATTEMPTS; k++) {
        const p = director.decide({
          tier: profile.tier, recent: profile.recent,
          failsInARow: failsAtEnd(profile.recent), carried: k === 0 && profile.levels > 0,
        }, { ...BASE, ...levelSpec(levelNo) });
        const g = playLevel(9000 + j * 997 + day * 101 + k, p.moves, p.goal, skill, p.spawnWeight);
        if (g.status === "won") { stat[day].wins++; levelNo++; }
        stat[day].tierSum += p.tier;
        path.push(fmtTier(p.tier));
        profile = recordLevel(profile, p.tier, levelSummary(g, behaviorOf(skill)));
      }
      stat[day].reached += levelNo;
      if (day === 0) path.push("|");
    }
    if (j === 0) example = path;
  }
  const fmt = (d, i) =>
    `игра ${i + 1}: побед ${Math.round((d.wins / (JOURNEYS * ATTEMPTS)) * 100)}%, ср. ступень ${(d.tierSum / (JOURNEYS * ATTEMPTS)).toFixed(1)}`;
  console.log(`  skill ${skill} | ${stat.map(fmt).join(" · ")}`);
  console.log(`             пример: ${example.join(" ")}`);
}
