"""Локальный сервер для разработки: как `python3 -m http.server`, но без кэша.

Обычный http.server отдаёт файлы с Last-Modified, и браузер кэширует ES-модули
и CSS вперемешку: после правок можно увидеть новый JS со старыми стилями.
Запуск: python3 tools/serve.py [порт]   (по умолчанию 8000)
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    root = Path(__file__).resolve().parent.parent
    handler = partial(NoCacheHandler, directory=str(root))
    print(f"MatchQuest: http://localhost:{port}")
    ThreadingHTTPServer(("", port), handler).serve_forever()
