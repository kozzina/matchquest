// Видимые параметры уровней: сколько ходов и сколько собрать.
// Уровни разные, чтобы был ритм: разминка, обычные, сложные, передышки.
// При провале игрок переигрывает тот же уровень с теми же ходами и целью —
// видимое никогда не упрощаем. Помогает директор, и только скрыто (см. director.js).
//
// Базовая доля побед (без помощи директора, средний бот, tools/simulate.js) — в комментариях.
// Средняя цель ~18: на это рассчитаны цены задач в resources.js.
export const LEVELS = [
  { moves: 18, goal: 16 }, // 86% разминка
  { moves: 16, goal: 18 }, // 74% обычный
  { moves: 14, goal: 14 }, // 80% короткий
  { moves: 17, goal: 20 }, // 63% посложнее
  { moves: 20, goal: 22 }, // 71% длинный
  { moves: 12, goal: 12 }, // 83% передышка
  { moves: 15, goal: 18 }, // 67% тесный
  { moves: 20, goal: 24 }, // 63% длинный и сложный
  { moves: 14, goal: 16 }, // 67% тесный
  { moves: 18, goal: 22 }, // 59% самый трудный в круге
];

// После последнего уровня круг повторяется без разминки.
const LOOP_FROM = 1;

export function levelSpec(levelNo) {
  if (levelNo < LEVELS.length) return LEVELS[levelNo];
  const loop = LEVELS.length - LOOP_FROM;
  return LEVELS[LOOP_FROM + ((levelNo - LOOP_FROM) % loop)];
}
