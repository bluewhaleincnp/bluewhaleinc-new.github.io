/** Product detail page. */
document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const Data = window.CatalogData;
  const CFG = window.SITE_CONFIG;
  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const id = new URLSearchParams(window.location.search).get("id")?.trim();
  const qtyInput = $("product-qty");
  const mainImage = $("main-product-image");
  let product = null;
  let related = [];

  document.querySelectorAll("[data-whatsapp]").forEach((a) => {
    a.href = `https://wa.me/${CFG.whatsappNumber}`;
  });

  function card(p) {
    const url = `/product?id=${encodeURIComponent(p.id)}`;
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

  const getQty = () =>
    Math.min(999, Math.max(1, Math.floor(Number(qtyInput.value)) || 1));
  const pageUrl = () =>
    `${CFG.siteUrl}/product?id=${encodeURIComponent(product.id)}`;
  const absolute = (url) => new URL(url, `${CFG.siteUrl}/`).href;
  const images = () => [
    ...new Set([product.image_url, ...product.gallery_urls].filter(Boolean)),
  ];
  const categorySlug = () =>
    ({ "Tools & Machinery": "tools", "Tech & Gadgets": "tech" })[
      product.category
    ];

  function updateWhatsApp() {
    const text = [
      `Hello ${CFG.siteName}, I am interested in:`,
      `*${product.name}*`,
      `SKU: ${product.id}`,
      `Quantity: ${getQty()}`,
      pageUrl(),
    ].join("\n");
    $("whatsapp-inquiry-btn").href =
      `https://wa.me/${CFG.whatsappNumber}?text=${encodeURIComponent(text)}`;
  }

  /* ---------- Rendering ---------- */
  /** Renders Sheet text as paragraphs and lists using textContent only. */
  function renderFormattedDescription(container, text) {
    // Re-split "1. a 2. b 3. c" typed on one line, only for a true 1, 2, 3 sequence
    const unflatten = (line) => {
      const cuts = [];
      let from = 0;
      for (let n = 1; ; n++) {
        const marker = new RegExp(`(^|\\s)${n}\\.\\s`, "g");
        marker.lastIndex = from;
        const found = marker.exec(line);
        if (!found) break;
        cuts.push(found.index + found[1].length);
        from = marker.lastIndex;
      }
      if (cuts.length < 2) return [line];
      return [0, ...cuts].map((start, i) => line.slice(start, cuts[i]));
    };

    const lines = String(text || "")
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .flatMap(unflatten)
      .map((l) => l.trim())
      .filter(Boolean);

    const nodes = [];
    let list = null;
    lines.forEach((line) => {
      const numbered = line.match(/^(\d{1,3})[.)]\s+(.*)$/);
      const bullet = line.match(/^(?:[-*]\s+|•\s*)(.*)$/);
      if (!numbered && !bullet) {
        list = null;
        nodes.push(
          Object.assign(document.createElement("p"), { textContent: line }),
        );
        return;
      }
      const tag = numbered ? "OL" : "UL";
      if (list?.tagName !== tag) {
        list = document.createElement(tag);
        nodes.push(list);
      }
      const item = document.createElement("li");
      item.textContent = numbered ? numbered[2] : bullet[1];
      if (numbered) item.value = Number(numbered[1]); // keep the Sheet's numbering
      list.append(item);
    });
    container.replaceChildren(...nodes);
  }

  function renderInfo() {
    const out = product.stock_status === "Out of Stock";
    const quote = product.price_type === "QUOTE";
    const slug = categorySlug();
    const catUrl = slug ? `/shop?cat=${slug}` : "/shop";

    $("product-breadcrumb").innerHTML =
      `<a href="/">Home</a> / <a href="${catUrl}">${esc(product.category || "Shop")}</a> / <span aria-current="page">${esc(product.name)}</span>`;
    const stockClass = out
      ? "badge--out"
      : product.stock_status === "Pre-Order"
        ? "badge--quote"
        : "badge--stock";
    $("product-tags").innerHTML = [
      ["badge--category", product.category],
      ["badge--category", product.subcategory],
      [stockClass, product.stock_status],
    ]
      .filter(([, label]) => label)
      .map(([cls, label]) => `<span class="badge ${cls}">${esc(label)}</span>`)
      .join("");
    $("product-title").textContent = product.name;
    $("product-sku").textContent = [
      product.brand && `Brand: ${product.brand}`,
      `SKU: ${product.id}`,
    ]
      .filter(Boolean)
      .join(" · ");
    $("product-short-desc").textContent = product.short_desc;

    if (quote) {
      $("product-price").innerHTML =
        `<div class="quote-callout"><strong>Request Quote</strong><span>Priced to your requirement. Add it to your cart or <a href="/contact?product=${encodeURIComponent(product.id)}#quote">use the quote form</a>.</span></div>`;
    } else {
      const was = product.compare_price;
      const saving = was ? Math.round((1 - product.price / was) * 100) : 0;
      $("product-price").innerHTML =
        `<p class="price price--lg">${esc(Data.formatPrice(product))}${was ? ` <s class="price__old">${esc(Data.formatAmount(was))}</s>` : ""}${saving ? ` <span class="badge badge--stock">Save ${saving}%</span>` : ""}</p>`;
    }

    const button = $("add-to-cart-btn");
    button.className = quote ? "btn-quote" : "btn-primary";
    button.textContent = out
      ? "Out of Stock"
      : quote
        ? "Add to Quote Cart"
        : "Add to Cart";
    button.disabled = out;

    renderFormattedDescription($("product-description"), product.description);
    $("description-panel").hidden = !product.description;
  }

  function showImage(url) {
    const next = Data.getImageUrl(url, "detail");
    if (mainImage.getAttribute("src") === next) return;
    mainImage.classList.add("loading");
    mainImage.src = next;
  }

  function renderGallery() {
    const list = images();
    const thumbs = $("product-thumbnails");
    mainImage.alt = product.name;
    if (list.length) showImage(list[0]);
    thumbs.hidden = list.length < 2;
    thumbs.innerHTML = list
      .map(
        (url, i) => `
      <button type="button" data-url="${esc(url)}" aria-pressed="${i === 0}" aria-label="Show image ${i + 1}">
        <img src="${esc(Data.getImageUrl(url, "card"))}" alt="" width="80" height="60" loading="lazy">
      </button>`,
      )
      .join("");
  }

  function renderSpecs() {
    const specs =
      typeof product.specs === "string"
        ? product.specs.split("|").map((s) => {
            const [k, ...v] = s.split(":");
            return [k.trim(), v.join(":").trim()];
          })
        : Object.entries(product.specs || {});
    const rows = specs.filter(([k, v]) => k && v);
    $("specs-panel").hidden = !rows.length;
    document.querySelector("#product-specs-table tbody").innerHTML = rows
      .map(
        ([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`,
      )
      .join("");
  }

  /* ---------- SEO ---------- */
  const setMeta = (selector, value) =>
    document.querySelector(selector)?.setAttribute("content", value);

  function updateSEO() {
    const title = `${product.name} | ${CFG.siteName}`;
    const description = (
      product.short_desc ||
      product.description ||
      title
    ).slice(0, 160);
    const pictures = images().map((u) =>
      absolute(Data.getImageUrl(u, "detail")),
    );

    document.title = title;
    document.querySelector('link[rel="canonical"]').href = pageUrl();
    setMeta('meta[name="description"]', description);
    ["og", "twitter"].forEach((net) => {
      const attr = net === "og" ? "property" : "name";
      setMeta(`meta[${attr}="${net}:title"]`, title);
      setMeta(`meta[${attr}="${net}:description"]`, description);
      if (pictures[0]) setMeta(`meta[${attr}="${net}:image"]`, pictures[0]);
    });
    setMeta('meta[property="og:url"]', pageUrl());
    // 1200x630 describes the default image only, not product photos
    if (pictures[0])
      document
        .querySelectorAll('meta[property^="og:image:"]')
        .forEach((m) => m.remove());

    const schema = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      sku: product.id,
      url: pageUrl(),
      description: product.description || description,
      image: pictures,
    };
    // Only name a brand the sheet states (brand column or "Brand: X" spec); the store is the seller
    const brand = product.brand || product.specs?.Brand;
    if (brand) schema.brand = { "@type": "Brand", name: brand };
    if (product.price_type === "FIXED") {
      const availability =
        { "Out of Stock": "OutOfStock", "Pre-Order": "PreOrder" }[
          product.stock_status
        ] || "InStock";
      schema.offers = {
        "@type": "Offer",
        url: pageUrl(),
        price: product.price,
        priceCurrency: CFG.currency,
        availability: `https://schema.org/${availability}`,
        seller: { "@type": "Organization", name: CFG.siteName },
      };
    }
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(schema);
    document.head.append(script);
  }

  async function renderRelated() {
    related = (await Data.getProducts())
      .filter((p) => p.category === product.category && p.id !== product.id)
      .sort(
        (a, b) =>
          (b.subcategory === product.subcategory) -
          (a.subcategory === product.subcategory),
      )
      .slice(0, 4);
    $("related-section").hidden = !related.length;
    $("related-products").innerHTML = related.map(card).join("");
  }

  function showProblem(failed) {
    $("product-skeleton").hidden = true;
    $("product-not-found").hidden = false;
    if (failed) {
      $("not-found-title").textContent = "Could not load this product";
      $("not-found-text").textContent = "Check your connection and try again.";
      $("product-retry").hidden = false;
    } else {
      document.title = `Product Not Found | ${CFG.siteName}`;
      document.head.append(
        Object.assign(document.createElement("meta"), {
          name: "robots",
          content: "noindex",
        }),
      );
    }
  }

  async function init() {
    if (!id) return showProblem(false);
    try {
      product = await Data.getProductById(id);
      if (!product) return showProblem(false);
      renderInfo();
      renderGallery();
      renderSpecs();
      updateSEO();
      updateWhatsApp();
      await renderRelated();
      $("product-skeleton").hidden = true;
      $("product-detail").hidden = false;
      window.BlueWhaleUI.reveal($("product-detail"));
    } catch (err) {
      console.error(err);
      showProblem(true);
    }
  }

  /* ---------- Water-droplet loupe (desktop mouse only) ---------- */
  function setupLoupe(img, zoom = 2.75) {
    const frame = img.parentElement;
    const desktop = window.matchMedia(
      "(hover: hover) and (pointer: fine) and (min-width: 992px)",
    );
    const lens = document.createElement("div");
    lens.className = "loupe";
    lens.setAttribute("aria-hidden", "true");
    frame.append(lens);
    let pointer = null; // last mouse position while over the frame
    let queued = false;

    function draw() {
      queued = false;
      const ready =
        pointer &&
        desktop.matches &&
        img.complete &&
        img.naturalWidth &&
        !img.classList.contains("loading");
      frame.classList.toggle("is-zooming", Boolean(ready));
      if (!ready) return;

      const box = img.getBoundingClientRect();
      const outer = frame.getBoundingClientRect();
      // Where object-fit: contain really paints the picture inside the <img>
      const fit = Math.min(
        box.width / img.naturalWidth,
        box.height / img.naturalHeight,
      );
      const width = img.naturalWidth * fit;
      const height = img.naturalHeight * fit;
      const x = pointer.x - box.left - (box.width - width) / 2;
      const y = pointer.y - box.top - (box.height - height) / 2;
      const radius = lens.offsetWidth / 2;
      const inner = lens.clientWidth / 2; // background is measured inside the border

      lens.style.translate = `${pointer.x - outer.left - frame.clientLeft - radius}px ${pointer.y - outer.top - frame.clientTop - radius}px`;
      lens.style.backgroundSize = `${width * zoom}px ${height * zoom}px`;
      lens.style.backgroundPosition = `${inner - x * zoom}px ${inner - y * zoom}px`;
    }

    const schedule = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(draw);
      }
    };
    const track = (e) => {
      if (e.pointerType !== "mouse") return;
      pointer = { x: e.clientX, y: e.clientY };
      schedule();
    };
    frame.addEventListener("pointerenter", track);
    frame.addEventListener("pointermove", track);
    frame.addEventListener("pointerleave", () => {
      pointer = null;
      schedule();
    });

    // Wheel scrolling moves the image under a still mouse
    window.addEventListener(
      "scroll",
      () => {
        if (!pointer) return;
        const r = frame.getBoundingClientRect();
        if (
          pointer.x < r.left ||
          pointer.x > r.right ||
          pointer.y < r.top ||
          pointer.y > r.bottom
        )
          pointer = null;
        schedule();
      },
      { passive: true },
    );
    desktop.addEventListener("change", schedule);

    // Fires for the first image and every thumbnail switch (already the "detail" URL)
    img.addEventListener("load", () => {
      lens.style.backgroundImage = `url("${img.src.replace(/["\\]/g, "\\$&")}")`;
      schedule();
    });
  }

  /* ---------- Events ---------- */
  ["load", "error"].forEach((type) =>
    mainImage.addEventListener(type, () =>
      mainImage.classList.remove("loading"),
    ),
  );

  $("product-thumbnails").addEventListener("click", (e) => {
    const thumb = e.target.closest("button[data-url]");
    if (!thumb) return;
    [...thumb.parentElement.children].forEach((b) =>
      b.setAttribute("aria-pressed", String(b === thumb)),
    );
    showImage(thumb.dataset.url);
  });

  document.querySelector(".qty--lg").addEventListener("click", (e) => {
    const step = e.target.closest("[data-step]");
    if (!step) return;
    qtyInput.value = Math.min(
      999,
      Math.max(1, getQty() + Number(step.dataset.step)),
    );
    updateWhatsApp();
  });
  qtyInput.addEventListener("input", updateWhatsApp);
  qtyInput.addEventListener("change", () => {
    qtyInput.value = getQty();
    updateWhatsApp();
  });

  $("add-to-cart-btn").addEventListener("click", () => {
    if (
      window.CartManager.add(product, getQty()) &&
      product.price_type === "QUOTE"
    )
      window.CartManager.open();
  });

  let copyTimer;
  $("copy-link-btn").addEventListener("click", async (e) => {
    const button = e.currentTarget;
    try {
      await navigator.clipboard.writeText(pageUrl());
      button.textContent = "Copied!";
    } catch {
      button.textContent = "Copy from the address bar";
    }
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      button.textContent = "Copy Product Link";
    }, 2000);
  });

  $("related-products").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-id]");
    if (!btn) return;
    const item = related.find((p) => p.id === btn.dataset.id);
    if (window.CartManager.add(item) && item.price_type === "QUOTE")
      window.CartManager.open();
  });

  $("product-retry").addEventListener("click", () => window.location.reload());

  setupLoupe(mainImage);
  init();
});
