// Состояние уровня: ходы, счёт, цель «собери N ресурса». Без DOM.
import { makeBoard, trySwap, findPossibleMove, shuffleBoard } from "./board.js";
import { resourcesFromClears } from "./resources.js";

// config: { width, height, numColors, moves, rng, goal: { color, count }, spawnWeight? }
export function newGame(config) {
  const board = makeBoard(config.width, config.height, config.numColors, config.rng);
  // скрытая «удача» директора: как часто сверху падает цвет цели
  if (config.spawnWeight && config.spawnWeight !== 1) board.spawn = { color: config.goal.color, weight: config.spawnWeight };
  return {
    board,
    movesLeft: config.moves,
    movesTotal: config.moves,
    score: 0,
    goal: config.goal, // { color, count } — цвет фишки = ресурс
    collected: 0, // сколько фишек цели снято
    gained: {}, // ресурсы, добытые за уровень
    status: "playing", // playing | won | lost
    // Для директора: откуда пришли фишки цели (ход игрока или каскад = удача)
    // и сколько было «пустых» свайпов без матча.
    stats: { direct: 0, cascade: 0, invalid: 0 },
  };
}

// Ход игрока. null — недопустимый (ход не тратится).
// Иначе сводка: шаги каскада для анимации + прирост ресурсов + флаг перемешивания.
export function playSwap(game, a, b) {
  if (game.status !== "playing") return null;
  const res = trySwap(game.board, a, b);
  if (!res) {
    game.stats.invalid++;
    return null;
  }

  game.movesLeft--;
  game.score += res.totalCleared * 10 + Math.max(0, res.cascades - 1) * 25;
  game.collected += res.clearedByColor[game.goal.color] || 0;
  // первый шаг — матч, который собрал сам игрок; дальше — каскады (удача)
  res.steps.forEach((step, i) => {
    const n = step.matched.filter((m) => m.c === game.goal.color).length;
    if (i === 0) game.stats.direct += n;
    else game.stats.cascade += n;
  });
  res.gained = resourcesFromClears(res.clearedByColor);
  for (const k in res.gained) game.gained[k] = (game.gained[k] || 0) + res.gained[k];

  if (game.collected >= game.goal.count) game.status = "won";
  else if (game.movesLeft <= 0) game.status = "lost";
  else if (!findPossibleMove(game.board)) {
    shuffleBoard(game.board);
    res.shuffled = true;
  }
  return res;
}
