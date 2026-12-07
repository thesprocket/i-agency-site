(function () {
  "use strict";

  const API = {
    online: "/api/online",
    modes: "/api/modes",
    banners: "/api/banners",
    donors: (period) => `/api/donors?period=${period}`,
    stats: "/api/stats",
    promo: "/api/promo",
    feed: (type) => `/api/feed?type=${type}`,
    servers: "/api/servers",
    bans: "/api/bans",
    rating: "/api/rating",
    profile: "/api/profile",
  };

  /* ===== Helpers ===== */
  // Заглушка-аватар: первая буква ника на фиолетовом фоне
  function avatarPlaceholder(name) {
    const letter = (String(name || "?").trim()[0] || "?").toUpperCase()
      .replace(/[&<>"']/g, "");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#a855f7"/><stop offset="1" stop-color="#4c1d95"/>
      </linearGradient></defs>
      <rect width="64" height="64" fill="url(#g)"/>
      <text x="32" y="42" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif"
        font-size="28" font-weight="700" fill="#fff">${letter}</text></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  // Ставит аватар Steam, а если его нет или он не загрузился — заглушку
  function setAvatar(img, url, name) {
    if (!img) return;
    const fallback = avatarPlaceholder(name);
    img.onerror = () => {
      img.onerror = null;
      img.src = fallback;
    };
    img.referrerPolicy = "no-referrer";
    img.src = url || fallback;
    img.alt = name || "";
  }

  // Монетка — валюта сервера
  const COIN = '<img class="coin" src="/cases/clutch-time/static/images/coin.png" alt="" aria-hidden="true">';

  async function fetchJSON(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function emptyHTML(message) {
    return `<div class="empty-state"><span>${message || "Нет данных"}</span></div>`;
  }

  function loadingHTML() {
    return `<div class="loading-state"><div class="spinner"></div><span>Загрузка...</span></div>`;
  }

  function setContainer(id, html) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  /* ===== Navigation ===== */
  const navItems = document.querySelectorAll(".nav-item[data-page]");
  const pages = document.querySelectorAll(".page[data-page]");
  const sidebar = document.getElementById("sidebar");
  const sidebarToggle = document.getElementById("sidebarToggle");

  function isMobileMenu() {
    return window.matchMedia("(max-width: 700px)").matches;
  }

  const sidebarBackdrop = document.getElementById("sidebarBackdrop");

  /* ===== Мобильные «слои»: меню и окна ===== */
  // Блокируем прокрутку страницы под открытым меню/окном
  function syncScrollLock() {
    const locked =
      (isMobileMenu() && sidebar?.classList.contains("open")) ||
      document.querySelector(".modal-overlay.open:not(.closing)") !== null;
    document.body.classList.toggle("no-scroll", locked);
  }

  // Кнопка «Назад» на Android закрывает открытое меню/окно, а не уходит со страницы
  function pushOverlayState() {
    if (!isMobileMenu()) return;
    if (!history.state || !history.state.overlay) {
      history.pushState({ overlay: true }, "");
    }
  }

  function popOverlayState() {
    if (history.state && history.state.overlay) history.back();
  }

  function setSidebarState(open, fromHistory) {
    if (!sidebar || !sidebarToggle) return;
    const mobile = isMobileMenu();
    const wasOpen = sidebar.classList.contains(mobile ? "open" : "expanded");
    sidebar.classList.toggle(mobile ? "open" : "expanded", open);
    sidebarBackdrop?.classList.toggle("visible", mobile && open);
    sidebarToggle.setAttribute("aria-expanded", String(open));
    sidebarToggle.setAttribute("aria-label", open ? "Скрыть меню" : "Открыть меню");
    syncScrollLock();
    if (mobile && open && !wasOpen) pushOverlayState();
    if (mobile && !open && wasOpen && !fromHistory) popOverlayState();
  }

  sidebarBackdrop?.addEventListener("click", () => setSidebarState(false));

  sidebarToggle?.addEventListener("click", () => {
    const activeClass = isMobileMenu() ? "open" : "expanded";
    setSidebarState(!sidebar?.classList.contains(activeClass));
  });

  // На компьютере: раскрытое меню сворачивается по клику в любом месте правее него
  document.addEventListener("click", (e) => {
    if (isMobileMenu() || !sidebar?.classList.contains("expanded")) return;
    if (e.target.closest("#sidebar") || e.target.closest("#sidebarToggle")) return;
    setSidebarState(false);
  });

  function navigateTo(pageId) {
    navItems.forEach((item) => {
      item.classList.toggle("active", item.dataset.page === pageId);
    });
    pages.forEach((page) => {
      page.classList.toggle("active", page.dataset.page === pageId);
    });
    window.location.hash = pageId;
    loadPageData(pageId);
    if (typeof startCarouselAutoplay === "function") startCarouselAutoplay();
    if (pageId !== "stats" && typeof stopMonitor === "function") stopMonitor();
  }

  navItems.forEach((item) => {
    item.addEventListener("click", () => {
      const pageId = item.dataset.page;
      if (isMobileMenu()) {
        // Заменяем запись меню в истории на новую страницу, чтобы «Назад» не упиралось в меню
        if (history.state && history.state.overlay) {
          history.replaceState(null, "", "#" + pageId);
        }
        setSidebarState(false, true);
      }
      navigateTo(pageId);
      window.scrollTo({ top: 0 });
    });
  });

  window.addEventListener("resize", () => {
    if (!isMobileMenu()) {
      sidebar?.classList.remove("open");
      sidebarBackdrop?.classList.remove("visible");
    } else {
      sidebar?.classList.remove("expanded");
    }
    syncScrollLock();
  });

  window.addEventListener("hashchange", () => {
    const pageId = window.location.hash.replace("#", "");
    if (pageId && document.getElementById("page-" + pageId)) {
      navigateTo(pageId);
      window.scrollTo({ top: 0 }); // переход из подвала — к началу раздела
    }
  });

  /* ===== Modals ===== */
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("closing");
    if (el.classList.contains("open")) return;
    el.classList.add("open");
    syncScrollLock();
    pushOverlayState();
  }

  function closeModal(id, fromHistory) {
    const el = document.getElementById(id);
    if (!el || !el.classList.contains("open") || el.classList.contains("closing")) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      el.classList.remove("open");
    } else {
      el.classList.add("closing");
      setTimeout(() => { el.classList.remove("open", "closing"); syncScrollLock(); }, 220);
    }
    syncScrollLock();
    if (!fromHistory && !document.querySelector(".modal-overlay.open:not(.closing)")) popOverlayState();
  }

  window.addEventListener("popstate", () => {
    document.querySelectorAll(".modal-overlay.open").forEach((m) => closeModal(m.id, true));
    if (sidebar?.classList.contains("open")) setSidebarState(false, true);
  });

  document.getElementById("btnDeposit")?.addEventListener("click", () => openModal("modalDeposit"));
  document.getElementById("btnLogin")?.addEventListener("click", () => {
    window.__demoLogin();
  });

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });

  document.querySelectorAll(".modal-overlay").forEach((overlay) => {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.querySelectorAll(".modal-overlay.open").forEach((m) => closeModal(m.id));
      if (isMobileMenu() && sidebar?.classList.contains("open")) setSidebarState(false);
    }
  });

  /* ===== Deposit amounts ===== */
  const amountGrid = document.getElementById("amountGrid");
  const depositInput = document.getElementById("depositAmount");

  // Курс: 1 монета = COIN_RATE рублей (задаётся в app.py → COIN_PRICE_RUB)
  const depositModal = document.getElementById("modalDeposit");
  const COIN_RATE = Number(depositModal?.dataset.coinRate) || 2;
  // Лимит одного пополнения в рублях и в монетах
  const DEPOSIT_LIMIT_RUB = Number(depositModal?.dataset.depositLimit) || 10000;
  const MAX_COINS = Math.floor(DEPOSIT_LIMIT_RUB / COIN_RATE);
  const PAYMENTS_ENABLED = depositModal?.dataset.payments === "1";

  function updateDepositSummary() {
    const coins = Math.max(0, Math.floor(Number(depositInput?.value) || 0));
    const rub = coins * COIN_RATE;
    const fmt = (n) => n.toLocaleString("ru-RU");
    const coinsEl = document.getElementById("depositCoins");
    const rubEl = document.getElementById("depositRub");
    const payEl = document.getElementById("depositPayRub");
    if (coinsEl) coinsEl.textContent = fmt(coins);
    if (rubEl) rubEl.textContent = fmt(rub);
    if (payEl) payEl.textContent = fmt(rub);
    const agreed = document.getElementById("myCheckbox")?.checked;
    const overLimit = coins > MAX_COINS;
    const limitErr = document.getElementById("depositLimitError");
    if (limitErr) limitErr.hidden = !overLimit;
    const pay = document.getElementById("depositPay");
    if (pay) {
      pay.disabled = coins <= 0 || !agreed || overLimit;
      pay.title = !agreed ? "Отметьте согласие с пользовательским соглашением" : "";
    }
    const hint = document.getElementById("depositHint");
    if (hint) hint.hidden = Boolean(agreed) || coins <= 0 || overLimit;
    const unavailable = document.getElementById("depositUnavailable");
    if (unavailable) unavailable.hidden = true;
    // Подсвечиваем набор, если введённое число с ним совпадает
    amountGrid?.querySelectorAll(".amount-btn").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.amount) === coins);
    });
  }

  amountGrid?.addEventListener("click", (e) => {
    const btn = e.target.closest(".amount-btn");
    if (!btn) return;
    if (depositInput) depositInput.value = btn.dataset.amount;
    updateDepositSummary();
  });

  depositInput?.addEventListener("input", updateDepositSummary);
  document.getElementById("myCheckbox")?.addEventListener("change", updateDepositSummary);

  document.getElementById("depositPay")?.addEventListener("click", (e) => {
    e.preventDefault();
    // Защита на случай, если кнопку всё-таки нажали без согласия
    const agreed = document.getElementById("myCheckbox")?.checked;
    if (!agreed) {
      const check = document.querySelector(".form-check");
      check?.classList.remove("need-agree");
      void check?.offsetWidth;
      check?.classList.add("need-agree");
      return;
    }
    const coins = Math.floor(Number(depositInput?.value) || 0);
    if (coins <= 0 || coins > MAX_COINS) return;

    if (!PAYMENTS_ENABLED) {
      // Заглушка: приём платежей ещё не подключён
      const unavailable = document.getElementById("depositUnavailable");
      if (unavailable) {
        unavailable.hidden = false;
        unavailable.classList.remove("pop");
        void unavailable.offsetWidth;
        unavailable.classList.add("pop");
      }
      return;
    }
    // Создаём платёж и переходим на страницу оплаты Platega
    const payBtn = e.currentTarget;
    payBtn.disabled = true;
    fetch("/api/deposit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ coins }),
    })
      .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
      .then(({ ok, data }) => {
        if (ok && data.url) {
          window.location.href = data.url;
          return;
        }
        showPaymentNotice(data.error || "Не удалось создать платёж", "error");
        payBtn.disabled = false;
      })
      .catch(() => {
        showPaymentNotice("Нет связи с сайтом. Попробуйте ещё раз", "error");
        payBtn.disabled = false;
      });
  });

  // Уведомление о платеже (ошибка или результат после возврата с оплаты)
  function showPaymentNotice(text, kind) {
    let box = document.getElementById("paymentNotice");
    if (!box) {
      box = document.createElement("div");
      box.id = "paymentNotice";
      box.setAttribute("role", "status");
      box.style.cssText = "position:fixed;left:50%;top:24px;transform:translateX(-50%);z-index:9999;" +
        "max-width:calc(100vw - 32px);padding:14px 20px;border-radius:12px;font-size:14px;font-weight:600;" +
        "color:#fff;box-shadow:0 10px 30px rgba(0,0,0,.4);transition:opacity .3s";
      document.body.appendChild(box);
    }
    box.style.background = kind === "error" ? "#b91c1c" : "linear-gradient(135deg,#a855f7,#7e22ce)";
    box.textContent = text;
    box.style.opacity = "1";
    clearTimeout(box._timer);
    box._timer = setTimeout(() => { box.style.opacity = "0"; }, 6000);
  }

  {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("payment");
    if (result) {
      showPaymentNotice(
        result === "success"
          ? "Спасибо за оплату! Монеты зачислятся на баланс в течение пары минут"
          : "Оплата не прошла. Деньги не списаны — попробуйте ещё раз",
        result === "success" ? "ok" : "error"
      );
      params.delete("payment");
      const qs = params.toString();
      history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : "") + window.location.hash);
    }
  }
  updateDepositSummary();

  /* ===== Donor tabs ===== */
  let currentDonorPeriod = "7";

  document.getElementById("donorTabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".tab-btn");
    if (!btn) return;
    document.querySelectorAll("#donorTabs .tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentDonorPeriod = btn.dataset.period;
    loadDonors(currentDonorPeriod);
  });

  /* ===== Extended stats tabs ===== */
  let currentFeedType = "punishments";

  document.getElementById("extTabs")?.addEventListener("click", (e) => {
    const tab = e.target.closest(".ext-tab");
    if (!tab) return;
    document.querySelectorAll("#extTabs .ext-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    currentFeedType = tab.dataset.ext;
    loadFeed(currentFeedType);
  });

  /* ===== Carousel ===== */
  let banners = [];
  let carouselIndex = 0;
  let carouselTimer = null;
  const fallbackBanners = [
    {
      title: "",
      image: "/cases/clutch-time/static/images/open-now.webp",
      image_mobile: "/cases/clutch-time/static/images/open-now-mobile.webp",
      link: "#servers",
      button: "К серверам",
    },
    {
      title: "",
      image: "/cases/clutch-time/static/images/opening-banner.webp",
      image_mobile: "/cases/clutch-time/static/images/opening-banner-mobile.webp",
      link: null,
    },
    {
      title: "",
      image: "/cases/clutch-time/static/images/platform-banner.webp",
      image_mobile: "/cases/clutch-time/static/images/platform-banner-mobile.webp",
      link: null,
    },
  ];

  // На телефонах берём облегчённую версию баннера, если она задана (image_mobile в BANNERS)
  const isSmallScreen = () => window.matchMedia("(max-width: 700px)").matches;
  function bannerSrc(slide) {
    if (!slide) return "";
    return (isSmallScreen() && slide.image_mobile) || slide.image || "";
  }

  function startCarouselAutoplay() {
    if (carouselTimer) clearInterval(carouselTimer);
    carouselTimer = null;
    // Не крутим карусель, когда вкладка свёрнута или открыт другой раздел
    const homeActive = document.getElementById("page-home")?.classList.contains("active");
    if (banners.length > 1 && !document.hidden && homeActive) {
      carouselTimer = setInterval(() => goSlide(1), 8000);
    }
  }

  document.addEventListener("visibilitychange", startCarouselAutoplay);

  // Плавная смена баннера: новая картинка подгружается заранее,
  // а старая плавно растворяется поверх неё (без мигания)
  function crossfadeBanner(bg, src) {
    const apply = () => {
      const prev = bg.style.backgroundImage;
      if (prev && prev !== "none") {
        const ghost = document.createElement("div");
        ghost.className = "hero-banner-ghost";
        ghost.style.backgroundImage = prev;
        bg.parentNode.insertBefore(ghost, bg.nextSibling);
        ghost.addEventListener("animationend", () => ghost.remove(), { once: true });
        setTimeout(() => ghost.remove(), 1500);
      }
      bg.style.backgroundImage = src ? `url("${src}")` : "";
      bg.style.backgroundSize = "cover";
      bg.style.backgroundPosition = "center";
      bg.dataset.src = src;
      bg.classList.remove("is-changing");
      void bg.offsetWidth;
      bg.classList.add("is-changing");
    };
    if (!src) return apply();
    const img = new Image();
    img.onload = img.onerror = apply;
    img.src = src;
  }

  function renderCarousel() {
    const heroTitle = document.getElementById("heroTitle");
    const carouselDots = document.getElementById("carouselDots");
    const heroBg = document.getElementById("heroBannerBg");
    const heroAction = document.getElementById("heroActionBtn");

    if (!banners.length) {
      if (heroTitle) heroTitle.textContent = "";
      if (carouselDots) carouselDots.innerHTML = "";
      if (heroAction) heroAction.innerHTML = "";
      if (heroBg) heroBg.style.backgroundImage = "";
      return;
    }

    const slide = banners[carouselIndex];
    document.querySelector(".hero-banner")?.classList.toggle("has-link", Boolean(slide.link));
    if (heroTitle) heroTitle.textContent = slide.title || "";
    if (heroBg) {
      const next = bannerSrc(slide);
      if (heroBg.dataset.src !== next) crossfadeBanner(heroBg, next);
    }
    if (heroAction) {
      // Ссылка внутри сайта (#servers) открывает раздел здесь же, внешняя — в новой вкладке
      const link = slide.link ? String(slide.link) : "";
      const internal = link.startsWith("#");
      const label = escapeHTML(slide.button || (internal ? "Перейти" : "Подробнее"));
      heroAction.innerHTML = link
        ? `<a class="btn btn-primary hero-action-link" href="${escapeHTML(link)}"${
            internal ? ` data-open-page="${escapeHTML(link.slice(1))}"` : ' target="_blank" rel="noopener"'
          }>${label} <svg class="icon"><use href="#icon-arrow-right"/></svg></a>`
        : "";
    }

    if (carouselDots) {
      carouselDots.innerHTML = banners
        .map(
          (_, i) =>
            `<button class="carousel-dot${i === carouselIndex ? " active" : ""}" data-index="${i}"></button>`
        )
        .join("");
    }
  }

  function goSlide(dir) {
    if (!banners.length) return;
    carouselIndex = (carouselIndex + dir + banners.length) % banners.length;
    renderCarousel();
  }

  // Клик по самой картинке баннера ведёт туда же, куда кнопка (на телефоне кнопка скрыта)
  document.querySelector(".hero-banner")?.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) return;
    const link = banners[carouselIndex]?.link;
    if (!link) return;
    if (String(link).startsWith("#")) {
      navigateTo(String(link).slice(1));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      window.open(link, "_blank", "noopener");
    }
  });

  // Свайп по баннеру на телефоне
  let heroSwipeX = null;
  const heroEl = document.querySelector(".hero-banner");
  heroEl?.addEventListener("touchstart", (e) => { heroSwipeX = e.touches[0].clientX; }, { passive: true });
  heroEl?.addEventListener("touchend", (e) => {
    if (heroSwipeX == null) return;
    const dx = e.changedTouches[0].clientX - heroSwipeX;
    heroSwipeX = null;
    if (Math.abs(dx) > 40) { goSlide(dx < 0 ? 1 : -1); startCarouselAutoplay(); }
  }, { passive: true });

  document.getElementById("carouselPrev")?.addEventListener("click", () => goSlide(-1));
  document.getElementById("carouselNext")?.addEventListener("click", () => goSlide(1));

  document.getElementById("carouselDots")?.addEventListener("click", (e) => {
    const dot = e.target.closest(".carousel-dot");
    if (!dot) return;
    carouselIndex = parseInt(dot.dataset.index, 10);
    renderCarousel();
  });

  /* ===== Data loaders ===== */
  async function loadOnline() {
    try {
      const data = await fetchJSON(API.online);
      const el = document.getElementById("onlineCount");
      if (el) el.textContent = data.count != null ? data.count : "—";
    } catch {
      const el = document.getElementById("onlineCount");
      if (el) el.textContent = "—";
    }
  }

  async function loadModes() {
    setContainer("modeCards", loadingHTML());
    try {
      const data = await fetchJSON(API.modes);
      if (!data.items?.length) {
        setContainer("modeCards", emptyHTML("Режимы появятся после подключения сервера"));
        return;
      }
      setContainer(
        "modeCards",
        data.items
          .map((m) => {
            const soon = m.status === "soon";
            const art = m.image
              ? `<div class="mode-card-image" style="background-image:url('${escapeHTML(m.image)}');background-size:cover;background-position:center"></div>`
              : `<div class="mode-card-image mode-card-art"><svg class="icon"><use href="#icon-${escapeHTML(m.icon || (soon ? "lock" : "gamepad"))}"/></svg></div>`;
            const meta = soon
              ? `<span class="mode-card-soon">Скоро</span>`
              : `<span class="mode-card-servers"><svg class="icon"><use href="#icon-monitor"/></svg>${m.servers ?? "—"}</span>
                 <span class="mode-card-status"><span class="online-dot"></span>${m.players ?? "—"} в игре</span>`;
            return `
        <article class="mode-card glass mode-card--${soon ? "soon" : "live"}" data-id="${escapeHTML(m.id || "")}"
                 ${soon ? 'aria-disabled="true"' : 'role="link" tabindex="0" title="Открыть серверы"'}>
          ${art}
          <div class="mode-card-body">
            <div class="mode-card-title">${escapeHTML(m.title || "—")}</div>
            ${m.subtitle ? `<div class="mode-card-sub">${escapeHTML(m.subtitle)}</div>` : ""}
            <div class="mode-card-meta">${meta}</div>
          </div>
        </article>`;
          })
          .join("")
      );
    } catch {
      setContainer("modeCards", emptyHTML("Не удалось загрузить режимы"));
    }
  }

  // Ссылки «открыть вкладку сайта» (баннер Battle Pass и т.п.)
  document.addEventListener("click", (e) => {
    const link = e.target.closest("[data-open-page]");
    if (!link) return;
    e.preventDefault();
    navigateTo(link.dataset.openPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Клик по работающему режиму — к списку серверов
  document.getElementById("modeCards")?.addEventListener("click", (e) => {
    if (e.target.closest(".mode-card--live")) navigateTo("servers");
  });
  document.getElementById("modeCards")?.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.closest(".mode-card--live")) {
      e.preventDefault();
      navigateTo("servers");
    }
  });

  async function loadBanners() {
    try {
      const data = await fetchJSON(API.banners);
      banners = data.items?.length ? data.items : fallbackBanners;
      carouselIndex = 0;
      renderCarousel();
      startCarouselAutoplay();
    } catch {
      banners = fallbackBanners;
      renderCarousel();
    }
  }

  async function loadDonors(period) {
    setContainer("donorList", loadingHTML());
    try {
      const data = await fetchJSON(API.donors(period));
      if (!data.items?.length) {
        setContainer("donorList", emptyHTML(period === "all" ? "Покупок в магазине пока не было" : "За этот период покупок не было"));
        return;
      }
      setContainer(
        "donorList",
        data.items
          .map(
            (d, i) => `
        <div class="donor-item">
          <div class="donor-avatar">${d.avatar ? `<img src="${d.avatar}" alt="">` : ""}</div>
          <div class="donor-info">
            <span class="donor-name">${d.name || "—"}</span>
            <span class="donor-best">${d.best_purchase
              ? `Самая дорогая покупка: <b>${d.best_purchase}</b>`
              : "—"}</span>
          </div>
          <span class="donor-sum coin-amount">${COIN}${Number(d.spent || 0).toLocaleString("ru-RU")}</span>
          <span class="donor-rank">#${d.rank ?? i + 1}</span>
        </div>`
          )
          .join("")
      );
    } catch {
      setContainer("donorList", emptyHTML("Не удалось загрузить"));
    }
  }

  async function loadStats() {
    const ids = [
      "statTotal", "statWeek", "statToday",
      "statVip", "statBanned", "statMuted",
    ];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = '<span class="skeleton skeleton-line w60"></span>';
    });

    try {
      const data = await fetchJSON(API.stats);
      const map = {
        statTotal: data.total_players,
        statWeek: data.players_week,
        statToday: data.players_today,
        statVip: data.vip_players,
        statBanned: data.total_banned,
        statMuted: data.total_muted,
      };
      Object.entries(map).forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val != null ? val : "—";
      });
    } catch {
      ids.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = "—";
      });
    }
  }

  async function loadPromo() {
    try {
      const data = await fetchJSON(API.promo);
      const title = document.getElementById("promoTitle");
      const desc = document.getElementById("promoDesc");
      const btn = document.getElementById("promoBtn");
      const bg = document.querySelector(".promo-banner-bg");
      if (title) title.textContent = data.title || "";
      if (desc) desc.textContent = data.description || "";
      if (bg) bg.style.backgroundImage = data.image ? `url("${data.image}")` : "";
      if (btn && data.link) {
        btn.style.display = "";
        btn.onclick = () => window.open(data.link, "_blank");
      } else if (btn) {
        btn.style.display = "none";
      }
    } catch { /* empty promo block stays blank */ }
  }

  async function loadFeed(type) {
    setContainer("extList", loadingHTML());
    try {
      const data = await fetchJSON(API.feed(type));
      if (!data.items?.length) {
        const EMPTY = {
          purchases: "Покупок пока не было — станьте первым",
          today: "Сегодня на серверах ещё никого не было",
          online: "Сейчас на серверах никого нет",
        };
        setContainer("extList", emptyHTML(EMPTY[type] || "Записи появятся после подключения"));
        return;
      }
      setContainer(
        "extList",
        data.items
          .map(
            (item) => `
        <div class="ext-item">
          <div class="ext-item-avatar">${item.avatar ? `<img src="${item.avatar}" alt="">` : ""}</div>
          <span class="ext-item-text">${item.text || "—"}</span>
          <span class="ext-item-time">${item.time || ""}</span>
        </div>`
          )
          .join("")
      );
    } catch {
      setContainer("extList", emptyHTML("Не удалось загрузить"));
    }
  }

  // Статус по свежести данных от плагина (онлайн — снимок моложе минуты)
  function serverStatusHTML(live) {
    if (!live) return `<span class="srv-status srv-status--wait" data-srv-status>Ожидает данных</span>`;
    if (live.online) return `<span class="srv-status srv-status--online" data-srv-status><i></i>Онлайн</span>`;  // и пустой спящий сервер тоже
    const when = live.updated_at ? fmtClock(live.updated_at) : "";
    return `<span class="srv-status srv-status--off" data-srv-status title="Последние данные от сервера: ${when}">Оффлайн${when ? " · " + when : ""}</span>`;
  }

  function serverCardHTML(srv) {
    if (srv.status !== "online") {
      return `
        <div class="srv srv--soon">
          <span class="srv-icon"><svg class="icon"><use href="#icon-lock"/></svg></span>
          <div class="srv-info">
            <strong class="srv-name">Coming soon</strong>
            <span class="srv-mode">Новый сервер уже в разработке</span>
          </div>
          <span class="srv-status srv-status--soon">Скоро</span>
        </div>`;
    }
    const hasIp = Boolean(srv.ip);
    const live = srv.live;
    const players = srv.players != null && srv.max_players
      ? `${srv.players}/${srv.max_players}` : "—";
    const fill = srv.players != null && srv.max_players
      ? Math.round((srv.players / srv.max_players) * 100) : 0;
    const status = serverStatusHTML(live);
    return `
      <div class="srv srv--online">
        <span class="srv-icon"><svg class="icon"><use href="#icon-server"/></svg></span>
        <div class="srv-info">
          <strong class="srv-name">${escapeHTML(srv.name)}</strong>
          <span class="srv-mode">${escapeHTML(srv.mode || "CS2")}</span>
        </div>
        ${status}
        <div class="srv-meta">
          <div class="srv-meta-item"><span>Карта</span><strong>${escapeHTML(srv.map || "—")}</strong></div>
          <div class="srv-meta-item srv-meta-players">
            <span>Игроки</span><strong>${players}</strong>
            <div class="srv-fill"><i style="width:${fill}%"></i></div>
          </div>
          <div class="srv-meta-item"><span>IP</span><strong>${hasIp ? escapeHTML(srv.ip) : "Уточняется"}</strong></div>
        </div>
        <div class="srv-actions">
          ${hasIp
            ? `<a class="btn btn-primary srv-connect" href="steam://connect/${escapeHTML(srv.ip)}">
                 <svg class="btn-icon icon"><use href="#icon-gamepad"/></svg>Подключиться</a>
               <button class="btn btn-outline srv-copy" type="button" data-copy-ip="connect ${escapeHTML(srv.ip)}"
                       title="Скопировать команду connect ${escapeHTML(srv.ip)}" aria-label="Скопировать команду подключения">
                 <svg class="btn-icon icon"><use href="#icon-copy"/></svg><span class="srv-copy-text">IP</span></button>`
            : `<span class="srv-hint">Адрес появится после запуска</span>`}
        </div>
      </div>`;
  }

  /* ===== Живой мониторинг сервера (из cs2-stats-reporter/web/index.html) ===== */
  const MONITOR_API = "/api/cs2/stats";
  let monitorTimer = null;
  let monitorServer = null;
  let monitorName = "";   // название из настроек сайта (SERVERS в app.py), а не hostname

  const TEAM_NAMES = { CT: "Спецназ", T: "Террористы", SPEC: "Наблюдатели" };
  const PHASES = {
    warmup: "Разминка", first_half: "Первая половина", second_half: "Вторая половина",
    halftime: "Перерыв", overtime: "Овертайм", gameover: "Матч окончен",
  };

  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return h ? `${h} ч ${m} мин` : `${m} мин`;
  }

  function fmtClock(unix) {
    const d = new Date(Number(unix) * 1000);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  function eventHTML(e) {
    const x = e.data || {};
    const b = (v) => `<b>${escapeHTML(v)}</b>`;
    let icon = "clock";
    let text = escapeHTML(e.type);
    switch (e.type) {
      case "kill":
        icon = "swords";
        text = `${b(x.attacker ?? "мир")} <span class="mon-arrow">→</span> ${b(x.victim)}
          <span class="mon-weapon">${escapeHTML(String(x.weapon || "").replace("weapon_", ""))}</span>
          ${x.headshot ? '<span class="mon-tag mon-tag--hs">HS</span>' : ""}
          ${x.noscope ? '<span class="mon-tag">noscope</span>' : ""}
          ${x.thrusmoke ? '<span class="mon-tag">смок</span>' : ""}
          ${x.penetrated ? '<span class="mon-tag">прострел</span>' : ""}`;
        break;
      case "round_start": icon = "bolt"; text = "Раунд начался"; break;
      case "round_end":
        icon = "trophy";
        text = `Раунд завершён — победа ${b(TEAM_NAMES[x.winner] || x.winner || "?")}`;
        break;
      case "bomb_planted": icon = "flame"; text = `${b(x.player || x.name || "Игрок")} установил бомбу`; break;
      case "bomb_defused": icon = "check"; text = `${b(x.player || x.name || "Игрок")} разминировал бомбу`; break;
      case "player_connect": icon = "user"; text = `Подключился ${b(x.name)}`; break;
      case "player_disconnect": icon = "logout"; text = `Отключился ${b(x.name)}`; break;
      case "map_start": icon = "server"; text = `Смена карты: ${b(x.map)}`; break;
      case "match_end": icon = "crown"; text = "Матч завершён"; break;
    }
    return `<div class="mon-event mon-event--${escapeHTML(e.type)}">
      <span class="mon-event-icon"><svg class="icon"><use href="#icon-${icon}"/></svg></span>
      <span class="mon-event-text">${text}</span>
      <span class="mon-event-time">${fmtClock(e.time)}</span>
    </div>`;
  }

  function playerRowHTML(p) {
    const team = p.team === "CT" || p.team === "T" ? p.team : "SPEC";
    return `<tr class="mon-p mon-p--${team}${p.alive === false ? " is-dead" : ""}">
      <td class="mon-p-name">
        <span class="mon-p-team"></span>
        ${p.clan ? `<span class="mon-p-clan">${escapeHTML(p.clan)}</span>` : ""}
        <span class="mon-p-nick">${escapeHTML(p.name)}</span>
        ${p.is_bot ? '<span class="mon-tag">бот</span>' : ""}
      </td>
      <td>${p.kills ?? 0}</td>
      <td>${p.deaths ?? 0}</td>
      <td>${p.assists ?? 0}</td>
      <td><strong>${Number(p.kd ?? 0).toFixed(2)}</strong></td>
      <td>${Math.round(Number(p.hs_percent) || 0)}%</td>
      <td class="mon-hide-sm">${p.mvps ?? 0}</td>
      <td>${p.score ?? 0}</td>
      <td class="mon-hide-sm">${p.alive === false ? "—" : (p.health ?? "—")}</td>
      <td class="mon-hide-sm">${p.is_bot ? "—" : (p.ping ?? "—")}</td>
    </tr>`;
  }

  function renderMonitor(d) {
    const box = document.getElementById("srvMonitor");
    if (!box) return;
    const s = d.server || {};
    const teams = s.teams || [];
    const ct = teams.find((t) => t.name === "CT") || { score: 0 };
    const t = teams.find((x) => x.name === "T") || { score: 0 };
    const players = [...(d.players || [])].sort((a, b) =>
      String(a.team).localeCompare(String(b.team)) || (b.score || 0) - (a.score || 0));
    const byTeam = (name) => players.filter((p) => (name === "SPEC" ? !["CT", "T"].includes(p.team) : p.team === name));

    const chips = [
      ["server", "Карта", escapeHTML(s.map || "—")],
      ["users", "Игроки", `${s.humans_online ?? 0}/${s.max_players ?? 0}`],
      ["gamepad", "Боты", s.bots_online ?? 0],
      ["trophy", "Раунд", (Number(s.rounds_played) || 0) + 1],
      ["bolt", "Фаза", s.warmup ? "Разминка" : escapeHTML(PHASES[s.phase] || s.phase || "—")],
      ["chart", "Тикрейт", s.tick_rate ?? "—"],
      ["clock", "Аптайм", fmtDuration(s.uptime_seconds)],
    ];

    const table = (name) => {
      const list = byTeam(name);
      if (!list.length) return "";
      return `<div class="mon-team mon-team--${name}">
        <div class="mon-team-head">
          <span class="mon-team-name">${TEAM_NAMES[name]}</span>
          <span class="mon-team-count">${list.length}</span>
        </div>
        <div class="mon-table-wrap">
          <table class="mon-table">
            <thead><tr>
              <th>Игрок</th><th>K</th><th>D</th><th>A</th><th>K/D</th><th>HS</th>
              <th class="mon-hide-sm">MVP</th><th>Очки</th>
              <th class="mon-hide-sm">HP</th><th class="mon-hide-sm">Пинг</th>
            </tr></thead>
            <tbody>${list.map(playerRowHTML).join("")}</tbody>
          </table>
        </div>
      </div>`;
    };

    box.innerHTML = `
      <div class="mon-head">
        <div class="mon-title">
          <h3>${escapeHTML(monitorName || s.hostname || s.id || "Сервер")}</h3>
          <span class="mon-sub">
            <i class="mon-dot${d.online ? " on" : ""}"></i>${d.online ? (d.idle ? "Онлайн · ждёт игроков" : "Онлайн") : "Оффлайн"}
            · обновлено в ${fmtClock(d.updated_at)}
          </span>
        </div>
        <div class="mon-score" aria-label="Счёт">
          <span class="mon-score-team mon-score-team--CT"><small>CT</small>${ct.score ?? 0}</span>
          <span class="mon-score-sep">:</span>
          <span class="mon-score-team mon-score-team--T">${t.score ?? 0}<small>T</small></span>
        </div>
      </div>
      <div class="mon-chips">
        ${chips.map(([icon, k, v]) => `<div class="mon-chip">
          <svg class="icon"><use href="#icon-${icon}"/></svg>
          <span class="mon-chip-k">${k}</span><strong class="mon-chip-v">${v}</strong>
        </div>`).join("")}
      </div>
      <div class="mon-body">
        <div class="mon-teams">
          ${table("CT")}${table("T")}${table("SPEC")}
          ${players.length ? "" : '<div class="empty-state"><span>На сервере сейчас никого нет</span></div>'}
        </div>
        <div class="mon-feed">
          <div class="mon-feed-head"><svg class="icon"><use href="#icon-chart"/></svg>Последние события</div>
          <div class="mon-feed-list">
            ${(d.events || []).length ? d.events.map(eventHTML).join("") : '<div class="mon-empty">Событий пока нет</div>'}
          </div>
        </div>
      </div>`;
    box.hidden = false;

    // Заодно обновляем карточку сервера над мониторингом
    const card = document.querySelector(".srv--online");
    if (card) {
      const badge = card.querySelector("[data-srv-status]");
      if (badge) badge.outerHTML = serverStatusHTML({ online: d.online, updated_at: d.updated_at });
      const metas = card.querySelectorAll(".srv-meta-item strong");
      if (metas[0] && s.map) metas[0].textContent = s.map;
      if (metas[1] && s.max_players) {
        metas[1].textContent = `${s.humans_online ?? 0}/${s.max_players}`;
        const fill = card.querySelector(".srv-fill i");
        if (fill) fill.style.width = Math.round(((s.humans_online || 0) / s.max_players) * 100) + "%";
      }
    }
  }

  async function loadMonitor() {
    if (!monitorServer) return;
    try {
      const res = await fetch(`${MONITOR_API}?server=${encodeURIComponent(monitorServer)}`);
      if (!res.ok) throw new Error(res.status);
      renderMonitor(await res.json());
    } catch {
      setContainer("srvMonitor", emptyHTML("Не удалось загрузить статистику"));
    }
  }

  function startMonitor() {
    stopMonitor();
    const onPage = document.getElementById("page-stats")?.classList.contains("active");
    if (!monitorServer || !onPage || document.hidden) return;
    loadMonitor();
    monitorTimer = setInterval(loadMonitor, 5000);
  }

  function stopMonitor() {
    if (monitorTimer) clearInterval(monitorTimer);
    monitorTimer = null;
  }

  document.addEventListener("visibilitychange", () => (document.hidden ? stopMonitor() : startMonitor()));

  async function loadServers() {
    setContainer("serversTableBody", loadingHTML());
    try {
      const data = await fetchJSON(API.servers);
      if (!data.items?.length) {
        setContainer("serversTableBody", emptyHTML("Список серверов пуст"));
        return;
      }
      setContainer("serversTableBody", data.items.map(serverCardHTML).join(""));
    } catch {
      setContainer("serversTableBody", emptyHTML("Не удалось загрузить серверы"));
    }
  }

  // Вкладка «Статистика»: живой мониторинг первого работающего сервера
  async function loadStatsPage() {
    try {
      const data = await fetchJSON(API.servers);
      const liveServer = (data.items || []).find((s) => s.status === "online" && s.live);
      monitorServer = liveServer ? liveServer.id : null;
      monitorName = liveServer ? liveServer.name : "";
      if (!monitorServer) {
        setContainer("srvMonitor", emptyHTML("Сервер ещё не присылал статистику"));
        return;
      }
      startMonitor();
    } catch {
      setContainer("srvMonitor", emptyHTML("Не удалось загрузить статистику"));
    }
  }

  document.getElementById("serversTableBody")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-copy-ip]");
    if (!btn) return;
    const text = btn.dataset.copyIp; // «connect demo.clutch-time:27015» — сразу вставить в консоль CS2
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const tmp = document.createElement("textarea");
      tmp.value = text;
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand("copy");
      tmp.remove();
    }
    showPaymentNotice(`Скопировано: ${text} — вставьте в консоль CS2 (клавиша ~)`, "ok");
    const icon = btn.querySelector("use");
    const label = btn.querySelector(".srv-copy-text");
    btn.classList.add("copied");
    icon?.setAttribute("href", "#icon-check");
    if (label) label.textContent = "Скопировано";
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => {
      btn.classList.remove("copied");
      icon?.setAttribute("href", "#icon-copy");
      if (label) label.textContent = "IP";
    }, 1800);
  });

  async function loadBans() {
    setContainer("bansTableBody", loadingHTML());
    try {
      const data = await fetchJSON(API.bans);
      if (!data.items?.length) {
        setContainer("bansTableBody", emptyHTML("Список банов пуст"));
        return;
      }
      setContainer(
        "bansTableBody",
        `<table class="data-table">
          <thead><tr>
            <th>Игрок</th><th>Причина</th><th>Админ</th><th>Дата</th><th>Срок</th>
          </tr></thead>
          <tbody>${data.items.map((b) => `
            <tr>
              <td>${b.player || "—"}</td>
              <td>${b.reason || "—"}</td>
              <td>${b.admin || "—"}</td>
              <td>${b.date || "—"}</td>
              <td>${b.duration || "—"}</td>
            </tr>`).join("")}
          </tbody>
        </table>`
      );
    } catch {
      setContainer("bansTableBody", emptyHTML("Не удалось загрузить баны"));
    }
  }

  async function loadRating() {
    setContainer("ratingTableBody", loadingHTML());
    try {
      const data = await fetchJSON(API.rating);
      if (!data.items?.length) {
        setContainer("ratingTableBody", emptyHTML("Рейтинг появится, когда игроки сыграют на сервере"));
        return;
      }
      setContainer(
        "ratingTableBody",
        `<table class="data-table rating-table">
          <thead><tr>
            <th>#</th><th>Игрок</th><th>Убийства</th><th>Смерти</th><th>K/D</th><th>HS%</th><th>Часы</th>
          </tr></thead>
          <tbody>${data.items.map((r, i) => {
            const place = r.rank ?? i + 1;
            return `
            <tr class="${place <= 3 ? "rating-top rating-top--" + place : ""}">
              <td><span class="rating-place">${place}</span></td>
              <td class="rating-name">${escapeHTML(r.name || "—")}</td>
              <td>${formatNumber(r.kills)}</td>
              <td>${formatNumber(r.deaths)}</td>
              <td><strong>${Number(r.kd || 0).toFixed(2)}</strong></td>
              <td>${r.hs_percent ?? 0}%</td>
              <td>${formatNumber(r.playtime_hours)}</td>
            </tr>`;
          }).join("")}
          </tbody>
        </table>`
      );
    } catch {
      setContainer("ratingTableBody", emptyHTML("Не удалось загрузить рейтинг"));
    }
  }

  function loadPageData(pageId) {
    switch (pageId) {
      case "home":
        loadModes();
        loadBanners();
        loadDonors(currentDonorPeriod);
        loadStats();
        loadPromo();
        loadFeed(currentFeedType);
        break;
      case "servers":
        loadServers();
        break;
      case "reports":
        loadReportsPage();
        break;
      case "inventory":
        loadInventory();
        break;
      case "stats":
        loadStatsPage();
        break;
      case "bans":
        loadBans();
        break;
      case "rating":
        loadRating();
        break;
      case "profile":
        loadProfile();
        break;
    }
  }

  /* ===== Личный кабинет ===== */
  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[ch]);
  }

  function formatNumber(value) {
    return (Number(value) || 0).toLocaleString("ru-RU");
  }

  function formatDate(value) {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
  }

  function percent(part, total) {
    const p = Number(total) > 0 ? (Number(part) / Number(total)) * 100 : 0;
    return Math.max(0, Math.min(100, Math.round(p)));
  }

  function kdRatio(kills, deaths) {
    const k = Number(kills) || 0;
    const d = Number(deaths) || 0;
    return (d > 0 ? k / d : k).toFixed(2);
  }

  function showCabinet(state) {
    const guest = document.getElementById("cabGuest");
    const body = document.getElementById("cabBody");
    const loading = document.getElementById("cabLoading");
    if (guest) guest.hidden = state !== "guest";
    if (body) body.hidden = state !== "ready";
    if (loading) loading.hidden = state !== "loading";
  }

  function kpiHTML(icon, label, value, accent) {
    return `
      <div class="cab-kpi glass${accent ? " cab-kpi--accent" : ""}">
        <span class="cab-kpi-icon"><svg class="icon"><use href="#icon-${icon}"/></svg></span>
        <span class="cab-kpi-value">${value}</span>
        <span class="cab-kpi-label">${label}</span>
      </div>`;
  }

  function statRowHTML(label, value, bar) {
    const barHTML = bar === undefined ? "" :
      `<div class="cab-stat-bar"><span style="width:${bar}%"></span></div>`;
    return `
      <div class="cab-stat">
        <div class="cab-stat-line"><span>${label}</span><strong>${value}</strong></div>
        ${barHTML}
      </div>`;
  }

  function statGroupHTML(icon, title, rows) {
    return `
      <div class="cab-card glass">
        <div class="cab-card-head">
          <svg class="icon"><use href="#icon-${icon}"/></svg>
          <h3>${title}</h3>
        </div>
        <div class="cab-stats">${rows.join("")}</div>
      </div>`;
  }

  // Типы операций и статусы
  const PURCHASE_TYPES = {
    privilege: { label: "Привилегия", icon: "crown" },
    model: { label: "Модель", icon: "users" },
    deposit: { label: "Пополнение", icon: "wallet" },
    item: { label: "Покупка", icon: "store" },
  };
  const PURCHASE_STATUS = {
    paid: "Оплачено",
    pending: "В обработке",
    failed: "Ошибка",
    refunded: "Возврат",
  };
  let purchaseHistory = [];
  let purchaseFilter = "all";

  function purchaseRowHTML(p) {
    const type = PURCHASE_TYPES[p.type] || PURCHASE_TYPES.item;
    const status = PURCHASE_STATUS[p.status] ? p.status : "paid";
    const sign = p.type === "deposit" ? "+" : "−";
    return `
      <tr>
        <td>
          <div class="ph-item">
            <span class="ph-icon ph-icon--${p.type || "item"}"><svg class="icon"><use href="#icon-${type.icon}"/></svg></span>
            <span class="ph-title">
              <strong>${escapeHTML(p.title || type.label)}</strong>
              <small>${type.label}${p.id ? " · #" + escapeHTML(p.id) : ""}</small>
            </span>
          </div>
        </td>
        <td class="ph-date">${escapeHTML(formatDateTime(p.date))}</td>
        <td><span class="ph-status ph-status--${status}">${PURCHASE_STATUS[status]}</span></td>
        <td class="ph-amount ph-amount--${p.type === "deposit" ? "in" : "out"}"><span class="coin-amount">${sign}${COIN}${formatNumber(p.amount)}</span></td>
      </tr>`;
  }

  function drawPurchaseTable() {
    const rows = purchaseFilter === "all"
      ? purchaseHistory
      : purchaseHistory.filter((p) => (purchaseFilter === "privilege" ? p.type === "privilege" : p.type === purchaseFilter));
    if (!rows.length) {
      setContainer("cabPurchases", `
        <div class="cab-empty">
          <svg class="icon"><use href="#icon-receipt"/></svg>
          <p>${purchaseHistory.length ? "В этой категории пока пусто" : "Покупок пока нет"}</p>
          <a class="btn btn-outline" href="#shop">Открыть магазин</a>
        </div>`);
      return;
    }
    setContainer("cabPurchases", `
      <div class="ph-table-wrap">
        <table class="ph-table">
          <thead><tr><th>Операция</th><th>Дата</th><th>Статус</th><th>Сумма</th></tr></thead>
          <tbody>${rows.map(purchaseRowHTML).join("")}</tbody>
        </table>
      </div>`);
  }

  function renderPurchaseHistory(list) {
    purchaseHistory = list.slice().sort((a, b) => new Date(b.date) - new Date(a.date));
    const paid = purchaseHistory.filter((p) => (p.status || "paid") === "paid");
    const spent = paid.filter((p) => p.type !== "deposit").reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const deposited = paid.filter((p) => p.type === "deposit").reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    setContainer("cabPurchaseSummary", [
      kpiHTML("receipt", "Операций", formatNumber(purchaseHistory.length)),
      kpiHTML("wallet", "Пополнено", `<span class="coin-amount">${COIN}${formatNumber(deposited)}</span>`),
      kpiHTML("store", "Потрачено", `<span class="coin-amount">${COIN}${formatNumber(spent)}</span>`, true),
    ].join(""));
    drawPurchaseTable();
  }

  document.querySelectorAll("[data-ph-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      purchaseFilter = btn.dataset.phFilter;
      document.querySelectorAll("[data-ph-filter]").forEach((b) => b.classList.toggle("active", b === btn));
      drawPurchaseTable();
    });
  });

  function renderCabinet(data) {
    const st = data.stats || {};
    const ids = data.ids || {};

    setAvatar(document.getElementById("cabAvatar"), data.avatar, data.name);
    document.getElementById("cabName").textContent = data.name || "Игрок";
    document.getElementById("cabLevel").textContent = st.level || 0;
    document.getElementById("cabBalance").textContent = formatBalance(data.balance);

    const since = formatDate(data.created_at);
    document.getElementById("cabSince").textContent = since ? `На проекте с ${since}` : "";
    document.getElementById("cabPrivilege").textContent =
      data.privilege && data.privilege.name ? data.privilege.name : "Игрок";

    // Опыт: полоса и кольцо вокруг аватара
    const xp = Number(st.xp) || 0;
    const xpNext = Number(st.xp_next) || 0;
    const xpPct = percent(xp, xpNext);
    document.getElementById("cabXpFill").style.width = xpPct + "%";
    document.getElementById("cabXpText").textContent =
      `${formatNumber(xp)} / ${formatNumber(xpNext)} XP`;
    const ring = document.getElementById("cabRingBar");
    if (ring) {
      const len = 2 * Math.PI * 54;
      ring.style.strokeDasharray = String(len);
      ring.style.strokeDashoffset = String(len * (1 - xpPct / 100));
    }

    const steamLink = document.getElementById("cabSteamLink");
    if (steamLink) steamLink.href = data.profile_url || "#";

    // Ключевые показатели
    setContainer("cabKpis", [
      kpiHTML("swords", "Убийств", formatNumber(st.kills)),
      kpiHTML("target", "K/D", kdRatio(st.kills, st.deaths), true),
      kpiHTML("clock", "Часов в игре", formatNumber(st.playtime_hours)),
      kpiHTML("trophy", "Место в рейтинге", st.rank_place ? "#" + formatNumber(st.rank_place) : "—"),
    ].join(""));

    // Steam ID с кнопкой копирования
    const idRows = [
      ["SteamID64", ids.steam64],
      ["SteamID", ids.steam2],
      ["SteamID3", ids.steam3],
    ].filter(([, v]) => v);
    setContainer("cabIds", idRows.map(([label, value]) => `
      <div class="cab-id">
        <span class="cab-id-label">${label}</span>
        <code class="cab-id-value">${escapeHTML(value)}</code>
        <button class="cab-copy" type="button" data-copy="${escapeHTML(value)}" aria-label="Скопировать ${label}">
          <svg class="icon"><use href="#icon-copy"/></svg>
        </button>
      </div>`).join(""));

    // Привилегия
    if (data.privilege && data.privilege.name) {
      const until = formatDate(data.privilege.expires);
      setContainer("cabPriv", `
        <div class="cab-priv-active">
          <span class="cab-priv-name">${escapeHTML(data.privilege.name)}</span>
          <span class="cab-priv-until">${until ? "Действует до " + until : "Навсегда"}</span>
        </div>
        <a class="btn btn-outline" href="#shop">Продлить или улучшить</a>`);
    } else {
      setContainer("cabPriv", `
        <p class="cab-muted">Сейчас у вас нет активной привилегии. VIP даёт бонусы к балансу, броню и личное меню на сервере.</p>
        <a class="btn btn-primary" href="#shop">
          <svg class="btn-icon icon"><use href="#icon-store"/></svg>
          Перейти в магазин
        </a>`);
    }

    // Подробная статистика. Показатели со значением null плагин пока не собирает — их скрываем.
    const has = (v) => v !== null && v !== undefined;
    const row = (cond, ...args) => (cond ? statRowHTML(...args) : "");
    const group = (icon, title, rows) => {
      const body = rows.filter(Boolean);
      return body.length ? statGroupHTML(icon, title, body) : "";
    };
    const hsPct = percent(st.headshots, st.kills);
    const accuracy = has(st.shots) && has(st.hits) ? percent(st.hits, st.shots) : null;
    const lastSeen = st.last_seen ? formatDateTime(st.last_seen * 1000) : null;
    const groups = [
      group("swords", "Бой", [
        row(true, "Убийства", formatNumber(st.kills)),
        row(true, "Смерти", formatNumber(st.deaths)),
        row(has(st.assists), "Ассисты", formatNumber(st.assists)),
        row(true, "K/D", kdRatio(st.kills, st.deaths)),
      ]),
      group("target", "Точность", [
        row(true, "Хедшоты", formatNumber(st.headshots)),
        row(true, "В голову", hsPct + "%", hsPct),
        row(has(st.shots), "Выстрелы", formatNumber(st.shots)),
        row(accuracy !== null, "Точность", accuracy + "%", accuracy),
      ]),
      group("clock", "Активность", [
        row(true, "Часов в игре", formatNumber(st.playtime_hours)),
        row(true, "Место в рейтинге", st.rank_place ? "#" + formatNumber(st.rank_place) : "—"),
        row(has(st.rounds), "Раунды", formatNumber(st.rounds)),
        row(has(st.wins), "Победы", formatNumber(st.wins)),
        row(Boolean(lastSeen), "Последний раз в игре", lastSeen),
      ]),
    ].join("");
    setContainer("cabStatGroups", groups);

    // История покупок
    renderPurchaseHistory(Array.isArray(data.purchases) ? data.purchases : []);
  }

  // Достижения считаются из статистики игрока: [иконка, название, описание, текущее, цель]
  function achievementsFor(data) {
    const st = data.stats || {};
    const kills = Number(st.kills) || 0;
    const hsPct = percent(st.headshots, kills);
    const daysWithUs = daysSince(data.created_at);
    return [
      ["swords", "Первая кровь", "Сделать первое убийство", kills, 1],
      ["target", "Меткий глаз", "40% убийств в голову (от 100 убийств)", kills >= 100 ? hsPct : 0, 40],
      ["skins", "Мясник", "1 000 убийств", kills, 1000],
      ["trophy", "Победитель", "Выиграть 100 раундов", Number(st.wins) || 0, 100],
      ["clock", "Завсегдатай", "Провести 100 часов на серверах", Number(st.playtime_hours) || 0, 100],
      ["calendar", "Старожил", "30 дней на проекте", daysWithUs, 30],
      ["crown", "Меценат", "Купить любую привилегию", (data.purchases || []).length, 1],
      ["ranking", "Топ-100", "Войти в сотню рейтинга", st.rank_place && st.rank_place <= 100 ? 1 : 0, 1],
    ];
  }

  function daysSince(value) {
    const d = new Date(value);
    if (!value || Number.isNaN(d.getTime())) return 0;
    return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
  }

  function formatDateTime(value) {
    const d = new Date(value);
    if (!value || Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  }

  function renderCabinetAside(data) {
    const list = achievementsFor(data);
    let unlocked = 0;
    setContainer("cabAchievements", list.map(([icon, title, desc, cur, goal]) => {
      const done = cur >= goal;
      if (done) unlocked += 1;
      const pct = percent(Math.min(cur, goal), goal);
      return `
        <div class="cab-ach${done ? " done" : ""}" title="${escapeHTML(desc)}">
          <span class="cab-ach-icon"><svg class="icon"><use href="#icon-${icon}"/></svg></span>
          <span class="cab-ach-body">
            <strong>${title}</strong>
            <small>${escapeHTML(desc)}</small>
            <span class="cab-ach-bar"><span style="width:${pct}%"></span></span>
          </span>
          <span class="cab-ach-state">${done ? '<svg class="icon"><use href="#icon-check"/></svg>' : pct + "%"}</span>
        </div>`;
    }).join(""));
    document.getElementById("cabAchCount").textContent = `${unlocked} / ${list.length}`;

    document.getElementById("cabRegDate").textContent = formatDate(data.created_at) || "—";
    document.getElementById("cabLastLogin").textContent = formatDateTime(data.last_login);
    document.getElementById("cabDays").textContent = formatNumber(daysSince(data.created_at));
  }

  async function loadProfile() {
    showCabinet("loading");
    try {
      const res = await fetch(API.profile);
      if (res.status === 401) {
        showCabinet("guest");
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.authenticated) {
        showCabinet("guest");
        return;
      }
      renderCabinet(data);
      renderCabinetAside(data);
      showCabinet("ready");
    } catch {
      showCabinet("guest");
    }
  }

  // Вкладки кабинета
  document.querySelectorAll("[data-cab-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      const name = tab.dataset.cabTab;
      document.querySelectorAll("[data-cab-tab]").forEach((t) => {
        const on = t === tab;
        t.classList.toggle("active", on);
        t.setAttribute("aria-selected", String(on));
      });
      document.querySelectorAll("[data-cab-panel]").forEach((panel) => {
        panel.classList.toggle("active", panel.dataset.cabPanel === name);
      });
    });
  });

  // Копирование Steam ID
  document.getElementById("cabIds")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-copy]");
    if (!btn) return;
    const text = btn.dataset.copy;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const tmp = document.createElement("textarea");
      tmp.value = text;
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand("copy");
      tmp.remove();
    }
    btn.classList.add("copied");
    btn.querySelector("use")?.setAttribute("href", "#icon-check");
    setTimeout(() => {
      btn.classList.remove("copied");
      btn.querySelector("use")?.setAttribute("href", "#icon-copy");
    }, 1500);
  });

  document.getElementById("cabDeposit")?.addEventListener("click", () => openModal("modalDeposit"));

  /* ===== Auth state ===== */
  function formatBalance(value) {
    const num = Number(value) || 0;
    return num.toFixed(2);
  }

  let isAuthenticated = false;
  async function checkAuth() {
    try {
      const data = await fetchJSON("/api/me");
      if (data.authenticated) {
        isAuthenticated = true;
        document.getElementById("btnLogin")?.classList.add("hidden");
        document.getElementById("userBar")?.classList.add("visible");
        const nameEl = document.getElementById("userName");
        const avatarEl = document.getElementById("userAvatar");
        const balanceEl = document.getElementById("userBalance");
        const steamIdLabel = document.getElementById("userSteamId");
        const profileLink = document.getElementById("userProfileLink");
        if (nameEl) nameEl.textContent = data.name || "Профиль";
        setAvatar(avatarEl, data.avatar, data.name);
        if (balanceEl) balanceEl.textContent = formatBalance(data.balance);
        if (steamIdLabel) steamIdLabel.textContent = data.steam_id || "";
        if (profileLink && data.profile_url) profileLink.href = data.profile_url;
        const steamIdEl = document.getElementById("depositSteamId");
        if (steamIdEl) steamIdEl.value = data.steam_id;
        startNotifications();
        // Админам — ссылка на панель рядом с профилем
        if (data.is_admin && !document.getElementById("adminLink")) {
          const link = document.createElement("a");
          link.id = "adminLink";
          link.href = "/admin";
          link.className = "btn btn-outline";
          link.textContent = "Админка";
          link.style.cssText = "padding:8px 12px;font-size:13px;white-space:nowrap";
          document.getElementById("userBar")?.before(link);
        }
        // Администрации сервера — ссылка на панель модерации (тикеты, баны, муты)
        if (data.is_staff && !document.getElementById("staffLink")) {
          const link = document.createElement("a");
          link.id = "staffLink";
          link.href = "/staff";
          link.className = "btn btn-outline";
          link.textContent = "Модерация";
          link.style.cssText = "padding:8px 12px;font-size:13px;white-space:nowrap";
          document.getElementById("userBar")?.before(link);
        }
      }
    } catch { /* not logged in */ }
  }

  /* ===== Жалобы (тикеты) ===== */
  const CSRF = document.querySelector('meta[name="csrf-token"]')?.content || "";
  const REP_STATUS = { open: "open", in_progress: "work", closed: "done", rejected: "rej" };

  function postJSON(url, data) {
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
      body: JSON.stringify(data || {}),
    }).then((r) => r.json().catch(() => ({})).then((d) => ({ ok: r.ok, status: r.status, data: d })));
  }

  function repStatusHTML(r) {
    return `<span class="rep-status rep-status--${REP_STATUS[r.status] || "open"}">${escapeHTML(r.status_name)}</span>`;
  }

  async function loadReportsPage() {
    const guest = document.getElementById("repGuest");
    const layout = document.getElementById("repLayout");
    document.getElementById("repThread").hidden = true;
    try {
      const res = await fetch("/api/reports/my");
      if (res.status === 401) {
        guest.hidden = false;
        layout.hidden = true;
        return;
      }
      const data = await res.json();
      guest.hidden = true;
      layout.hidden = false;
      const list = document.getElementById("repList");
      if (data.enabled === false) {
        list.innerHTML = emptyHTML("Жалобы временно недоступны");
        return;
      }
      list.innerHTML = (data.items || []).length
        ? data.items.map((r) => `
          <button class="rep-item" type="button" data-rep-open="${r.id}">
            <span class="rep-item-top"><b>#${r.id} · ${escapeHTML(r.target_name)}</b>${repStatusHTML(r)}</span>
            <span class="rep-item-sub">${escapeHTML(r.reason)} · ${r.source === "game" ? "из игры" : "с сайта"} · ${escapeHTML(r.time)}</span>
          </button>`).join("")
        : emptyHTML("Вы ещё не отправляли жалоб");
    } catch {
      document.getElementById("repList").innerHTML = emptyHTML("Не удалось загрузить жалобы");
    }
  }

  async function openReportThread(id) {
    const box = document.getElementById("repThread");
    document.getElementById("repLayout").hidden = true;
    box.hidden = false;
    box.innerHTML = loadingHTML();
    try {
      const data = await fetchJSON(`/api/reports/${id}`);
      const r = data.report;
      const closed = r.status === "closed" || r.status === "rejected";
      box.innerHTML = `
        <button class="rep-back" type="button" data-rep-back>← Все жалобы</button>
        <div class="rep-thread-head">
          <h3>Жалоба #${r.id} на ${escapeHTML(r.target_name)}</h3>${repStatusHTML(r)}
        </div>
        <p class="rep-thread-meta">${escapeHTML(r.reason)} · ${r.source === "game" ? "отправлена из игры" : "отправлена с сайта"}</p>
        ${r.details ? `<div class="rep-details">${escapeHTML(r.details)}</div>` : ""}
        <div class="rep-msgs">
          ${(data.messages || []).length ? data.messages.map((m) => `
            <div class="rep-msg-item${m.is_staff ? " is-staff" : ""}">
              <div class="rep-msg-head"><b>${m.is_staff ? "Администрация" : "Вы"}</b><span>${escapeHTML(m.time)}</span></div>
              <div class="rep-msg-body">${escapeHTML(m.body)}</div>
            </div>`).join("") : '<p class="rep-muted">Администрация ещё не ответила. Обычно это занимает до 3 дней.</p>'}
        </div>
        ${closed ? '<p class="rep-muted">Жалоба закрыта. Если вопрос остался — создайте новую.</p>' : `
        <form class="rep-reply" data-rep-reply="${r.id}">
          <textarea class="rep-input" rows="3" maxlength="2000" required placeholder="Дополнить жалобу или ответить администрации"></textarea>
          <button class="btn btn-primary" type="submit">Отправить</button>
        </form>`}`;
    } catch {
      box.innerHTML = '<button class="rep-back" type="button" data-rep-back>← Все жалобы</button>' + emptyHTML("Не удалось открыть жалобу");
    }
  }

  document.getElementById("repList")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-rep-open]");
    if (btn) openReportThread(btn.dataset.repOpen);
  });

  document.getElementById("repThread")?.addEventListener("click", (e) => {
    if (e.target.closest("[data-rep-back]")) loadReportsPage();
  });

  document.getElementById("repThread")?.addEventListener("submit", async (e) => {
    const form = e.target.closest("[data-rep-reply]");
    if (!form) return;
    e.preventDefault();
    const area = form.querySelector("textarea");
    const btn = form.querySelector("button");
    btn.disabled = true;
    const { ok, data } = await postJSON(`/api/reports/${form.dataset.repReply}/messages`, { body: area.value });
    btn.disabled = false;
    if (ok) openReportThread(form.dataset.repReply);
    else showPaymentNotice(data.error || "Не удалось отправить сообщение", "error");
  });

  /* --- Выбор игрока в жалобе (подсказки) --- */
  const repTarget = document.getElementById("repTarget");
  const repTargetId = document.getElementById("repTargetId");
  const repTargetList = document.getElementById("repTargetList");
  const repTargetHint = document.getElementById("repTargetHint");
  const REP_HINT = repTargetHint?.textContent || "";
  let repPlayers = [];
  let repActive = -1;
  let repSearchTimer = null;
  let repSearchSeq = 0;

  function avatarHTML(p) {
    // Буква ника видна всегда, аватар ложится поверх; не загрузился — просто пропадает
    const letter = escapeHTML((p.name || "?").trim().charAt(0).toUpperCase());
    const img = p.avatar ? `<img src="${escapeHTML(p.avatar)}" alt="" loading="lazy" onerror="this.remove()">` : "";
    return `<span class="rep-ava rep-ava--letter">${letter}${img}</span>`;
  }

  function renderTargetList() {
    if (!repTargetList) return;
    if (!repPlayers.length) {
      repTargetList.innerHTML = `<div class="rep-pop-empty">${repTarget.value.trim()
        ? "Никого не нашли — можно вставить ссылку на профиль Steam"
        : "Пока нет игроков для подсказки"}</div>`;
    } else {
      repTargetList.innerHTML = repPlayers.map((p, i) => `
        <button type="button" class="rep-player${i === repActive ? " is-active" : ""}" role="option" data-i="${i}"
                aria-selected="${i === repActive}">
          ${avatarHTML(p)}
          <span class="rep-player-body">
            <b>${escapeHTML(p.name)}</b>
            <span>${p.online ? `<i class="rep-dot"></i>в сети${p.where ? " · " + escapeHTML(p.where) : ""}`
              : (p.seen ? "был " + escapeHTML(p.seen) : "игрок проекта")}</span>
          </span>
          <span class="rep-player-id">…${escapeHTML(String(p.steam_id).slice(-5))}</span>
        </button>`).join("");
    }
    repTargetList.hidden = false;
    repTarget.setAttribute("aria-expanded", "true");
  }

  function closeTargetList() {
    if (repTargetList) repTargetList.hidden = true;
    repTarget?.setAttribute("aria-expanded", "false");
    repActive = -1;
  }

  async function searchTargets() {
    const seq = ++repSearchSeq;
    try {
      const res = await fetch(`/api/players/search?q=${encodeURIComponent(repTarget.value.trim())}`);
      if (!res.ok) return;
      const data = await res.json();
      if (seq !== repSearchSeq) return;  // пришёл ответ на старый запрос
      repPlayers = data.items || [];
      repActive = -1;
      if (document.activeElement === repTarget) renderTargetList();
    } catch { /* без подсказок тоже можно отправить */ }
  }

  function pickTarget(p) {
    repTarget.value = p.name;
    repTargetId.value = p.steam_id;
    repTargetHint.textContent = `Выбран: ${p.name} · SteamID ${p.steam_id}`;
    repTargetHint.classList.add("is-picked");
    closeTargetList();
  }

  function resetReportPickers() {
    if (repTargetId) repTargetId.value = "";
    if (repTargetHint) { repTargetHint.textContent = REP_HINT; repTargetHint.classList.remove("is-picked"); }
    setReason(document.querySelector("#repReasonList .rep-opt")?.dataset.value);
  }

  repTarget?.addEventListener("focus", () => { searchTargets(); });
  repTarget?.addEventListener("input", () => {
    repTargetId.value = "";   // начали печатать заново — выбор сбрасываем
    repTargetHint.textContent = REP_HINT;
    repTargetHint.classList.remove("is-picked");
    clearTimeout(repSearchTimer);
    repSearchTimer = setTimeout(searchTargets, 200);
  });
  repTarget?.addEventListener("keydown", (e) => {
    if (repTargetList.hidden || !repPlayers.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      repActive = (repActive + step + repPlayers.length) % repPlayers.length;
      renderTargetList();
    } else if (e.key === "Enter" && repActive >= 0) {
      e.preventDefault();
      pickTarget(repPlayers[repActive]);
    } else if (e.key === "Escape") {
      closeTargetList();
    }
  });
  repTargetList?.addEventListener("mousedown", (e) => e.preventDefault());  // не терять фокус поля
  repTargetList?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-i]");
    if (btn) pickTarget(repPlayers[Number(btn.dataset.i)]);
  });
  repTarget?.addEventListener("blur", () => setTimeout(closeTargetList, 120));

  /* --- Выбор причины (своё тёмное меню вместо системного) --- */
  const reasonBtn = document.getElementById("repReasonBtn");
  const reasonList = document.getElementById("repReasonList");

  function setReason(value) {
    if (!value) return;
    document.getElementById("repReason").value = value;
    document.getElementById("repReasonLabel").textContent = value;
    reasonList?.querySelectorAll(".rep-opt").forEach((o) => {
      const on = o.dataset.value === value;
      o.classList.toggle("is-selected", on);
      o.setAttribute("aria-selected", String(on));
    });
  }

  function toggleReasons(open) {
    if (!reasonList) return;
    reasonList.hidden = !open;
    reasonBtn.setAttribute("aria-expanded", String(open));
    if (open) (reasonList.querySelector(".is-selected") || reasonList.querySelector(".rep-opt"))?.focus();
  }

  reasonBtn?.addEventListener("click", () => toggleReasons(reasonList.hidden));
  reasonList?.addEventListener("click", (e) => {
    const opt = e.target.closest(".rep-opt");
    if (!opt) return;
    setReason(opt.dataset.value);
    toggleReasons(false);
    reasonBtn.focus();
  });
  reasonList?.addEventListener("keydown", (e) => {
    const opts = [...reasonList.querySelectorAll(".rep-opt")];
    const i = opts.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); opts[(i + 1) % opts.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); opts[(i - 1 + opts.length) % opts.length].focus(); }
    else if (e.key === "Escape") { toggleReasons(false); reasonBtn.focus(); }
  });
  document.addEventListener("click", (e) => {
    if (reasonList && !reasonList.hidden && !e.target.closest(".rep-select")) toggleReasons(false);
  });

  document.getElementById("repForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = document.getElementById("repMsg");
    const btn = document.getElementById("repSubmit");
    btn.disabled = true;
    msg.className = "rep-msg";
    msg.textContent = "";
    const { ok, data } = await postJSON("/api/reports", {
      target: document.getElementById("repTargetId").value || document.getElementById("repTarget").value,
      reason: document.getElementById("repReason").value,
      details: document.getElementById("repDetails").value,
      evidence: document.getElementById("repEvidence").value,
    });
    btn.disabled = false;
    if (ok) {
      e.target.reset();
      resetReportPickers();
      msg.className = "rep-msg ok";
      msg.textContent = `Жалоба #${data.id} отправлена. Ответ появится здесь и в уведомлениях.`;
      loadReportsPage();
    } else {
      msg.className = "rep-msg err";
      msg.textContent = data.error || "Не удалось отправить жалобу";
    }
  });

  /* ===== Уведомления (колокольчик) ===== */
  let notifTimer = null;
  let notifUnread = 0;

  async function loadNotifications() {
    try {
      const res = await fetch("/api/notifications");
      if (!res.ok) return;
      const data = await res.json();
      notifUnread = data.unread || 0;
      document.getElementById("notifyDot")?.classList.toggle("hidden", notifUnread === 0);
      const balanceEl = document.getElementById("userBalance");
      if (balanceEl && data.balance != null) balanceEl.textContent = formatBalance(data.balance);
      const list = document.getElementById("notifyList");
      if (!list) return;
      list.innerHTML = (data.items || []).length
        ? data.items.map((n, i) => `
          <div class="notif-item notif-item--${escapeHTML(n.kind)}${i < notifUnread ? " is-new" : ""}">
            <span class="notif-icon"><svg class="icon"><use href="#icon-${escapeHTML(n.icon)}"/></svg></span>
            <span class="notif-body">
              <strong>${escapeHTML(n.title)}</strong>
              <span>${escapeHTML(n.text)}</span>
            </span>
            <span class="notif-time">${escapeHTML(n.time)}</span>
          </div>`).join("")
        : '<div class="hdr-dropdown-empty">Уведомлений пока нет</div>';
    } catch { /* нет связи — попробуем в следующий раз */ }
  }

  function startNotifications() {
    loadNotifications();
    clearInterval(notifTimer);
    notifTimer = setInterval(() => { if (!document.hidden) loadNotifications(); }, 60000);
  }

  // Открыли меню — отмечаем всё прочитанным
  document.getElementById("btnNotify")?.addEventListener("click", () => {
    if (!isAuthenticated || notifUnread === 0) return;
    notifUnread = 0;
    document.getElementById("notifyDot")?.classList.add("hidden");
    fetch("/api/notifications/read", { method: "POST" }).catch(() => {});
    setTimeout(() => document.querySelectorAll("#notifyList .is-new").forEach((el) => el.classList.remove("is-new")), 1500);
  });

  document.getElementById("btnLogout")?.addEventListener("click", async () => {
    await fetch("/auth/logout", { method: "POST" });
    window.location.reload();
  });

  /* ===== Header dropdowns ===== */
  const dropdowns = [
    ["btnNotify", "notifyMenu"],
    ["btnProfile", "profileMenu"],
  ];

  function closeDropdowns(except) {
    dropdowns.forEach(([btnId, menuId]) => {
      if (menuId === except) return;
      document.getElementById(menuId)?.classList.remove("open");
      document.getElementById(btnId)?.setAttribute("aria-expanded", "false");
    });
  }

  dropdowns.forEach(([btnId, menuId]) => {
    const btn = document.getElementById(btnId);
    const menu = document.getElementById(menuId);
    btn?.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !menu.classList.contains("open");
      closeDropdowns(menuId);
      menu.classList.toggle("open", willOpen);
      btn.setAttribute("aria-expanded", String(willOpen));
    });
    menu?.addEventListener("click", (e) => e.stopPropagation());
  });

  document.addEventListener("click", () => closeDropdowns());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeDropdowns();
  });

  document.getElementById("btnBalance")?.addEventListener("click", () => openModal("modalDeposit"));

  // «Личный кабинет» из меню аватара
  document.getElementById("btnCabinet")?.addEventListener("click", (e) => {
    e.preventDefault();
    closeDropdowns();
    navigateTo("profile");
    window.scrollTo({ top: 0 });
  });

  /* ===== Магазин привилегий ===== */
  const shopGrid = document.getElementById("shopGrid");
  const shopCards = Array.from(document.querySelectorAll(".prv"));
  let shopSort = "default";

  function cardPeriod(card) {
    return card.querySelector(".prv-period-btn.active")?.dataset.period || "forever";
  }

  function setCardPeriod(card, period) {
    card.querySelectorAll(".prv-period-btn").forEach((b) => {
      const on = b.dataset.period === period;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", String(on));
    });
    const price = card.dataset[period];
    const num = card.querySelector(".prv-price-num");
    if (num) num.textContent = price;
    const label = card.querySelector(".prv-price-period");
    if (label) label.textContent = period === "week" ? "за неделю" : "навсегда";
  }

  function sortShop() {
    if (!shopGrid) return;
    const sorted = shopCards.slice().sort((a, b) => {
      if (shopSort === "default") return a.dataset.order - b.dataset.order;
      const pa = Number(a.dataset[cardPeriod(a)]);
      const pb = Number(b.dataset[cardPeriod(b)]);
      return shopSort === "asc" ? pa - pb : pb - pa;
    });
    sorted.forEach((card) => shopGrid.appendChild(card));
  }

  function setSegActive(group, btn, attr) {
    group?.querySelectorAll(`[${attr}]`).forEach((b) => {
      const on = b === btn;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", String(on));
    });
  }

  function resetBuy(btn) {
    clearTimeout(btn._timer);
    if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
    delete btn.dataset.confirm;
    btn.classList.remove("prv-buy--confirm");
    btn.disabled = false;
  }

  shopCards.forEach((card) => {
    card.querySelectorAll(".prv-period-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        setCardPeriod(card, btn.dataset.period);
        if (shopSort !== "default") sortShop();
      });
    });

    const more = card.querySelector(".prv-more");
    more?.addEventListener("click", () => {
      const open = !card.classList.contains("prv--open");
      card.classList.toggle("prv--open", open);
      more.setAttribute("aria-expanded", String(open));
      const text = more.querySelector(".prv-more-text");
      if (text) {
        if (!text.dataset.closed) text.dataset.closed = text.textContent;
        text.textContent = open ? "Свернуть" : text.dataset.closed;
      }
    });

    const buyBtn = card.querySelector(".prv-buy");
    buyBtn?.addEventListener("click", () => {
      if (!isAuthenticated) {
        window.__demoLogin();
        return;
      }
      if (buyBtn.disabled) return;
      const period = cardPeriod(card);
      const price = Number(card.dataset[period]) || 0;

      // Первое нажатие — просим подтвердить, второе — покупаем
      if (!buyBtn.dataset.confirm) {
        buyBtn.dataset.confirm = "1";
        buyBtn.dataset.label = buyBtn.innerHTML;
        buyBtn.classList.add("prv-buy--confirm");
        buyBtn.textContent = `Подтвердить · ${price.toLocaleString("ru-RU")} монет`;
        buyBtn._timer = setTimeout(() => resetBuy(buyBtn), 5000);
        return;
      }
      clearTimeout(buyBtn._timer);
      buyBtn.disabled = true;
      buyBtn.textContent = "Покупаем…";

      fetch("/api/shop/buy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ privilege: card.dataset.privilege, period }),
      })
        .then((r) => r.json().then((data) => ({ status: r.status, data })))
        .then(({ status, data }) => {
          if (status === 200 && data.ok) {
            showPaymentNotice(`Готово! ${data.title} — привилегия появится на сервере в течение минуты`, "ok");
            loadNotifications();
            const balanceEl = document.getElementById("userBalance");
            if (balanceEl) balanceEl.textContent = formatBalance(data.balance);
            return;
          }
          if (status === 402) {
            // Не хватает монет — открываем пополнение на недостающую сумму
            showPaymentNotice(`Не хватает ${data.need} монет — пополните баланс`, "error");
            if (depositInput) depositInput.value = Math.max(1, data.need || price);
            updateDepositSummary();
            openModal("modalDeposit");
            return;
          }
          showPaymentNotice(data.error || "Не удалось купить привилегию", "error");
        })
        .catch(() => showPaymentNotice("Нет связи с сайтом. Попробуйте ещё раз", "error"))
        .finally(() => resetBuy(buyBtn));
    });
  });

  // Срок сразу для всех карточек
  const periodAll = document.getElementById("shopPeriodAll");
  periodAll?.querySelectorAll("[data-period-all]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setSegActive(periodAll, btn, "data-period-all");
      shopCards.forEach((card) => setCardPeriod(card, btn.dataset.periodAll));
      sortShop();
    });
  });

  // Сортировка по цене
  const sortGroup = document.getElementById("shopSort");
  sortGroup?.querySelectorAll("[data-sort]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setSegActive(sortGroup, btn, "data-sort");
      shopSort = btn.dataset.sort;
      sortShop();
    });
  });

  // Закрытые категории: короткая подсказка «скоро»
  document.querySelectorAll(".shop-cat.locked").forEach((cat) => {
    cat.addEventListener("click", () => {
      cat.classList.remove("shake");
      void cat.offsetWidth;
      cat.classList.add("shake");
    });
  });

  /* ===== Категории магазина ===== */
  const SHOP_CAT_TEXT = {
    privileges: {
      title: "Привилегии",
      subtitle: null, // оставляем исходный текст из шаблона
    },
    agents: {
      title: "Модели игроков",
      // На телефоне курсора нет — подсказываем про нажатие
      subtitle: window.matchMedia("(hover: none)").matches
        ? "Нажмите на карточку, чтобы посмотреть анимацию. Повторное нажатие её остановит"
        : "Наведите курсор на карточку — анимация остановится там, где вы уберёте курсор",
    },
  };
  const shopTitleEl = document.getElementById("shopTitle");
  const shopSubtitleEl = document.getElementById("shopSubtitle");
  const shopSubtitleDefault = shopSubtitleEl ? shopSubtitleEl.innerHTML : "";

  function setShopCat(id) {
    document.querySelectorAll(".shop-cat:not(.locked)").forEach((c) => {
      const on = c.dataset.shopCat === id;
      c.classList.toggle("active", on);
      c.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll("[data-shop-panel]").forEach((p) => {
      p.hidden = p.dataset.shopPanel !== id;
    });
    document.querySelectorAll("[data-only-cat]").forEach((b) => {
      b.hidden = b.dataset.onlyCat !== id;
    });
    const text = SHOP_CAT_TEXT[id];
    if (text && shopTitleEl) shopTitleEl.textContent = text.title;
    if (shopSubtitleEl) {
      if (text && text.subtitle) shopSubtitleEl.textContent = text.subtitle;
      else shopSubtitleEl.innerHTML = shopSubtitleDefault;
    }
    if (id !== "agents") modelPlayers.forEach((pl) => pl.pause());
    // Запоминаем вкладку, чтобы после перезагрузки страницы она не сбрасывалась
    try { sessionStorage.setItem("shopCat", id); } catch { /* нет доступа */ }
  }

  document.querySelectorAll(".shop-cat:not(.locked)").forEach((cat) => {
    cat.addEventListener("click", () => setShopCat(cat.dataset.shopCat));
  });

  /* ===== GIF-плеер: играет при наведении, замирает на текущем кадре ===== */
  // Свой разбор GIF, потому что <img> с гифкой нельзя поставить на паузу.
  function parseGIF(buf) {
    const b = new Uint8Array(buf);
    let p = 0;
    const u16 = () => { const v = b[p] | (b[p + 1] << 8); p += 2; return v; };
    const sig = String.fromCharCode(b[0], b[1], b[2]);
    if (sig !== "GIF") throw new Error("not a gif");
    p = 6;
    const width = u16();
    const height = u16();
    const flags = b[p++];
    p += 2; // фон и пропорции
    let gct = null;
    if (flags & 0x80) {
      const n = 3 * (1 << ((flags & 7) + 1));
      gct = b.subarray(p, p + n);
      p += n;
    }
    const frames = [];
    let gce = { delay: 10, disposal: 0, transIndex: -1 };
    const readSub = () => {
      const parts = [];
      let total = 0;
      for (let len = b[p++]; len; len = b[p++]) {
        parts.push(b.subarray(p, p + len));
        total += len;
        p += len;
      }
      const out = new Uint8Array(total);
      let o = 0;
      parts.forEach((part) => { out.set(part, o); o += part.length; });
      return out;
    };
    while (p < b.length) {
      const block = b[p++];
      if (block === 0x3b) break; // конец файла
      if (block === 0x21) {
        const label = b[p++];
        if (label === 0xf9) {
          p++; // размер блока (4)
          const f = b[p++];
          const delay = u16();
          const ti = b[p++];
          p++; // терминатор
          gce = {
            delay: delay < 2 ? 10 : delay, // как в браузерах: 0–1 → 100 мс
            disposal: (f >> 2) & 7,
            transIndex: f & 1 ? ti : -1,
          };
        } else {
          readSub();
        }
      } else if (block === 0x2c) {
        const x = u16(), y = u16(), w = u16(), h = u16();
        const f = b[p++];
        let lct = null;
        if (f & 0x80) {
          const n = 3 * (1 << ((f & 7) + 1));
          lct = b.subarray(p, p + n);
          p += n;
        }
        const minCode = b[p++];
        const data = readSub();
        frames.push({
          x, y, w, h,
          interlaced: !!(f & 0x40),
          palette: lct || gct,
          minCode, data,
          delay: gce.delay * 10,
          disposal: gce.disposal,
          transIndex: gce.transIndex,
          pixels: null, // распаковываем при первом показе кадра
        });
        gce = { delay: 10, disposal: 0, transIndex: -1 };
      } else {
        break; // битый файл — берём, что успели прочитать
      }
    }
    if (!frames.length) throw new Error("no frames");
    return { width, height, frames };
  }

  function lzwDecode(minCode, data, count) {
    const out = new Uint8Array(count);
    const clear = 1 << minCode;
    const eoi = clear + 1;
    const prefix = new Uint16Array(4096);
    const suffix = new Uint8Array(4096);
    const stack = new Uint8Array(4097);
    let size = minCode + 1;
    let mask = (1 << size) - 1;
    let next = clear + 2;
    let old = -1;
    let first = 0;
    let bits = 0, acc = 0, o = 0, i = 0;
    for (let c = 0; c < clear; c++) suffix[c] = c;
    while (o < count) {
      while (bits < size) {
        if (i >= data.length) return out;
        acc |= data[i++] << bits;
        bits += 8;
      }
      let code = acc & mask;
      acc >>= size;
      bits -= size;
      if (code === clear) {
        size = minCode + 1; mask = (1 << size) - 1; next = clear + 2; old = -1;
        continue;
      }
      if (code === eoi) break;
      if (old === -1) {
        out[o++] = suffix[code];
        old = first = code;
        continue;
      }
      const inCode = code;
      let sp = 0;
      if (code >= next) { stack[sp++] = first; code = old; }
      while (code > clear) { stack[sp++] = suffix[code]; code = prefix[code]; }
      first = suffix[code];
      stack[sp++] = first;
      if (next < 4096) {
        prefix[next] = old;
        suffix[next] = first;
        next++;
        if ((next & mask) === 0 && next < 4096) { size++; mask = (1 << size) - 1; }
      }
      old = inCode;
      while (sp && o < count) out[o++] = stack[--sp];
    }
    return out;
  }

  function framePixels(fr) {
    if (fr.pixels) return fr.pixels;
    const raw = lzwDecode(fr.minCode, fr.data, fr.w * fr.h);
    if (!fr.interlaced) { fr.pixels = raw; return raw; }
    const px = new Uint8Array(raw.length);
    let row = 0;
    [[0, 8], [4, 8], [2, 4], [1, 2]].forEach(([start, step]) => {
      for (let y = start; y < fr.h; y += step) {
        px.set(raw.subarray(row * fr.w, (row + 1) * fr.w), y * fr.w);
        row++;
      }
    });
    fr.pixels = px;
    return px;
  }

  class GifPlayer {
    constructor(gif, canvas) {
      this.gif = gif;
      this.canvas = canvas;
      canvas.width = gif.width;
      canvas.height = gif.height;
      this.ctx = canvas.getContext("2d");
      this.img = this.ctx.createImageData(gif.width, gif.height);
      this.index = -1;       // последний нарисованный кадр
      this.remaining = 0;    // сколько мс ещё показывать текущий кадр
      this.playing = false;
      this.backup = null;    // для disposal = 3
      this.raf = 0;
      this.last = 0;
      this.tick = this.tick.bind(this);
      this.step(); // сразу показываем первый кадр
    }

    disposePrev() {
      const prev = this.gif.frames[this.index];
      if (!prev) return;
      const d = this.img.data;
      const W = this.gif.width;
      if (prev.disposal === 2) {
        for (let y = prev.y; y < prev.y + prev.h; y++) {
          d.fill(0, (y * W + prev.x) * 4, (y * W + prev.x + prev.w) * 4);
        }
      } else if (prev.disposal === 3 && this.backup) {
        d.set(this.backup);
      }
    }

    step() {
      const frames = this.gif.frames;
      const nextIndex = (this.index + 1) % frames.length;
      if (nextIndex === 0) {
        this.img.data.fill(0); // новый круг — с чистого холста
        this.backup = null;
      } else {
        this.disposePrev();
      }
      const fr = frames[nextIndex];
      if (fr.disposal === 3) this.backup = new Uint8ClampedArray(this.img.data);
      const px = framePixels(fr);
      const pal = fr.palette;
      const d = this.img.data;
      const W = this.gif.width, H = this.gif.height;
      if (pal) {
        for (let y = 0; y < fr.h; y++) {
          const gy = fr.y + y;
          if (gy >= H) break;
          for (let x = 0; x < fr.w; x++) {
            const gx = fr.x + x;
            if (gx >= W) break;
            const ci = px[y * fr.w + x];
            if (ci === fr.transIndex) continue;
            const o = (gy * W + gx) * 4;
            d[o] = pal[ci * 3];
            d[o + 1] = pal[ci * 3 + 1];
            d[o + 2] = pal[ci * 3 + 2];
            d[o + 3] = 255;
          }
        }
      }
      this.ctx.putImageData(this.img, 0, 0);
      this.index = nextIndex;
      this.remaining = fr.delay;
    }

    tick(now) {
      if (!this.playing) return;
      let dt = now - this.last;
      this.last = now;
      if (dt > 250) dt = 250; // вкладка была в фоне — не проматываем пачку кадров
      this.remaining -= dt;
      let guard = 0;
      while (this.remaining <= 0 && guard++ < 20) {
        const over = -this.remaining;
        this.step();
        this.remaining -= over;
      }
      this.raf = requestAnimationFrame(this.tick);
    }

    play() {
      if (this.playing || this.gif.frames.length < 2) return;
      this.playing = true;
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
    }

    // Пауза: кадр и остаток его показа сохраняются, следующий play() продолжит отсюда
    pause() {
      this.playing = false;
      cancelAnimationFrame(this.raf);
    }
  }

  // Обёртка над одной карточкой: GIF (canvas) или видео (.webm/.mp4)
  class ModelPreview {
    constructor(media) {
      this.media = media;
      this.src = media.dataset.src;
      this.isVideo = /\.(webm|mp4|mov)(\?|$)/i.test(this.src);
      this.engine = null;
      this.loading = null;
      this.wantPlay = false;
    }

    load() {
      if (this.loading) return this.loading;
      this.media.classList.add("is-loading");
      this.loading = (this.isVideo ? this.loadVideo() : this.loadGif())
        .then(() => {
          this.media.classList.add("is-ready");
          if (this.wantPlay) this.play();
        })
        .catch(() => this.fallback())
        .finally(() => this.media.classList.remove("is-loading"));
      return this.loading;
    }

    loadVideo() {
      return new Promise((resolve, reject) => {
        const v = document.createElement("video");
        v.muted = true;
        v.loop = true;
        v.playsInline = true;
        v.preload = "auto";
        v.setAttribute("aria-hidden", "true");
        v.addEventListener("loadeddata", () => resolve(), { once: true });
        v.addEventListener("error", () => reject(new Error("video")), { once: true });
        v.src = this.src;
        this.media.prepend(v);
        this.engine = {
          play: () => v.play().catch(() => {}),
          pause: () => v.pause(), // видео само остаётся на текущем кадре
        };
      });
    }

    async loadGif() {
      const res = await fetch(this.src);
      if (!res.ok) throw new Error("http " + res.status);
      const gif = parseGIF(await res.arrayBuffer());
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      this.media.prepend(canvas);
      this.engine = new GifPlayer(gif, canvas);
    }

    // Не смогли разобрать файл — показываем как обычную картинку
    fallback() {
      this.media.querySelector("canvas, video")?.remove();
      // Видео браузер не воспроизвёл — вместо «битой» картинки показываем заглушку
      if (this.isVideo) {
        this.media.classList.add("is-empty");
        this.media.removeAttribute("tabindex");
        this.media.insertAdjacentHTML("afterbegin",
          '<div class="mdl-ph" aria-hidden="true"><svg class="icon"><use href="#icon-user"/></svg><span>Превью недоступно</span></div>');
        this.engine = null;
        return;
      }
      const img = document.createElement("img");
      img.className = "mdl-fallback";
      img.alt = "";
      img.src = this.src;
      this.media.prepend(img);
      this.media.classList.add("is-ready");
      this.engine = null;
    }

    play() {
      this.wantPlay = true;
      if (!this.engine) { this.load(); return; }
      this.engine.play();
      this.media.classList.add("is-playing");
    }

    pause() {
      this.wantPlay = false;
      this.engine?.pause();
      this.media.classList.remove("is-playing");
    }

    toggle() {
      if (this.wantPlay) this.pause();
      else this.play();
    }
  }

  const modelPlayers = [];
  const previewObserver = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          const pl = e.target._preview;
          if (!pl) return;
          if (e.isIntersecting) pl.load();
          else pl.pause(); // ушла с экрана — не тратим батарею
        });
      }, { rootMargin: "200px 0px" })
    : null;

  function attachModelPreview(media) {
    const pl = new ModelPreview(media);
    media._preview = pl;
    modelPlayers.push(pl);
    if (previewObserver) previewObserver.observe(media);
    else pl.load();

    // Мышь: наведение — играет, увели — замирает на этом кадре
    media.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") pl.play(); });
    media.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") pl.pause(); });

    // Палец: нажатие включает/ставит на паузу, остальные карточки замирают
    media.addEventListener("pointerup", (e) => {
      if (e.pointerType === "mouse") return;
      const willPlay = !pl.wantPlay;
      modelPlayers.forEach((other) => { if (other !== pl) other.pause(); });
      if (willPlay) pl.play(); else pl.pause();
    });

    // Клавиатура
    media.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        pl.toggle();
      }
    });
    media.addEventListener("blur", () => pl.pause());
  }
  document.querySelectorAll(".mdl-media[data-src]").forEach(attachModelPreview);

  // Открытая ранее вкладка магазина
  try {
    const savedCat = sessionStorage.getItem("shopCat");
    if (savedCat && document.querySelector(`.shop-cat:not(.locked)[data-shop-cat="${savedCat}"]`)) setShopCat(savedCat);
  } catch { /* нет доступа */ }

  /* ===== Поиск модели ===== */
  const modelSearch = document.getElementById("modelSearch");
  const modelCards = Array.from(document.querySelectorAll(".mdl"));
  const modelEmpty = document.getElementById("modelEmpty");
  function filterModels() {
    if (!modelSearch) return;
    const q = modelSearch.value.trim().toLowerCase().replace(/[\s_-]+/g, " ");
    let shown = 0;
    document.querySelectorAll("#modelGrid .mdl").forEach((card) => {
      const name = (card.dataset.name || "").replace(/[\s_-]+/g, " ");
      const ok = !q || name.includes(q);
      card.hidden = !ok;
      if (ok) shown++;
      else card.querySelector(".mdl-media")?._preview?.pause();
    });
    if (modelEmpty) modelEmpty.hidden = shown > 0;
  }
  modelSearch?.addEventListener("input", filterModels);

  /* ===== Покупка модели ===== */
  modelCards.forEach((card) => {
    card.querySelector(".mdl-buy:not(:disabled)")?.addEventListener("click", () => {
      if (!isAuthenticated) {
        window.__demoLogin();
        return;
      }
      const price = card.dataset.price;
      if (depositInput && price) depositInput.value = price;
      updateDepositSummary();
      openModal("modalDeposit");
    });
  });

  /* ===== Магазин моделей: витрина из базы плагина ModelsAndSkins ===== */
  const modelGrid = document.getElementById("modelGrid");
  let modelMedia = {};
  try { modelMedia = JSON.parse(modelGrid?.dataset.media || "{}"); } catch { /* пусто */ }
  const modelKey = (t) => String(t || "").trim().toLowerCase().replace(/[\s_]+/g, "-");

  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }
  function termLabel(days) {
    if (!days) return "Навсегда";
    return `${days} ${plural(days, "день", "дня", "дней")}`;
  }

  // Картинка из mas_items.image (ссылка или имя файла в static/models), иначе — файл по названию модели
  function modelMediaFor(item) {
    const img = String(item.image || "").trim();
    if (img) {
      const src = /^(https?:)?\//.test(img) ? img : "/cases/clutch-time/static/models/" + img.replace(/^\/+/, "");
      const ext = src.split("?")[0].split(".").pop().toLowerCase();
      const kind = ["webm", "mp4", "mov"].includes(ext) ? "video" : ext === "gif" ? "gif" : "image";
      return { src, kind };
    }
    return modelMedia[modelKey(item.name)] || null;
  }

  function modelMediaHTML(item) {
    const m = modelMediaFor(item);
    const name = escapeHTML(item.name);
    if (!m) {
      return `<div class="mdl-media is-empty"><div class="mdl-ph" aria-hidden="true"><svg class="icon"><use href="#icon-user"/></svg></div></div>`;
    }
    if (m.kind === "image") {
      return `<div class="mdl-media is-ready is-still"><img class="mdl-still" src="${escapeHTML(m.src)}" alt="${name}" loading="lazy" decoding="async"></div>`;
    }
    return `<div class="mdl-media" data-src="${escapeHTML(m.src)}" tabindex="0" role="button" aria-label="Превью ${name}: наведите, чтобы проиграть">
        <span class="mdl-hint" aria-hidden="true"><svg class="icon"><use href="#icon-play"/></svg></span></div>`;
  }

  /* --- Выбор срока ползунком (магазин и продление в инвентаре) --- */
  function sortPrices(prices) {
    return (prices || []).slice().sort((a, b) => (Number(a.days) || 1e9) - (Number(b.days) || 1e9));
  }
  const termShort = (days) => (days ? `${days} д` : "∞");

  // Выгода относительно самого короткого срока: цена за день дешевле на N %
  function termSaving(prices, p) {
    const days = Number(p.days) || 0;
    const base = prices.find((x) => Number(x.days) > 0);
    if (!days || !base || base === p) return 0;
    const perDay = Number(p.price) / days;
    const basePerDay = Number(base.price) / Number(base.days);
    const pct = Math.round((1 - perDay / basePerDay) * 100);
    return pct >= 5 ? pct : 0;
  }

  function termPickerHTML(prices) {
    if (!prices.length) return "";
    const n = prices.length;
    const pos = (i) => (n > 1 ? i / (n - 1) : 0);
    const slider = n > 1 ? `
        <div class="tsl" role="slider" tabindex="0" aria-label="Срок покупки"
             aria-valuemin="0" aria-valuemax="${n - 1}" aria-valuenow="0">
          <div class="tsl-track">
            <div class="tsl-fill"></div>
            ${prices.map((p, i) => `<span class="tsl-stop" style="--x:${pos(i)}"></span>`).join("")}
            <div class="tsl-thumb"><span class="tsl-thumb-text"></span></div>
          </div>
          <div class="tsl-labels">
            ${prices.map((p, i) => `<button type="button" class="tsl-label" data-i="${i}" style="--x:${pos(i)}" tabindex="-1">${termShort(Number(p.days) || 0)}</button>`).join("")}
          </div>
        </div>` : "";
    return `
      <div class="term">
        <div class="term-head">
          <span class="term-label"></span>
          <span class="term-right"><span class="term-save" hidden></span><span class="term-price">${COIN}<b></b></span></span>
        </div>
        ${slider}
      </div>`;
  }

  // Плавная смена числа цены
  function tweenNumber(el, to) {
    const from = Number(el.dataset.value);
    el.dataset.value = String(to);
    if (!Number.isFinite(from) || from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = formatNumber(to);
      return;
    }
    cancelAnimationFrame(el._raf);
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 260);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = formatNumber(Math.round(from + (to - from) * e));
      if (k < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  }

  // Подключает ползунок к карточке. onChange вызывается при смене срока.
  function bindTermPicker(card, prices, onChange) {
    const tsl = card.querySelector(".tsl");
    const track = card.querySelector(".tsl-track");
    const n = prices.length;
    card._prices = prices;
    card._term = 0;

    const setPos = (x) => tsl?.style.setProperty("--pos", x);
    const update = (fromUser) => {
      const p = prices[card._term] || prices[0];
      if (!p) return;
      const days = Number(p.days) || 0;
      const label = card.querySelector(".term-label");
      const price = card.querySelector(".term-price b");
      const save = card.querySelector(".term-save");
      if (label) label.textContent = days ? termLabel(days) : "Навсегда";
      if (price) tweenNumber(price, Number(p.price) || 0);
      const pct = termSaving(prices, p);
      if (save) { save.hidden = !pct; save.textContent = pct ? `−${pct}%` : ""; }
      if (tsl) {
        setPos(n > 1 ? card._term / (n - 1) : 0);
        tsl.classList.toggle("is-forever", !days);
        tsl.setAttribute("aria-valuenow", String(card._term));
        tsl.setAttribute("aria-valuetext", `${days ? termLabel(days) : "Навсегда"}, ${p.price} монет`);
        const tt = tsl.querySelector(".tsl-thumb-text");
        if (tt.textContent !== termShort(days)) {
          tt.textContent = termShort(days);
          if (fromUser) { tt.classList.remove("bump"); void tt.offsetWidth; tt.classList.add("bump"); }
        }
        tsl.querySelectorAll(".tsl-stop").forEach((s, i) => s.classList.toggle("is-on", i < card._term));
        tsl.querySelectorAll(".tsl-label").forEach((b, i) => b.classList.toggle("active", i === card._term));
      }
      onChange?.();
      if (fromUser && navigator.vibrate) try { navigator.vibrate(8); } catch { /* нет */ }
    };
    const select = (i, fromUser) => {
      i = Math.max(0, Math.min(n - 1, i));
      if (i === card._term) { setPos(n > 1 ? i / (n - 1) : 0); return; }
      card._term = i;
      update(fromUser);
    };

    if (tsl && track) {
      // Перетаскивание: бегунок едет за пальцем, срок меняется на ходу, при отпускании — защёлкивается
      const ratio = (clientX) => {
        const r = track.getBoundingClientRect();
        const pad = r.height / 2 + 12; // центр бегунка в крайних точках
        return Math.max(0, Math.min(1, (clientX - r.left - pad) / Math.max(1, r.width - pad * 2)));
      };
      let dragging = false;
      track.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        dragging = true;
        tsl.classList.add("is-dragging");
        track.setPointerCapture(e.pointerId);
        const x = ratio(e.clientX);
        setPos(x);
        select(Math.round(x * (n - 1)), true);
        setPos(x);
      });
      track.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const x = ratio(e.clientX);
        const i = Math.round(x * (n - 1));
        if (i !== card._term) select(i, true);
        setPos(x);
      });
      const end = () => {
        if (!dragging) return;
        dragging = false;
        tsl.classList.remove("is-dragging");
        setPos(card._term / (n - 1)); // пружинкой встаёт на выбранный срок
      };
      track.addEventListener("pointerup", end);
      track.addEventListener("pointercancel", end);
      tsl.querySelectorAll(".tsl-label").forEach((b) => b.addEventListener("click", () => select(Number(b.dataset.i), true)));
      tsl.addEventListener("keydown", (e) => {
        const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
        if (k) { e.preventDefault(); select(card._term + k, true); }
        if (e.key === "Home") { e.preventDefault(); select(0, true); }
        if (e.key === "End") { e.preventDefault(); select(n - 1, true); }
      });
    }
    update(false);
  }

  const cardTerm = (card) => (card._prices || [])[card._term || 0];

  async function refreshBalance() {
    try {
      const me = await fetchJSON("/api/me");
      const el = document.getElementById("userBalance");
      if (el && me.balance != null) el.textContent = formatBalance(me.balance);
    } catch { /* не страшно */ }
  }

  // Покупка/продление: первое нажатие — подтверждение, второе — покупка
  async function buyModel(card, btn, relabel) {
    if (!isAuthenticated) { window.__demoLogin(); return; }
    if (btn.disabled) return;
    const term = cardTerm(card);
    if (!term) return;
    const days = Number(term.days) || 0;
    const price = Number(term.price) || 0;
    const reset = () => {
      clearTimeout(btn._timer);
      delete btn.dataset.confirm;
      btn.classList.remove("mdl-buy--confirm");
      btn.disabled = false;
      relabel();
    };
    if (!btn.dataset.confirm) {
      btn.dataset.confirm = "1";
      btn.classList.add("mdl-buy--confirm");
      btn.textContent = `Подтвердить · ${formatNumber(price)} монет`;
      btn._timer = setTimeout(reset, 5000);
      return;
    }
    clearTimeout(btn._timer);
    btn.disabled = true;
    btn.textContent = "Покупаем…";
    try {
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content || "";
      const r = await fetch("/api/models/buy", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify({ item_id: Number(card.dataset.item), days }),
      });
      let data = {};
      try { data = await r.json(); } catch { /* не JSON */ }
      if (r.ok && data.ok) {
        showPaymentNotice(data.message || "Модель куплена", "ok");
        refreshBalance();
        loadNotifications();
        loadModelShop();
        loadInventory();
        return;
      }
      if (r.status === 401) { window.__demoLogin(); return; }
      if (r.status === 402) {
        showPaymentNotice("Не хватает монет — пополните баланс", "error");
        if (depositInput) depositInput.value = Math.max(1, price);
        updateDepositSummary();
        openModal("modalDeposit");
      } else {
        showPaymentNotice(data.error || "Не удалось купить модель", "error");
        if (r.status === 500) refreshBalance(); // деньги вернулись
        if (r.status === 409) { loadModelShop(); loadInventory(); }
      }
    } catch {
      showPaymentNotice("Нет связи с сайтом. Попробуйте ещё раз", "error");
    }
    reset();
  }

  /* --- Карточка магазина --- */
  function modelCardHTML(item) {
    const forText = item.kind === "weapon" ? `Оружие · ${item.for}` : `для ${item.for}`;
    let owned = "";
    if (item.owned_forever) owned = `<span class="mdl-owned mdl-owned--forever"><svg class="icon"><use href="#icon-check"/></svg>Навсегда</span>`;
    else if (item.owned) owned = `<span class="mdl-owned"><svg class="icon"><use href="#icon-clock"/></svg>Есть до ${escapeHTML(shortDate(item.expires_at))}</span>`;
    return `
      <article class="mdl mdl--shop${item.owned ? " mdl--owned" : ""}" data-item="${Number(item.id)}" data-name="${escapeHTML(String(item.name).toLowerCase())}"
               data-owned="${item.owned ? 1 : 0}" data-forever="${item.owned_forever ? 1 : 0}">
        ${modelMediaHTML(item)}
        <div class="mdl-body">
          <div class="mdl-head">
            <h3 class="mdl-name" title="${escapeHTML(item.name)}">${escapeHTML(item.name)}</h3>
            <span class="mdl-for">${escapeHTML(forText)}</span>
          </div>
          ${item.description ? `<p class="mdl-desc">${escapeHTML(item.description)}</p>` : ""}
          ${owned}
          ${item.owned_forever ? "" : termPickerHTML(sortPrices(item.prices))}
          <button type="button" class="mdl-buy"${item.owned_forever ? " disabled" : ""}></button>
        </div>
      </article>`;
  }

  function bindModelCard(card, item) {
    const btn = card.querySelector(".mdl-buy");
    const relabel = () => {
      if (!btn || btn.dataset.confirm) return;
      if (card.dataset.forever === "1") { btn.textContent = "Куплено"; return; }
      const days = Number(cardTerm(card)?.days) || 0;
      const word = card.dataset.owned === "1" && days > 0 ? "Продлить" : "Купить";
      btn.innerHTML = `<svg class="icon"><use href="#icon-cart"/></svg>${word}`;
    };
    bindTermPicker(card, sortPrices(item.prices), () => {
      if (btn?.dataset.confirm) { clearTimeout(btn._timer); delete btn.dataset.confirm; btn.classList.remove("mdl-buy--confirm"); }
      relabel();
    });
    relabel();
    btn?.addEventListener("click", () => buyModel(card, btn, relabel));
  }

  let modelShopLoading = false;
  async function loadModelShop() {
    if (!modelGrid || modelShopLoading) return;
    modelShopLoading = true;
    try {
      const r = await fetch("/api/models/shop", { cache: "no-store" });
      const data = await r.json();
      if (!r.ok || !Array.isArray(data.items)) throw new Error("shop");
      // Цен в базе ещё нет — оставляем витрину-заглушку из шаблона
      if (!data.items.length) return;
      modelPlayers.forEach((pl) => pl.pause());
      modelPlayers.length = 0;
      modelGrid.innerHTML = data.items.map(modelCardHTML).join("");
      modelGrid.querySelectorAll(".mdl").forEach((card, i) => bindModelCard(card, data.items[i]));
      modelGrid.querySelectorAll(".mdl-media[data-src]").forEach(attachModelPreview);
      filterModels();
    } catch {
      // База моделей недоступна — остаётся витрина-заглушка из шаблона
    } finally {
      modelShopLoading = false;
    }
  }
  loadModelShop();

  /* ===== Инвентарь: купленные модели и выбор, что носить в игре ===== */
  function openModelShop() {
    setShopCat("agents");
    navigateTo("shop");
  }
  document.querySelector("[data-inv-shop]")?.addEventListener("click", openModelShop);

  function shortDate(iso) {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });
  }

  function daysLeft(iso) {
    const ms = new Date(iso).getTime() - Date.now();
    return Math.max(0, Math.ceil(ms / 86400000));
  }

  const WEAR_LABEL = { t: "За T", ct: "За CT" };

  function inventoryCardHTML(item) {
    const forText = item.kind === "weapon" ? `Оружие · ${item.for}` : `для ${item.for}`;
    let status;
    if (!item.expires_at) {
      status = `<span class="mdl-owned mdl-owned--forever"><svg class="icon"><use href="#icon-check"/></svg>Навсегда</span>`;
    } else {
      const left = daysLeft(item.expires_at);
      const soon = left <= 3 ? " mdl-owned--soon" : "";
      status = `<span class="mdl-owned${soon}"><svg class="icon"><use href="#icon-clock"/></svg>до ${escapeHTML(shortDate(item.expires_at))}</span>
        <span class="inv-left">осталось ${left} ${plural(left, "день", "дня", "дней")}</span>`;
    }
    const selected = item.selected || [];
    const wear = (item.slots || []).map((s) => {
      const on = selected.includes(s);
      const label = WEAR_LABEL[s] || `На ${item.for}`;
      return `<button type="button" class="inv-wear-btn${on ? " active" : ""}" data-slot="${s}" aria-pressed="${on}">
          ${on ? '<svg class="icon"><use href="#icon-check"/></svg>' : ""}${escapeHTML(label)}</button>`;
    }).join("");
    const prices = sortPrices(item.prices);
    const canExtend = !!item.expires_at && prices.length > 0;
    return `
      <article class="mdl inv-item${selected.length ? " inv-item--worn" : ""}" data-item="${Number(item.id)}" data-name="${escapeHTML(String(item.name).toLowerCase())}">
        ${selected.length ? '<span class="inv-badge"><svg class="icon"><use href="#icon-check"/></svg>В игре</span>' : ""}
        ${modelMediaHTML(item)}
        <div class="mdl-body">
          <div class="mdl-head">
            <h3 class="mdl-name" title="${escapeHTML(item.name)}">${escapeHTML(item.name)}</h3>
            <span class="mdl-for">${escapeHTML(forText)}</span>
          </div>
          <div class="inv-status">${status}</div>
          <div class="inv-wear">
            <span class="inv-wear-title">Носить в игре</span>
            <div class="inv-wear-btns">${wear}</div>
          </div>
          ${canExtend ? `${termPickerHTML(prices)}<button type="button" class="mdl-buy inv-extend"></button>` : ""}
        </div>
      </article>`;
  }

  async function selectModel(card, btn) {
    const on = btn.getAttribute("aria-pressed") !== "true";
    card.querySelectorAll(".inv-wear-btn").forEach((b) => { b.disabled = true; });
    try {
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content || "";
      const r = await fetch("/api/models/select", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify({ item_id: Number(card.dataset.item), slot: btn.dataset.slot, on }),
      });
      let data = {};
      try { data = await r.json(); } catch { /* не JSON */ }
      if (r.status === 401) { window.__demoLogin(); return; }
      showPaymentNotice(data.message || data.error || (r.ok ? "Готово" : "Не удалось сохранить выбор"), r.ok && data.ok ? "ok" : "error");
    } catch {
      showPaymentNotice("Нет связи с сайтом. Попробуйте ещё раз", "error");
    }
    loadInventory(); // в слоте может быть только одна модель — перерисовываем все карточки
  }

  function bindInventoryCard(card, item) {
    card.querySelectorAll(".inv-wear-btn").forEach((b) => b.addEventListener("click", () => selectModel(card, b)));
    const btn = card.querySelector(".inv-extend");
    if (!btn) return;
    const relabel = () => {
      if (btn.dataset.confirm) return;
      const days = Number(cardTerm(card)?.days) || 0;
      btn.innerHTML = `<svg class="icon"><use href="#icon-cart"/></svg>${days ? "Продлить" : "Навсегда"}`;
    };
    bindTermPicker(card, sortPrices(item.prices), () => {
      if (btn.dataset.confirm) { clearTimeout(btn._timer); delete btn.dataset.confirm; btn.classList.remove("mdl-buy--confirm"); }
      relabel();
    });
    btn.addEventListener("click", () => buyModel(card, btn, relabel));
  }

  let inventoryLoading = false;
  async function loadInventory() {
    const grid = document.getElementById("invGrid");
    const guest = document.getElementById("invGuest");
    const empty = document.getElementById("invEmpty");
    const emptyText = document.getElementById("invEmptyText");
    const count = document.getElementById("invCount");
    if (!grid || inventoryLoading) return;
    inventoryLoading = true;
    try {
      const r = await fetch("/api/models/inventory", { cache: "no-store" });
      const data = await r.json();
      if (!r.ok) throw new Error("inventory");
      const items = data.items || [];
      guest.hidden = !!data.authenticated;
      empty.hidden = !data.authenticated || items.length > 0;
      if (emptyText) emptyText.textContent = "Здесь появятся модели, которые вы купите в магазине.";
      if (count) {
        count.hidden = !items.length;
        count.textContent = `${items.length} ${plural(items.length, "модель", "модели", "моделей")}`;
      }
      grid.innerHTML = items.map(inventoryCardHTML).join("");
      grid.querySelectorAll(".inv-item").forEach((card, i) => bindInventoryCard(card, items[i]));
      grid.querySelectorAll(".mdl-media[data-src]").forEach(attachModelPreview);
    } catch {
      grid.innerHTML = "";
      guest.hidden = true;
      if (count) count.hidden = true;
      empty.hidden = false;
      if (emptyText) emptyText.textContent = "Инвентарь временно недоступен, попробуйте обновить страницу чуть позже.";
    } finally {
      inventoryLoading = false;
    }
  }

  /* ===== Cookie ===== */
  const cookieBanner = document.getElementById("cookieBanner");
  let cookieAccepted = false;
  try { cookieAccepted = localStorage.getItem("cookieAccepted") === "1"; } catch { /* нет доступа */ }
  if (cookieAccepted) cookieBanner?.classList.add("hidden");
  document.getElementById("cookieAccept")?.addEventListener("click", () => {
    cookieBanner?.classList.add("hidden");
    try { localStorage.setItem("cookieAccepted", "1"); } catch { /* нет доступа */ }
  });

  /* ===== Init ===== */
  const initialPage = window.location.hash.replace("#", "") || document.body.dataset.defaultPage || "home";
  if (document.getElementById("page-" + initialPage)) {
    navigateTo(initialPage);
  }
  loadOnline();
  checkAuth();
  setInterval(loadOnline, 30000);
})();
