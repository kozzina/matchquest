// Пути к ИИ-ассетам и их предзагрузка.
// Ассеты сгенерированы нейросетью и подготовлены скриптом tools/prepare_assets.py.

export const BG = {
  tavern: "assets/bg/tavern.webp",
  forest: "assets/bg/forest.webp",
  forestNight: "assets/bg/forest-night.webp",
  river: "assets/bg/river.webp",
  riverNight: "assets/bg/river-night.webp",
  mountain: "assets/bg/mountain.webp",
  mountainNight: "assets/bg/mountain-night.webp",
  campForest: "assets/bg/camp-forest.webp",
  campRiver: "assets/bg/camp-river.webp",
  campMountain: "assets/bg/camp-mountain.webp",
};

// Индекс = цвет фишки на поле. 0–2 дают ресурсы, 3–4 — «наполнитель».
// Для 3–4 арта пока нет (null) — плитка рисуется процедурно (tiles.js).
// Появится арт — достаточно вписать путь.
const TILE_ICONS = [
  "assets/icons/stone.png",
  "assets/icons/wood.png",
  "assets/icons/cloth.png",
  null, // ягоды
  null, // листья
];

export const ITEM_ICONS = {
  campfire: "assets/icons/campfire.png",
  boots: "assets/icons/boots.png",
  jacket: "assets/icons/jacket.png",
  map: "assets/icons/map.png",
  firewood: "assets/icons/firewood.png",
  matches: "assets/icons/matches.png",
};

export const RES_ICON = {
  камень: "assets/icons/stone.png",
  дерево: "assets/icons/wood.png",
  ткань: "assets/icons/cloth.png",
};

export const JAKE = {
  full: "assets/jake/full.webp",
  idle: "assets/jake/idle.webp", // анимированный портрет для титула
  happy: "assets/jake/happy.png",
  delight: "assets/jake/delight.png",
  surprise: "assets/jake/surprise.png",
  sad: "assets/jake/sad.png",
  anxious: "assets/jake/anxious.png",
  thinking: "assets/jake/thinking.png",
};

// Гном Борин из таверны — портреты по эмоциям.
export const GNOME = Object.fromEntries(
  ["skeptical", "grumpy", "angry", "annoyed", "sulking", "smug"].map((m) => [m, `assets/gnome/${m}.png`])
);

// Грузит картинку; при ошибке отдаёт null (вызывающий решает про фолбэк).
function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Прогревает кеш браузера для всего, что понадобится по ходу дня.
export async function preloadAll() {
  const all = [...Object.values(BG), ...Object.values(ITEM_ICONS), ...Object.values(JAKE), ...Object.values(GNOME)];
  const [tileImgs] = await Promise.all([
    Promise.all(TILE_ICONS.map((src) => (src ? loadImage(src) : null))),
    Promise.all(all.map(loadImage)),
  ]);
  return { tileImgs };
}
