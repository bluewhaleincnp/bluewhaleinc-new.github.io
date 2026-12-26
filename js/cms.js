/** Fills business details and page copy from Sheet tabs. Needs config.js and data.js. */
document.addEventListener("DOMContentLoaded", async () => {
  "use strict";
  const CFG = window.SITE_CONFIG;
  const Data = window.CatalogData;

  // Later tabs win when a key appears twice: page-specific tabs override page_content
  const tabs = ["pageContent", "homeSettings", "aboutPage", "siteInfo"];
  const maps = await Promise.all(tabs.map((tab) => Data.getKeyValueMap(tab)));
  const values = Object.fromEntries(
    Object.entries(Object.assign({}, ...maps))
      // "Phone Display " and "phone-display" both become phone_display
      .map(([k, v]) => [
        k
          .replace(/[\u200B-\u200D\uFEFF]/g, "")
          .trim()
          .toLowerCase()
          .replace(/[\s-]+/g, "_"),
        String(v).trim(),
      ])
      .filter(([, v]) => v),
  );
  if (!Object.keys(values).length) return; // keep the HTML fallback

  // Accept "98XXXXXXXX" or "+977 98..."; ignore anything too short to dial
  let number = (values.whatsapp_number || "")
    .replace(/\D/g, "")
    .replace(/^00/, "");
  if (/^9\d{9}$/.test(number)) number = `977${number}`;
  if (number.length >= 10) CFG.whatsappNumber = number;

  /** Returns a safe link for the value, or '' if it is not one we allow. */
  function toHref(value, prefix = "") {
    if (prefix === "tel:") {
      // First number only if several are listed; add Nepal's code where it is missing
      let tel = value.split(/[,/|]/)[0].replace(/[^\d+]/g, "");
      if (/^977\d{8,10}$/.test(tel)) tel = `+${tel}`;
      else if (/^9\d{9}$/.test(tel)) tel = `+977${tel}`;
      return tel ? `tel:${tel}` : "";
    }
    if (prefix === "mailto:") return `mailto:${value.replace(/^mailto:/i, "")}`;
    return /^https:\/\//i.test(value) ? value : "";
  }

  function toSrc(el, value) {
    // Owners often paste Google's whole <iframe> code, so pull out just the address
    const url = value.match(/src="([^"]+)"/)?.[1] || value;
    const allowed =
      el.tagName === "IFRAME"
        ? /^https:\/\/www\.google\.com\/maps\//
        : /^https:\/\//i;
    return allowed.test(url) ? url : "";
  }

  const reveal = (el) => {
    el.hidden = false;
    const row = el.closest("[data-cms-row]");
    if (row) row.hidden = false;
  };

  const apply = (attr, set) =>
    document.querySelectorAll(`[${attr}]`).forEach((el) => {
      const value = values[el.getAttribute(attr)];
      if (value && set(el, value) !== false) reveal(el);
    });

  apply("data-cms", (el, v) => {
    el.textContent = v;
  });
  apply("data-cms-href", (el, v) => {
    const href = toHref(v, el.dataset.cmsPrefix);
    if (!href) return false;
    el.href = href;
  });
  apply("data-cms-src", (el, v) => {
    const src = toSrc(el, v);
    if (!src) return false;
    el.src = src;
  });

  // Point every WhatsApp link at the live number, keeping any pre-filled message
  document
    .querySelectorAll('[data-cms-whatsapp="true"], a[href^="https://wa.me/"]')
    .forEach((a) => {
      const query = a.getAttribute("href")?.match(/\?.*$/)?.[0] || "";
      a.href = `https://wa.me/${CFG.whatsappNumber}${query}`;
    });
});
