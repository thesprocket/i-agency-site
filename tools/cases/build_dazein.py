"""Сборка статической демо-копии магазина DASEIN для сайта I-agency.

python build_dazein.py <папка dasein_site> <старое демо public/cases/dazein> <куда положить> <папка для временной базы>

Сайт поднимается во временной папке (тестовый клиент Flask, без сети), в базу кладутся два настоящих товара
и фото из прежнего демо, страницы обходятся по ссылкам и сохраняются как .html с путями /cases/dazein/...
Формы (корзина, избранное, заказ) в копии не работают: их перехватывает static/js/demo.js.
"""
import hashlib
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlsplit

SRC, OLD, OUT, DATA = (Path(a).resolve() for a in sys.argv[1:5])
FONTS = Path(sys.argv[5]).resolve() if len(sys.argv) > 5 else None
BASE = "/cases/dazein"
sys.path.insert(0, str(SRC))

from app import create_app  # noqa: E402
from app.services import catalog, media  # noqa: E402

app = create_app({
    "TESTING": True, "DATA_DIR": DATA, "CACHE_DIR": DATA / "cache", "BOT_TOKEN": "", "OWNER_CHAT_ID": "",
    "ADMIN_KEY": "", "SECRET_KEY": "demo-build", "TELEGRAM_DRY_RUN": True, "BEHIND_PROXY": False, "OWNER_TELEGRAM": False,
    "SITE_DESIGN": "drop", "SITE_URL": "", "PUBLIC_URL": "", "ANALYTICS_KEY": "",
    "MAIL_HOST": "", "MAIL_USER": "", "OWNER_EMAIL": "", "PAY_PROVIDER": "",
})

SIZES = [str(n) for n in range(36, 47)]
PRODUCTS = [
    {"id": 1, "b": "Nike", "n": "Nike Dunk Low Retro", "p": 5990, "t": "shoe", "c": "#8a8a8a", "cat": "Обувь", "isNew": True, "on": True,
     "s": [{"s": s, "q": 1 if s == "46" else 0} for s in SIZES],
     "imgs": ["/img/7e7c6120b7f6", "/img/e20446e03bcc", "/img/b95a36517b56", "/img/bf0309a851dd"]},
    {"id": 2, "b": "Nike", "n": "Nike LD-1000", "p": 7890, "t": "shoe", "c": "#8a8a8a", "cat": "Обувь", "isNew": True, "on": True,
     "s": [{"s": s, "q": 1 if s == "46" else 0} for s in SIZES],
     "imgs": ["/img/120fc1a1d8e3", "/img/643ece61a8fd", "/img/9a105ee81959", "/img/bc390929264c"]},
]
LOGOS = {"Nike": "/img/b4f4975a316b"}
VIEWS = {"Nike": {"x": 50, "y": 45, "z": 100, "fit": "cover", "w": 400, "h": 200}}
CT = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
EXT = {}

with app.app_context():
    need = {u[5:] for p in PRODUCTS for u in p["imgs"]} | {u[5:] for u in LOGOS.values()}
    for f in sorted((OLD / "img").iterdir()):
        if f.stem in need:
            media.save(f.read_bytes(), CT[f.suffix], f.stem)
            EXT[f.stem] = f.suffix
    missing = need - set(EXT)
    if missing:
        raise SystemExit(f"нет фото в старом демо: {missing}")
    catalog.save_products(PRODUCTS)
    catalog.save_brand_logos(LOGOS)
    catalog.save_brand_views(VIEWS)
    catalog.save_cfg({})

client = app.test_client()
SKIP = ("/admin", "/tone", "/theme", "/api", "/pay", "/order", "/fav", "/cart/", "/3d", "/home", "/healthz", "/robots.txt", "/sitemap.xml")


def page_name(url):
    """Адрес страницы магазина -> имя файла в копии."""
    u = urlsplit(url)
    path = unquote(u.path).rstrip("/") or "/"
    q = sorted((k, v) for k, v in parse_qsl(u.query) if v and k not in ("design",) and not (k == "cat" and v == "Все"))
    if path == "/":
        return "index.html"
    name = path.strip("/")
    if q:
        human = "-".join(f"{k}-{v}" for k, v in q)
        if re.fullmatch(r"[a-z0-9-]+", human):
            name += "-" + human
        else:
            name += "-" + hashlib.sha1(repr(q).encode()).hexdigest()[:8]
    return name + ".html"


def local(url):
    """Внутренний адрес -> адрес в копии (или None, если ссылку трогать не нужно)."""
    if not url.startswith("/") or url.startswith("//") or url.startswith(BASE + "/"):
        return None
    u = urlsplit(url)
    if u.path.startswith("/static/"):
        return BASE + u.path
    if u.path.startswith("/img/"):
        mid = u.path[5:]
        return f"{BASE}/img/{mid}{EXT.get(mid, '')}"
    if u.path.startswith(SKIP):
        return BASE + "/catalog.html" if u.path.startswith(("/fav", "/cart/", "/order")) else BASE + "/index.html"
    frag = "#" + u.fragment if u.fragment else ""
    return f"{BASE}/{page_name(url)}{frag}"


