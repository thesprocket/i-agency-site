/*!
 * I-agency Analytics — лёгкий трекер для сайтов заказчиков (~2 КБ после сжатия).
 * Подключение одной строкой (ключ проекта выдаётся в админке при сдаче сайта):
 *   <script defer src="https://i-agency-web.ru/t.js" data-key="ia_..."></script>
 * В Next.js: <Script src="https://i-agency-web.ru/t.js" data-key={process.env.NEXT_PUBLIC_ANALYTICS_KEY} />
 *
 * Что собирает: просмотры страниц (в том числе переходы без перезагрузки), время на странице,
 * источник перехода и UTM-метки, размер экрана, язык и часовой пояс браузера, цели:
 * отправка форм, клики по телефону, почте, Telegram, WhatsApp, VK, и свои цели — window.iaTrack("имя").
 * Без cookie и без сторонних сервисов: посетитель — случайный id в localStorage. Учитывает Do Not Track.
 */
(function () {
  "use strict";
  var d = document, w = window, nav = navigator, loc = location;
  var me = d.currentScript || d.querySelector("script[data-key][src*='t.js']");
  if (!me || w.__iaT) return;
  w.__iaT = 1;
  var key = me.getAttribute("data-key");
  if (!key || nav.doNotTrack === "1" || w.doNotTrack === "1" || nav.webdriver) return;
  var endpoint = me.getAttribute("data-endpoint") || new URL(me.src, loc.href).origin + "/api/collect";

  function rid() {
    var a = new Uint8Array(12), s = "";
    (w.crypto || w.msCrypto).getRandomValues(a);
    for (var i = 0; i < a.length; i++) s += ("0" + a[i].toString(16)).slice(-2);
    return s;
  }
  function store(name, fn) {
    try { return fn(w.localStorage, name); } catch (e) { return null; }
  }
  var vid = store("ia_vid", function (ls, n) { var v = ls.getItem(n); if (!v) { v = rid(); ls.setItem(n, v); } return v; }) || rid();

  // Сессия: новая после 30 минут бездействия.
  var SESSION_MS = 30 * 60 * 1000;
  function sid() {
    var now = Date.now();
    var cur = store("ia_sid", function (ls, n) { try { return JSON.parse(ls.getItem(n) || "null"); } catch (e) { return null; } });
    var fresh = !cur || now - cur.t > SESSION_MS;
    var id = fresh ? rid() : cur.id;
    store("ia_sid", function (ls, n) { ls.setItem(n, JSON.stringify({ id: id, t: now })); });
    return { id: id, fresh: fresh };
  }

  function send(data) {
    if (w.__iaOff) return; // выключатель: сайт ставит его, если посетитель отказался от статистики
    data.k = key;
    data.v = vid;
    data.s = data.s || sid().id;
    var body = JSON.stringify(data);
    if (nav.sendBeacon && nav.sendBeacon(endpoint, new Blob([body], { type: "text/plain" }))) return;
    try { fetch(endpoint, { method: "POST", body: body, keepalive: true, headers: { "Content-Type": "text/plain" } }); } catch (e) {}
  }

  function utm() {
    var p = new URLSearchParams(loc.search), o = {}, has = false;
    ["source", "medium", "campaign", "term", "content"].forEach(function (k) {
      var v = p.get("utm_" + k);
      if (v) { o[k] = v; has = true; }
    });
    return has ? o : null;
  }

  // Время на странице считается только пока вкладка видна.
  var pv = null, visibleSince = 0, engaged = 0, lastPath = null;
  function flush() {
    if (!pv) return;
    if (visibleSince) { engaged += Date.now() - visibleSince; visibleSince = d.visibilityState === "visible" ? Date.now() : 0; }
    if (engaged > 0) send({ t: "leave", p: pv, d: engaged });
  }
  function pageview() {
    var path = loc.pathname + loc.search.replace(/([?&])utm_[^&]*/g, "$1").replace(/[?&]+$/, "");
    if (path === lastPath) return;
    flush();
    lastPath = path;
    var s = sid();
    var ref = "";
    try { if (d.referrer && new URL(d.referrer).host !== loc.host) ref = d.referrer; } catch (e) {}
    pv = rid();
    engaged = 0;
    visibleSince = d.visibilityState === "visible" ? Date.now() : 0;
    var u = utm();
    send({
      t: "pv", p: pv, s: s.id, u: path,
      r: s.fresh || u ? ref : "",
      q: u || undefined,
      l: nav.language || "",
      z: (w.Intl && Intl.DateTimeFormat().resolvedOptions().timeZone) || "",
      w: w.screen ? screen.width : 0
    });
  }

  function goal(name, label) {
    send({ t: "goal", g: String(name).slice(0, 60), gl: label ? String(label).slice(0, 120) : "", u: loc.pathname });
  }
  w.iaTrack = goal;

  // Переходы без перезагрузки (SPA, Next.js).
  ["pushState", "replaceState"].forEach(function (m) {
    var orig = history[m];
    history[m] = function () { var r = orig.apply(this, arguments); setTimeout(pageview, 0); return r; };
  });
  w.addEventListener("popstate", pageview);

  d.addEventListener("visibilitychange", function () {
    if (d.visibilityState === "hidden") flush();
    else visibleSince = Date.now();
  });
  w.addEventListener("pagehide", flush);

  // Цели: клики по контактам и отправка форм.
  d.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var h = a.getAttribute("href") || "";
    if (/^tel:/i.test(h)) goal("click_phone", h.slice(4));
    else if (/^mailto:/i.test(h)) goal("click_email", h.slice(7).split("?")[0]);
    else if (/(\/\/|\.)(t\.me|telegram\.me)\//i.test(h) || /^tg:/i.test(h)) goal("click_telegram", h);
    else if (/(wa\.me|whatsapp\.com)/i.test(h)) goal("click_whatsapp", h);
    else if (/\/\/(vk\.com|vk\.me)\//i.test(h)) goal("click_vk", h);
  }, true);
  d.addEventListener("submit", function (e) {
    var f = e.target;
    goal("form_submit", (f && (f.getAttribute("name") || f.id || f.getAttribute("action"))) || loc.pathname);
  }, true);

  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", pageview);
  else pageview();
})();
