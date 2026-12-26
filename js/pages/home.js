/** Home page: featured products and config-driven WhatsApp links. */
document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const Data = window.CatalogData;
  const grid = document.getElementById("featured-products");
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  document.querySelectorAll("[data-whatsapp]").forEach((a) => {
    a.href = `https://wa.me/${window.SITE_CONFIG.whatsappNumber}`;
  });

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

  const skeletons = () => {
    grid.innerHTML = '<div class="skeleton" aria-hidden="true"></div>'.repeat(
      4,
    );
  };

  const message = (text, action) => {
    grid.innerHTML = `<div class="state"><p>${text}</p>${action}</div>`;
  };

  let products = [];

  async function load() {
    grid.setAttribute("aria-busy", "true");
    skeletons();
    try {
      products = await Data.getFeaturedProducts(4);
      if (products.length) {
        grid.innerHTML = products.map(card).join("");
        window.BlueWhaleUI.reveal(grid);
      } else {
        message(
          "No featured products right now.",
          '<a class="btn-outline" href="shop.html">View Full Catalog</a>',
        );
      }
    } catch (err) {
      console.error(err);
      message(
        "Products could not load. Check your connection and try again.",
        '<button type="button" class="btn-primary" data-retry>Try again</button>',
      );
    }
    grid.setAttribute("aria-busy", "false");
  }

  grid.addEventListener("click", (e) => {
    if (e.target.closest("[data-retry]")) return load();
    const btn = e.target.closest("button[data-id]");
    if (!btn) return;
    const product = products.find((p) => p.id === btn.dataset.id);
    // Quote items join the cart too; open it so the next step is visible
    if (window.CartManager.add(product) && product.price_type === "QUOTE")
      window.CartManager.open();
  });

  load();
});
