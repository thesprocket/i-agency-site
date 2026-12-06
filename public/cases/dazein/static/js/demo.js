/* Демо-режим кейса I-agency: сайт работает без сервера, заказы и оплата отключены. */
(function () {
  "use strict";
  var MSG = "Это демо-версия магазина: корзина и оформление заказа отключены";
  function toast(text) {
    var t = document.getElementById("demo-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "demo-toast";
      t.setAttribute("role", "status");
      t.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483646;" +
        "max-width:min(92vw,460px);padding:12px 18px;border-radius:12px;background:rgba(18,18,18,.92);color:#fff;" +
        "font:500 14px/1.4 Inter,system-ui,sans-serif;text-align:center;border:1px solid rgba(255,255,255,.15);" +
        "box-shadow:0 10px 30px rgba(0,0,0,.35);transition:opacity .3s;opacity:0;pointer-events:none";
      document.body.appendChild(t);
    }
    t.textContent = text;
    t.style.opacity = "1";
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.style.opacity = "0"; }, 3200);
  }
  window.__demoToast = toast;

  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (!f || !f.matches) return;
    if (f.hasAttribute("data-demo-form")) {
      e.preventDefault();
      var btn = e.submitter || f.querySelector("button,[type=submit]");
      if (/\/fav\//.test(f.getAttribute("data-orig") || "") || f.classList.contains("favform")) {
        toast("Демо-версия: избранное не сохраняется");
      } else {
        if (window.D3FX && /cart/.test(f.action)) {
          try { window.D3FX.notify("ok", "", btn, document.querySelector(".cart-link")); } catch (err) {}
        }
        toast(MSG);
      }
      return;
    }
    if (f.method.toLowerCase() === "get" && /search|catalog/.test(f.action)) {
      e.preventDefault();
      toast("Демо-версия: поиск и фильтры показывают весь каталог");
      setTimeout(function () { location.href = f.action.split("#")[0].replace(/search\.html$/, "catalog.html"); }, 900);
    }
  }, true);

  function badge() {
    var a = document.createElement("a");
    a.href = "/work";
    a.textContent = "← I-agency · демо-версия";
    a.style.cssText = "position:fixed;left:14px;bottom:14px;z-index:2147483647;padding:8px 14px;border-radius:999px;" +
      "background:#fff;color:#111;font:600 12px/1.2 Inter,system-ui,sans-serif;text-decoration:none;" +
      "box-shadow:0 6px 20px rgba(0,0,0,.3);letter-spacing:.02em";
    document.body.appendChild(a);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", badge); else badge();
})();
