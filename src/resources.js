// Ресурсы и рецепты. Цвет фишки = ресурс: так матч перестаёт быть
// абстрактными очками и становится добычей.

export const STONE = "камень";
export const WOOD = "дерево"; // топливо
export const CLOTH = "ткань"; // снаряжение

export const RESOURCE_IDS = [STONE, WOOD, CLOTH];

// Первые три цвета поля дают ресурсы, остальные (ягоды, листья) — только очки.
export const COLOR_RESOURCE = { 0: STONE, 1: WOOD, 2: CLOTH };
export const RESOURCE_COLOR = { [STONE]: 0, [WOOD]: 1, [CLOTH]: 2 };

// Маленькая таблица цен задач — здесь и живёт весь «баланс».
// Уровень приносит ~16 каждого ресурса (tools/simulate.js), поэтому
// глава ≈ 1–2 уровня, день ≈ 4 уровня: коротко для демо, но крафт ощущается.
export const RECIPES = {
  firewood: { name: "Хворост", cost: { [WOOD]: 16 } },
  matches: { name: "Спички", cost: { [WOOD]: 4, [STONE]: 12 } }, // палочки из дерева, головки из толчёного камня
  boots: { name: "Крепкие сапоги", cost: { [CLOTH]: 28, [WOOD]: 10 } },
  jacket: { name: "Тёплая куртка", cost: { [CLOTH]: 34 } },
  campfire: { name: "Лагерь и костёр", cost: { [WOOD]: 26, [STONE]: 22 } },
};

// Переводит «сколько снято по цветам» в прирост ресурсов.
export function resourcesFromClears(clearedByColor) {
  const gained = {};
  for (let c = 0; c < clearedByColor.length; c++) {
    const r = COLOR_RESOURCE[c];
    if (r && clearedByColor[c] > 0) gained[r] = (gained[r] || 0) + clearedByColor[c];
  }
  return gained;
}
