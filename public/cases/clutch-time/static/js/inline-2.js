
    /* Переход к разделу правил без смены вкладки сайта (хэш #rules остаётся) */
    document.addEventListener("click", function (e) {
      var link = e.target.closest("[data-rules-jump]");
      if (!link) return;
      e.preventDefault();
      var el = document.getElementById(link.dataset.rulesJump);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  