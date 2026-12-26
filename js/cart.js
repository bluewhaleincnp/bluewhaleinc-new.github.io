/** Cart and WhatsApp orders. Load with `defer` after config.js, ui.js and data.js. */
(() => {
  "use strict";
  const CFG = window.SITE_CONFIG;
  const Data = window.CatalogData;
  const KEY = "bwi_cart";
  const MAX_QTY = 999;
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const clampQty = (n) =>
    Math.min(MAX_QTY, Math.max(1, Math.floor(Number(n)) || 1));

  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(saved)
        ? saved
            .filter((i) => i?.id && i.name)
            .map((i) => ({ ...i, qty: clampQty(i.qty) }))
        : [];
    } catch {
      return [];
    }
  }
  let items = read();

  /* ---------- UI shell ---------- */
  const create = (tag, attrs) => {
    const el = Object.assign(document.createElement(tag), attrs);
    document.body.append(el);
    return el;
  };
  if (!document.querySelector(".overlay"))
    create("div", { className: "overlay" });
  const drawer =
    document.getElementById("cart-drawer") ||
    create("aside", { id: "cart-drawer", className: "drawer" });
  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-modal", "true");
  drawer.setAttribute("aria-label", "Your cart");
  drawer.innerHTML = `
    <div class="drawer__head"><h3>Your cart</h3><button type="button" class="icon-btn" data-close aria-label="Close cart">✕</button></div>
    <div class="drawer__body"></div>
    <div class="drawer__foot"></div>`;
  const body = drawer.querySelector(".drawer__body");
  const foot = drawer.querySelector(".drawer__foot");
  const toast = create("div", { className: "toast" });
  toast.setAttribute("role", "status");
  let toastTimer;

  function notify(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
  }

  /* ---------- State ---------- */
  function getTotals() {
    return items.reduce(
      (t, i) => {
        t.count += i.qty;
        if (i.price) t.subtotal += i.price * i.qty;
        else t.quoteCount++;
        return t;
      },
      { count: 0, subtotal: 0, quoteCount: 0 },
    );
  }

  function render() {
    const { count, subtotal, quoteCount } = getTotals();
    document.querySelectorAll(".cart-count").forEach((el) => {
      el.textContent = count;
      el.hidden = !count;
    });

    // Remember which control had focus so re-rendering doesn't drop keyboard users
    const focused = drawer.contains(document.activeElement)
      ? document.activeElement.dataset
      : null;
    const { action, id } = focused || {};

    body.innerHTML = items.length
      ? items
          .map(
            (i) => `
      <div class="cart-item">
        <img src="${esc(Data.getImageUrl(i.image))}" alt="">
        <div>
          <p class="cart-item__name">${esc(i.name)}</p>
          <p class="cart-note">${esc(Data.formatPrice(i))}</p>
          <div class="qty">
            <button type="button" data-action="dec" data-id="${esc(i.id)}" aria-label="Decrease quantity of ${esc(i.name)}">−</button>
            <output>${i.qty}</output>
            <button type="button" data-action="inc" data-id="${esc(i.id)}" aria-label="Increase quantity of ${esc(i.name)}">+</button>
          </div>
        </div>
        <button type="button" class="cart-item__remove" data-action="remove" data-id="${esc(i.id)}" aria-label="Remove ${esc(i.name)}">Remove</button>
      </div>`,
          )
          .join("")
      : '<p class="cart-empty">Your cart is empty. Add products to order on WhatsApp.</p>';

    foot.hidden = !items.length;
    foot.innerHTML = `
      <div class="cart-subtotal"><span>Subtotal</span><span>${subtotal ? esc(Data.formatAmount(subtotal)) : "To be quoted"}</span></div>
      ${quoteCount ? `<p class="cart-note">Subtotal excludes quote-based items (${quoteCount}). We’ll confirm their price.</p>` : ""}
      <button type="button" class="btn-whatsapp btn-block" data-action="order">Order via WhatsApp</button>
      <button type="button" class="btn-outline btn-block" data-action="clear">Clear cart</button>`;

    if (action) {
      const same = [...drawer.querySelectorAll("[data-action]")].find(
        (el) => el.dataset.action === action && el.dataset.id === id,
      );
      (same || drawer.querySelector("[data-close]")).focus();
    }
  }

  function commit() {
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch {
      /* keep in memory */
    }
    render();
    document.dispatchEvent(
      new CustomEvent("cart:change", { detail: getTotals() }),
    );
  }

  function add(product, qty = 1) {
    if (!product) return false;
    if (product.stock_status === "Out of Stock") {
      notify(`${product.name} is out of stock`);
      return false;
    }
    const existing = items.find((i) => i.id === product.id);
    if (existing) existing.qty = clampQty(existing.qty + clampQty(qty));
    else
      items.push({
        id: product.id,
        name: product.name,
        price: product.price,
        price_type: product.price_type,
        stock_status: product.stock_status,
        image: product.image_url,
        qty: clampQty(qty),
      });
    commit();
    notify(`Added to cart: ${product.name}`);
    return true;
  }

  function updateQty(id, qty) {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    if (qty < 1) return remove(id);
    item.qty = clampQty(qty);
    commit();
  }
  function remove(id) {
    items = items.filter((i) => i.id !== id);
    commit();
  }
  function clear() {
    items = [];
    commit();
  }

  /* ---------- WhatsApp ---------- */
  function buildMessage() {
    const { subtotal, quoteCount } = getTotals();
    const lines = items.map((i, n) =>
      [
        `${n + 1}. *${i.name}*`,
        `   SKU: ${i.id}`,
        `   Qty: ${i.qty} × ${Data.formatPrice(i)}`,
        i.price ? `   Line total: ${Data.formatAmount(i.price * i.qty)}` : "",
        i.stock_status === "Pre-Order" ? "   (Pre-Order)" : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
    return [
      `Hello ${CFG.siteName}, I would like to order:`,
      lines.join("\n\n"),
      `*Total: ${subtotal ? Data.formatAmount(subtotal) : "To be quoted"}*` +
        (quoteCount && subtotal
          ? "\n(Excludes quote-based items. Please send their price.)"
          : ""),
      "Name:\nDelivery location:",
    ].join("\n\n");
  }

  function checkout() {
    if (!items.length) return;
    window.open(
      `https://wa.me/${CFG.whatsappNumber}?text=${encodeURIComponent(buildMessage())}`,
      "_blank",
      "noopener",
    );
  }

  /* ---------- Events ---------- */
  drawer.addEventListener("click", (e) => {
    const { action, id } = e.target.closest("[data-action]")?.dataset || {};
    const item = items.find((i) => i.id === id);
    if (action === "inc" && item) updateQty(id, item.qty + 1);
    else if (action === "dec" && item) updateQty(id, item.qty - 1);
    else if (action === "remove") remove(id);
    else if (action === "clear") clear();
    else if (action === "order") checkout();
  });

  // Any <button data-add-to-cart="TM-001"> on any page
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-add-to-cart]");
    if (!btn) return;
    try {
      add(await Data.getProductById(btn.dataset.addToCart));
    } catch {
      notify("Could not add the item. Please try again.");
    }
  });

  window.addEventListener("storage", (e) => {
    if (e.key === KEY || e.key === null) {
      items = read();
      render();
    }
  });

  render();

  // Refresh saved prices and stock against the current catalogue
  if (items.length)
    Data.getProducts()
      .then((products) => {
        items.forEach((item) => {
          const p = products.find((x) => x.id === item.id);
          if (p)
            Object.assign(item, {
              name: p.name,
              price: p.price,
              price_type: p.price_type,
              stock_status: p.stock_status,
              image: p.image_url,
            });
        });
        commit();
      })
      .catch(() => {
        /* keep the saved snapshot */
      });

  window.CartManager = Object.freeze({
    add,
    updateQty,
    remove,
    clear,
    checkout,
    buildMessage,
    getTotals,
    getItems: () => items.map((i) => ({ ...i })),
    open: () => window.BlueWhaleUI.openDrawer("cart-drawer"),
  });
})();
