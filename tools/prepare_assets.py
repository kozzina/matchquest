"""Готовит сгенерированные ИИ-креативы для игры.

Исходники (большие JPEG из генератора) -> лёгкие веб-ассеты:
  - фоны локаций: ресайз до 720px по ширине, WebP;
  - иконки ресурсов/предметов: вырезаем фон (rembg, модель isnet-general-use),
    обрезаем по содержимому, 256x256 PNG с прозрачностью;
  - лист эмоций Джейка: режем на 6 портретов, вырезаем фон.

Запуск:  python3 tools/prepare_assets.py <папка_с_исходниками>
Исходники в репозиторий не кладём (57 МБ) — только результат в assets/.
"""
import sys
from pathlib import Path

from PIL import Image, ImageSequence
from rembg import new_session, remove

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets"

BACKGROUNDS = {
    "таверна.jpeg": "tavern",  # пролог
    "лес.jpeg": "forest",
    "лес ночь.jpeg": "forest-night",
    "лес ночь лагерь.jpeg": "camp-forest",
    "река.jpeg": "river",
    "река ночь.jpeg": "river-night",
    "река ночь лагерь.jpeg": "camp-river",
    "горы.jpeg": "mountain",
    "горы ночь.jpeg": "mountain-night",
    "горы ночь лагерь.jpeg": "camp-mountain",
}
ICONS = {
    "камни.jpeg": "stone",
    "дерево.jpeg": "wood",
    "ткань.jpeg": "cloth",
    "костер.jpeg": "campfire",
    "ботинки.jpeg": "boots",
    "куртка.jpeg": "jacket",
    "карта.jpeg": "map",  # кусочек карты подземелья — главный предмет сюжета
    "хворост.jpeg": "firewood",  # иконка задачи «Собрать хворост»
    "спички.jpeg": "matches",  # иконка задачи «Сделать спички»
    # фишки-«наполнители»: пока рисуются кодом; появится арт — пропишите путь в src/ui/assets.js
    "ягоды.jpeg": "berries",
    "листья.jpeg": "leaf",
}
JAKE_FULL = "Джек.jpeg"
JAKE_SHEET = "Лист Джек.jpeg"
JAKE_IDLE = "Джек анимация.gif"  # живой портрет для титула (с фоном), режем по пояс
# Порядок на листе: 3x2, подписи внизу каждой ячейки — их отрезаем.
EMOTIONS = ["delight", "surprise", "happy", "sad", "anxious", "thinking"]
GNOME_SHEET = "Лист гном.jpeg"  # гном Борин из таверны, тот же формат листа
GNOME_EMOTIONS = ["skeptical", "grumpy", "angry", "annoyed", "sulking", "smug"]


def fit_square(im: Image.Image, size: int, pad: float = 0.04) -> Image.Image:
    """Обрезка по непрозрачному содержимому и вписывание в квадрат с полем."""
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    inner = int(size * (1 - 2 * pad))
    im.thumbnail((inner, inner), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
    return canvas


def cutout(session, im: Image.Image) -> Image.Image:
    return remove(im.convert("RGB"), session=session).convert("RGBA")


def main(src_dir: Path) -> None:
    (OUT / "bg").mkdir(parents=True, exist_ok=True)
    (OUT / "icons").mkdir(parents=True, exist_ok=True)
    (OUT / "jake").mkdir(parents=True, exist_ok=True)

    for name, slug in BACKGROUNDS.items():
        im = Image.open(src_dir / name).convert("RGB")
        im.thumbnail((720, 1400), Image.LANCZOS)
        im.save(OUT / "bg" / f"{slug}.webp", "WEBP", quality=80, method=6)
        print("bg", slug, im.size)

    session = new_session("isnet-general-use")

    for name, slug in ICONS.items():
        if not (src_dir / name).exists():
            print("skip (нет исходника)", name)
            continue
        im = Image.open(src_dir / name)
        im.thumbnail((768, 768), Image.LANCZOS)
        icon = fit_square(cutout(session, im), 256)
        icon.save(OUT / "icons" / f"{slug}.png", optimize=True)
        print("icon", slug)

    # Джейк в полный рост: в таверне он крупным планом почти на весь экран (до ~900px
    # по высоте, x2 на ретине), поэтому режем из исходника в полном разрешении
    # и храним в WebP с прозрачностью — лёгкий и чёткий.
    full = Image.open(src_dir / JAKE_FULL)
    jake = cutout(session, full)
    jake = jake.crop(jake.getbbox())
    jake.thumbnail((1600, 1600), Image.LANCZOS)
    jake.save(OUT / "jake" / "full.webp", "WEBP", quality=90, method=6)
    print("jake full", jake.size)

    cut_sheet(session, src_dir / JAKE_SHEET, EMOTIONS, OUT / "jake", keep=0.80)
    if (src_dir / JAKE_IDLE).exists():
        gif = Image.open(src_dir / JAKE_IDLE)
        frames = [f.convert("RGB").crop((0, 20, 360, 400)) for f in ImageSequence.Iterator(gif)]
        frames[0].save(OUT / "jake" / "idle.webp", save_all=True, append_images=frames[1:],
                       duration=gif.info.get("duration", 100), loop=0, quality=80, method=6)
        print("jake idle", len(frames), "кадров")
    if (src_dir / GNOME_SHEET).exists():
        cut_sheet(session, src_dir / GNOME_SHEET, GNOME_EMOTIONS, OUT / "gnome", keep=0.86)


def cut_sheet(session, path: Path, emotions: list, out_dir: Path, keep: float) -> None:
    """Лист эмоций 3x2 -> отдельные портреты. keep — доля ячейки без подписи снизу."""
    out_dir.mkdir(parents=True, exist_ok=True)
    sheet = Image.open(path).convert("RGB")
    w, h = sheet.size
    cw, ch = w / 3, h / 2
    for i, emo in enumerate(emotions):
        col, row = i % 3, i // 3
        box = (int(col * cw), int(row * ch), int((col + 1) * cw), int(row * ch + ch * keep))
        cell = sheet.crop(box)
        cell.thumbnail((640, 640), Image.LANCZOS)
        portrait = fit_square(cutout(session, cell), 256, pad=0.02)
        portrait.save(out_dir / f"{emo}.png", optimize=True)
        print(out_dir.name, emo)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python3 tools/prepare_assets.py <src_dir>")
    main(Path(sys.argv[1]).expanduser())
