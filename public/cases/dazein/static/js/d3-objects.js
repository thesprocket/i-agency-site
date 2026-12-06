/* DASEIN STORE — общие 3D-объекты для 3D-главной (gallery3d.html) и фона страниц (d3.js).
   Падающие звёзды, 3D-логотип DS (фон страниц) и «человек из мира» — частицы по поверхности
   3D-модели человека (финал 3D-главной).
   Каждая функция возвращает { obj, update(t) } — obj добавляется в сцену, update вызывается каждый кадр. */
(function () {
  "use strict";
  var RED = 0xe4002b;
  var FONT = '"Bebas Neue", "Arial Narrow", sans-serif';

  /* ---------- Падающие звёзды: белые и красные росчерки с хвостом вспыхивают в случайных местах неба
     и летят под разными углами в хаотичном порядке. Звёзды появляются вокруг камеры (o.camera). ---------- */
  function shootingStars(T, o) {
    o = o || {};
    var n = o.count || 10, cam = o.camera, group = new T.Group(), list = [];
    // хвост сужается к концу, «голова» — яркое круглое ядро со свечением
    var k = document.createElement("canvas"); k.width = 512; k.height = 64;
    var q = k.getContext("2d"), gr = q.createLinearGradient(0, 0, 480, 0);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.7, "rgba(255,255,255,.45)"); gr.addColorStop(1, "rgba(255,255,255,.95)");
    q.fillStyle = gr; q.beginPath(); q.moveTo(0, 32); q.lineTo(480, 22); q.lineTo(480, 42); q.closePath(); q.fill();
    var head = q.createRadialGradient(480, 32, 0, 480, 32, 32);
    head.addColorStop(0, "#fff"); head.addColorStop(0.3, "rgba(255,255,255,.85)"); head.addColorStop(1, "rgba(255,255,255,0)");
    q.fillStyle = head; q.fillRect(448, 0, 64, 64);
    var tex = new T.CanvasTexture(k);
    for (var i = 0; i < n; i++) {
      var len = 2.8 + Math.random() * 3.4, geo = new T.PlaneGeometry(len, len * 0.125);
      geo.translate(-len / 2, 0, 0);                                         // «голова» звезды впереди
      var m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
      m.visible = false; m.userData = { at: Math.random() * 4 };             // первые звёзды — в разное время
      group.add(m); list.push(m);
    }
    function spawn(m, t) {
      var u = m.userData, cz = cam ? cam.position.z : 0, cx = cam ? cam.position.x : 0, cy = cam ? cam.position.y : 0;
      var side = Math.random() < 0.5 ? -1 : 1, ang = (12 + Math.random() * 38) * Math.PI / 180, sp = 7 + Math.random() * 9;
      u.vx = Math.cos(ang) * sp * side; u.vy = -Math.sin(ang) * sp;
      m.position.set(cx + (Math.random() - 0.5) * 22 - side * 4, cy + 1.5 + Math.random() * 5, cz - 8 - Math.random() * 14);
      m.rotation.z = Math.atan2(u.vy, u.vx);
      m.material.color.setHex(Math.random() < 0.45 ? RED : 0xffffff);      // примерно каждая вторая звезда — красная
      u.born = t; u.life = 0.6 + Math.random() * 1; m.visible = true;
    }
    var last = 0;
    return {
      obj: group,
      update: function (t) {
        var dt = Math.min(0.05, Math.max(0, t - last)); last = t;
        for (var i = 0; i < list.length; i++) {
          var m = list[i], u = m.userData;
          if (!m.visible) { if (t >= u.at) spawn(m, t); continue; }
          var a = (t - u.born) / u.life;
          if (a >= 1) { m.visible = false; u.at = t + 0.3 + Math.random() * 3.5; continue; }  // пауза — хаотичный ритм
          m.position.x += u.vx * dt; m.position.y += u.vy * dt;
          m.material.opacity = Math.sin(a * Math.PI);                         // вспыхивает и гаснет
        }
      }
    };
  }

  /* ---------- 3D-логотип DS: те же контуры, что у знака в шапке (templates/_ds_mark.html, моноширинный стиль), выдавлены в объём —
     белые лицевые стороны, чёрная толщина с фаской, красная черта. Парит, покачивается, поворачивается за мышью. ---------- */
  function dsLogo(T, o) {
    o = o || {};
    var S = (o.size || 2.8) / 50;                                     // знак 50×47 (единицы SVG, как в _ds_mark.html) → o.size по ширине
    function v(x, y) { return [(x - 25) * S, (24.5 - y) * S]; }       // SVG: y вниз → 3D: y вверх, центр в нуле
    function quad(p0, c, p1, t) { var u = 1 - t; return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]; }
    function mv(path, x, y) { var a = v(x, y); path.moveTo(a[0], a[1]); }
    function ln(path, x, y) { var a = v(x, y); path.lineTo(a[0], a[1]); }
    function qd(path, cx, cy, x, y) { var c = v(cx, cy), e = v(x, y); path.quadraticCurveTo(c[0], c[1], e[0], e[1]); }
    // «D» в духе моноширинного шрифта: прямые стенки, углы скруглены наполовину (те же кривые, что в SVG)
    var D = new T.Shape();
    mv(D, 3, 4); ln(D, 13, 4); qd(D, 24, 4, 24, 15); ln(D, 24, 29); qd(D, 24, 40, 13, 40); ln(D, 3, 40); ln(D, 3, 4);
    var hole = new T.Path();
    mv(hole, 10, 11); ln(hole, 10, 33); ln(hole, 13, 33); qd(hole, 17, 33, 17, 29); ln(hole, 17, 15); qd(hole, 17, 11, 13, 11); ln(hole, 10, 11);
    D.holes.push(hole);
    // «S»: линия толщиной 7 вдоль средней линии — прямые участки и мягкие повороты, концы срезаны ровно
    var cmds = [["Q", [44.5, 7.5], [39, 7.5]], ["L", [34.5, 7.5]], ["Q", [29.5, 7.5], [29.5, 12.5]], ["L", [29.5, 15]],
                ["Q", [29.5, 20], [34.5, 20.6]], ["L", [39.5, 21.4]], ["Q", [44.5, 22.2], [44.5, 27.2]], ["L", [44.5, 31.5]],
                ["Q", [44.5, 36.5], [39.5, 36.5]], ["L", [35, 36.5]], ["Q", [29.5, 36.5], [29.5, 31]]];
    var mid = [[44.5, 13]], cur = [44.5, 13];
    cmds.forEach(function (c) {
      var n = c[0] === "Q" ? 18 : 6, k, end = c[0] === "Q" ? c[2] : c[1];
      for (k = 1; k <= n; k++) mid.push(c[0] === "Q" ? quad(cur, c[1], end, k / n) : [cur[0] + (end[0] - cur[0]) * k / n, cur[1] + (end[1] - cur[1]) * k / n]);
      cur = end;
    });
    var W = 3.5, L = [], R = [];
    function dir(k) { var a = mid[Math.max(0, k - 1)], b = mid[Math.min(mid.length - 1, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1; return [dx / m, dy / m]; }
    for (var k = 0; k < mid.length; k++) { var d = dir(k), nx = -d[1], ny = d[0]; L.push([mid[k][0] + nx * W, mid[k][1] + ny * W]); R.push([mid[k][0] - nx * W, mid[k][1] - ny * W]); }
    var outline = L.concat(R.reverse());                               // концы срезаны ровно (без скругления)
    var Sg = new T.Shape(); mv(Sg, outline[0][0], outline[0][1]); for (k = 1; k < outline.length; k++) ln(Sg, outline[k][0], outline[k][1]);
    // гладкие скруглённые рёбра: широкая фаска из многих сегментов
    var depth = (o.depth || 0.34), ext = { depth: depth, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.045, bevelSegments: 10, curveSegments: 32 };
    var face = new T.MeshBasicMaterial({ color: 0xf2f2f2 });          // лицо — чисто белое, красный свет сцены не делает его розовым
    var side = new T.MeshPhysicalMaterial({ color: 0x0a0a0a, roughness: 0.18, metalness: 0.65, clearcoat: 1, clearcoatRoughness: 0.08 }); // глянцевая чёрная толщина
    var red = new T.MeshPhysicalMaterial({ color: RED, roughness: 0.25, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0x4a000c });
    var group = new T.Group(), body = new T.Group();
    [D, Sg].forEach(function (sh) {
      var gm = new T.ExtrudeGeometry(sh, ext); gm.translate(0, 0, -depth / 2);
      body.add(new T.Mesh(gm, [face, side]));
    });
    // красная черта под «S» со скруглёнными краями
    var bar = new T.Shape(), x0 = 34, x1 = 47, y0 = 42.5, y1 = 45.9, r = 1;
    mv(bar, x0 + r, y0); ln(bar, x1 - r, y0); bar.quadraticCurveTo(v(x1, y0)[0], v(x1, y0)[1], v(x1, y0 + r)[0], v(x1, y0 + r)[1]);
    ln(bar, x1, y1 - r); bar.quadraticCurveTo(v(x1, y1)[0], v(x1, y1)[1], v(x1 - r, y1)[0], v(x1 - r, y1)[1]);
    ln(bar, x0 + r, y1); bar.quadraticCurveTo(v(x0, y1)[0], v(x0, y1)[1], v(x0, y1 - r)[0], v(x0, y1 - r)[1]);
    ln(bar, x0, y0 + r); bar.quadraticCurveTo(v(x0, y0)[0], v(x0, y0)[1], v(x0 + r, y0)[0], v(x0 + r, y0)[1]);
    var barG = new T.ExtrudeGeometry(bar, { depth: depth * 0.7, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.025, bevelSegments: 8, curveSegments: 16 });
    barG.translate(0, 0, -depth * 0.35); body.add(new T.Mesh(barG, red));
    group.add(body);
    // подсветка: мягкий красный ореол за знаком, красный контровой свет из-за букв и белый свет спереди
    var hc = document.createElement("canvas"); hc.width = hc.height = 256;
    var hg = hc.getContext("2d"), rg = hg.createRadialGradient(128, 128, 0, 128, 128, 128);
    rg.addColorStop(0, "rgba(255,255,255,.35)"); rg.addColorStop(0.18, "rgba(228,0,43,.55)"); rg.addColorStop(0.55, "rgba(228,0,43,.14)"); rg.addColorStop(1, "rgba(228,0,43,0)");
    hg.fillStyle = rg; hg.fillRect(0, 0, 256, 256);
    var haloMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(hc), transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0.8, fog: false }); // туман не гасит свечение
    var hs = (o.size || 2.8) * 2.4, halo = new T.Mesh(new T.PlaneGeometry(hs, hs), haloMat); halo.position.z = -0.7; group.add(halo);
    var rim = new T.PointLight(RED, 2.4, 7); rim.position.set(0.4, 0.3, -1.4); group.add(rim);           // контровой — обводит края красным
    var key = new T.PointLight(0xffffff, 1.4, 8); key.position.set(-1.6, 1.8, 2.6); group.add(key);     // белые блики на глянце
    var mx = 0, my = 0;
    return {
      obj: group,
      tilt: function (x, y) { mx = x || 0; my = y || 0; },
      update: function (t) {
        body.rotation.y = Math.sin(t * 0.45) * 0.55 + mx * 0.6;         // покачивается и смотрит за мышью — видна толщина
        body.rotation.x = Math.sin(t * 0.35) * 0.12 - my * 0.25;
        body.rotation.z = Math.sin(t * 0.3) * 0.04;
        body.position.y = Math.sin(t * 0.8) * 0.12;
        var pulse = 0.5 + 0.5 * Math.sin(t * 1.3);                       // подсветка медленно «дышит»
        haloMat.opacity = 0.6 + pulse * 0.35; rim.intensity = 1.8 + pulse * 1.4;
        halo.position.y = body.position.y;
      }
    };
  }

  /* ---------- «Человек из мира»: силуэт из тысяч частиц (белые и красные). update(t, gather):
     gather 0 — частицы рассеяны по залу, 1 — собраны в фигуру. Сам по себе человек не держится:
     уходит мир (gather падает) — фигура рассыпается. ---------- */
  function particleFigure(T, o) {
    o = o || {};
    var N = o.count || 6000, H = o.height || 3.2;
    // Реалистичная мужская фигура-манекен (рост = 1, ступни на y = 0, лицом к +z): лысая голова с лицом,
    // без одежды и без анатомических подробностей, расслабленная стойка — руки свободно вдоль тела,
    // вес на левой ноге, правое колено чуть согнуто. part: [cx, cy, cz, rx, ry, rz, наклон вокруг z, тег].
    var parts = [];
    function P(cx, cy, cz, rx, ry, rz, rot, tag) { parts.push([cx, cy, cz, rx, ry, rz, rot || 0, tag || ""]); }
    function S(cx, cy, cz, rx, ry, rz, rot) { P(cx, cy, cz, rx, ry, rz, rot); P(-cx, cy, cz, rx, ry, rz, -(rot || 0)); }
    function chain(a, b, radii) {                    // мышца/кость: шары по 3D-отрезку a→b с меняющимся радиусом
      for (var k = 0, n = radii.length; k < n; k++) {
        var f = n === 1 ? 0 : k / (n - 1), r = radii[k];
        P(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, r, r * 1.25, r);
      }
    }
    // голова (лысая) и лицо
    P(0, .936, -.006, .047, .058, .054);                                      // череп
    P(0, .912, .02, .04, .05, .044);                                          // лицо
    P(0, .876, .024, .031, .022, .033);                                       // челюсть, подбородок
    P(0, .906, .066, .008, .016, .012);                                       // нос
    P(0, .93, .046, .035, .009, .012);                                        // надбровья
    S(.046, .912, -.002, .007, .016, .01);                                    // уши
    S(.03, .892, .03, .016, .014, .02);                                       // скулы
    // шея, плечи, торс
    P(0, .853, -.004, .03, .03, .029);
    S(.044, .842, -.012, .05, .02, .03, .42);                                 // трапеции
    P(0, .768, 0, .108, .068, .068);                                          // грудь
    S(.047, .773, .04, .05, .034, .03);                                       // грудные
    S(.118, .796, -.003, .04, .044, .042);                                    // дельты
    P(0, .722, -.004, .098, .07, .064);                                       // грудная клетка
    S(.07, .712, -.02, .05, .07, .05, -.1);                                   // широчайшие
    P(0, .652, .01, .08, .07, .056);                                          // живот
    P(0, .602, .004, .083, .05, .058);                                        // талия
    S(.064, .612, 0, .03, .05, .044);                                         // косые
    P(0, .542, 0, .096, .05, .062);                                           // таз
    P(0, .506, .016, .036, .026, .032);                                       // низ таза (гладко, как у манекена)
    S(.048, .526, -.032, .052, .055, .044);                                   // ягодицы
    // ноги: левая опорная (прямая), правая расслаблена
    var L = { hip: [-.05, .5, 0], knee: [-.056, .282, .008], ank: [-.06, .062, -.006] };
    var R = { hip: [.05, .5, 0], knee: [.066, .287, .03], ank: [.068, .062, 0] };
    [L, R].forEach(function (g) {
      chain(g.hip, g.knee, [.06, .058, .054, .05, .046, .042, .038]);        // бедро
      P(g.knee[0], g.knee[1], g.knee[2] + .004, .034, .034, .034);           // колено
      chain(g.knee, g.ank, [.034, .04, .042, .038, .032, .026, .022, .02]);  // икра → щиколотка
      P(g.ank[0], .028, g.ank[2] + .036, .027, .019, .058);                  // стопа
      P(g.ank[0], .03, g.ank[2] - .014, .021, .021, .021);                   // пятка
    });
    // руки свободно вдоль тела, чуть отведены
    [-1, 1].forEach(function (sd) {
      var sh = [sd * .128, .788, 0], el = [sd * .158, .62, -.012], wr = [sd * .17, .48, .01];
      chain(sh, el, [.04, .041, .038, .034, .03, .027]);                     // плечо, бицепс
      P(el[0], el[1], el[2], .026, .026, .026);                               // локоть
      chain(el, wr, [.031, .03, .027, .023, .02, .018]);                      // предплечье
      P(wr[0], .45, .012, .012, .03, .024);                                   // ладонь
      P(wr[0] + sd * .002, .412, .014, .011, .026, .02);                      // пальцы
      P(wr[0] - sd * .01, .448, .032, .008, .016, .008);                      // большой палец
    });
    // красные частицы — как «тлеющие» участки: плечо и рука с одной стороны, голени
    var embers = [[.12, .79, 0, .075], [.15, .66, -.01, .05], [-.14, .7, 0, .04], [-.06, .14, .02, .06], [.068, .15, .03, .06]];
    // цвет точки: красные «тлеющие» участки; остальное — от белого до почти чёрного:
    // свет спереди-справа-сверху даёт объём, плюс россыпь тёмных частиц по всему телу
    function paint(i, p, forceRed) {
      var j = i * 3;
      if (forceRed || Math.random() < redChance(p)) { col[j] = 0.9; col[j + 1] = 0; col[j + 2] = 0.17; return; }
      var r = Math.random(), l;
      if (r < 0.09) l = 0.04 + Math.random() * 0.1;                         // почти чёрные
      else if (r < 0.2) l = 0.25 + Math.random() * 0.2;                     // графит
      else {
        l = 0.95 + p[0] * 2.2 + (p[1] - 0.55) * 0.4 + p[2] * 1.4;           // светотень: светлая сторона — белая
        l = Math.min(1, Math.max(0.42, l)) * (0.9 + Math.random() * 0.1);
      }
      col[j] = col[j + 1] = col[j + 2] = l;
    }
    function redChance(p) {
      var m = 0;
      for (var e = 0; e < embers.length; e++) {
        var E = embers[e], d = Math.hypot(p[0] - E[0], p[1] - E[1], p[2] - E[2]);
        m = Math.max(m, 0.75 * Math.max(0, 1 - d / E[3]));
      }
      return m + 0.015;
    }
    function inside(p, skip) {                       // точка внутри другой (непрозрачной) части?
      for (var k = 0; k < parts.length; k++) {
        var q = parts[k];
        if (k === skip || q[7] === "shell") continue;
        var c = Math.cos(-q[6]), s2 = Math.sin(-q[6]);
        var x = p[0] - q[0], y = p[1] - q[1], z = p[2] - q[2], lx = x * c - y * s2, ly = x * s2 + y * c;
        if ((lx * lx) / (q[3] * q[3]) + (ly * ly) / (q[4] * q[4]) + (z * z) / (q[5] * q[5]) < 0.97) return true;
      }
      return false;
    }
    var area = parts.map(function (q) { return Math.pow((Math.pow(q[3] * q[4], 1.6) + Math.pow(q[3] * q[5], 1.6) + Math.pow(q[4] * q[5], 1.6)) / 3, 1 / 1.6); });
    var asum = area.reduce(function (a, b) { return a + b; }, 0);
    var tgt = new Float32Array(N * 3), scat = new Float32Array(N * 3), pos = new Float32Array(N * 3), col = new Float32Array(N * 3), del = new Float32Array(N);
    for (var i = 0, tries = 0; i < N && tries < N * 40; tries++) {
      var r = Math.random() * asum, k = 0; while (r > area[k] && k < parts.length - 1) { r -= area[k]; k++; }
      var q = parts[k], u = Math.random() * 2 - 1, th = Math.random() * 6.283, sq = Math.sqrt(1 - u * u);
      var lx = q[3] * sq * Math.cos(th), ly = q[4] * u, lz = q[5] * sq * Math.sin(th);
      var c = Math.cos(q[6]), s1 = Math.sin(q[6]);
      var p = [q[0] + lx * c - ly * s1, q[1] + lx * s1 + ly * c, q[2] + lz];
      if (q[7] === "shell" && lz > q[5] * 0.25 && p[1] < q[1] + q[4] * 0.55) continue;  // проём капюшона спереди
      if (inside(p, k)) continue;
      tgt[i * 3] = p[0] * H; tgt[i * 3 + 1] = p[1] * H; tgt[i * 3 + 2] = p[2] * H;
      var sx = (Math.random() - 0.5) * 22; if (Math.abs(sx) < 2.8) sx = (sx < 0 ? -1 : 1) * (2.8 + Math.random() * 2); // не на пути камеры
      scat[i * 3] = sx; scat[i * 3 + 1] = Math.random() * 9 - 2; scat[i * 3 + 2] = (Math.random() - 0.2) * 26;
      paint(i, p, q[7] === "red");                                            // красное, светотень и оттенки чёрного
      del[i] = Math.random() * 0.4;
      i++;
    }
    N = i;
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("color", new T.BufferAttribute(col, 3));
    var dot = document.createElement("canvas"); dot.width = dot.height = 32;                // круглая мягкая точка вместо квадрата
    var dg = dot.getContext("2d"), dr0 = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
    dr0.addColorStop(0, "rgba(255,255,255,1)"); dr0.addColorStop(0.45, "rgba(255,255,255,.8)"); dr0.addColorStop(1, "rgba(255,255,255,0)");
    dg.fillStyle = dr0; dg.fillRect(0, 0, 32, 32);
    g.setDrawRange(0, N);
    var pts = new T.Points(g, new T.PointsMaterial({ size: o.size || 0.03, map: new T.CanvasTexture(dot), vertexColors: true, transparent: true, opacity: 0.95, blending: T.NormalBlending, depthWrite: false }));   // тёмные частицы видны поверх светлых
    pts.frustumCulled = false;
    var group = new T.Group(); group.add(pts);
    // мягкое пятно света на «полу» под ступнями — человек стоит, а не висит
    var gc = document.createElement("canvas"); gc.width = gc.height = 128;
    var gg = gc.getContext("2d"), gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,.55)"); gr.addColorStop(.35, "rgba(228,0,43,.25)"); gr.addColorStop(1, "rgba(228,0,43,0)");
    gg.fillStyle = gr; gg.fillRect(0, 0, 128, 128);
    var floorGlow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(gc), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
    floorGlow.rotation.x = -Math.PI / 2; floorGlow.scale.set(H * 0.55, H * 0.3, 1); floorGlow.position.y = 0.005; group.add(floorGlow);
    // заменить форму на точки с поверхности настоящей 3D-модели (рост = 1, ступни на 0, лицом к +z)
    var lastG = -1, lastT = -1, dirty = true;
    function setTargets(unit) {
      dirty = true;
      var M = Math.min(N, unit.length / 3);
      for (var i = 0; i < M; i++) {
        var p = [unit[i * 3], unit[i * 3 + 1], unit[i * 3 + 2]];
        tgt[i * 3] = p[0] * H; tgt[i * 3 + 1] = p[1] * H; tgt[i * 3 + 2] = p[2] * H;
        paint(i, p, false);
      }
      g.attributes.color.needsUpdate = true;
    }
    return {
      obj: group, count: N, setTargets: setTargets,
      update: function (t, gather) {
        // пересчёт только пока фигура собирается/рассыпается (и редко — для лёгкого дрейфа рассыпанных частиц)
        floorGlow.material.opacity = Math.max(0, gather - 0.5) * 2 * 0.9;      // пятно проявляется, когда фигура собрана
        if (Math.abs(gather - lastG) < 0.002 && !dirty && t - lastT < 0.25) return;
        lastG = gather; lastT = t; dirty = false;
        for (var i = 0; i < N; i++) {
          var e = Math.min(1, Math.max(0, gather * 1.4 - del[i])); e = e * e * (3 - 2 * e);
          var j = i * 3, dr = Math.sin(t * 0.3 + i) * 0.4;
          pos[j] = scat[j] + dr + (tgt[j] - scat[j] - dr) * e;
          pos[j + 1] = scat[j + 1] + (tgt[j + 1] - scat[j + 1]) * e;
          pos[j + 2] = scat[j + 2] + (tgt[j + 2] - scat[j + 2]) * e;
        }
        g.attributes.position.needsUpdate = true;
      }
    };
  }

  /* ---------- Точки с поверхности настоящей 3D-модели человека (glTF). Модель ставится в позу из своей
     анимации (clipName, кадр atTime), положение каждой вершины вычисляется с учётом скелета, затем по
     треугольникам равномерно (по площади) набирается n точек. Результат нормирован: рост 1, ступни на y = 0,
     центр по x/z в нуле. done(Float32Array | null). Нужен THREE.GLTFLoader. ---------- */
  function bakeHumanPoints(T, url, n, o, done) {
    o = o || {};
    if (!T.GLTFLoader) { done(null); return; }
    new T.GLTFLoader().load(url, function (gltf) {
      try {
        var root = gltf.scene, clips = gltf.animations || [];
        // поза: анимация с нужным именем; если её нет — модель остаётся в своей исходной позе
        var clip = T.AnimationClip.findByName(clips, o.clipName || "idle") || (o.anyClip ? clips[0] : null);
        if (clip) { var mixer = new T.AnimationMixer(root); mixer.clipAction(clip).play(); mixer.update(o.atTime || 0.6); }
        root.updateMatrixWorld(true);
        if (o.pose) { o.pose(root, T); root.updateMatrixWorld(true); }            // своя поза через кости скелета
        var pos = [], idx = [], v = new T.Vector3();
        root.traverse(function (m) {
          if (!m.isMesh || (o.skip && o.skip.test(m.name || ""))) return;      // например, «шарниры» манекена
          var geo = m.geometry, P = geo.attributes.position, base = pos.length / 3, i;
          for (i = 0; i < P.count; i++) {
            v.fromBufferAttribute(P, i);
            if (m.isSkinnedMesh) m.boneTransform(i, v);
            v.applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z);
          }
          var I = geo.index;
          if (I) for (i = 0; i < I.count; i++) idx.push(base + I.getX(i)); else for (i = 0; i < P.count; i++) idx.push(base + i);
        });
        // площади треугольников → накопленная сумма для выбора пропорционально площади
        var nt = idx.length / 3, cum = new Float64Array(nt), tot = 0;
        for (var t = 0; t < nt; t++) {
          var a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
          var ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
          var wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
          tot += 0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx); cum[t] = tot;
        }
        var out = new Float32Array(n * 3), minY = 1e9, maxY = -1e9, sx = 0, sz = 0;
        for (var k = 0; k < n; k++) {
          var r = Math.random() * tot, lo = 0, hi = nt - 1;
          while (lo < hi) { var mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
          var A = idx[lo * 3] * 3, B = idx[lo * 3 + 1] * 3, C = idx[lo * 3 + 2] * 3, p1 = Math.random(), p2 = Math.random();
          if (p1 + p2 > 1) { p1 = 1 - p1; p2 = 1 - p2; }
          for (var d = 0; d < 3; d++) out[k * 3 + d] = pos[A + d] + (pos[B + d] - pos[A + d]) * p1 + (pos[C + d] - pos[A + d]) * p2;
          minY = Math.min(minY, out[k * 3 + 1]); maxY = Math.max(maxY, out[k * 3 + 1]); sx += out[k * 3]; sz += out[k * 3 + 2];
        }
        var hgt = maxY - minY || 1; sx /= n; sz /= n;
        for (k = 0; k < n; k++) { out[k * 3] = (out[k * 3] - sx) / hgt; out[k * 3 + 1] = (out[k * 3 + 1] - minY) / hgt; out[k * 3 + 2] = (out[k * 3 + 2] - sz) / hgt; }
        done(out);
      } catch (e) { done(null); }
    }, undefined, function () { done(null); });
  }

  // повернуть кость вокруг оси в мировых координатах (с учётом повёрнутых родителей)
  function turnBone(T, bone, axis, angle) {
    if (!bone || !bone.parent) return;
    var pq = new T.Quaternion(); bone.parent.getWorldQuaternion(pq);
    var qw = new T.Quaternion().setFromAxisAngle(axis, angle);
    bone.quaternion.premultiply(pq.clone().invert().multiply(qw).multiply(pq));
    bone.updateMatrixWorld(true);
  }
  // повернуть кость так, чтобы направление from→to (в мире) стало направлением target
  function alignBone(T, bone, from, to, target) {
    if (!bone || !bone.parent) return;
    var d = new T.Vector3().subVectors(to, from).normalize();
    var qw = new T.Quaternion().setFromUnitVectors(d, target.clone().normalize());
    var pq = new T.Quaternion(); bone.parent.getWorldQuaternion(pq);
    bone.quaternion.premultiply(pq.clone().invert().multiply(qw).multiply(pq));
    bone.updateMatrixWorld(true);
  }
  // поза «руки по швам»: плечо опущено вдоль тела, предплечье и кисть выпрямлены по одной линии с плечом
  function relaxedArms(root, T) {
    var z = new T.Vector3(0, 0, 1);
    ["l", "r"].forEach(function (sd) {
      var up = root.getObjectByName("upperarm_" + sd), lo = root.getObjectByName("lowerarm_" + sd),
          hand = root.getObjectByName("hand_" + sd), mid = root.getObjectByName("middle_01_" + sd);
      if (!up || !lo || !hand) return;
      var U = new T.Vector3(), L = new T.Vector3(), H = new T.Vector3(), M = new T.Vector3();
      up.getWorldPosition(U); turnBone(T, up, z, -Math.sign(U.x || 1) * 0.56);  // опустить руку вдоль тела, с небольшим зазором до бедра
      root.updateMatrixWorld(true);
      up.getWorldPosition(U); lo.getWorldPosition(L); hand.getWorldPosition(H);
      var line = new T.Vector3().subVectors(L, U);                                // линия плеча
      alignBone(T, lo, L, H, line);                                               // разогнуть локоть
      root.updateMatrixWorld(true);
      if (mid) { hand.getWorldPosition(H); mid.getWorldPosition(M); alignBone(T, hand, H, M, line); } // кисть — по той же линии
    });
    root.updateMatrixWorld(true);
  }

  window.D3OBJ = { shootingStars: shootingStars, dsLogo: dsLogo, particleFigure: particleFigure, bakeHumanPoints: bakeHumanPoints, relaxedArms: relaxedArms };
})();

