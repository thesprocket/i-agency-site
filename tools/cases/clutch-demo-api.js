/* Демо-режим кейса I-agency: сайт Clutch Time без сервера.
   Запросы к /api/* получают демонстрационные данные (примеры из demo_data.py проекта), вход через Steam и оплата отключены.
   Ники, суммы и наказания вымышленные. */
(function () {
  var BACK = "/work";
  var BUILT = __BUILT__;
  var DATA = __DATA__;

  /* Даты в примерах сдвигаются на время, прошедшее со сборки копии: «был в сети час назад» не превращается в «месяц назад». */
  var shift = Date.now() - BUILT;
  var ISO = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/;
  function fresh(v) {
    if (typeof v === "string") {
      if (!ISO.test(v)) return v;
      var t = Date.parse(v.replace(" ", "T"));
      if (isNaN(t)) return v;
      var d = new Date(t + shift).toISOString();
      return /Z|[+-]\d{2}:?\d{2}$/.test(v) ? d : d.slice(0, v.length).replace("T", v.charAt(10));
    }
    if (Array.isArray(v)) return v.map(fresh);
    if (v && typeof v === "object") { var o = {}; for (var k in v) o[k] = fresh(v[k]); return o; }
    return v;
  }

  var guest = {
    "/api/me": [{ authenticated: false }, 200],
    "/api/profile": [{ authenticated: false }, 401],
    "/api/notifications": [{ items: [] }, 200],
    "/api/reports/my": [{ authenticated: false, items: [] }, 200],
    "/api/models/shop": [{ items: [] }, 200],
    "/api/models/inventory": [{ authenticated: false, items: [] }, 200],
    "/api/players/search": [{ items: [] }, 200]
  };

  function answer(url) {
    var full = url.pathname + url.search;
    if (DATA[full]) return [fresh(DATA[full]), 200];
    for (var key in DATA) if (key.split("?")[0] === url.pathname) return [fresh(DATA[key]), 200];
    return guest[url.pathname] || null;
  }

  var realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = new URL(typeof input === "string" ? input : input.url, location.href);
    var p = url.pathname;
    if (url.origin === location.origin && (p.indexOf("/api/") === 0 || p.indexOf("/auth/") === 0 || p.indexOf("/payment") === 0)) {
      var write = init && init.method && init.method.toUpperCase() !== "GET";
      var res = write ? null : answer(url);
      if (!res) {
        toast("Это демо-версия сайта: вход, покупки и оплата отключены.");
        res = [{ ok: false, demo: true, error: "Демо-версия: действие недоступно" }, 403];
      }
      return new Promise(function (ok) {
        setTimeout(function () { ok(new Response(JSON.stringify(res[0]), { status: res[1], headers: { "Content-Type": "application/json" } })); }, 180);
      });
    }
    return realFetch(input, init);
  };

  function toast(text) {
    var el = document.getElementById("ia-demo-toast");
    if (!el) {
      el = document.createElement("div"); el.id = "ia-demo-toast"; el.setAttribute("role", "status");
      var s = el.style; s.position = "fixed"; s.left = "50%"; s.bottom = "88px"; s.transform = "translateX(-50%)"; s.zIndex = "99999";
      s.padding = "12px 18px"; s.borderRadius = "12px"; s.background = "rgba(15,20,25,.92)"; s.color = "#fff"; s.font = "500 14px/1.4 system-ui, sans-serif";
      s.boxShadow = "0 10px 30px rgba(0,0,0,.35)"; s.maxWidth = "90vw"; s.textAlign = "center"; s.transition = "opacity .3s"; s.pointerEvents = "none";
      document.body.appendChild(el);
    }
    el.textContent = text; el.style.opacity = "1"; clearTimeout(el._t); el._t = setTimeout(function () { el.style.opacity = "0"; }, 2600);
  }
  window.__demoLogin = function () { toast("Это демо-версия сайта: вход через Steam отключён."); };
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-demo-login]");
    if (a) { e.preventDefault(); window.__demoLogin(); }
  }, true);
  document.addEventListener("submit", function (e) { e.preventDefault(); toast("Это демо-версия сайта: отправка форм отключена."); }, true);

  /* Плашка «назад к кейсам I-agency» */
  document.addEventListener("DOMContentLoaded", function () {
    var b = document.createElement("a"); b.href = BACK; b.textContent = "← I-agency · демо-версия";
    var s = b.style; s.position = "fixed"; s.left = "16px"; s.bottom = "16px"; s.zIndex = "99998"; s.padding = "10px 16px"; s.borderRadius = "999px";
    s.background = "#e9ecef"; s.color = "#0f1419"; s.font = "600 13px/1 system-ui, sans-serif"; s.textDecoration = "none"; s.boxShadow = "0 6px 20px rgba(0,0,0,.3)";
    document.body.appendChild(b);
  });
})();