queue, pages = ["/"], {}
ATTR = re.compile(r'\b(href|src|action|poster)="([^"]*)"')


def rewrite(html):
    def attr(m):
        url = m.group(2).replace("&amp;", "&")
        new = local(url)
        if new is None:
            return m.group(0)
        if m.group(1) == "href" and not url.startswith(("/static/", "/img/")) and not urlsplit(url).path.startswith(SKIP):
            target = url.split("#")[0]
            if target not in pages and target not in queue:
                queue.append(target)
        return f'{m.group(1)}="{new}"'

    html = re.sub(r'<script type="application/ld\+json">.*?</script>\s*', "", html, flags=re.S)
    html = re.sub(r'<meta (?:property|name)="(?:og:url|og:image|og:image:alt|twitter:image)"[^>]*>\s*', "", html)
    html = re.sub(r'<link rel="canonical"[^>]*>\s*', "", html)
    html = re.sub(r'<link rel="preconnect"[^>]*>\s*', "", html)
    html = re.sub(r'<link href="https://fonts\.googleapis\.com[^>]*>', f'<link rel="stylesheet" href="{BASE}/static/css/fonts.css">', html)
    # Telegram Mini App в демо не нужен: внешний скрипт и передача данных покупателя убраны
    html = re.sub(r'<script src="https://telegram\.org/js/telegram-web-app\.js" defer></script>\s*<script>.*?</script>\s*', "", html, flags=re.S)
    html = re.sub(r'\s(?:srcset|sizes)="[^"]*"', "", html)
    html = ATTR.sub(attr, html)
    html = re.sub(r"url\((['\"]?)(/img/[^)'\"]+)\1\)", lambda m: f"url({m.group(1)}{local(m.group(2))}{m.group(1)})", html)
    html = re.sub(r'(<input type="hidden" name="next" value=")[^"]*(")', rf"\g<1>{BASE}/index.html\g<2>", html)
    html = html.replace('location.pathname === "/"', '(location.pathname === "/cases/dazein/index.html" || location.pathname === "/cases/dazein/")')
    html = re.sub(r'<form method="post"', '<form data-demo-form method="post"', html)
    html = re.sub(r'<form class="([^"]*)" method="post"', r'<form data-demo-form class="\1" method="post"', html)
    html = html.replace("<head>", f'<head>\n<meta name="robots" content="noindex, nofollow">\n<link rel="icon" href="data:,">', 1)
    html = html.replace("</head>", f'<script src="{BASE}/static/js/demo.js"></script>\n</head>', 1)
    html = re.sub(r"\n[ \t]*\n(?:[ \t]*\n)+", "\n\n", html)
    return html.lstrip()


while queue:
    url = queue.pop(0)
    r = client.get(url, base_url="https://daseinstore.ru")
    if r.status_code != 200:
        raise SystemExit(f"{url}: ответ {r.status_code}")
    pages[url] = None
    name = page_name(url)
    html = rewrite(r.get_data(as_text=True))
    f = OUT / name
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(html, encoding="utf-8", newline="\n")
    pages[url] = name
    if len(pages) > 150:
        raise SystemExit("слишком много страниц")

r = client.get("/net-takoi-stranicy", base_url="https://daseinstore.ru")
assert r.status_code == 404
(OUT / "404.html").write_text(rewrite(r.get_data(as_text=True)), encoding="utf-8", newline="\n")

# статика: только то, на что ссылаются страницы
used = set()
for f in OUT.rglob("*.html"):
    used |= set(re.findall(re.escape(BASE) + r"/((?:static|img)/[^\"')?# ]+)", f.read_text(encoding="utf-8")))
for rel in sorted(used):
    dst = OUT / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    if rel.startswith("img/"):
        mid = Path(rel).stem
        shutil.copyfile(DATA / "media" / mid, dst)
    elif rel in ("static/js/demo.js", "static/css/fonts.css"):
        continue
    else:
        shutil.copyfile(SRC / rel, dst)
if FONTS:
    shutil.copytree(FONTS / "fonts", OUT / "static" / "fonts", dirs_exist_ok=True)
    shutil.copyfile(FONTS / "fonts.css", OUT / "static" / "css" / "fonts.css")

(OUT / "static" / "js").mkdir(parents=True, exist_ok=True)
shutil.copyfile(Path(__file__).parent / "dazein-demo.js", OUT / "static" / "js" / "demo.js")

print("страниц:", len(pages) + 1)
for u, n in pages.items():
    print(f"  {u}  ->  {n}")
print("файлов статики:", len(used))
