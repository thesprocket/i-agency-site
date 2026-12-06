/* Демо-режим кейса I-agency: сайт Clutch Time без сервера.
   Запросы к /api/* получают демонстрационные данные, вход через Steam и оплата отключены.
   Ники и цифры ниже вымышленные. */
(function () {
  var BACK = "/work";
  var nicks = ["Frostbite","s1lent","Kakashi","NoScope","Vortex","Raven","b1t","Lynx","Shadow","Pulse","Ghostik","m0rph","Blaze","Zenit","Kraken","Arrow","Nomad","Viper","Echo","Atlas","Cobra","Drift","Falcon","Granit","Hex","Ion","Jinx","Karma","Luna","Mirage"];
  function rnd(seed) { var x = Math.sin(seed) * 10000; return x - Math.floor(x); }
  var now = Date.now();
  var rating = nicks.map(function (n, i) {
    var kills = Math.round(4200 - i * 120 - rnd(i) * 80), deaths = Math.round(kills / (2.1 - i * 0.04));
    var hs = Math.round(kills * (0.38 + rnd(i + 7) * 0.2));
    return { steamid64: String(76561198000000000 + i), name: n, kills: kills, deaths: deaths, headshots: hs,
      kd: Math.round((kills / deaths) * 100) / 100, hs_percent: Math.round(hs * 100 / kills),
      playtime_hours: Math.round((180 - i * 4) * 10) / 10, last_seen: new Date(now - i * 3600e3).toISOString() };
  });
  var monitorPlayers = nicks.slice(0, 14).map(function (n, i) {
    var k = Math.round(rnd(i + 3) * 22), d = Math.round(rnd(i + 9) * 15) + 1;
    return { name: n, team: i % 2 ? "T" : "CT", kills: k, deaths: d, assists: Math.round(rnd(i) * 6),
      kd: Math.round(k / d * 100) / 100, hs_percent: Math.round(30 + rnd(i + 1) * 40), mvps: Math.round(rnd(i + 2) * 4),
      score: k * 2 + Math.round(rnd(i) * 10), alive: rnd(i + 5) > 0.3, health: Math.round(20 + rnd(i + 6) * 80), ping: Math.round(15 + rnd(i + 4) * 60) };
  });
  var feed = {
    online: nicks.slice(0, 8).map(function (n, i) { return { avatar: null, text: "<b>" + n + "</b> · RandomEvents · " + (i % 2 ? "террористы" : "спецназ"), time: "в игре" }; }),
    today: nicks.slice(8, 18).map(function (n, i) { return { avatar: null, text: "<b>" + n + "</b> · RandomEvents", time: (i + 1) * 17 + " мин назад" }; }),
    purchases: ["VIP · 30 дней","Premium · Навсегда","Sponsor · 30 дней","VIP · Навсегда","Модель Neptune"].map(function (t, i) { return { avatar: null, text: "<b>" + nicks[i * 3] + "</b> купил " + t, time: (i + 1) * 2 + " ч назад" }; })
  };
  var routes = {
    "/api/online": function () { return { count: 23 }; },
    "/api/modes": function () { return { items: [
      { id: "randomevents", title: "Random Events", subtitle: "Случайное событие каждый раунд", status: "online", image: "/cases/clutch-time/static/images/covers/mode-randomevents.webp", icon: "dice", servers: 1, players: 23 },
      { id: "soon-1", title: "Coming soon", subtitle: "Новый режим в разработке", status: "soon", icon: "lock" },
      { id: "soon-2", title: "Coming soon", subtitle: "Новый режим в разработке", status: "soon", icon: "lock" },
      { id: "soon-3", title: "Coming soon", subtitle: "Новый режим в разработке", status: "soon", icon: "lock" } ] }; },
    "/api/banners": function () { return { items: [
      { title: "", image: "/cases/clutch-time/static/images/open-now.webp", image_mobile: "/cases/clutch-time/static/images/open-now-mobile.webp", link: "#servers", button: "К серверам" },
      { title: "", image: "/cases/clutch-time/static/images/opening-banner.webp", image_mobile: "/cases/clutch-time/static/images/opening-banner-mobile.webp", link: null },
      { title: "", image: "/cases/clutch-time/static/images/platform-banner.webp", image_mobile: "/cases/clutch-time/static/images/platform-banner-mobile.webp", link: null } ] }; },
    "/api/donors": function () { return { items: nicks.slice(0, 10).map(function (n, i) { return { name: n, avatar: null, rank: i + 1, spent: 5200 - i * 430, best_purchase: i % 2 ? "VIP · Навсегда" : "Premium · 30 дней", best_price: 1500 - i * 90 }; }) }; },
    "/api/stats": function () { return { total_players: 4812, players_week: 1290, players_today: 341, vip_players: 87, total_banned: 64, total_muted: 19 }; },
    "/api/promo": function () { return { title: null, description: null, link: null, image: null }; },
    "/api/feed": function (u) { return { items: feed[u.searchParams.get("type")] || [] }; },
    "/api/servers": function () { return { items: [
      { id: "randomevents", name: "RandomEvents", status: "online", mode: "Случайные события каждый раунд", map: "de_mirage", ip: "demo.clutch-time:27015", players: 23, max_players: 32,
        live: { online: true, idle: false, hostname: "Clutch Time | RandomEvents", map: "de_mirage", players: 23, bots: 2, max_players: 32, address: "demo.clutch-time:27015" } },
      { id: "soon-1", name: "Coming soon", status: "soon" }, { id: "soon-2", name: "Coming soon", status: "soon" }, { id: "soon-3", name: "Coming soon", status: "soon" } ] }; },
    "/api/bans": function () { return { items: ["Использование читов","Оскорбления игроков","Обход бана","Багоюз","Реклама сторонних проектов"].map(function (r, i) {
      return { player: "Player_" + (481 + i * 37), reason: r, admin: ["Raven","Atlas","Echo"][i % 3], date: new Date(now - i * 86400e3 * 2).toLocaleDateString("ru-RU"), duration: i % 2 ? "Навсегда" : "до " + new Date(now + (i + 3) * 86400e3).toLocaleDateString("ru-RU") }; }) }; },
    "/api/rating": function () { return { items: rating }; },
    "/api/me": function () { return { authenticated: false }; },
    "/api/profile": function () { return [{ authenticated: false }, 401]; },
    "/api/notifications": function () { return { items: [] }; },
    "/api/reports/my": function () { return { authenticated: false, items: [] }; },
    "/api/models/shop": function () { return { items: [] }; },
    "/api/models/inventory": function () { return { authenticated: false, items: [] }; },
    "/api/players/search": function () { return { items: [] }; },
    "/api/cs2/stats": function () { return { server: { id: "randomevents", hostname: "Clutch Time | RandomEvents", map: "de_mirage", humans_online: 14, bots_online: 2, max_players: 32,
      rounds_played: 11, phase: "first_half", warmup: false, tick_rate: 64, uptime_seconds: 52310, teams: [{ name: "CT", score: 7 }, { name: "T", score: 5 }] }, players: monitorPlayers }; }
  };
  var realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = new URL(typeof input === "string" ? input : input.url, location.href);
    if (url.origin === location.origin && (url.pathname.indexOf("/api/") === 0 || url.pathname.indexOf("/auth/") === 0 || url.pathname.indexOf("/payment") === 0)) {
      var h = routes[url.pathname];
      var res = h ? h(url) : { ok: false, demo: true, error: "Демо-версия: действие недоступно" };
      var status = 200;
      if (Array.isArray(res)) { status = res[1]; res = res[0]; }
      if (!h || (init && init.method && init.method !== "GET")) { toast("Это демо-версия сайта: вход, покупки и оплата отключены."); status = h ? status : 403; }
      return new Promise(function (ok) { setTimeout(function () { ok(new Response(JSON.stringify(res), { status: status, headers: { "Content-Type": "application/json" } })); }, 180); });
    }
    return realFetch(input, init);
  };
  function toast(text) {
    var el = document.getElementById("ia-demo-toast");
    if (!el) {
      el = document.createElement("div"); el.id = "ia-demo-toast";
      var s = el.style; s.position = "fixed"; s.left = "50%"; s.bottom = "88px"; s.transform = "translateX(-50%)"; s.zIndex = "99999";
      s.padding = "12px 18px"; s.borderRadius = "12px"; s.background = "rgba(15,20,25,.92)"; s.color = "#fff"; s.font = "500 14px/1.4 system-ui, sans-serif";
      s.boxShadow = "0 10px 30px rgba(0,0,0,.35)"; s.maxWidth = "90vw"; s.textAlign = "center"; s.transition = "opacity .3s";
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
  // Плашка «Демо · назад к кейсам I-agency»
  document.addEventListener("DOMContentLoaded", function () {
    var b = document.createElement("a"); b.href = BACK; b.textContent = "← I-agency · демо-версия";
    var s = b.style; s.position = "fixed"; s.left = "16px"; s.bottom = "16px"; s.zIndex = "99998"; s.padding = "10px 16px"; s.borderRadius = "999px";
    s.background = "#e9ecef"; s.color = "#0f1419"; s.font = "600 13px/1 system-ui, sans-serif"; s.textDecoration = "none"; s.boxShadow = "0 6px 20px rgba(0,0,0,.3)";
    document.body.appendChild(b);
  });
})();
