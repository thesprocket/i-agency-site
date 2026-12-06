/* DASEIN STORE — дизайн «3d»: 3D-сцена под каждой страницей, наклон карточек за курсором, курсор.
   Сцена: тёмный зал с сеткой пола, пыль, красные кольца и «подчёркивания» _ из логотипа, красный узел.
   Камера едет вниз по мере прокрутки и слегка следует за мышью.
   Сайт работает и без этого файла: всё содержимое и формы — серверные. */
(function () {
  "use strict";
  var body = document.body;
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var mx = innerWidth / 2, my = innerHeight / 2, nx = 0, ny = 0;
  addEventListener("pointermove", function (e) {
    mx = e.clientX; my = e.clientY;
    nx = mx / innerWidth * 2 - 1; ny = -(my / innerHeight) * 2 + 1;
  }, { passive: true });


  /* ---------- «иммерсивные» буквы заголовков ---------- */
  function fxLetters(el) {
    if (!el) return;
    var k = 0;
    (function walk(n) {
      Array.prototype.slice.call(n.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            var w = document.createElement("span"); w.className = "w";
            Array.from(part).forEach(function (ch) {
              var s = document.createElement("span"); s.className = "ch"; s.style.setProperty("--i", k++); s.textContent = ch; w.appendChild(s);
            });
            frag.appendChild(w);
          });
          c.parentNode.replaceChild(frag, c);
        } else if (c.nodeType === 1 && !c.classList.contains("ch") && !c.classList.contains("w")) walk(c);
      });
    })(el);
    el.classList.add("fx");
  }
  var heads = document.querySelectorAll(".im-cat-head h1, .block-head h2, .page h2, .im-head h2, .ip-name, .ih-title, .flogo");
  for (var hI = 0; hI < heads.length; hI++) fxLetters(heads[hI]);
  if (fine && !still) addEventListener("pointermove", function (e) {
    var r = document.documentElement.style;
    r.setProperty("--mx", (e.clientX / innerWidth * 2 - 1).toFixed(3));
    r.setProperty("--my", (e.clientY / innerHeight * 2 - 1).toFixed(3));
  }, { passive: true });

  /* ---------- наклон карточек и плиток брендов ---------- */
  if (fine && !still) {
    var sel = ".im-card, .item, .btile";
    document.addEventListener("pointermove", function (e) {
      var el = e.target.closest && e.target.closest(sel);
      if (!el) return;
      var r = el.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--ry", (px * 14).toFixed(2) + "deg");
      el.style.setProperty("--rx", (-py * 12).toFixed(2) + "deg");
      el.classList.add("tilting");
    }, { passive: true });
    document.addEventListener("pointerout", function (e) {
      var el = e.target.closest && e.target.closest(sel);
      if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
      el.style.removeProperty("--rx"); el.style.removeProperty("--ry"); el.classList.remove("tilting");
    });
  }

  /* ---------- курсор ---------- */
  var cur = document.querySelector(".d3-cur"), ring = document.querySelector(".d3-ring");
  var rx = mx, ry = my;
  if (fine && cur && ring) {
    body.classList.add("d3-on");
    document.addEventListener("pointerover", function (e) {
      var t = e.target;
      ring.classList.toggle("link", !!(t.closest && t.closest("a, button, label, summary, input, select")));
    });
    document.addEventListener("pointerleave", function () { body.classList.remove("d3-on"); });
    document.addEventListener("pointerenter", function () { body.classList.add("d3-on"); });
  }
  function moveCursor() {
    if (!cur) return;
    cur.style.transform = "translate(" + (mx - 3) + "px," + (my - 3) + "px)";
    rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18;
    ring.style.transform = "translate(" + (rx - ring.offsetWidth / 2) + "px," + (ry - ring.offsetHeight / 2) + "px)";
  }

  /* ---------- 3D-сцена ---------- */
  var canvas = document.getElementById("d3bg");
  var T = window.THREE;
  function webgl() {
    try { var c = document.createElement("canvas"); return !!(c.getContext("webgl") || c.getContext("experimental-webgl")); }
    catch (e) { return false; }
  }
  if (!canvas || !T || !webgl()) {
    if (fine && cur) (function loop() { moveCursor(); requestAnimationFrame(loop); })();
    return;
  }

  var small = innerWidth < 760;
  var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: !small, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight, false);
  // цвета выводятся как заданы (#e4002b): с sRGB-пересчётом и ACES красный уходил в розовый
  renderer.outputEncoding = T.LinearEncoding;
  renderer.toneMapping = T.NoToneMapping;
  renderer.setClearColor(0x0d0d0d, 1);

  var scene = new T.Scene();
  scene.fog = new T.FogExp2(0x0d0d0d, 0.06);
  var camera = new T.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 120);
  camera.position.set(0, 0, 7);

  scene.add(new T.AmbientLight(0xffffff, 0.2));
  scene.add(new T.HemisphereLight(0xffffff, 0x200008, 0.3));
  var red = new T.PointLight(0xe4002b, 2, 26); red.position.set(-4, 2, 2); scene.add(red);
  var white = new T.PointLight(0xffffff, 1.2, 22); white.position.set(4, 1, 3); scene.add(white);

  // пол
  var grid = new T.GridHelper(160, 120, 0x3a0a12, 0x1d1d1d);
  grid.position.set(0, -3.2, -20); grid.material.transparent = true; grid.material.opacity = 0.42; scene.add(grid);

  // композиция зависит от страницы: кольца и 3D-логотип DS внутри них — в разных местах
  var scenes = {
    "pages.catalog": { ring: [4.2, 0.4, -5], knot: [3.2, 1.7, -5] },
    "pages.product": { ring: [3.6, 1, -6], knot: [3.6, 2.2, -6] },
    "pages.brands": { ring: [0, 0.6, -8], knot: [2.4, -1.2, -5] },
    "pages.cart": { ring: [-4.6, 0.2, -5], knot: [4, -1.2, -5] },
    "pages.home": { ring: [4, 0.5, -6], knot: [-3.4, 1.8, -6] }
  };
  var cfg = scenes[body.getAttribute("data-scene")] || { ring: [4.2, 0.3, -6], knot: [3.4, -1.4, -5] };

  var ringA = new T.Mesh(new T.TorusGeometry(3, 0.018, 8, 220), new T.MeshBasicMaterial({ color: 0xe4002b, transparent: true, opacity: 0.85 }));
  var ringB = new T.Mesh(new T.TorusGeometry(3.6, 0.011, 8, 220), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
  // третья орбита — чёрная глянцевая, как на 3D-главной: вместе с красной и белой даёт чёрно-бело-красную композицию
  var ringC = new T.Mesh(new T.TorusGeometry(3.3, 0.022, 16, 240), new T.MeshStandardMaterial({ color: 0x050505, metalness: 0.9, roughness: 0.22 }));
  ringA.position.fromArray(cfg.ring); ringB.position.fromArray(cfg.ring); ringC.position.fromArray(cfg.ring); scene.add(ringA, ringB, ringC);

  var O = window.D3OBJ, anim = [];
  function layoutDeco() {               // телефон: логотип и орбиты по ширине экрана, сверху справа; компьютер — как задано
    var p = cfg.ring.slice(), sc = 1;
    if (innerWidth < 760) {
      var halfW = Math.tan(camera.fov * Math.PI / 360) * (7 - p[2]) * camera.aspect;
      sc = Math.min(1, halfW * 0.42 / 3.6); p = [halfW * 0.6, 3.4, p[2]];   // правый верх — рядом с заголовком, не под кнопками
    }
    [ringA, ringB, ringC].forEach(function (r) { r.position.fromArray(p); r.scale.setScalar(sc); });
    if (ds) { ds.obj.position.fromArray(p); ds.obj.scale.setScalar(sc); }
  }
  var ds = null;
  if (O) {
    // 3D-логотип DS в центре колец
    ds = O.dsLogo(T, { size: 2.6 }); ds.obj.position.fromArray(cfg.ring); scene.add(ds.obj); anim.push(ds);   // 3D-логотип DS в центре колец
    layoutDeco();
    // падающие звёзды в хаотичном порядке
    var stars = O.shootingStars(T, { count: small ? 5 : 8, camera: camera });
    scene.add(stars.obj); anim.push(stars);
  }

  // пыль
  var PN = small ? 400 : 800, pg = new T.BufferGeometry(), pa = new Float32Array(PN * 3);
  for (var i = 0; i < PN; i++) {
    pa[i * 3] = (Math.random() - 0.5) * 22; pa[i * 3 + 1] = Math.random() * 12 - 4; pa[i * 3 + 2] = 6 - Math.random() * 30;
  }
  pg.setAttribute("position", new T.BufferAttribute(pa, 3));
  var dust = new T.Points(pg, new T.PointsMaterial({ color: 0xf1f1f1, size: 0.024, transparent: true, opacity: 0.5, depthWrite: false }));
  scene.add(dust);

  var sx = 0, sy = 0, cy = 0, cz = 7, clock = new T.Clock();
  function progress() {
    var max = document.documentElement.scrollHeight - innerHeight;
    return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
  }
  function frame() {
    var t = still ? 0 : clock.getElapsedTime();
    var p = progress();
    sx += (nx - sx) * 0.05; sy += (ny - sy) * 0.05;
    var ty = -p * 3.2, tz = 7 - p * 7;
    cy += (ty - cy) * (still ? 1 : 0.07); cz += (tz - cz) * (still ? 1 : 0.07);
    camera.position.set(sx * 0.7, cy + sy * 0.35, cz);
    camera.lookAt(sx * 0.9, cy - 0.3 + sy * 0.2, cz - 7);

    ringA.rotation.set(Math.sin(t * 0.4) * 0.5 + 0.3, t * 0.22, 0);
    ringB.rotation.set(t * 0.12, Math.cos(t * 0.3) * 0.6, 0);
    ringC.rotation.set(1.1 + Math.sin(t * 0.35) * 0.25, Math.cos(t * 0.25) * 0.4, t * 0.3);
    if (ds) ds.tilt(sx, sy);
    for (var a = 0; a < anim.length; a++) anim[a].update(t);
    red.position.x = -4 + Math.sin(t * 0.5) * 2;
    white.position.y = 1 + Math.cos(t * 0.4) * 1.5;
    dust.rotation.y = Math.sin(t * 0.05) * 0.06;
    renderer.render(scene, camera);
  }

  function loop() {
    moveCursor();
    if (!document.hidden) frame();
    requestAnimationFrame(loop);
  }
  addEventListener("resize", function () {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    layoutDeco();
    if (still) frame();
  });
  if (still) {
    frame();
    addEventListener("scroll", frame, { passive: true });
    if (fine && cur) (function c() { moveCursor(); requestAnimationFrame(c); })();
  } else {
    loop();
  }
})();
