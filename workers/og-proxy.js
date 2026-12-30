/** Cloudflare Worker: per-product link previews for crawlers that don't run JS.
    Routes: bluewhaleinc.com.np/product* and www.bluewhaleinc.com.np/product* (DNS records must be proxied) */
const SHEET =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vS0tNdi4siqQ6_SP6lCdrVUrCmLJeWL-rGVZspz9tsa2EE3niPlxK5kemNp_JueAuBk3KjUkqALbEw5/pub?single=true&output=csv&gid=";
const TABS = ["0", "1001"]; // tools, tech
const SITE = "https://bluewhaleinc.com.np";
const BOTS =
  /facebookexternalhit|Facebot|WhatsApp|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot/i;

function parseCSV(text) {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const keys = (rows.shift() || []).map((k) =>
    k
      .replace(/^\uFEFF/, "")
      .trim()
      .toLowerCase(),
  );
  return rows.map((r) =>
    Object.fromEntries(keys.map((k, i) => [k, (r[i] || "").trim()])),
  );
}

async function findProduct(id) {
  for (const gid of TABS) {
    const res = await fetch(SHEET + gid, {
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    if (!res.ok) continue;
    const match = parseCSV(await res.text()).find((p) => p.id === id);
    if (match) return match;
  }
  return null;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const id = url.searchParams.get("id")?.trim();
    const wanted =
      id &&
      /^\/product(\.html)?$/.test(url.pathname) &&
      BOTS.test(request.headers.get("user-agent") || "");
    const page = await fetch(request);
    if (!wanted || !page.ok) return page;

    try {
      const p = await findProduct(id);
      if (!p?.name) return page;

      const title = `${p.name} | Blue Whale Inc.`;
      const description = (p.short_desc || p.description || title).slice(
        0,
        160,
      );
      const link = `${SITE}/product?id=${encodeURIComponent(id)}`;
      let image =
        p.image_url || (p.gallery_urls || "").split(/,(?=\s*https?:)/)[0];
      image = image ? new URL(image, `${SITE}/`) : null;

      // JPEG, because some preview crawlers skip .webp or other formats.
      let picture = image?.href;
      if (
        image?.hostname.endsWith("ik.imagekit.io") &&
        !image.searchParams.has("tr")
      ) {
        picture += `${image.search ? "&" : "?"}tr=w-1000,q-80,f-jpg`;
      } else if (image && /\.webp(\?|$)/i.test(image.pathname + image.search)) {
        // Convert third-party .webp images (e.g., cdn2.blanxer.com) to JPEG for WhatsApp/Facebook
        picture = `https://wsrv.nl/?url=${encodeURIComponent(image.href)}&w=1000&q=80&output=jpg`;
      }

      const set = (attribute, value) => ({
        element: (el) => {
          el.setAttribute(attribute, value);
        },
      });
      let rewriter = new HTMLRewriter()
        .on("title", {
          element: (el) => {
            el.setInnerContent(title);
          },
        })
        .on('link[rel="canonical"]', set("href", link))
        .on('meta[property="og:url"]', set("content", link))
        .on(
          'meta[property="og:title"], meta[name="twitter:title"]',
          set("content", title),
        )
        .on(
          'meta[property="og:description"], meta[name="twitter:description"], meta[name="description"]',
          set("content", description),
        );
      if (image) {
        rewriter = rewriter
          .on(
            'meta[property="og:image"], meta[name="twitter:image"]',
            set("content", picture),
          )
          .on(
            'meta[property="og:image:width"], meta[property="og:image:height"]',
            {
              element: (el) => {
                el.remove();
              },
            },
          );
      }
      return rewriter.transform(page);
    } catch {
      return page; // a preview problem must never break the page
    }
  },
};
