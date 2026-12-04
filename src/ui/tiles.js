// Отрисовка плиток: «камушек»-подложка цвета ресурса + иконка поверх.
// Каждая плитка пререндерится один раз в offscreen-canvas под текущий размер клетки,
// дальше на поле — только drawImage (дёшево даже на слабом телефоне).

export const TILE_STYLE = [
  { name: "камень", top: "#dfe8f1", bottom: "#9fb2c6", edge: "#6d8197" },
  { name: "дерево", top: "#fde3b6", bottom: "#e6a659", edge: "#a8692a" },
  { name: "ткань", top: "#c9f1ee", bottom: "#5cbcb7", edge: "#2f8582" },
  { name: "ягоды", top: "#ffd6da", bottom: "#ec7f8b", edge: "#b04656" },
  { name: "листья", top: "#e2f6c9", bottom: "#93cf62", edge: "#5a9636" },
];

const OUTLINE = "#4a2c1c";

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// --- Процедурные иконки-заглушки для «наполнителя» (пока нет арта) ---
function drawBerries(c, s) {
  const berry = (x, y, r) => {
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, "#ff8a8a");
    g.addColorStop(1, "#c4243a");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = s * 0.025;
    c.strokeStyle = OUTLINE;
    c.stroke();
    c.fillStyle = "rgba(255,255,255,0.75)";
    c.beginPath();
    c.arc(x - r * 0.35, y - r * 0.35, r * 0.2, 0, Math.PI * 2);
    c.fill();
  };
  // листик
  c.fillStyle = "#6fb64a";
  c.strokeStyle = OUTLINE;
  c.lineWidth = s * 0.025;
  c.beginPath();
  c.ellipse(s * 0.62, s * 0.26, s * 0.17, s * 0.08, -0.6, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  berry(s * 0.36, s * 0.42, s * 0.17);
  berry(s * 0.62, s * 0.5, s * 0.17);
  berry(s * 0.45, s * 0.7, s * 0.17);
}

function drawLeaf(c, s) {
  c.save();
  c.translate(s * 0.5, s * 0.52);
  c.rotate(-0.6);
  const g = c.createLinearGradient(-s * 0.3, 0, s * 0.3, 0);
  g.addColorStop(0, "#9ad85c");
  g.addColorStop(1, "#4f9a2f");
  c.fillStyle = g;
  c.strokeStyle = OUTLINE;
  c.lineWidth = s * 0.03;
  c.beginPath();
  c.moveTo(-s * 0.36, 0);
  c.quadraticCurveTo(-s * 0.05, -s * 0.3, s * 0.36, 0);
  c.quadraticCurveTo(-s * 0.05, s * 0.3, -s * 0.36, 0);
  c.closePath();
  c.fill();
  c.stroke();
  c.strokeStyle = "rgba(40,80,20,0.7)";
  c.lineWidth = s * 0.02;
  c.beginPath();
  c.moveTo(-s * 0.36, 0);
  c.lineTo(s * 0.3, 0);
  for (const k of [-0.15, 0, 0.15]) {
    c.moveTo(s * k, 0);
    c.lineTo(s * (k + 0.1), -s * 0.1);
    c.moveTo(s * k, 0);
    c.lineTo(s * (k + 0.1), s * 0.1);
  }
  c.stroke();
  c.restore();
}

const FALLBACK_DRAW = { 3: drawBerries, 4: drawLeaf };

// Пререндер всех типов плиток под размер клетки (в device-пикселях).
export function renderTileSprites(images, cellPx) {
  return TILE_STYLE.map((style, i) => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = Math.ceil(cellPx);
    const c = cv.getContext("2d");
    const s = cellPx;
    const r = s * 0.22;

    // подложка: мягкий «камушек» с ободком и бликом
    c.save();
    c.shadowColor = "rgba(40,25,10,0.28)";
    c.shadowBlur = s * 0.06;
    c.shadowOffsetY = s * 0.035;
    roundRect(c, s * 0.04, s * 0.03, s * 0.92, s * 0.9, r);
    const g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, style.top);
    g.addColorStop(1, style.bottom);
    c.fillStyle = g;
    c.fill();
    c.restore();
    c.lineWidth = Math.max(1.5, s * 0.03);
    c.strokeStyle = style.edge;
    roundRect(c, s * 0.04, s * 0.03, s * 0.92, s * 0.9, r);
    c.stroke();
    c.fillStyle = "rgba(255,255,255,0.35)";
    roundRect(c, s * 0.12, s * 0.08, s * 0.76, s * 0.22, r * 0.6);
    c.fill();

    // иконка
    const img = images[i];
    const pad = s * 0.08;
    if (img) {
      c.drawImage(img, pad, pad * 0.8, s - pad * 2, s - pad * 2);
    } else if (FALLBACK_DRAW[i]) {
      c.save();
      c.translate(pad, pad * 0.8);
      FALLBACK_DRAW[i](c, s - pad * 2);
      c.restore();
    }
    return cv;
  });
}
