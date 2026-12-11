/* Дизайн drop (streetwear на основе fog: белый, чёрный и ледяной голубой). Сайт работает и без этого файла: меню — чекбокс, выпадашки — <details>,
   фото листаются свайпом. Здесь только удобство: Esc, закрытие по клику мимо, лента фото по кругу, частицы, 3D-цветок и глубина на главной,
   инерция прокрутки, появление блоков, бегущая строка — чистым CSS. */
(function () {
  "use strict";
  var doc = document, root = doc.documentElement;
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* --- смена темы: светлая / тёмная (монохром); выбор запоминается --- */
  var themeB = doc.querySelector(".theme-b"), themeMeta = doc.querySelector('meta[name="theme-color"]');
  var THEMES = ["light", "dark"], NAMES = { light: "Светлая тема", dark: "Тёмная тема" };
  var curTheme = function () { return root.getAttribute("data-theme") || "light"; };
  var nextTheme = function () { return THEMES[(THEMES.indexOf(curTheme()) + 1) % THEMES.length]; };
  var paintTheme = function () {
    if (themeB) themeB.setAttribute("aria-label", NAMES[nextTheme()]);
    if (themeMeta) themeMeta.setAttribute("content", themeMeta.getAttribute("data-" + curTheme()));
  };
  if (themeB) {
    themeB.hidden = false;
    paintTheme();
    themeB.addEventListener("click", function () {
      var t = nextTheme();
      if (!calm) { root.classList.add("theme-anim"); setTimeout(function () { root.classList.remove("theme-anim"); }, 700); }
      if (t === "light") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", t);
      try { localStorage.setItem("drop-theme", t); } catch (e) {}
      paintTheme();
    });
  }

  /* --- логотип: буквы по отдельности для объёма; по клику работает обычный переход «вода» --- */
  doc.querySelectorAll(".logo").forEach(function (a) {
    var txt = a.textContent.trim();
    if (!txt || a.children.length) return;
    var w = doc.createElement("span"); w.className = "lg-w"; w.setAttribute("aria-hidden", "true");
    txt.split("").forEach(function (ch, i) {
      var s = doc.createElement("span"); s.className = "lg-l"; s.style.setProperty("--i", i); s.textContent = ch; w.appendChild(s);
    });
    a.textContent = ""; a.appendChild(w);
  });

  /* --- меню слева --- */
  var nav = doc.getElementById("nav-t"), burger = doc.querySelector(".burger");
  function setMenu(on) {
    if (!nav) return;
    nav.checked = on;
    if (burger) burger.setAttribute("aria-expanded", on ? "true" : "false");
    if (on) {
      var first = doc.querySelector(".mlist a, .mlist summary");
      if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 350);
    } else if (burger) burger.focus({ preventScroll: true });
  }
  doc.querySelectorAll('label[for="nav-t"][role="button"]').forEach(function (l) {
    l.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setMenu(!nav.checked); }
    });
  });
  if (nav) nav.addEventListener("change", function () { if (burger) burger.setAttribute("aria-expanded", nav.checked ? "true" : "false"); });

  /* --- выпадашки в шапке: одна открыта, закрываются кликом мимо и Esc --- */
  var pops = [].slice.call(doc.querySelectorAll("details.pop"));
  pops.forEach(function (d) {
    d.addEventListener("toggle", function () {
      if (!d.open) return;
      pops.forEach(function (o) { if (o !== d) o.open = false; });
      var inp = d.querySelector("input");
      if (inp) setTimeout(function () { inp.focus(); }, 60);
    });
  });
  doc.addEventListener("click", function (e) {
    pops.forEach(function (d) { if (d.open && !d.contains(e.target)) d.open = false; });
  });
  doc.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (nav && nav.checked) { setMenu(false); return; }
    pops.forEach(function (d) { if (d.open) { d.open = false; d.querySelector("summary").focus(); } });
  });

  var fine = window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches;   // мышь, не палец
  // «лёгкий режим» для телефонов, планшетов и совсем слабых компьютеров: меньше деталей и ниже разрешение полотен.
  // Обычные ноутбуки на 4 ядра сюда больше не попадают: если им тяжело, качество снизит «регулятор» ниже.
  var lite = !fine || (navigator.hardwareConcurrency || 8) <= 2 || (navigator.deviceMemory || 8) <= 2;

  /* --- регулятор плавности первого экрана ---
     Всё рисуется каждый кадр, как у экрана (60/90/120 Гц). Цветок замеряет промежутки между кадрами;
     если устройство заметно не успевает (больше 20% опоздавших кадров за ~2 с), качество снижается по ступеням:
     1 — полотна рисуются в меньшем разрешении, 2 — рисуем через кадр (ровно, без рывков). Назад не повышаем. */
  var Q = { level: 0, scale: 1, half: false, on: [] };
  Q.down = function () {
    if (Q.level >= 2) return;
    Q.level++;
    if (Q.level === 1) Q.scale = 0.7; else Q.half = true;
    Q.on.forEach(function (f) { f(); });
  };

  /* --- переход между страницами: чёрная заливка от места нажатия ---
     Нажали ссылку или кнопку формы — от этой точки разливается чёрный круг; когда он закрыл экран,
     открываем страницу, и она проявляется из-под чёрного (класс wipe-in ставит скрипт в <head>).
     Только когда открывается другая страница (раздел, товар, поиск). Фильтры, сортировка, листание и кнопки
     на той же странице (в корзину, количество, оформление) — без перехода; внешние ссылки и новые вкладки — тоже. */
  if (root.classList.contains("wipe-in")) setTimeout(function () { root.classList.remove("wipe-in"); }, 1100);
  if (!calm) {
    var wiping = false, lastPt = null;
    doc.addEventListener("pointerdown", function (e) { lastPt = [e.clientX, e.clientY]; }, true);
    // Заливка растекается, как вода: живой неровный край, который медленно колышется, мягкая кайма
    // и пара тонких «кругов на воде» впереди. Рисуется на canvas; скорость — плавный разгон и плавное торможение.
    var wipe = function (x, y, done) {
      wiping = true;
      var w = doc.createElement("canvas"), W = window.innerWidth, H = window.innerHeight;
      w.className = "wipe"; w.width = Math.ceil(W / 2); w.height = Math.ceil(H / 2);   // половинное разрешение: край всё равно размытый, а рисовать в 4 раза легче
      doc.body.appendChild(w);
      var c = w.getContext("2d"); c.scale(0.5, 0.5);
      var NP = lite ? 40 : 72, col = getComputedStyle(root).getPropertyValue("--wipe").trim() || "#1C1C1C";
      var far = Math.max(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, H - y), Math.hypot(W - x, H - y)) * 1.12;
      var DUR = 850, t0 = performance.now(), fired = false, ph = Math.random() * 6.28;
      var go = function () {
        if (fired) return; fired = true;
        try { sessionStorage.setItem("drop-wipe", "1"); } catch (err) {}
        done();
      };
      var blob = function (R, wob, tt) {               // замкнутый неровный контур: радиус чуть «гуляет» по кругу
        c.beginPath();
        for (var i = 0; i <= NP; i++) {
          var a = i / NP * 6.2832;
          var r = R * (1 + wob * (Math.sin(3 * a + ph + tt * 2.1) * 0.5 + Math.sin(5 * a - ph * 1.3 - tt * 2.7) * 0.3 + Math.sin(8 * a + tt * 1.7) * 0.2));
          var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
          if (i) c.lineTo(px, py); else c.moveTo(px, py);
        }
        c.closePath();
      };
      var step = function (now) {
        var p = Math.min(1, (now - t0) / DUR), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;   // плавно: разгон и торможение
        var R = far * e, tt = (now - t0) / 1000, wob = 0.07 * (1 - e * 0.6);
        c.clearRect(0, 0, W, H);
        c.fillStyle = col; c.strokeStyle = col; c.shadowColor = col;
        c.globalAlpha = 1; c.shadowBlur = 35; blob(R, wob, tt); c.fill();   // «вода» с размытым краем (тень того же цвета; размытие — в пикселях полотна, оно вдвое меньше экрана)
        c.shadowBlur = 12; blob(R * 0.97, wob, tt); c.fill();
        c.shadowBlur = 7; c.lineWidth = 2;
        for (var k = 1; k <= 2; k++) {                                   // мягкие круги на воде впереди края
          var rr = R * (1 + 0.12 * k) + 30 * k, fade = (1 - e) * (0.22 / k);
          if (fade > 0.01) { c.globalAlpha = fade; blob(rr, wob * 0.6, tt + k); c.stroke(); }
        }
        c.shadowBlur = 0;
        if (p < 1) requestAnimationFrame(step); else go();
      };
      requestAnimationFrame(step);
      setTimeout(go, DUR + 500);                      // страховка, если кадры не идут (вкладка в фоне)
    };
    var point = function (e, el) {
      if (e && e.clientX) return [e.clientX, e.clientY];
      if (lastPt) return lastPt;
      var b = el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];
    };
    doc.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || wiping || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      var u = new URL(a.href, location.href);
      if (u.origin !== location.origin) return;                                             // Telegram и прочее — как обычно
      var same = u.pathname === location.pathname, logo = a.classList.contains("logo");
      if (same && !logo) return;                                                            // та же страница: фильтры, листание, якоря
      e.preventDefault();                                                                   // логотип — с переходом всегда, даже на главной
      var pt = point(e, a);
      wipe(pt[0], pt[1], function () { if (same && u.search === location.search) location.reload(); else location.href = u.href; });
    });
    doc.addEventListener("submit", function (e) {
      var f = e.target;
      if (wiping || e.defaultPrevented || !f || f.target && f.target !== "_self") return;
      var act = new URL(f.getAttribute("action") || location.href, location.href);
      if (act.origin !== location.origin) return;
      if ((f.getAttribute("method") || "get").toLowerCase() !== "get" || act.pathname === location.pathname) return;   // кнопки действий и фильтры — без перехода
      e.preventDefault();
      var btn = e.submitter, pt = point(null, btn || f), extra = null;
      if (btn && btn.name) {                           // значение нажатой кнопки (например act=inc в корзине) отправляем скрытым полем
        extra = doc.createElement("input"); extra.type = "hidden"; extra.name = btn.name; extra.value = btn.value; f.appendChild(extra);
      }
      wipe(pt[0], pt[1], function () { f.submit(); });
    });
    window.addEventListener("pageshow", function (e) {      // вернулись кнопкой «Назад» — убираем оставшийся слой
      if (!e.persisted) return;
      wiping = false;
      doc.querySelectorAll(".wipe").forEach(function (w) { w.remove(); });
    });
  }

  /* --- вступление на главной: класс ставит скрипт в <head>, здесь только убираем его после показа --- */
  if (root.classList.contains("intro-on")) setTimeout(function () { root.classList.remove("intro-on"); }, 3100);

  /* --- главная: частицы в глубине первого экрана ---
     Мелкие точки падают сверху вниз, как снег или пепел: ровно, без ускорения, с лёгким покачиванием.
     У каждой своя глубина: дальние мельче, тусклее и медленнее, ближние крупнее и быстрее, а самые близкие — размытые пятна.
     От движения мыши и прокрутки слои сдвигаются по-разному — получается пространство, а не плоскость.
     Рядом с курсором точки мягко расступаются; на телефоне наклон даёт слабый «ветер».
     Рисуем только пока экран виден и вкладка активна; при «уменьшить движение» — ничего. */
  var hero = doc.querySelector(".hero"), fx = doc.querySelector(".hero-fx");
  var hRect = null, heroBox = function () { return hRect || (hRect = hero.getBoundingClientRect()); };
  if (hero) {
    window.addEventListener("scroll", function () { hRect = null; }, { passive: true });
    window.addEventListener("resize", function () { hRect = null; });
    if ("IntersectionObserver" in window) {          // пока виден первый экран, под шапкой не размываем (размытие пересчитывалось бы каждый кадр)
      new IntersectionObserver(function (e) { root.classList.toggle("hero-in", e[0].isIntersecting); }).observe(hero);
    }
  }

  /* --- главная: фон из плиток за цветком ---
     Сетка тёмных плиток с тонкой рамкой. Рядом с курсором (на телефоне — с пальцем) плитки мягко расступаются,
     чуть уменьшаются и подсвечиваются по краю. Цикл анимации работает, только пока что-то движется, потом засыпает. */
  var hbFeed = null;
  if (hero && !calm) {
    var hbBox = doc.createElement("div"); hbBox.className = "hero-bg"; hbBox.setAttribute("aria-hidden", "true");
    hero.insertBefore(hbBox, hero.firstChild);
    var hbList = [], hbX = -1e4, hbY = -1e4, hbOn = false, hbRaf = 0, hbR = 200;
    var hbBuild = function () {
      var b = heroBox(), size = fine ? 92 : 70, gap = 10, cols = Math.ceil(b.width / size) + 1, rows = Math.ceil(b.height / size) + 1;
      var ox = (b.width - cols * size) / 2, oy = (b.height - rows * size) / 2, html = "";
      hbList = []; hbR = Math.max(170, Math.min(b.width, b.height) * 0.3);
      for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
        var x = ox + c * size + gap / 2, y = oy + r * size + gap / 2, s = size - gap;
        html += '<i class="hb" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px;width:' + s + 'px;height:' + s + 'px"></i>';
        hbList.push({ cx: x + s / 2, cy: y + s / 2, x: 0, y: 0, k: 1, a: 0 });
      }
      hbBox.innerHTML = html;
      var els = hbBox.children;
      for (var i = 0; i < hbList.length; i++) hbList[i].el = els[i];
    };
    var hbStep = function () {
      hbRaf = 0;
      var moving = false;
      for (var i = 0; i < hbList.length; i++) {
        var p = hbList[i], dx = p.cx - hbX, dy = p.cy - hbY, d = Math.sqrt(dx * dx + dy * dy) || 1;
        var f = hbOn ? Math.max(0, 1 - d / hbR) : 0;
        f = f * f * (3 - 2 * f);
        var tx = dx / d * f * 28, ty = dy / d * f * 28, tk = 1 - f * 0.12;
        var nx = p.x + (tx - p.x) * 0.14, ny = p.y + (ty - p.y) * 0.14, nk = p.k + (tk - p.k) * 0.14, na = p.a + (f - p.a) * 0.14;
        if (Math.abs(tx - nx) < 0.05 && Math.abs(ty - ny) < 0.05 && Math.abs(tk - nk) < 0.001) { nx = tx; ny = ty; nk = tk; na = f; }
        else moving = true;
        if (nx === p.x && ny === p.y && nk === p.k) continue;   // плитка на месте — не трогаем
        p.x = nx; p.y = ny; p.k = nk; p.a = na;
        p.el.style.transform = nk === 1 && !nx && !ny ? "" : "translate3d(" + nx.toFixed(2) + "px," + ny.toFixed(2) + "px,0) scale(" + nk.toFixed(3) + ")";
        p.el.style.borderColor = na > 0.01 ? "rgba(var(--day-rgb)," + (0.07 + na * 0.3).toFixed(3) + ")" : "";
      }
      if (moving) hbRaf = requestAnimationFrame(hbStep);
    };
    var hbKick = function () { if (!hbRaf) hbRaf = requestAnimationFrame(hbStep); };
    hbFeed = function (x, y, on) { hbX = x; hbY = y; hbOn = on; hbKick(); };   // зовут общие обработчики мыши и пальца
    hbBuild();
    var hbT = 0;
    window.addEventListener("resize", function () { clearTimeout(hbT); hbT = setTimeout(function () { hRect = null; hbBuild(); }, 200); });
    if (!fine) {                                      // телефон: плитки расступаются от пальца, в том числе пока листают
      var hbTouch = function (e) { var t = e.touches[0]; if (!t) return; var b = heroBox(); hbFeed(t.clientX - b.left, t.clientY - b.top, true); };
      hero.addEventListener("touchstart", hbTouch, { passive: true });
      hero.addEventListener("touchmove", hbTouch, { passive: true });
      hero.addEventListener("touchend", function () { hbFeed(hbX, hbY, false); }, { passive: true });
      hero.addEventListener("touchcancel", function () { hbFeed(hbX, hbY, false); }, { passive: true });
    }
  }

  if (fx && fx.getContext && !calm) {
    var ctx = fx.getContext("2d"), W = 0, H = 0, dpr = 1, parts = [], run = false, seen = true, last = 0, pOdd = false;
    var mx = -9999, my = -9999, wind = 0, R = 110, camX = 0, camY = 0, aimCX = 0, aimCY = 0;
    var rnd = function (a, b) { return a + Math.random() * (b - a); };
    var soft = doc.createElement("canvas"); soft.width = soft.height = 64;      // размытое пятно для самых близких частиц
    (function () {
      var sc = soft.getContext("2d"), sg = sc.createRadialGradient(32, 32, 0, 32, 32, 32);
      sg.addColorStop(0, "rgba(227,227,224,1)"); sg.addColorStop(0.35, "rgba(227,227,224,.45)"); sg.addColorStop(1, "rgba(227,227,224,0)");
      sc.fillStyle = sg; sc.fillRect(0, 0, 64, 64);
    })();
    var make = function (top) {
      var near = Math.random() < 0.07, z = near ? rnd(1.5, 2.2) : rnd(0.2, 1);    // z — близость к зрителю
      return { x: rnd(0, W), y: top ? rnd(-30, 0) : rnd(0, H), z: z, near: near,
               r: near ? rnd(5, 11) : 0.4 + 1.7 * z * z, v: 5 + 20 * z,
               a: near ? rnd(0.05, 0.11) : 0.08 + 0.5 * z, sw: rnd(3, 14) * (0.5 + z * 0.5), ph: rnd(0, 6.28), sp: rnd(0.15, 0.5), ox: 0, oy: 0 };
    };
    var size = function () {
      var b = fx.getBoundingClientRect();
      dpr = (lite ? 1 : Math.min(window.devicePixelRatio || 1, 2)) * (Q.scale < 1 ? 0.85 : 1);   // точки мелкие — на телефоне хватает обычного разрешения
      W = b.width; H = b.height;
      fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.max(lite ? 50 : 60, Math.min(lite ? 70 : 240, Math.round(W * H / 5000)));   // было 30 на телефоне и 150 на компьютере
      while (parts.length < n) parts.push(make(false));
      parts.length = n;
    };
    var frame = function (now) {
      if (!run) return;
      if (Q.half && (pOdd = !pOdd)) { requestAnimationFrame(frame); return; }   // регулятор: через кадр, ровно
      var dt = Math.min(0.07, (now - last) / 1000 || 0); last = now;
      camX += (aimCX - camX) * Math.min(1, dt * 2.5); camY += (aimCY - camY) * Math.min(1, dt * 2.5);
      var sy = window.scrollY;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#E3E3E0";
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.y += p.v * dt; p.ph += p.sp * dt; p.x += wind * p.z * dt;
        if (p.y - p.r > H + 40) { parts[i] = p = make(true); }
        if (p.x < -40) p.x += W + 80; else if (p.x > W + 40) p.x -= W + 80;
        // сдвиг слоя: от мыши (ближние сильнее) и от прокрутки
        var px = p.x + Math.sin(p.ph) * p.sw - camX * 46 * p.z, py = p.y - camY * 26 * p.z - sy * 0.12 * p.z;
        var dx = px + p.ox - mx, dy = py + p.oy - my, d2 = dx * dx + dy * dy, tx = 0, ty = 0;
        if (!p.near && d2 < R * R && d2 > 0.01) { var d = Math.sqrt(d2), f = (1 - d / R) * 46 * p.z; tx = dx / d * f; ty = dy / d * f; }
        p.ox += (tx - p.ox) * Math.min(1, dt * 3); p.oy += (ty - p.oy) * Math.min(1, dt * 3);   // плавно, без рывка
        ctx.globalAlpha = p.a;
        if (p.near) { ctx.drawImage(soft, px - p.r, py - p.r, p.r * 2, p.r * 2); continue; }
        ctx.beginPath();
        ctx.arc(px + p.ox, py + p.oy, p.r, 0, 6.2832);
        ctx.fill();
      }
      requestAnimationFrame(frame);
    };
    var sync = function () {
      var want = seen && !doc.hidden;
      if (want && !run) { run = true; last = performance.now(); requestAnimationFrame(frame); }
      else if (!want) run = false;
    };
    size();
    window.addEventListener("resize", size);
    Q.on.push(size);
    doc.addEventListener("visibilitychange", sync);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (e) { seen = e[0].isIntersecting; sync(); }).observe(fx);
    }
    if (fine) {
      hero.addEventListener("mousemove", function (e) {
        var b = heroBox(); mx = e.clientX - b.left; my = e.clientY - b.top;
        aimCX = mx / b.width - 0.5; aimCY = my / b.height - 0.5;
      });
      hero.addEventListener("mouseleave", function () { mx = my = -9999; aimCX = aimCY = 0; });
    } else {
      window.addEventListener("deviceorientation", function (e) {
        if (typeof e.gamma === "number") { wind = Math.max(-14, Math.min(14, e.gamma / 3)); aimCX = Math.max(-0.5, Math.min(0.5, e.gamma / 60)); }
      });
    }
    sync();
  }

  /* --- главная: светящийся 3D-цветок ---
     Полотно занимает весь первый экран, поэтому у цветка нет рамки: тычинки, искры и свечение свободно расходятся во все стороны.
     Цветок собран из кривых в 3D: чаша лепестков (4 яруса), длинные тычинки дугами в стороны, стебель с двумя листьями, пыльца над чашей.
     Каждый кадр точки поворачиваются вокруг вертикальной оси и проецируются на canvas с перспективой;
     ближние к зрителю линии ярче и толще, дальние — тусклее и тоньше: так читается объём.
     Линии складываются светом (lighter), свечение добавляет CSS-фильтр. При загрузке распускается из бутона, медленно вращается, свечение «дышит», цветок поворачивается
     к курсору, по нажатию даёт вспышку с искрами, при прокрутке тускнеет. Его можно покрутить мышью или пальцем. При «уменьшить движение» рисуется один неподвижный кадр. */
  var fl = doc.querySelector(".hero-fl");
  if (fl && fl.getContext) {
    var fc = fl.getContext("2d"), FW = 0, FH = 0, fdpr = 1, fRun = false, fSeen = true, fLast = 0, fT = 0, fOdd = false;
    // свечение: копия рисунка в 4 раза меньше, размытая и растянутая под цветок. Раньше это делал CSS-фильтр drop-shadow
    // на полотне во весь экран — видеокарта пересчитывала его каждый кадр; маленькая копия стоит в десятки раз дешевле.
    var gl = doc.createElement("canvas"), gc = gl.getContext("2d"), GK = 4, gBlur = typeof gc.filter === "string";
    gl.className = "hero-gl"; gl.setAttribute("aria-hidden", "true");
    fl.parentNode.insertBefore(gl, fl);
    var glow = function () {
      gc.clearRect(0, 0, gl.width, gl.height);
      gc.globalAlpha = 0.85;
      if (gBlur) gc.filter = "blur(1px)";
      gc.drawImage(fl, 0, 0, gl.width, gl.height);                       // узкое свечение у линий (без фильтра — просто уменьшенная копия)
      gc.globalAlpha = 1;
      if (gBlur) { gc.filter = "blur(4px)"; gc.globalAlpha = 0.55; gc.drawImage(fl, 0, 0, gl.width, gl.height); gc.filter = "none"; gc.globalAlpha = 1; }   // широкий ореол
    };
    // замер плавности для регулятора
    var qSlow = 0, qAll = 0, qBest = 1e9, qFrom = performance.now() + 2500;
    var yaw = 0.6, spin = 0.1, vel = 0, dragX = null, PITCH = 0.3, SEG = lite ? 12 : 20;
    var open = calm ? 1 : 0, lookX = 0, lookY = 0, aimX = 0, aimY = 0, bursts = [], flash = 0, moved = 0;
    var petals = [], stamens = [], sparks = [], pollen = [], leaves = [];
    var rr = function (a, b) { return a + Math.random() * (b - a); };
    // ярусы чаши: [сколько лепестков, длина, наклон от горизонта, загиб к кончику, ширина]
    [[5, 0.82, 1.4, 1.05, 0.25], [6, 1.0, 1.12, 0.85, 0.31], [7, 1.14, 0.74, 0.5, 0.34], [8, 1.2, 0.3, -0.45, 0.3]]
      .forEach(function (L, li) {
        for (var i = 0; i < L[0]; i++) {
          petals.push({ th: (i + (li % 2) * 0.5) / L[0] * 6.2832 + rr(-0.1, 0.1), len: L[1] * rr(0.9, 1.08), tilt: L[2] + rr(-0.08, 0.08),
                        curl: L[3] + rr(-0.12, 0.12), w: L[4] * rr(0.85, 1.1), ph: rr(0, 6.28), li: li });
        }
      });
    var NS = lite ? 24 : 34;
    for (var si = 0; si < NS; si++) {
      stamens.push({ th: si / NS * 6.2832 + rr(-0.08, 0.08), len: rr(1.3, 2.15), drop: rr(0.16, 0.5), up: rr(0.08, 0.5), ph: rr(0, 6.28) });
    }
    for (var ki = 0; ki < (lite ? 18 : 34); ki++) {
      sparks.push({ th: rr(0, 6.28), r: rr(1.1, 2.6), y: rr(-0.5, 1.1), l: rr(0.03, 0.09), a: rr(0.25, 0.8), ph: rr(0, 6.28) });
    }
    for (var pi = 0; pi < (lite ? 18 : 40); pi++) {                    // пыльца: светлые точки поднимаются из чаши и гаснут
      pollen.push({ th: rr(0, 6.28), r: rr(0.15, 1.0), h: rr(1.1, 2.2), sp: rr(0.05, 0.12), ph: rr(0, 1), tw: rr(0, 6.28), s: rr(0.7, 1.5) });
    }
    var sepals = [];                                     // чашечка: короткие чашелистики под лепестками, обнимают бутон снизу
    for (var ci = 0; ci < 6; ci++) sepals.push({ th: ci / 6 * 6.2832 + 0.26, len: rr(0.4, 0.48), ph: rr(0, 6.28) });
    leaves.push({ th: 0.9, y: -1.25, len: 0.95, tilt: 0.75, curl: -1.5, w: 0.085, ph: 0.4 });
    leaves.push({ th: 4.1, y: -1.85, len: 0.8, tilt: 0.85, curl: -1.6, w: 0.075, ph: 2.1 });
    var cy0, sy0, cp, sp0, CX, CY, S;
    var layout = function () {                            // где стоит цветок и какого он размера
      var wide = FW > 860;
      CX = FW * (wide ? 0.68 : 0.5); CY = FH * (wide ? 0.55 : 0.4);
      S = Math.min(wide ? FW * 0.2 : FW / 3.3, FH / (wide ? 3.1 : 3.5));
    };
    var fSize = function () {
      var b = fl.getBoundingClientRect();
      fdpr = Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2) * Q.scale;
      FW = b.width; FH = b.height;
      fl.width = Math.round(FW * fdpr); fl.height = Math.round(FH * fdpr);
      gl.width = Math.max(1, Math.round(FW / GK)); gl.height = Math.max(1, Math.round(FH / GK));
      fc.setTransform(fdpr, 0, 0, fdpr, 0, 0);
      layout();
      fl.style.transformOrigin = CX.toFixed(0) + "px " + CY.toFixed(0) + "px";
    };
    var proj = function (x, y, z) {                       // поворот вокруг вертикали, наклон камеры, перспектива
      var x1 = x * cy0 + z * sy0, z1 = -x * sy0 + z * cy0;
      var y1 = y * cp - z1 * sp0, z2 = y * sp0 + z1 * cp, k = 4.2 / (4.2 + z2);
      return [CX + x1 * S * k, CY - y1 * S * k, k];
    };
    var path = function (pts) {                           // гладкая линия через точки (без изломов)
      var n = pts.length;
      fc.beginPath(); fc.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < n - 1; i++) fc.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
      fc.lineTo(pts[n - 1][0], pts[n - 1][1]);
    };
    var near = function (k) { return Math.max(0, Math.min(1, (k - 0.82) / 0.42)); };   // 0 — дальняя сторона цветка, 1 — ближняя
    // лист или лепесток: полоса вдоль дуги, края чуть приподняты («лодочкой»)
    var blade = function (th, len, tilt, curl, w, y0, o) {
      var ct = Math.cos(th), sn = Math.sin(th), ro = 0.05, y = y0, ds = len / SEG, L = [], R = [], M = [], A = [], B = [], ks = 0;
      for (var i = 0; i <= SEG; i++) {
        var t = i / SEG, an = tilt + curl * t * t, ww = w * (0.45 + 0.55 * o) * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.8);
        var x = ro * ct, z = ro * sn, lift = ww * 0.35, m = proj(x, y, z);
        M.push(m); ks += m[2];
        L.push(proj(x - sn * ww, y + lift, z + ct * ww));
        R.push(proj(x + sn * ww, y + lift, z - ct * ww));
        A.push(proj(x - sn * ww * 0.5, y + lift * 0.3, z + ct * ww * 0.5));
        B.push(proj(x + sn * ww * 0.5, y + lift * 0.3, z - ct * ww * 0.5));
        ro += Math.cos(an) * ds; y += Math.sin(an) * ds;
      }
      return { L: L, R: R, M: M, A: A, B: B, k: ks / (SEG + 1) };
    };
    var drawBlade = function (b, fill, line) {
      var d = near(b.k), g;
      if (lite) g = "rgba(255,255,255," + (fill * (0.9 + 0.5 * d)).toFixed(3) + ")";   // телефон: ровная заливка вместо градиента
      else {
        g = fc.createLinearGradient(b.M[0][0], b.M[0][1], b.M[SEG][0], b.M[SEG][1]);
        g.addColorStop(0, "rgba(255,255,255," + (fill * (1.5 + d)).toFixed(3) + ")");
        g.addColorStop(1, "rgba(255,255,255," + (fill * 0.35).toFixed(3) + ")");
      }
      path(b.L.concat(b.R.slice().reverse())); fc.closePath();
      fc.fillStyle = g; fc.fill();
      fc.strokeStyle = "rgba(255,255,255," + (line * (0.5 + 0.6 * d)).toFixed(3) + ")"; fc.lineWidth = 0.8 + 0.7 * d; fc.stroke();
      fc.strokeStyle = "rgba(255,255,255," + (line * (0.14 + 0.2 * d)).toFixed(3) + ")"; fc.lineWidth = 1;
      path(b.M); fc.stroke();
      if (lite) return;                                 // боковые жилки — только на компьютере
      fc.strokeStyle = "rgba(255,255,255," + (line * (0.06 + 0.1 * d)).toFixed(3) + ")";
      path(b.A); fc.stroke(); path(b.B); fc.stroke();
    };
    var drawFlower = function () {
      fc.clearRect(0, 0, FW, FH);
      layout();
      cy0 = Math.cos(yaw + lookX); sy0 = Math.sin(yaw + lookX);
      cp = Math.cos(PITCH + lookY); sp0 = Math.sin(PITCH + lookY);
      var o = open * open * (3 - 2 * open);            // раскрытие: 0 — бутон, 1 — распустился
      var pulse = 0.86 + 0.14 * Math.sin(fT * 0.9) + flash;   // «дыхание» свечения
      fc.globalCompositeOperation = "lighter";
      fc.lineCap = "round"; fc.lineJoin = "round";

      // мягкое свечение в сердцевине и горизонтальные «мазки» света
      // яркость спадает плавно (по «колоколу») и гаснет задолго до края экрана, поэтому круга не видно
      var c = proj(0, 0.55, 0), gr = Math.min(S * 3.2, Math.max(c[0], FW - c[0]), Math.max(c[1], FH - c[1]));
      var g = fc.createRadialGradient(c[0], c[1], 0, c[0], c[1], gr), ga = Math.min(0.7, 0.34 * pulse * (0.3 + 0.7 * o));
      for (var gi = 0; gi <= 12; gi++) { var gt = gi / 12; g.addColorStop(gt, "rgba(255,255,255," + (ga * Math.pow(1 - gt, 2.6) * Math.exp(-gt * 2.6)).toFixed(4) + ")"); }
      fc.fillStyle = g; fc.fillRect(0, 0, FW, FH);
      fc.save(); fc.translate(c[0], c[1] + S * 0.12); fc.scale(1, 0.09);
      var sr = S * 2.8;
      g = fc.createRadialGradient(0, 0, 0, 0, 0, sr);
      for (gi = 0; gi <= 8; gi++) { gt = gi / 8; g.addColorStop(gt, "rgba(255,255,255," + (0.3 * pulse * o * Math.pow(1 - gt, 2.4)).toFixed(4) + ")"); }
      fc.fillStyle = g; fc.beginPath(); fc.arc(0, 0, sr, 0, 6.2832); fc.fill(); fc.restore();

      // стебель: уходит вниз за край экрана и к низу растворяется
      // стебель: к цветку плавно утолщается и переходит в чашечку, поэтому не «втыкается» в середину
      var st = [], sl = Math.max(2.6, (FH - CY) / S + 0.4), SL = [], SR = [];
      var sx = function (t) { return Math.sin(t * 2.2 + fT * 0.4) * 0.03 * t; };
      for (var i = 0; i <= 24; i++) {
        var t = i / 24, y = 0.04 - t * sl, hw = 0.012 + 0.055 * Math.pow(Math.max(0, 1 - t / 0.16), 2.2);
        st.push(proj(sx(t), y, 0)); SL.push(proj(sx(t) - hw, y, 0)); SR.push(proj(sx(t) + hw, y, 0));
      }
      g = fc.createLinearGradient(0, st[0][1], 0, Math.max(st[0][1] + 1, FH));
      g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(0.5, "rgba(255,255,255,.32)"); g.addColorStop(1, "rgba(255,255,255,0)");
      fc.fillStyle = g; path(SL.concat(SR.slice().reverse())); fc.closePath(); fc.fill();
      g = fc.createLinearGradient(0, st[0][1], 0, Math.max(st[0][1] + 1, FH));
      g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.55, "rgba(255,255,255,.5)"); g.addColorStop(1, "rgba(255,255,255,0)");
      fc.strokeStyle = g; fc.lineWidth = Math.max(1.4, S * 0.012); path(st); fc.stroke();

      // чашечка
      sepals.forEach(function (c) {
        drawBlade(blade(c.th, c.len, -0.75 + Math.sin(fT * 0.6 + c.ph) * 0.04, 2.2 * (0.6 + 0.4 * o), 0.12, -0.06, 1), 0.07, 0.85);
      });

      // листья на стебле
      leaves.forEach(function (lf) {
        var b = blade(lf.th, lf.len * (0.3 + 0.7 * o), lf.tilt + Math.sin(fT * 0.5 + lf.ph) * 0.05, lf.curl, lf.w, lf.y, 1);
        drawBlade(b, 0.05, 0.75);
        b.M.unshift(proj(0, lf.y, 0));                  // черешок: лист выходит прямо из стебля
        fc.strokeStyle = "rgba(255,255,255,.5)"; fc.lineWidth = 1.2; path(b.M); fc.stroke();
      });

      // тычинки: тонкие дуги в стороны, кончики загибаются вверх и мерцают
      stamens.forEach(function (m) {
        var ct = Math.cos(m.th), sn = Math.sin(m.th), pts = [], sw = Math.sin(fT * 0.7 + m.ph) * 0.05;
        for (var i = 0; i <= SEG; i++) {
          var t = i / SEG, r = m.len * o * t, y = 0.08 + (1 - o) * 0.9 * t - o * m.drop * Math.sin(t * 2.6) + (m.up + sw) * t * t * t;
          pts.push(proj(r * ct, y, r * sn));
        }
        var k = pts[SEG][2], d = near(k), tw = 0.7 + 0.3 * Math.sin(fT * 1.7 + m.ph * 3);
        fc.strokeStyle = "rgba(255,255,255," + ((0.2 + 0.4 * d) * o).toFixed(3) + ")"; fc.lineWidth = 0.7 + 0.6 * d;
        path(pts); fc.stroke();
        fc.fillStyle = "rgba(255,255,255," + (0.14 * o * tw * (0.4 + d)).toFixed(3) + ")"; fc.beginPath(); fc.arc(pts[SEG][0], pts[SEG][1], 4.5 * k, 0, 6.2832); fc.fill();
        fc.fillStyle = "rgba(255,255,255," + (0.9 * o * tw).toFixed(3) + ")"; fc.beginPath(); fc.arc(pts[SEG][0], pts[SEG][1], (0.9 + 0.8 * d) * k, 0, 6.2832); fc.fill();
      });

      // лепестки: полупрозрачная заливка (складывается в яркую чашу), контур и жилки
      petals.forEach(function (pt) {
        var tilt = 1.5 + (pt.tilt + Math.sin(fT * 0.55 + pt.ph) * 0.045 - 1.5) * o, curl = pt.curl * o + (1 - o) * 0.75;
        drawBlade(blade(pt.th, pt.len, tilt, curl, pt.w, 0.05, o), 0.036 + pt.li * 0.005, 1);
      });

      // пыльца над чашей
      pollen.forEach(function (q) {
        var t = (fT * q.sp + q.ph) % 1, a = q.th + t * 1.4, r = q.r * (0.25 + 0.75 * t);
        var p = proj(r * Math.cos(a), 0.45 + t * q.h, r * Math.sin(a));
        fc.fillStyle = "rgba(255,255,255," + (Math.sin(Math.PI * t) * 0.75 * o * (0.6 + 0.4 * Math.sin(fT * 2 + q.tw))).toFixed(3) + ")";
        fc.beginPath(); fc.arc(p[0], p[1], q.s * p[2], 0, 6.2832); fc.fill();
      });

      // искры вокруг
      sparks.forEach(function (k) {
        var a = k.th + fT * 0.05, yy = k.y + Math.sin(fT * 0.5 + k.ph) * 0.08;
        var p1 = proj(k.r * Math.cos(a), yy, k.r * Math.sin(a)), p2 = proj(k.r * Math.cos(a + k.l), yy + k.l * 0.4, k.r * Math.sin(a + k.l));
        fc.lineWidth = 0.8 + near(p1[2]);
        fc.strokeStyle = "rgba(255,255,255," + (k.a * o * (0.6 + 0.4 * Math.sin(fT * 1.3 + k.ph))).toFixed(3) + ")";
        fc.beginPath(); fc.moveTo(p1[0], p1[1]); fc.lineTo(p2[0], p2[1]); fc.stroke();
      });

      // всплеск по нажатию: искры разлетаются от точки и гаснут
      fc.lineWidth = 1.4;
      for (var bi = bursts.length - 1; bi >= 0; bi--) {
        var b = bursts[bi], life = b.t / b.d;
        if (life >= 1) { bursts.splice(bi, 1); continue; }
        var e1 = 1 - Math.pow(1 - life, 3), r1 = b.r * e1, r0 = Math.max(0, r1 - b.l * (1 - life));
        fc.strokeStyle = "rgba(255,255,255," + ((1 - life) * 0.9).toFixed(3) + ")";
        fc.beginPath(); fc.moveTo(b.x + Math.cos(b.a) * r0, b.y + Math.sin(b.a) * r0);
        fc.lineTo(b.x + Math.cos(b.a) * r1, b.y + Math.sin(b.a) * r1); fc.stroke();
      }
      fc.globalCompositeOperation = "source-over";
    };
    var fFrame = function (now) {
      if (!fRun) return;
      var gap = now - fLast;
      if (now > qFrom && Q.level < 2 && gap > 0) {                           // регулятор: копим статистику кадров
        qBest = Math.min(qBest, gap); qAll++;
        if (gap > qBest * 1.6 + 2) qSlow++;
        if (qAll >= 120) { if (qSlow / qAll > 0.2) { Q.down(); qFrom = now + 1500; qBest = 1e9; } qSlow = qAll = 0; }
      }
      if (Q.half && (fOdd = !fOdd)) { requestAnimationFrame(fFrame); return; }   // через кадр: время берём за оба кадра, скорость та же
      var dt = Math.min(0.07, gap / 1000 || 0); fLast = now; fT += dt;
      if (dragX === null) { yaw += (spin + vel) * dt; vel *= Math.pow(0.08, dt); }
      if (open < 1) open = Math.min(1, open + dt / 2.8);                    // распускается около трёх секунд
      lookX += (aimX - lookX) * Math.min(1, dt * 2.2); lookY += (aimY - lookY) * Math.min(1, dt * 2.2);
      flash *= Math.pow(0.02, dt);
      for (var q = 0; q < bursts.length; q++) bursts[q].t += dt;
      drawFlower(); glow();
      requestAnimationFrame(fFrame);
    };
    var fSync = function () {
      var want = fSeen && !doc.hidden && !calm;
      if (want && !fRun) { fRun = true; fLast = performance.now(); requestAnimationFrame(fFrame); }
      else if (!want) fRun = false;
    };
    fSize(); drawFlower(); glow();
    window.addEventListener("resize", function () { fSize(); drawFlower(); glow(); });
    Q.on.push(function () { fSize(); drawFlower(); glow(); });
    doc.addEventListener("visibilitychange", fSync);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (e) { fSeen = e[0].isIntersecting; fSync(); }).observe(fl);
    }
    // покрутить цветок: тянем по горизонтали, после отпускания он плавно докручивается
    var lastX = 0, lastT = 0;
    fl.addEventListener("pointerdown", function (e) {
      dragX = e.clientX; lastX = e.clientX; lastT = performance.now(); vel = 0; moved = 0; fl.classList.add("drag");
      try { fl.setPointerCapture(e.pointerId); } catch (err) {}
    });
    fl.addEventListener("pointermove", function (e) {
      if (dragX === null) return;
      var now = performance.now(), dx = e.clientX - lastX;
      moved += Math.abs(dx);
      yaw += dx * 0.008; vel = dx * 0.008 / Math.max(0.008, (now - lastT) / 1000) * 0.35;
      lastX = e.clientX; lastT = now;
      if (!fRun) { drawFlower(); glow(); }
    });
    var fUp = function (e) {
      var tap = dragX !== null && moved < 6 && e && e.type === "pointerup";
      dragX = null; fl.classList.remove("drag"); vel = Math.max(-2.5, Math.min(2.5, vel));
      if (tap && !calm) {                               // нажатие без протяжки — вспышка и искры от этой точки
        var bb = fl.getBoundingClientRect(), bx = e.clientX - bb.left, by = e.clientY - bb.top;
        for (var n = 0; n < 26; n++) bursts.push({ x: bx, y: by, a: rr(0, 6.2832), r: rr(40, 150), l: rr(8, 26), t: 0, d: rr(0.7, 1.3) });
        flash = 0.9;
      }
    };
    fl.addEventListener("pointerup", fUp); fl.addEventListener("pointercancel", fUp);
    if (fine && hero) {                                 // цветок слегка поворачивается к курсору
      hero.addEventListener("mousemove", function (e) {
        var hb = heroBox();
        aimX = ((e.clientX - hb.left) / hb.width - 0.5) * 0.5; aimY = ((e.clientY - hb.top) / hb.height - 0.5) * 0.22;
      });
      hero.addEventListener("mouseleave", function () { aimX = aimY = 0; });
    }
    fSync();
  }

  /* --- название на первом экране: лёгкая глубина от мыши, при прокрутке уходит вверх и тает --- */
  var heroT = doc.querySelector(".hero-t"), heroH = doc.querySelector(".hero-h");
  if (hero && heroT && !calm) {
    if (fine && heroH) {
      hero.addEventListener("mousemove", function (e) {
        var b = heroBox(), nx = (e.clientX - b.left) / b.width - 0.5, ny = (e.clientY - b.top) / b.height - 0.5;
        heroH.style.transform = "translate3d(" + (-nx * 22).toFixed(1) + "px," + (-ny * 12).toFixed(1) + "px,0)";
        if (hbFeed) hbFeed(e.clientX - b.left, e.clientY - b.top, true);
      });
      hero.addEventListener("mouseleave", function () { heroH.style.transform = ""; if (hbFeed) hbFeed(-1e4, -1e4, false); });
    }
    var hTick = false;
    var hScroll = function () {
      hTick = false;
      var y = window.scrollY, h = hero.offsetHeight || 1;
      if (y > h) return;
      heroT.style.transform = "translate3d(0," + (-y * 0.28).toFixed(1) + "px,0)";
      heroT.style.opacity = Math.max(0, 1 - y / (h * 0.75)).toFixed(3);
      if (fl) {                                         // цветок уменьшается и тускнеет вместе с экраном
        var k = Math.min(1, y / h);
        var gl2 = fl.previousElementSibling, op = (1 - k * 0.85).toFixed(3), tr = lite ? "" : "scale(" + (1 - k * 0.18).toFixed(3) + ")";
        fl.style.opacity = op; if (tr) fl.style.transform = tr;            // на телефоне только прозрачность — без перерисовки полотна
        if (gl2 && gl2.classList.contains("hero-gl")) { gl2.style.opacity = op; if (tr) gl2.style.transform = tr; }
      }
    };
    window.addEventListener("scroll", function () { if (!hTick) { hTick = true; requestAnimationFrame(hScroll); } }, { passive: true });
  }

  /* --- плавная прокрутка колесом мыши с инерцией ---
     Только для мыши: тачпад и телефон прокручивают сами и плавно. Вложенные прокрутки и открытое меню не трогаем. */
  if (fine && !calm) {
    var sTgt = 0, sCur = 0, sMove = false;
    root.style.scrollBehavior = "auto";
    var sTick = function () {
      sCur += (sTgt - sCur) * 0.1;
      if (Math.abs(sTgt - sCur) < 0.5) { sCur = sTgt; sMove = false; }
      window.scrollTo(0, sCur);
      if (sMove) requestAnimationFrame(sTick);
    };
    window.addEventListener("wheel", function (e) {
      if (e.ctrlKey || e.defaultPrevented || (nav && nav.checked)) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (e.deltaMode === 0 && Math.abs(e.deltaY) < 50) return;                      // тачпад: мелкие шаги, не вмешиваемся
      for (var el = e.target; el && el !== doc.body && el !== root; el = el.parentElement) {
        var oy = getComputedStyle(el).overflowY;
        if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 1) return;
      }
      e.preventDefault();
      var d = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
      if (!sMove) sTgt = sCur = window.scrollY;
      sTgt = Math.max(0, Math.min(root.scrollHeight - window.innerHeight, sTgt + d));
      if (!sMove) { sMove = true; requestAnimationFrame(sTick); }
    }, { passive: false });
  }

  /* --- появление блоков при прокрутке: прячем только то, что ниже экрана, и проявляем по очереди --- */
  if (!calm && "IntersectionObserver" in window) {
    var rvIO = new IntersectionObserver(function (items) {
      items.forEach(function (it) {
        if (!it.isIntersecting) return;
        var el = it.target;
        rvIO.unobserve(el);
        el.classList.add("in");
        setTimeout(function () {                      // после показа возвращаем элементу его собственные переходы
          el.removeAttribute("data-rv"); el.classList.remove("in"); el.style.transitionDelay = "";
        }, 1700);
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.05 });
    var vh = window.innerHeight;
    doc.querySelectorAll(".sec-h, .grid > .card, .lane-h, .tile, .btile, .cart-rows .row, .acc, .ft").forEach(function (el) {
      if (el.getBoundingClientRect().top < vh * 0.94) return;
      var k = 0, sib = el;
      while ((sib = sib.previousElementSibling)) k++;
      el.style.transitionDelay = (Math.min(k, 3) * 0.09).toFixed(2) + "s";
      el.setAttribute("data-rv", "");
      rvIO.observe(el);
    });
  }

  /* наклона карточек в drop нет: вместо объёма — резкая тень-сдвиг на наведении (drop.css) */

  /* --- фото товара: лента слева направо по кругу ---
     По краям — копии крайних фото; докрутили до копии — незаметно прыгаем на настоящее. */
  var box = doc.querySelector(".gal.many");
  if (box) {
    var g = box.querySelector(".gal-s"), real = [].slice.call(g.children), n = real.length;
    var idx = box.querySelector(".gal-i");
    var copy = function (el) {
      var c = el.cloneNode(true), im = c.querySelector("img");
      c.setAttribute("aria-hidden", "true");
      if (im) { im.removeAttribute("loading"); im.alt = ""; }
      return c;
    };
    g.insertBefore(copy(real[n - 1]), real[0]);
    g.appendChild(copy(real[0]));
    var cur = 1, t = 0;
    var step = function () { return g.clientWidth; };
    var label = function () { if (idx) idx.textContent = ((cur - 1 + n) % n) + 1; };
    var jump = function (i) { cur = i; g.scrollTo({ left: i * step(), behavior: "auto" }); label(); };
    jump(1);
    g.addEventListener("scroll", function () {
      clearTimeout(t);
      t = setTimeout(function () {
        cur = Math.round(g.scrollLeft / step());
        if (cur <= 0) jump(n); else if (cur >= n + 1) jump(1); else label();
      }, 90);
    }, { passive: true });
    var go = function (d) {
      cur = Math.max(0, Math.min(n + 1, Math.round(g.scrollLeft / step()) + d));
      g.scrollTo({ left: cur * step(), behavior: calm ? "auto" : "smooth" });
    };
    box.querySelector(".prev").addEventListener("click", function () { go(-1); });
    box.querySelector(".next").addEventListener("click", function () { go(1); });
    window.addEventListener("resize", function () { jump(cur); });
  }

  /* --- drop: тонкая голубая линия прогресса прокрутки под шапкой --- */
  if (!calm) {
    var prog = doc.createElement("div"); prog.className = "prog"; prog.setAttribute("aria-hidden", "true"); doc.body.appendChild(prog);
    var pTick = false;
    var pPaint = function () { pTick = false; var m = root.scrollHeight - window.innerHeight; prog.style.setProperty("--p", m > 0 ? (window.scrollY / m).toFixed(4) : 0); };
    window.addEventListener("scroll", function () { if (!pTick) { pTick = true; requestAnimationFrame(pPaint); } }, { passive: true });
    pPaint();
  }

  /* --- drop: голубое пятно света под курсором на фото товара --- */
  if (fine && !calm) {
    doc.querySelectorAll(".card-ph").forEach(function (ph) {
      ph.addEventListener("pointermove", function (e) {
        var b = ph.getBoundingClientRect();
        ph.style.setProperty("--lx", (e.clientX - b.left).toFixed(0) + "px");
        ph.style.setProperty("--ly", (e.clientY - b.top).toFixed(0) + "px");
      });
    });
  }

  /* --- drop: лента дропа. ПК — экран стоит, прокрутка вниз ведёт ленту вбок; телефон — листается пальцем.
     В обоих случаях вещи у центра ставится --k (1 — в центре) и класс .now, счётчик показывает её номер. --- */
  var lane = doc.querySelector(".lane");
  if (lane) {
    var track = lane.querySelector(".lane-track"), items = [].slice.call(lane.querySelectorAll(".lane-it")),
        num = lane.querySelector(".lane-i"), lbar = lane.querySelector(".lane-bar");
    var pinned = false, shift = 0, lTick = false;
    var mark = function (p) {
      var mid = window.innerWidth / 2, best = 0, bestD = 1e9;
      items.forEach(function (it, n) {
        var b = it.getBoundingClientRect(), c = b.left + b.width / 2, d = Math.abs(c - mid);
        it.style.setProperty("--k", Math.max(0, 1 - d / (window.innerWidth * 0.55)).toFixed(3));
        if (d < bestD) { bestD = d; best = n; }
      });
      items.forEach(function (it, n) { it.classList.toggle("now", n === best); });
      if (num) num.textContent = ("0" + (best + 1)).slice(-2);
      if (lbar) lbar.style.setProperty("--lp", p.toFixed(4));
    };
    var lPaint = function () {
      lTick = false;
      if (pinned) {
        var span = lane.offsetHeight - lane.querySelector(".lane-pin").offsetHeight;
        var p = Math.max(0, Math.min(1, -(lane.getBoundingClientRect().top - (parseFloat(getComputedStyle(root).getPropertyValue("--hd")) || 64)) / Math.max(1, span)));
        track.style.transform = "translateX(" + (-p * shift).toFixed(1) + "px)";
        mark(p);
      } else {
        var m = track.scrollWidth - track.clientWidth;
        mark(m > 0 ? track.scrollLeft / m : 0);
      }
    };
    var lQueue = function () { if (!lTick) { lTick = true; requestAnimationFrame(lPaint); } };
    var lSize = function () {
      pinned = !calm && window.matchMedia("(min-width: 861px) and (hover: hover)").matches;
      lane.classList.toggle("on", pinned);
      track.style.transform = "";
      if (pinned) {
        shift = Math.max(0, track.scrollWidth - track.clientWidth);
        lane.style.height = (shift + window.innerHeight) + "px";
      } else lane.style.height = "";
      lPaint();
    };
    window.addEventListener("scroll", lQueue, { passive: true });
    track.addEventListener("scroll", lQueue, { passive: true });
    window.addEventListener("resize", lSize);
    window.addEventListener("load", lSize);
    lSize();
  }

  /* --- drop: видеошоу на первом экране. Кадры сменяются за LAP секунд до конца ролика, поэтому под шторкой уходящий ещё движется.
     Следующий кадр догружается, пока играет текущий; не успел — текущий доигрывает и ждёт, не открылся — пропускаем.
     Пауза: кнопка, экран ушёл из вида. «Меньше движения» — стоп-кадр, шоу можно запустить кнопкой, смена кадров без шторок. --- */
  var shots = [].slice.call(doc.querySelectorAll(".shot"));
  if (shots.length > 1) {
    var vids = shots.map(function (el) { return el.querySelector("video"); }), dead = [];
    var ui = doc.querySelector(".show-ui"), segs = [].slice.call(ui.querySelectorAll(".show-seg")), pp = ui.querySelector(".show-pp");
    var LAP = .75, cur = 0, seen = true, stop = calm, loop = 0, offT = 0, want = -1;
    var start = function (n) { var pr = vids[n].play(); if (pr && pr.catch) pr.catch(function () {}); };
    var fetchShot = function (n) { if (vids[n].preload !== "auto") { vids[n].preload = "auto"; vids[n].load(); } };
    var after = function () { for (var k = 1; k < shots.length; k++) { var n = (cur + k) % shots.length; if (!dead[n]) return n; } return cur; };
    var bars = function () {
      segs.forEach(function (b, n) {
        var v = vids[n], w = n < cur ? 1 : n > cur ? 0 : Math.min(1, v.currentTime / Math.max(.1, (v.duration || 4) - LAP));
        b.firstChild.style.setProperty("--w", w.toFixed(3));
      });
    };
    var show = function (n) {                                      // сменить кадр: n готов к показу
      var prev = cur, kind = calm ? "cut" : shots[n].getAttribute("data-cut");
      want = -1; clearTimeout(offT);
      shots.forEach(function (el, k) { el.classList.remove("off", "in-up", "in-side"); if (k !== prev && k !== n) { el.classList.remove("on"); vids[k].pause(); } });
      shots[prev].classList.remove("on"); shots[prev].classList.add("off");
      shots[n].classList.add("on"); if (kind !== "cut") shots[n].classList.add("in-" + kind);
      cur = n;
      segs.forEach(function (b, k) { if (k === n) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
      if (!stop && seen) start(n);
      offT = setTimeout(function () { if (prev === cur) return; shots[prev].classList.remove("off"); vids[prev].pause(); vids[prev].currentTime = 0; }, kind === "cut" ? 60 : 760);   // перематываем заранее: к следующему кругу готов
      fetchShot(after()); bars();
    };
    var go = function (n) { if (n === cur || dead[n]) return; fetchShot(n); if (vids[n].readyState >= 3) show(n); else want = n; };
    var tick = function () {
      loop = 0;
      if (stop || !seen) return;
      var v = vids[cur];
      if (want < 0 && v.duration && v.currentTime >= v.duration - LAP) { var n = after(); if (n === cur) { if (v.ended) { v.currentTime = 0; start(cur); } } else go(n); }
      bars(); loop = requestAnimationFrame(tick);
    };
    var sync = function () {
      var run = !stop && seen;
      hero.classList.toggle("hold", !run);
      if (run) { if (!vids[cur].ended) start(cur); if (!loop) loop = requestAnimationFrame(tick); }
      else vids.forEach(function (v) { v.pause(); });
      pp.classList.toggle("stop", stop); pp.setAttribute("aria-label", stop ? "Включить видео" : "Остановить видео");
    };
    vids.forEach(function (v, n) {
      v.loop = false; v.removeAttribute("autoplay");
      v.addEventListener("canplay", function () { if (want === n) show(n); });
      v.addEventListener("playing", function () { if (n === cur) fetchShot(after()); });
      v.querySelector("source:last-of-type").addEventListener("error", function () { dead[n] = true; if (want === n) want = -1; if (n === cur) go(after()); });
    });
    segs.forEach(function (b, n) { b.addEventListener("click", function () { go(n); }); });
    pp.addEventListener("click", function () { stop = !stop; sync(); });
    ui.hidden = false; segs[0].setAttribute("aria-current", "true");
    if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; sync(); }).observe(hero);
    sync();
  }
})();
