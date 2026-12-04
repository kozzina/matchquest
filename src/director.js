// ИИ-директор сложности.
// Читает сводки уровней игрока (signals.js) и двигает его по шкале скрытой удачи.
// Рычаг — скрытый: ходы и цель игрок видит, они заданы уровнем (levels.js) и директором
// не меняются — после провала уровень переигрывается с теми же условиями. Директор меняет
// «удачу» — как часто сверху падают фишки цели (а с ними и каскады). Игрок видит
// просто удачный или неудачный расклад, а не «поддавки».
// Решение = шаг по шкале (дробный, кратный 0.25) + причина человеческим языком (для панели).
//
// «Мозг» сменный: heuristicBrain — по умолчанию, без ключа, безопасен для публичного билда.
// LLM-мозг (в демо не подключён) встаёт в тот же интерфейс через бэкенд: на вход та же компактная
// сводка, на выход { kind, step, reason }. Директор сам ограничивает шаг и ступени,
// поэтому даже ошибка модели не уведёт сложность в абсурд.
import { NEAR_MISS, LUCKY_SHARE, isStruggling } from "./signals.js";
import { tr } from "./i18n.js";

export const BASE = { width: 7, height: 7, numColors: 5, moves: 16, goal: 18 };

// Опорные ступени подобраны симуляцией (tools/simulate.js) на обычном уровне 16 ходов / 18:
// spawnWeight — вес цвета цели среди новых фишек (1 — честный случай). Доля побед — у среднего бота.
export const TIERS = {
  [-2]: { spawnWeight: 1.6 }, //  ~95%: цель сыплется заметно чаще
  [-1]: { spawnWeight: 1.25 }, // ~87%
  [0]: { spawnWeight: 1 }, //     ~78%: честная случайность
  [1]: { spawnWeight: 0.9 }, //   ~68%
  [2]: { spawnWeight: 0.8 }, //   ~58%: цель сыплется реже
};
export const MIN_TIER = -2;
export const MAX_TIER = 2;
// «Прошёл легко»: осталось ≥40% ходов (в среднем остаётся ~28%). Считаем долю,
// а не штуки: уровни бывают на 12 ходов и на 20.
export const EASY_WIN_SHARE = 0.4;
const MOVES_FALLBACK = 16; // старые записи в памяти без movesTotal

// Ступень — дробная (шаг 0.25): удача меняется плавно, между ступенями таблицы — интерполяция.
export const MAX_STEP = 1.5; // больше за одно решение не сдвигаем — даже если «мозг» попросит
const LOSS_MAX_STEP = 1; // помощь после провала — не больше ступени за раз, чтобы не было заметно
const quarter = (x) => Math.round(x * 4) / 4;
const pct = (x) => `${Math.round(x * 100)}%`;
const clampTier = (t) => Math.max(MIN_TIER, Math.min(MAX_TIER, quarter(t)));

// Вес цвета цели для дробной ступени: линейно между соседними ступенями таблицы.
export function luckForTier(tier) {
  const t = clampTier(tier);
  const lo = Math.floor(t);
  const hi = Math.min(MAX_TIER, lo + 1);
  const w = TIERS[lo].spawnWeight + (TIERS[hi].spawnWeight - TIERS[lo].spawnWeight) * (t - lo);
  return Math.round(w * 100) / 100;
}

// Эвристический мозг.
// signals: { tier, recent: [сводки уровней], failsInARow, carried: старт с прошлой игры }
export function heuristicBrain(signals) {
  const recent = signals.recent || [];
  if (!recent.length) return { kind: "start", step: 0, reason: tr("Первый уровень: честный расклад, присматриваюсь к игроку.", "First level: a fair board while I get to know the player.") };
  const d = judgeLast(recent[recent.length - 1], signals.failsInARow || 0);
  // Новая игра: не с нуля, а со ступени, где игрок остановился, + вывод по последнему уровню.
  if (signals.carried) d.reason = tr(`Помню по прошлым играм. ${d.reason}`, `I remember this player from earlier sessions. ${d.reason}`);
  return d;
}

