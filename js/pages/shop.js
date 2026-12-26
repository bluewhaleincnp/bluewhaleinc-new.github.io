/** Shop page: filtering, sorting and URL state. */
document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const Data = window.CatalogData;
  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const grid = $("shop-products");
  const controls = {
    q: $("search"),
    brand: $("brand-filter"),
    sub: $("subcategory"),
    type: $("availability"),
    sort: $("sort"),
  };

  const CATS = {
    "": {
      title: "All Products",
      subtitle:
        "Tools, machinery and tech gadgets for retail and wholesale buyers.",
    },
    tools: {
      name: "Tools & Machinery",
      title: "Tools & Machinery",
      subtitle: "Power tools, workshop equipment and industrial machinery.",
    },
    tech: {
      name: "Tech & Gadgets",
      title: "Tech & Gadgets",
      subtitle: "Smart devices, accessories and workstation gear.",
    },
  };

  document.querySelectorAll("[data-whatsapp]").forEach((a) => {
    a.href = `https://wa.me/${window.SITE_CONFIG.whatsappNumber}`;
  });

  const params = new URLSearchParams(window.location.search);
  const state = {
    cat: ["tools", "tech"].includes(params.get("cat")) ? params.get("cat") : "",
    q: params.get("q") || "",
    sub: params.get("sub") || "",
    brand: params.get("brand")?.trim() || "",
    type: params.get("type") || "",
    sort: params.get("sort") || "",
  };
  // Ignore unknown dropdown values typed into the URL
  ["type", "sort"].forEach((k) => {
    if (![...controls[k].options].some((o) => o.value === state[k]))
      state[k] = "";
  });

  let products = null;
  let timer;

  function card(p) {
    const url = `product.html?id=${encodeURIComponent(p.id)}`;
    const out = p.stock_status === "Out of Stock";
    const quote = p.price_type === "QUOTE";
    const stockClass = out
      ? "badge--out"
      : p.stock_status === "Pre-Order"
        ? "badge--quote"
        : "badge--stock";
    const off = p.compare_price
      ? Math.round((1 - p.price / p.compare_price) * 100)
      : 0;
    const was = p.compare_price
      ? `<s class="price__old">${esc(Data.formatAmount(p.compare_price))}</s>`
      : "";
    const label = out
      ? "Out of Stock"
      : quote
        ? "Request Quote"
        : "Add to Cart";

    return `
      <article class="product-card reveal">
        <a class="product-card__media" href="${url}" tabindex="-1" aria-hidden="true">
          <img src="${esc(Data.getImageUrl(p.image_url, "card"))}" alt="" width="480" height="480" loading="lazy" decoding="async">
        </a>
        <div class="product-card__body">
          <div class="product-card__meta">
            <span class="product-card__brand">${esc(p.brand || "")}</span>
            <span class="badge ${stockClass}">${esc(p.stock_status)}</span>
          </div>
          <h3 class="product-card__title"><a href="${url}">${esc(p.name)}</a></h3>
          <div class="price-row">
            <span class="price${quote ? " price--quote" : ""}">${esc(Data.formatPrice(p))}</span>
            ${was}
            ${off > 0 ? `<span class="badge badge--off">${off}% OFF</span>` : ""}
          </div>
          <div class="product-card__actions">
            <button type="button" class="${quote ? "btn-quote" : "btn-primary"}" data-id="${esc(p.id)}"${out ? " disabled" : ""}>${label}</button>
            <a class="btn-outline" href="${url}" aria-label="Details for ${esc(p.name)}">Details</a>
          </div>
        </div>
      </article>`;
  }

  const inCategory = () =>
    products.filter((p) => !state.cat || p.category === CATS[state.cat].name);

  // Rebuild a dropdown from the active category, dropping a choice that no longer exists
  function fillSelect(key, field, allLabel) {
    const values = [
      ...new Set(
        inCategory()
          .map((p) => p[field])
          .filter(Boolean),
      ),
    ].sort((a, b) => a.localeCompare(b));
    if (!values.includes(state[key])) state[key] = "";
    controls[key].replaceChildren(
      new Option(allLabel, ""),
      ...values.map((v) => new Option(v, v)),
    );
    controls[key].value = state[key];
  }

  function fillDropdowns() {
    fillSelect("brand", "brand", "All brands");
    fillSelect("sub", "subcategory", "All subcategories");
  }

  const FILTERS = {
    stock: (p) => p.stock_status === "In Stock",
    fixed: (p) => p.price_type === "FIXED",
    quote: (p) => p.price_type === "QUOTE",
  };

  // Quote items have no price, so they go last in both price directions
  const byPrice = (dir) => (a, b) =>
    !a.price - !b.price || dir * ((a.price || 0) - (b.price || 0));
  const SORTS = {
    "": (a, b) => b.featured - a.featured,
    "price-asc": byPrice(1),
    "price-desc": byPrice(-1),
    name: (a, b) => a.name.localeCompare(b.name),
  };

  function syncPage() {
    const { title, subtitle } = CATS[state.cat];
    $("catalog-title").textContent = title;
    $("catalog-subtitle").textContent = subtitle;
    document.title = `${state.cat ? title : "Shop All Products"} | Blue Whale Inc. Nepal`;
    document
      .querySelectorAll(".pill")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.cat === state.cat)),
      );

    const url = new URL(window.location.href);
    Object.entries(state).forEach(([key, value]) => {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    });
    window.history.replaceState(null, "", url);
    window.BlueWhaleUI.markActiveLink();
  }

  function apply() {
    syncPage();
    $("clear-filters").hidden = !(
      state.cat ||
      state.q ||
      state.brand ||
      state.sub ||
      state.type
    );
    if (!products) return; // still loading

    const terms = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = inCategory()
      .filter((p) => {
        const text =
          `${p.name} ${p.id} ${p.brand} ${p.subcategory} ${p.short_desc}`.toLowerCase();
        return (
          (!state.brand || p.brand === state.brand) &&
          (!state.sub || p.subcategory === state.sub) &&
          (!FILTERS[state.type] || FILTERS[state.type](p)) &&
          terms.every((t) => text.includes(t))
        );
      })
      .sort(SORTS[state.sort]);

    grid.innerHTML = list.map(card).join("");
    $("empty-state").hidden = list.length > 0;
    $("results-count").textContent =
      `Showing ${list.length} ${list.length === 1 ? "product" : "products"}`;
    window.BlueWhaleUI.reveal(grid);
  }

  function reset() {
    clearTimeout(timer);
    Object.assign(state, { cat: "", q: "", brand: "", sub: "", type: "" }); // sort order is kept
    controls.q.value = "";
    controls.type.value = "";
    if (products) fillDropdowns();
    apply();
    controls.q.focus();
  }

  async function load() {
    grid.setAttribute("aria-busy", "true");
    grid.innerHTML = '<div class="skeleton" aria-hidden="true"></div>'.repeat(
      8,
    );
    $("results-count").textContent = "Loading products…";
    try {
      products = await Data.getProducts();
      fillDropdowns();
      apply();
    } catch (err) {
      console.error(err);
      $("results-count").textContent = "Products unavailable";
      grid.innerHTML =
        '<div class="state"><p>Products could not load. Check your connection and try again.</p><button type="button" class="btn-primary" data-retry>Try again</button></div>';
    }
    grid.setAttribute("aria-busy", "false");
  }

  document.querySelector(".pills").addEventListener("click", (e) => {
    const pill = e.target.closest(".pill");
    if (!pill) return;
    state.cat = pill.dataset.cat;
    if (products) fillDropdowns();
    apply();
  });

  controls.q.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.q = controls.q.value.trim();
      apply();
    }, 200);
  });

  ["brand", "sub", "type", "sort"].forEach((key) =>
    controls[key].addEventListener("change", () => {
      state[key] = controls[key].value;
      apply();
    }),
  );

  $("clear-filters").addEventListener("click", reset);
  $("reset-filters").addEventListener("click", reset);

  grid.addEventListener("click", (e) => {
    if (e.target.closest("[data-retry]")) return load();
    const btn = e.target.closest("button[data-id]");
    if (!btn) return;
    const product = products.find((p) => p.id === btn.dataset.id);
    if (window.CartManager.add(product) && product.price_type === "QUOTE")
      window.CartManager.open();
  });

  controls.q.value = state.q;
  controls.type.value = state.type;
  controls.sort.value = state.sort;
  apply();
  load();
});
