"""Сборка статической демо-копии сайта Clutch Time для сайта I-agency.

python build_clutch.py <рабочая копия servers-private-web> <старое демо public/cases/clutch-time> <куда положить>

В архиве обновления нет части модулей (статистика сервера, жалобы, магазин моделей) — вместо них заглушки из папки stubs.
Сайт запускается в демо-режиме (DEMO_MODE=1, тестовый клиент Flask, без сети): главная страница сохраняется как index.html,
ответы /api/* — в static/js/demo-api.js. Вход через Steam, покупки и оплата в копии отключены.
"""
import json
import os
import re
import shutil
import sys
import time
from pathlib import Path

SRC, OLD, OUT = (Path(a).resolve() for a in sys.argv[1:4])
HERE = Path(__file__).resolve().parent
BASE = "/cases/clutch-time"
os.environ["DEMO_MODE"] = "1"
for k in ("STEAM_API_KEY", "PLATEGA_MERCHANT_ID", "PLATEGA_SECRET", "SHARK_DB_HOST", "PUBLIC_URL", "ADMIN_STEAM_IDS"):
    os.environ[k] = ""
sys.path[:0] = [str(HERE / "stubs"), str(SRC)]

import app as site  # noqa: E402

client = site.app.test_client()


def get_json(url):
    r = client.get(url)
    if r.status_code != 200:
        raise SystemExit(f"{url}: ответ {r.status_code}")
    return r.get_json()


online = [s["id"] for s in site.SERVERS if s.get("status") == "online"]
urls = ["/api/online", "/api/modes", "/api/banners", "/api/stats", "/api/promo", "/api/servers", "/api/bans", "/api/rating"]
urls += [f"/api/donors?period={p}" for p in ("7", "30", "all")]
urls += [f"/api/feed?type={t}" for t in ("online", "today", "purchases", "punishments")]
urls += [f"/api/cs2/stats?server={s}" for s in online]
data = {u: get_json(u) for u in urls}

REAL_IPS = {s["ip"] for s in site.SERVERS if s.get("ip")}


def fix(text):
    """Пути к статике -> пути копии; настоящий адрес игрового сервера в демо не показываем."""
    text = re.sub(r"(?<![\w.])/static/", BASE + "/static/", text)
    text = re.sub(r"(\.(?:css|js|png|webp|gif|webm|mp4|webmanifest))\?v=\d+", r"\1", text)
    for ip in REAL_IPS:
        text = text.replace(ip, "demo.clutch-time:27015")
    return text


# --- страница ---
# Гостю настоящий сайт первой показывает вкладку «О нас», вошедшему — главную. В демо начинаем с главной
# (просьба руководителя, 7 декабря 2026): страница рендерится как для вошедшего, на шаблон это больше не влияет.
real_get_user = site.get_user
site.get_user = lambda _sid: {"steam_id": "demo"}
with client.session_transaction() as s:
    s["steam_id"] = "demo"
r = client.get("/")
site.get_user = real_get_user
with client.session_transaction() as s:
    s.clear()
assert r.status_code == 200
html = fix(r.get_data(as_text=True))
html = re.sub(r'(<meta name="csrf-token" content=")[^"]*"', r'\1demo"', html)
html = html.replace("<head>", '<head>\n  <meta name="robots" content="noindex, nofollow">', 1)
html = html.replace("<body ", '<body data-demo="1" ', 1)
html = re.sub(r'href="/privacy(#[\w-]+)?"', lambda m: f'href="{BASE}/privacy.html{m.group(1) or ""}"', html)
html = html.replace('href="/terms"', f'href="{BASE}/terms.html"')
html = html.replace('href="/auth/steam"', 'href="#" data-demo-login')
html = html.replace(f'<script src="{BASE}/static/js/app.js"></script>',
                    f'<script src="{BASE}/static/js/demo-api.js"></script>\n  <script src="{BASE}/static/js/app.js"></script>')
assert "demo-api.js" in html
left = sorted(set(re.findall(r'(?:href|src|action)="(/(?!cases/)[^"]*)"', html)))
if left:
    raise SystemExit(f"остались ссылки на сервер: {left}")
html = re.sub(r"\n[ \t]*\n(?:[ \t]*\n)+", "\n\n", html)

if OUT.exists():
    shutil.rmtree(OUT)
(OUT / "static" / "js").mkdir(parents=True)
(OUT / "index.html").write_text(html, encoding="utf-8", newline="\n")

# --- статика из нового архива ---
for f in (SRC / "static").rglob("*"):
    if not f.is_file():
        continue
    dst = OUT / "static" / f.relative_to(SRC / "static")
    dst.parent.mkdir(parents=True, exist_ok=True)
    if f.suffix in (".css", ".js"):
        text = fix(f.read_text(encoding="utf-8"))
        if f.name == "app.js":
            text, n = re.subn(r'window\.location\.href = "/auth/steam";', "window.__demoLogin();", text)
            assert n >= 5, n
            assert "/auth/steam" not in text
        dst.write_text(text, encoding="utf-8", newline="\n")
    else:
        shutil.copyfile(f, dst)

# --- чего нет в архиве обновления: берём из прежней копии (документы, иконки, манифест, монета) ---
KEEP = ["privacy.html", "terms.html", "static/manifest.webmanifest", "static/images/coin.png",
        "static/icons/icon-192.png", "static/icons/icon-512.png", "static/icons/icon-maskable-512.png"]
for rel in KEEP:
    dst = OUT / rel
    if not dst.exists():
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(OLD / rel, dst)

# у документов из прежней копии не было иконки вкладки: браузер искал /favicon.ico
for name in ("privacy.html", "terms.html"):
    t = (OUT / name).read_text(encoding="utf-8")
    if 'rel="icon"' not in t:
        t = t.replace("</head>", f'  <link rel="icon" type="image/png" sizes="192x192" href="{BASE}/static/icons/icon-192.png">\n</head>', 1)
        (OUT / name).write_text(t, encoding="utf-8", newline="\n")

# --- демо-API ---
payload = json.loads(fix(json.dumps(data, ensure_ascii=False)))
js = (HERE / "clutch-demo-api.js").read_text(encoding="utf-8")
js = js.replace("__DATA__", json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
js = js.replace("__BUILT__", str(int(time.time() * 1000)))
(OUT / "static" / "js" / "demo-api.js").write_text(js, encoding="utf-8", newline="\n")

# --- проверка: все файлы, на которые ссылается копия, на месте ---
refs = set()
for f in list(OUT.rglob("*.html")) + list(OUT.rglob("*.js")) + list(OUT.rglob("*.css")):
    refs |= set(re.findall(re.escape(BASE) + r"/([\w./-]+\.\w+)", f.read_text(encoding="utf-8")))
missing = sorted(x for x in refs if not (OUT / x).exists())
print("ответов API:", len(data), "| файлов:", sum(1 for f in OUT.rglob("*") if f.is_file()), "| стартовая вкладка:",
      re.search(r'data-default-page="(\w+)"', html).group(1))
print("нет файлов:", missing or "—")