// Шаг пропорционален тому, насколько игрок не дотянул (или как легко прошёл):
// провал на 90% — чуть подсыпать нужных фишек, на 30% — заметно больше.
// Шаги мелкие (по четверти ступени), чтобы помощь не бросалась в глаза.
function judgeLast(last, fails) {
  if (!last.won) {
    const shortfall = 1 - last.progress;
    // Мягко: не хватило 20% — четверть ступени, 50% — половина, максимум — одна ступень.
    let help = Math.max(0.25, shortfall * 1.25);
    if (fails >= 2) help += 0.25; // второй провал подряд — чуть сильнее
    const step = -Math.min(LOSS_MAX_STEP, quarter(help));
    const how = last.progress >= NEAR_MISS
      ? tr(`Почти дошёл: не хватило ${pct(shortfall)} цели`, `So close: ${pct(shortfall)} of the goal short`)
      : tr(`Не хватило ${pct(shortfall)} цели`, `${pct(shortfall)} of the goal short`);
    const again = fails >= 2 ? tr(` (провал ${fails}-й раз подряд)`, ` (${fails} losses in a row)`) : "";
    const big = step <= -0.75;
    const dose = big ? tr("заметно больше", "noticeably more") : tr("чуть больше", "a few more");
    return { kind: "ease", step, reason: tr(`${how}${again}. Незаметно подсыплю ${dose} нужных фишек.`, `${how}${again}. I’ll quietly drop in ${dose} of the tiles they need.`) };
  }

  const spare = last.movesLeft / (last.movesTotal || MOVES_FALLBACK);
  if (spare >= EASY_WIN_SHARE) {
    // Удача «своя», только когда директор не помогал: на ступенях ниже 0 каскады — его же помощь.
    if (last.luckShare >= LUCKY_SHARE && (last.tier ?? 0) >= 0) {
      return { kind: "hold", step: 0, reason: tr(`Выиграл легко, но ${pct(last.luckShare)} цели принесли случайные каскады — это удача, а не навык. Ничего не меняю.`, `An easy win, but ${pct(last.luckShare)} of the goal came from random cascades — that’s luck, not skill. No change.`) };
    }
    if (isStruggling(last) && (last.tier ?? 0) >= 0) {
      const why = [last.hints ? tr(`подсказок ${last.hints}`, `${last.hints} hints`) : "", last.thinkSec ? tr(`пауза ${last.thinkSec} с`, `${last.thinkSec} s pauses`) : ""].filter(Boolean).join(", ");
      return { kind: "hold", step: 0, reason: tr(`Выиграл с запасом, но подолгу искал ход (${why}). Не усложняю.`, `Won with moves to spare, but took a long time to find moves (${why}). Not making it harder.`) };
    }
    // запас 40% — полступени, от ~55% — целая ступень
    const step = quarter(Math.min(1, 0.5 + 3 * (spare - EASY_WIN_SHARE)));
    return { kind: "challenge", step, reason: tr(`Прошёл легко и сам: осталось ${last.movesLeft} ходов. Нужных фишек будет чуть меньше.`, `An easy win on their own: ${last.movesLeft} moves left. Slightly fewer of the tiles they need from now on.`) };
  }
  // Победа с помощью директора: помощь понемногу снимаем, чтобы не тащить игрока вечно.
  if ((last.tier ?? 0) < 0) {
    return { kind: "challenge", step: 0.25, reason: tr("Выиграл, но с моей помощью. Понемногу её убираю.", "Won, but with my help. Easing it off bit by bit.") };
  }
  const how = last.movesLeft <= 2
    ? tr(`впритык (осталось ${last.movesLeft})`, `by a hair (${last.movesLeft} left)`)
    : tr(`уверенно (осталось ${last.movesLeft})`, `comfortably (${last.movesLeft} left)`);
  return { kind: "hold", step: 0, reason: tr(`Прошёл ${how} — сложность в самый раз. Ничего не меняю.`, `Won ${how} — the difficulty is just right. No change.`) };
}

export const fmtTier = (t) => (t > 0 ? `+${t}` : `${t}`).replace(".", ",");

// Параметры уровня по ступени: видимое (ходы, цель) берётся из уровня как есть, меняется только удача.
export function paramsForTier(tier, base = BASE) {
  return {
    width: base.width,
    height: base.height,
    numColors: base.numColors,
    moves: base.moves,
    goal: base.goal,
    tier: clampTier(tier),
    spawnWeight: luckForTier(tier),
  };
}

// Как подписать удачу в панели: «как обычно», «+25%», «−10%» нужных фишек.
export const fmtLuck = (w) => {
  const d = Math.round((w - 1) * 100);
  return d === 0 ? tr("как обычно", "as usual") : `${d > 0 ? "+" : "−"}${Math.abs(d)}%`;
};

// Директор: мозг решает «куда шагнуть», директор ограничивает шаг и ступени.
export function makeDirector(brain = heuristicBrain) {
  return {
    decide(signals, base = BASE) {
      const from = clampTier(signals.tier || 0);
      const d = brain({ ...signals, tier: from }) || {};
      const step = Math.max(-MAX_STEP, Math.min(MAX_STEP, quarter(Number(d.step) || 0)));
      const tier = clampTier(from + step);
      let reason = d.reason || tr("держу уровень", "holding steady");
      if (step !== 0 && tier === from) reason += step > 0 ? tr(" (уже на пределе)", " (already at the limit)") : tr(" (помогаю по максимуму)", " (already helping as much as I can)");
      return { ...paramsForTier(tier, base), kind: d.kind || "hold", step: tier - from, reason };
    },
  };
}
