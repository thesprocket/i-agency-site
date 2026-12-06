/* DASEIN STORE — иммерсивный дизайн: появление блоков, параллакс, шапка, точки галереи.
   Сайт работает и без этого файла: корзина и заказ — обычные HTML-формы. */
(function () {
  "use strict";
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Появление блоков при прокрутке
  var items = document.querySelectorAll("[data-reveal]");
  if (still || !("IntersectionObserver" in window)) {
    for (var i = 0; i < items.length; i++) items[i].classList.add("in");
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    for (var j = 0; j < items.length; j++) io.observe(items[j]);
  }

  // Шапка становится плотной после начала прокрутки; параллакс фото на первом экране
  var top = document.querySelector("[data-top]");
  var media = still ? null : document.querySelector("[data-parallax]");
  var ticking = false;
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (top) top.classList.toggle("solid", y > (document.body.classList.contains("im-home") ? window.innerHeight * 0.6 : 8));
    if (media && y < window.innerHeight * 1.2) media.style.transform = "translate3d(0," + (y * 0.32).toFixed(1) + "px,0)";
    ticking = false;
  }
  window.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();

  // Точки под галереей товара следуют за свайпом
  var track = document.querySelector("[data-gallery]");
  var dots = document.querySelectorAll(".ig-dots i");
  if (track && dots.length) {
    track.addEventListener("scroll", function () {
      var n = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      for (var k = 0; k < dots.length; k++) dots[k].classList.toggle("on", k === n);
    }, { passive: true });
  }
})();
