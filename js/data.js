/** Catalogue data: Google Sheet CSV or local JSON, normalised and cached. Needs config.js. */
(() => {
  "use strict";
  const CFG = window.SITE_CONFIG;
  const FALLBACK = "./assets/data/fallback.json";
  const CACHE_PREFIX = "bwi_sheet_";
  /* Cache TTL: 2 minutes per tab (memory + sessionStorage), shared by catalogue and CMS tabs.
     Google takes roughly 1-5 minutes to publish an edit to a CSV link, so a change can
     take that long plus up to 2 minutes to show. refreshAll() skips only our cache. */
  const TTL = 2 * 60 * 1000;
  const CATEGORIES = { tools: "Tools & Machinery", tech: "Tech & Gadgets" };
  const SHEETS = CFG.sheets || {};
  const memo = new Map(); // tab -> { promise, expires }
  let fallbackRequest = null;
  let merged = null;

  /** RFC 4180 style: quoted commas, "" escapes and line breaks inside cells. */
  function parseCSV(text, required = []) {
    const rows = [];
    let row = [],
      cell = "",
      quoted = false;
    const src = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (quoted) {
        if (ch !== '"') cell += ch;
        else if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && src[i + 1] === "\n") i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else cell += ch;
    }
    if (cell || row.length) {
      row.push(cell);
      rows.push(row);
    }

    const [head = [], ...body] = rows;
    const keys = head.map((h) => h.trim().toLowerCase());
    const missing = required.filter((k) => !keys.includes(k));
    if (missing.length)
      throw new Error(`Sheet is missing columns: ${missing.join(", ")}`);
    return body
      .filter((r) => r.some((c) => c.trim()))
      .map((r) =>
        Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])),
      );
  }

  const toNumber = (v) => {
    const n = Number(String(v ?? "").replace(/npr|rs\.?|,|\s/gi, ""));
    return n > 0 ? n : null;
  };

  const toSpecs = (v) => {
    if (v && typeof v === "object") return v;
    return Object.fromEntries(
      String(v || "")
        .split("|")
        .map((part) => {
          const [key, ...rest] = part.split(":");
          return [key.trim(), rest.join(":").trim()];
        })
        .filter(([k, val]) => k && val),
    );
  };

  // Split only at commas that start a new URL, so ImageKit "?tr=w-1,q-80" survives
  const toList = (v) =>
    (Array.isArray(v)
      ? v
      : String(v || "").split(/,(?=\s*(?:https?:\/\/|\/|\.\/|assets\/))/)
    )
      .map((s) => s.trim())
      .filter(Boolean);

  // "in_stock", "PRE ORDER", "Out-of-Stock" all become the labels the site compares against
  const STOCK = {
    instock: "In Stock",
    preorder: "Pre-Order",
    outofstock: "Out of Stock",
    soldout: "Out of Stock",
  };
  const toStock = (v) => {
    const raw = String(v ?? "").trim();
    return STOCK[raw.toLowerCase().replace(/[^a-z]/g, "")] || raw || "In Stock";
  };

  function normalize(p) {
    const price = toNumber(p.price);
    const quote =
      String(p.price_type).trim().toUpperCase() === "QUOTE" || !price;
    const gallery = toList(p.gallery_urls);
    const compare = toNumber(p.compare_price);
    return {
      id: String(p.id).trim(),
      name: String(p.name).trim(),
      brand: String(p.brand ?? "").trim(),
      category: p.category || "",
      subcategory: p.subcategory || "",
      price: quote ? null : price,
      compare_price: !quote && compare > price ? compare : null,
      price_type: quote ? "QUOTE" : "FIXED",
      stock_status: toStock(p.stock_status),
      short_desc: p.short_desc || "",
      description: p.description || "",
      specs: toSpecs(p.specs),
      image_url: p.image_url || gallery[0] || "",
      gallery_urls: gallery,
      featured: /^(true|yes|1)$/i.test(String(p.featured).trim()),
    };
  }

  /* ---------- Fetching and caching ---------- */
  async function request(url) {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout?.(8000),
    });
    if (!res.ok) throw new Error(`Request failed (${res.status}): ${url}`);
    return res;
  }

  async function fetchCSV(url, required) {
    const res = await request(url);
    // An unpublished or wrong link returns a web page, not CSV
    if (res.headers.get("content-type")?.includes("text/html"))
      throw new Error(`Not a published CSV link: ${url}`);
    return parseCSV(await res.text(), required);
  }

  function fallbackRows(category) {
    fallbackRequest ||= request(FALLBACK)
      .then((res) => res.json())
      .catch((err) => {
        fallbackRequest = null;
        throw err;
      });
    return fallbackRequest.then((all) =>
      all.filter((p) => p.category === category),
    );
  }

  /** Cached rows for one tab: memory, then sessionStorage, then network. */
  function cachedRows(tab, source, fetcher) {
    const hit = memo.get(tab);
    if (hit && Date.now() < hit.expires) return hit.promise;

    const entry = { expires: Infinity }; // shared while the request is in flight
    entry.promise = (async () => {
      let saved = null;
      try {
        const c = JSON.parse(sessionStorage.getItem(CACHE_PREFIX + tab));
        if (c?.source === source) saved = c;
      } catch {
        /* storage unavailable or corrupt */
      }

      if (saved && Date.now() - saved.at < TTL) {
        entry.expires = saved.at + TTL;
        return saved.rows;
      }
      try {
        const rows = await fetcher();
        const at = Date.now();
        entry.expires = at + TTL;
        try {
          sessionStorage.setItem(
            CACHE_PREFIX + tab,
            JSON.stringify({ source, at, rows }),
          );
        } catch {
          /* full */
        }
        return rows;
      } catch (err) {
        // Prefer old real data over an error. Never swap in samples for a configured tab.
        if (!saved) {
          memo.delete(tab);
          throw err;
        }
        entry.expires = Date.now() + TTL;
        return saved.rows;
      }
    })();
    memo.set(tab, entry);
    return entry.promise;
  }

  /* ---------- Products ---------- */
  function categoryRows(slug) {
    const url = SHEETS[slug];
    return cachedRows(slug, url || FALLBACK, () =>
      url ? fetchCSV(url, ["id", "name"]) : fallbackRows(CATEGORIES[slug]),
    );
  }

  // The tab decides the category, whatever the row says
  const toProducts = (rows, slug) =>
    rows
      .filter((p) => p.id && p.name)
      .map((p) => normalize({ ...p, category: CATEGORIES[slug] }));

  /** Resolves to all products; rejects if either tab cannot be loaded. */
  async function getProducts() {
    const slugs = Object.keys(CATEGORIES);
    const parts = await Promise.all(slugs.map(categoryRows));
    if (!merged || parts.some((rows, i) => rows !== merged.parts[i])) {
      merged = {
        parts,
        list: parts.flatMap((rows, i) => toProducts(rows, slugs[i])),
      };
    }
    return merged.list.slice();
  }

  const getProductById = async (id) =>
    (await getProducts()).find((p) => p.id === id) || null;
  const getFeaturedProducts = async (limit = 4) =>
    (await getProducts()).filter((p) => p.featured).slice(0, limit);

  /** Loads only the requested tab; an empty slug returns everything. */
  async function getProductsByCategory(slug) {
    if (!slug) return getProducts();
    return Object.hasOwn(CATEGORIES, slug)
      ? toProducts(await categoryRows(slug), slug)
      : [];
  }

  /* ---------- Optional content tabs ---------- */
  /** Rows of 'homeSettings' or 'siteInfo'. Resolves to [] if unset or unavailable. */
  async function getSheetRows(tabKey) {
    const url = SHEETS[tabKey];
    if (!url) return [];
    try {
      return await cachedRows(tabKey, url, () => fetchCSV(url));
    } catch (err) {
      console.warn(err);
      return []; // pages keep their built-in text
    }
  }

  /** For tabs with "key" and "value" header columns. */
  async function getKeyValueMap(tabKey) {
    const rows = await getSheetRows(tabKey);
    return Object.fromEntries(
      rows.filter((r) => r.key).map((r) => [r.key, r.value ?? ""]),
    );
  }

  function getImageUrl(url, variant = "card") {
    if (!url) return "";
    try {
      const u = new URL(url, window.location.href);
      if (!u.hostname.endsWith("ik.imagekit.io") || u.searchParams.has("tr"))
        return url;
      const tr = CFG.imageKitTransform[variant] || CFG.imageKitTransform.card;
      return url + (u.search ? tr.replace("?", "&") : tr);
    } catch {
      return url;
    }
  }

  // en-IN gives lakh grouping (1,85,000), as commonly written in Nepal
  const formatAmount = (n) =>
    `${CFG.currency} ${Number(n).toLocaleString("en-IN")}`;
  const formatPrice = (p) =>
    p.price_type === "QUOTE" || !p.price
      ? "Request Quote"
      : formatAmount(p.price);

  /** Clears cached tabs and re-fetches. Reload the page afterwards to redraw it:
      CatalogData.refreshAll().then(() => location.reload()) */
  async function refreshAll() {
    memo.clear();
    fallbackRequest = null;
    merged = null;
    [...new Set([...Object.keys(CATEGORIES), ...Object.keys(SHEETS)])].forEach(
      (tab) => {
        try {
          sessionStorage.removeItem(CACHE_PREFIX + tab);
        } catch {
          /* storage unavailable */
        }
      },
    );
    const content = Object.keys(SHEETS).filter((tab) => !CATEGORIES[tab]);
    const [products] = await Promise.all([
      getProducts(),
      ...content.map(getSheetRows),
    ]);
    return products;
  }

  window.CatalogData = Object.freeze({
    refreshAll,
    getProducts,
    getProductById,
    getFeaturedProducts,
    getProductsByCategory,
    getImageUrl,
    formatPrice,
    formatAmount,
    parseCSV,
    getSheetRows,
    getKeyValueMap,
  });
})();
