// Сводка уровня для директора: не сырые логи, а несколько признаков поведения.
// Тот же формат подойдёт и LLM-мозгу — компактно, предсказуемо, дёшево по токенам.
// Чистые функции, без DOM.

export const NEAR_MISS = 0.85; // провал, но собрано ≥85% цели — «почти дошёл»
export const LUCKY_SHARE = 0.5; // ≥50% цели принесли каскады — победа на удаче
export const SLOW_THINK_SEC = 6; // медианная пауза перед ходом — игрок колеблется
export const MANY_HINTS = 2; // подсказка хода всплывала ≥2 раз за уровень
const THINK_CAP_MS = 20000; // отошёл от телефона — не считаем это раздумьем

function median(xs) {
  if (!xs || !xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// game — состояние уровня (game.js); behavior — то, что видит только интерфейс:
// { thinkMs: [пауза перед каждым ходом], hints: сколько раз всплывала подсказка }.
export function levelSummary(game, behavior = {}) {
  const { direct, cascade, invalid } = game.stats;
  const fromGoal = direct + cascade;
  const think = median((behavior.thinkMs || []).map((ms) => Math.min(ms, THINK_CAP_MS)));
  return {
    won: game.status === "won",
    movesLeft: game.movesLeft,
    movesTotal: game.movesTotal,
    progress: Math.min(1, game.collected / game.goal.count),
    luckShare: fromGoal ? cascade / fromGoal : 0,
    thinkSec: think === null ? null : Math.round(think / 100) / 10,
    hints: behavior.hints ?? null,
    invalid,
  };
}

// «С трудом»: много подсказок или долгие раздумья. Нет данных — не судим.
export function isStruggling(s) {
  return (s.hints ?? 0) >= MANY_HINTS || (s.thinkSec ?? 0) >= SLOW_THINK_SEC;
}
