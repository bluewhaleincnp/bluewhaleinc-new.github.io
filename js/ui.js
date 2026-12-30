/** Shared UI: loader, scroll reveal, drawers, active nav. Load with `defer`. */
(() => {
  "use strict";
  // Old ".html" links: show the clean address, keeping ?query and #hash
  const cleanPath = location.pathname.replace(
    /(\/index)?\.html$/,
    (m, index) => (index ? "/" : ""),
  );
  if (cleanPath !== location.pathname)
    history.replaceState(
      history.state,
      "",
      cleanPath + location.search + location.hash,
    );
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* ---------- Loader: hide on load, or after 1.5s at most ---------- */
  const hideLoader = () =>
    document.querySelector(".page-loader")?.classList.add("hidden");
  if (document.readyState === "complete") hideLoader();
  else {
    window.addEventListener("load", hideLoader, { once: true });
    setTimeout(hideLoader, 1500);
  }

  /* ---------- Scroll reveal ---------- */
  const observer =
    "IntersectionObserver" in window &&
    new IntersectionObserver(
      (entries) => {
        entries.forEach(({ target, isIntersecting }) => {
          if (!isIntersecting) return;
          target.classList.add("visible");
          observer.unobserve(target);
        });
      },
      { rootMargin: "0px 0px -40px" },
    );

  /** Call again after injecting product cards from the sheet. */
  const reveal = (root = document) =>
    $$(".reveal:not(.visible)", root).forEach((el) =>
      observer ? observer.observe(el) : el.classList.add("visible"),
    );

  /* ---------- Drawers ----------
     Open:  <button data-open="mobile-menu" aria-controls="mobile-menu" aria-expanded="false">
     Close: <button data-close>
     Drawers (.drawer#id) and one .overlay are direct children of <body>. */
  let active = null;
  let opener = null;

  const setExpanded = (id, state) =>
    $$(`[data-open="${id}"]`).forEach((btn) =>
      btn.setAttribute("aria-expanded", String(state)),
    );

  const setInert = (state) =>
    [...document.body.children]
      .filter((el) => el !== active && !el.matches(".overlay, script"))
      .forEach((el) => {
        el.inert = state;
      });

  function closeDrawer() {
    if (!active) return;
    setInert(false);
    active.classList.remove("open");
    setExpanded(active.id, false);
    document.querySelector(".overlay")?.classList.remove("open");
    document.body.classList.remove("no-scroll");
    active = null;
    opener?.focus();
  }

  function openDrawer(id) {
    const drawer = document.getElementById(id);
    if (!drawer || drawer === active) return;
    const trigger = document.activeElement;
    closeDrawer();
    opener = trigger;
    active = drawer;
    drawer.classList.add("open");
    setExpanded(id, true);
    setInert(true);
    document.querySelector(".overlay")?.classList.add("open");
    document.body.classList.add("no-scroll");
    (
      drawer.querySelector("[autofocus]") ||
      drawer.querySelector("[data-close]")
    )?.focus();
  }

  document.addEventListener("click", (e) => {
    const openBtn = e.target.closest("[data-open]");
    if (openBtn) return openDrawer(openBtn.dataset.open);
    if (e.target.closest("[data-close], .overlay, .mobile-menu a"))
      closeDrawer();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeDrawer();
  });
  window.matchMedia("(min-width: 62.01rem)").addEventListener("change", (e) => {
    if (e.matches && active?.classList.contains("mobile-menu")) closeDrawer();
  });

  /* ---------- Active nav link ---------- */
  // "/", "/index.html" -> "index"; "/shop.html" and "/shop" -> "shop"
  const pageName = (path) =>
    path
      .split("/")
      .pop()
      .replace(/\.html$/, "") || "index";

  function markActiveLink() {
    const here = new URL(window.location.href);
    $$(".nav-links a").forEach((link) => {
      const url = new URL(link.href);
      const isActive =
        pageName(url.pathname) === pageName(here.pathname) &&
        url.searchParams.get("cat") === here.searchParams.get("cat");
      link.classList.toggle("active", isActive);
      if (isActive) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }

  // WhatsApp links follow config.js on every page
  $$("[data-whatsapp]").forEach((a) => {
    a.href = `https://wa.me/${window.SITE_CONFIG.whatsappNumber}`;
  });

  reveal();
  markActiveLink();

  /* ========== ADDITION: navbar search + floating buttons ========== */
  const CFG = window.SITE_CONFIG;
  const Data = window.CatalogData;
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const scrollBehavior = () => (calm.matches ? "auto" : "smooth");
  const inject = (html) => {
    document.body.insertAdjacentHTML("beforeend", html);
    return document.body.lastElementChild;
  };

  /* ---------- Search panel (opened by data-open="search-panel") ---------- */
  if (Data) {
    const panel = inject(`
      <div class="search-panel" id="search-panel" role="dialog" aria-modal="true" aria-label="Search products">
        <div class="container">
          <form class="search-panel__form" role="search" action="/shop">
            <input type="search" id="site-search" name="q" placeholder="Search by name, brand or SKU" aria-label="Search products" autocomplete="off" autofocus>
            <button type="submit" class="btn-primary">Search</button>
            <button type="button" class="icon-btn" data-close aria-label="Close search">✕</button>
          </form>
          <div class="search-results" aria-live="polite"></div>
        </div>
      </div>`);
    const input = panel.querySelector("input");
    const results = panel.querySelector(".search-results");
    let timer;

    async function suggest() {
      const query = input.value.trim();
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      if (!terms.length) {
        results.innerHTML = "";
        return;
      }
      try {
        const matches = (await Data.getProducts())
          .filter((p) => {
            const text =
              `${p.name} ${p.id} ${p.brand} ${p.subcategory} ${p.short_desc}`.toLowerCase();
            return terms.every((t) => text.includes(t));
          })
          .slice(0, 5);
        if (query !== input.value.trim()) return; // the user has typed more since
        results.innerHTML =
          matches
            .map(
              (p) => `
          <a class="search-result" href="/product?id=${encodeURIComponent(p.id)}">
            <img src="${esc(Data.getImageUrl(p.image_url, "card"))}" alt="" width="48" height="48">
            <span><strong>${esc(p.name)}</strong><small>${esc(p.brand || "")}</small></span>
            <b>${esc(Data.formatPrice(p))}</b>
          </a>`,
            )
            .join("") || '<p class="search-empty">No matching products.</p>';
      } catch {
        results.innerHTML =
          '<p class="search-empty">Suggestions are unavailable. Press Enter to search the shop.</p>';
      }
    }

    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(suggest, 200);
    });

    panel.querySelector("form").addEventListener("submit", (e) => {
      const query = input.value.trim();
      const shopField = document.getElementById("search");
      const clear = document.getElementById("clear-filters");
      if (!query) {
        e.preventDefault();
        return input.focus();
      }
      if (!shopField || !clear) return; // other pages: normal GET to shop.html?q=
      e.preventDefault();
      closeDrawer();
      clear.click(); // search the whole catalogue, not just the active filters
      shopField.value = query;
      shopField.dispatchEvent(new Event("input"));
      shopField.blur();
      document
        .querySelector(".catalog")
        ?.scrollIntoView({ behavior: scrollBehavior() });
    });

    window.addEventListener("pagehide", () => {
      if (active === panel) closeDrawer();
    });
  }

  /* ---------- Floating WhatsApp (cms.js swaps in the Sheet number) ---------- */
  // Generic chat bubble. To use the official WhatsApp mark, paste its SVG here.
  const chatIcon =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v12H10l-6 4z"/></svg>';
  const greeting = encodeURIComponent(
    `Hi ${CFG.siteName.replace(/\.$/, "")}., I have a question about your products.`,
  );
  inject(
    `<a class="fab fab--whatsapp" data-cms-whatsapp="true" href="https://wa.me/${CFG.whatsappNumber}?text=${greeting}" target="_blank" rel="noopener noreferrer" aria-label="Chat with us on WhatsApp">${chatIcon}<span class="fab__tip" aria-hidden="true">Chat with us</span></a>`,
  );

  /* ---------- Back to top (shop page only) ---------- */
  if (document.getElementById("shop-products")) {
    const top = inject(
      '<button type="button" class="fab fab--top" aria-label="Back to top"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>',
    );
    const toggle = () => top.classList.toggle("show", window.scrollY > 400);
    window.addEventListener("scroll", toggle, { passive: true });
    top.addEventListener("click", () =>
      window.scrollTo({ top: 0, behavior: scrollBehavior() }),
    );
    toggle();
  }
  /* ========== END ADDITION ========== */

  window.BlueWhaleUI = Object.freeze({
    openDrawer,
    closeDrawer,
    reveal,
    markActiveLink,
  });
})();
