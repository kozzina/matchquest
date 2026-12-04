#!/usr/bin/env bash
# Снимает скриншоты ключевых экранов headless-Chrome (режим ?shot=… сам доводит игру до экрана).
# Нужен запущенный сервер: python3 tools/serve.py 8000
set -euo pipefail
URL="${URL:-http://localhost:8000}"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/docs/screens"
mkdir -p "$OUT"
shoot() { # имя, query, ширина, высота
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
    --window-size="$3,$4" --virtual-time-budget=60000 \
    --screenshot="$OUT/$1.png" "$URL/?lang=${LANG_SHOT:-ru}&$2" >/dev/null 2>&1
}
# headless не даёт окно уже 500px: снимаем 500px и вырезаем «телефон» (440px по центру)
for s in "title|" "gnome|shot=gnome" "story|shot=story" "hub|shot=hub" "level|shot=level" "task|shot=task" "choice|shot=choice" "camp|shot=camp" "end|shot=end"; do
  shoot "${s%%|*}" "${s#*|}" 500 900
done
shoot desktop "shot=hub" 1280 900
python3 - "$OUT" <<'PY'
import sys
from pathlib import Path
from PIL import Image
out = Path(sys.argv[1])
for n in ["title", "gnome", "story", "hub", "level", "task", "choice", "camp", "end"]:
    p = out / f"{n}.png"
    im = Image.open(p)
    im.crop((60, 0, 940, im.height)).resize((440, 900), Image.LANCZOS).save(p, optimize=True)
im = Image.open(out / "desktop.png")
im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(out / "desktop.png", optimize=True)
PY
ls -la "$OUT"