/* DASEIN STORE — уведомления вместо полос с текстом: красная падающая звезда.
   «Добавлено в корзину»: звезда вылетает от кнопки и по дуге влетает в «Корзину» в шапке —
   ссылка вспыхивает неоном, счётчик подпрыгивает, рассыпаются искры.
   Ошибка («Больше нет в наличии»): звезда срывается вниз и гаснет, кнопка вздрагивает
   и на пару секунд показывает текст ошибки вместо своей надписи. */
(function () {
  "use strict";
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var CSS = ".dstar{position:fixed;left:0;top:0;width:0;height:0;z-index:300;pointer-events:none}" +
    ".dstar i{position:absolute;right:-4px;top:-6px;width:170px;height:12px;border-radius:12px;" +
    "background:linear-gradient(90deg,rgba(228,0,43,0),rgba(228,0,43,.75) 45%,#ff1f3d 78%,#fff 97%);" +
    "filter:drop-shadow(0 0 4px #fff) drop-shadow(0 0 12px #e4002b) drop-shadow(0 0 28px #e4002b)}" +
    ".dstar b{position:absolute;left:-11px;top:-11px;width:22px;height:22px;border-radius:50%;background:#fff;" +
    "box-shadow:0 0 10px 3px #fff,0 0 26px 10px #e4002b,0 0 60px 22px rgba(228,0,43,.55)}" +
    ".dspark{position:fixed;left:0;top:0;width:7px;height:7px;margin:-3.5px 0 0 -3.5px;border-radius:50%;background:#ff1f3d;" +
    "box-shadow:0 0 10px #e4002b,0 0 3px #fff;pointer-events:none;z-index:299;animation:dspark .8s ease-out forwards}" +
    ".dspark.w{background:#fff;box-shadow:0 0 8px #fff}" +
    "@keyframes dspark{to{opacity:0;transform:translate(var(--dx,0),var(--dy,0)) scale(.2)}}" +
    ".cart-link.has-items{color:#e4002b}" +
    ".dstar-hit{animation:dhit 1.2s ease-out;color:#e4002b}" +
    "@keyframes dhit{0%{color:#fff}20%{color:#ff1f3d;text-shadow:0 0 10px #fff,0 0 24px #e4002b,0 0 46px #e4002b;transform:scale(1.18)}" +
    "100%{color:#e4002b;text-shadow:none;transform:none}}" +
    ".dshake{animation:dshake .5s ease}" +
    "@keyframes dshake{20%{transform:translateX(-7px)}40%{transform:translateX(7px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}";
  function css() {
    if (document.getElementById("dstar-css")) return;
    var st = document.createElement("style"); st.id = "dstar-css"; st.textContent = CSS; document.head.appendChild(st);
  }
  function center(el, fallback) {
    if (!el) return fallback;
    var r = el.getBoundingClientRect();
    if (!r.width && !r.height) return fallback;
    return { x: r.left + r.width / 2, y: Math.min(Math.max(r.top + r.height / 2, 30), innerHeight - 30) };
  }
  function spark(x, y, dx, dy, white) {
    var d = document.createElement("i"); d.className = "dspark" + (white ? " w" : "");
    d.style.left = x + "px"; d.style.top = y + "px"; d.style.setProperty("--dx", dx + "px"); d.style.setProperty("--dy", dy + "px");
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 750);
  }
  function burst(p, n) { for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, r = 18 + Math.random() * 36; spark(p.x, p.y, Math.cos(a) * r, Math.sin(a) * r, i % 3 === 0); } }

  // полёт по кривой path(k) (k: 0..1) с хвостом по касательной и искрами
  function flyPath(path, ms, fade, done) {
    var el = document.createElement("div"); el.className = "dstar"; el.innerHTML = "<i></i><b></b>"; document.body.appendChild(el);
    var t0 = performance.now(), lastSpark = 0, prev = path(0);
    (function step(now) {
      var k = Math.min(1, (now - t0) / ms), p = path(k), q = path(Math.min(1, k + 0.01));
      var ang = Math.atan2(q.y - p.y, q.x - p.x);
      if (k >= 0.99) ang = Math.atan2(p.y - prev.y, p.x - prev.x);
      el.style.transform = "translate(" + p.x + "px," + p.y + "px) rotate(" + ang + "rad)";
      if (fade) el.style.opacity = String(1 - k);
      if (now - lastSpark > 22) { lastSpark = now; spark(p.x, p.y, (Math.random() - 0.5) * 18, 6 + Math.random() * 18, Math.random() < 0.35); }
      prev = p;
      if (k < 1) requestAnimationFrame(step); else { el.remove(); if (done) done(); }
    })(t0);
  }
  function ease(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  // путь в корзину: кубическая кривая «взлёт → пикирование» + мёртвая петля в середине
  function cartPath(from, to) {
    var dir = to.x >= from.x ? 1 : -1, R = Math.min(70, Math.max(40, innerWidth * 0.04));
    var c1 = { x: from.x - dir * 160, y: from.y - 260 }, c2 = { x: to.x - dir * 320, y: to.y + 220 };
    return function (k) {
      var e = ease(k), u = 1 - e;
      var x = u * u * u * from.x + 3 * u * u * e * c1.x + 3 * u * e * e * c2.x + e * e * e * to.x;
      var y = u * u * u * from.y + 3 * u * u * e * c1.y + 3 * u * e * e * c2.y + e * e * e * to.y;
      var s = (e - 0.38) / 0.3;                                   // петля на участке 38–68% пути
      if (s > 0 && s < 1) { var a = s * Math.PI * 2; x += dir * R * Math.sin(a); y -= R * (1 - Math.cos(a)); }
      return { x: x, y: y };
    };
  }
  function fly(from, to, cx, cy, ms, fade, done) {             // простая дуга — для «сорвавшейся» звезды
    flyPath(function (k) {
      var u = 1 - k; return { x: u * u * from.x + 2 * u * k * cx + k * k * to.x, y: u * u * from.y + 2 * u * k * cy + k * k * to.y };
    }, ms, fade, done);
  }

  function notify(cat, msg, fromEl, cartEl) {
    css();
    var ok = cat !== "err", btn = fromEl;
    var from = center(fromEl, { x: innerWidth / 2, y: innerHeight - 60 });
    if (ok) {
      var to = center(cartEl, { x: innerWidth - 40, y: 30 });
      var hit = function () {
        burst(to, 16);
        if (cartEl) { cartEl.classList.remove("dstar-hit"); void cartEl.offsetWidth; cartEl.classList.add("dstar-hit", "has-items"); }
      };
      if (still) { hit(); return; }
      flyPath(cartPath(from, to), 1500, false, hit);
    } else {
      var side = Math.random() < 0.5 ? -1 : 1;
      if (!still) fly(from, { x: from.x + side * 90, y: from.y + 220 }, from.x + side * 40, from.y - 90, 800, true, null);
      if (btn) {
        btn.classList.remove("dshake"); void btn.offsetWidth; btn.classList.add("dshake");
        var old = btn.textContent; btn.textContent = msg;
        setTimeout(function () { btn.textContent = old; btn.classList.remove("dshake"); }, 2600);
      }
    }
  }
  window.D3FX = { notify: notify };

  // страницы магазина (дизайн 3d): сообщения сервера лежат скрытыми в .flashes — показываем их звездой
  function auto() {
    var list = document.querySelectorAll(".d3 .flashes .flash");
    if (!list.length) return;
    var last = list[list.length - 1], cat = last.classList.contains("err") ? "err" : "ok";
    var from = null, prio = [".ip-buy .cta", ".fm .cta", ".pay .cta"];   // по приоритету: «В корзину», «Оформить заказ», оплата
    for (var i = 0; i < prio.length && !from; i++) from = document.querySelector(prio[i]);
    setTimeout(function () { notify(cat, last.textContent.trim(), from, document.querySelector(".cart-link")); }, 450);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", auto); else auto();
})();
