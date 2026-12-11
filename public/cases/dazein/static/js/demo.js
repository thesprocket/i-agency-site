/* Демо-режим кейса I-agency: магазин работает без сервера, корзина, избранное, поиск и заказ отключены. */
(function () {
  "use strict";
  var BASE = "/cases/dazein/";
  function toast(text) {
    var t = document.getElementById("demo-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "demo-toast";
      t.setAttribute("role", "status");
      t.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483646;" +
        "max-width:min(92vw,460px);padding:12px 18px;background:#111;color:#fff;" +
        "font:600 14px/1.4 Manrope,system-ui,sans-serif;text-align:center;border:1px solid rgba(255,255,255,.18);" +
        "box-shadow:0 10px 30px rgba(0,0,0,.35);transition:opacity .3s;opacity:0;pointer-events:none";
      document.body.appendChild(t);
    }
    t.textContent = text;
    t.style.opacity = "1";
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.style.opacity = "0"; }, 3200);
  }

  /* Раньше drop.js (он уважает defaultPrevented): форма никуда не уходит. */
  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (!f || !f.getAttribute) return;
    e.preventDefault();
    var action = f.getAttribute("action") || "";
    if (f.hasAttribute("data-demo-form")) {
      if (f.classList.contains("card-fav") || /В избранн/.test(f.textContent)) toast("Демо-версия: избранное не сохраняется");
      else toast("Это демо-версия магазина: корзина и оформление заказа отключены");
      return;
    }
    if (/cart\.html/.test(action)) { toast("Демо-версия: промокоды отключены"); return; }
    toast("Демо-версия: поиск и фильтры показывают весь каталог");
    setTimeout(function () { location.href = BASE + "catalog.html"; }, 900);
  }, true);

  function badge() {
    var a = document.createElement("a");
    a.href = "/work";
    a.textContent = "← I-agency · демо-версия";
    a.style.cssText = "position:fixed;left:14px;bottom:14px;z-index:2147483647;padding:8px 14px;border-radius:999px;" +
      "background:#fff;color:#111;font:600 12px/1.2 Manrope,system-ui,sans-serif;text-decoration:none;" +
      "box-shadow:0 6px 20px rgba(0,0,0,.3);letter-spacing:.02em";
    document.body.appendChild(a);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", badge); else badge();
})();
