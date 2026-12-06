
    /* Облегчённый режим только для Android: там размытие и анимации сильно тормозят.
       Для проверки можно открыть сайт с ?lite=1 (включить) или ?lite=0 (выключить). */
    (function () {
      var q = location.search.match(/[?&]lite=([01])/);
      var ua = navigator.userAgent || "";
      var platform = (navigator.userAgentData && navigator.userAgentData.platform) || "";
      var android = /Android/i.test(ua) || /Android/i.test(platform);
      if (q ? q[1] === "1" : android) document.documentElement.classList.add("lite");
    })();
  