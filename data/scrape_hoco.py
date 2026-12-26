import json
import re
import time
from urllib.parse import parse_qs, urlparse

import pandas as pd
import requests
from bs4 import BeautifulSoup

# Load your Hoco CSV
df = pd.read_csv("hoconepal26dec2026.csv")

OUTPUT_CSV = "hoco_detailed_products.csv"
OUTPUT_XLSX = "hoco_detailed_products.xlsx"

headers = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
}


def unwrap_wsrv_image(img_url: str) -> str:
  """Removes the wsrv.nl resize proxy to get the original full-res image URL."""
  if not isinstance(img_url, str):
    return ""
  if "wsrv.nl" in img_url and "url=" in img_url:
    parsed = parse_qs(urlparse(img_url).query)
    if "url" in parsed and parsed["url"]:
      return parsed["url"][0]
  return img_url


def extract_json_ld_product(soup: BeautifulSoup) -> dict:
  """Extracts structured Product data from <script type='application/ld+json'>."""
  for script in soup.find_all("script", type="application/ld+json"):
    raw = script.string
    if not raw:
      continue
    try:
      data = json.loads(raw)
    except json.JSONDecodeError:
      continue

    candidates = data if isinstance(data, list) else [data]
    expanded = []
    for item in candidates:
      if isinstance(item, dict) and "@graph" in item:
        expanded.extend(item["@graph"])
      else:
        expanded.append(item)

    for item in expanded:
      if isinstance(item, dict) and item.get("@type") == "Product":
        return item
  return {}


def clean_text(el) -> str:
  if not el:
    return ""
  return re.sub(r"\s+", " ", el.get_text(" ", strip=True)).strip()


session = requests.Session()
session.headers.update(headers)

results = []
total = len(df)

for idx, row in df.iterrows():
  url = str(row["flex-1 href"]).strip()
  list_name = str(row.get("sec-pcard__name", "")).strip()
  list_price = str(row.get("sec-pcard__price", "")).strip()
  list_compare = (
      ""
      if pd.isna(row.get("sec-pcard__compare"))
      else str(row.get("sec-pcard__compare", "")).strip()
  )
  list_stock = (
      "" if pd.isna(row.get("flex")) else str(row.get("flex", "")).strip()
  )
  list_img = unwrap_wsrv_image(row.get("sec-pcard__img src", ""))

  record = {
      "url": url,
      "list_name": list_name,
      "list_price": list_price,
      "list_compare_price": list_compare,
      "list_stock_status": list_stock,
      "list_image_full": list_img,
      "page_title": "",
      "sku": "",
      "brand": "HOCO",
      "category_breadcrumb": "",
      "description": "",
      "specifications": "",
      "all_images": "",
      "og_description": "",
      "scrape_status": "ok",
  }

  try:
    res = session.get(url, timeout=20)
    res.raise_for_status()
    soup = BeautifulSoup(res.text, "html.parser")

    # 1. Try JSON-LD structured data first
    ld = extract_json_ld_product(soup)
    if ld:
      record["page_title"] = ld.get("name", "")
      record["sku"] = str(ld.get("sku", ""))
      brand = ld.get("brand")
      if isinstance(brand, dict) and brand.get("name"):
        record["brand"] = brand.get("name")
      elif brand:
        record["brand"] = str(brand)
      record["description"] = BeautifulSoup(
          str(ld.get("description", "")), "html.parser"
      ).get_text(" ", strip=True)

      images = ld.get("image", [])
      if isinstance(images, str):
        images = [images]
      if isinstance(images, list):
        record["all_images"] = " | ".join(
            [unwrap_wsrv_image(i) for i in images if isinstance(i, str)]
        )

    # 2. Fallbacks from HTML if JSON-LD is missing fields
    if not record["page_title"]:
      h1 = soup.select_one("h1")
      record["page_title"] = clean_text(h1)

    og_desc = soup.select_one("meta[property='og:description']")
    if og_desc and og_desc.get("content"):
      record["og_description"] = og_desc["content"].strip()
      if not record["description"]:
        record["description"] = record["og_description"]

    if not record["all_images"]:
      og_img = soup.select_one("meta[property='og:image']")
      if og_img and og_img.get("content"):
        record["all_images"] = unwrap_wsrv_image(og_img["content"])

    # Breadcrumbs / Category path
    bc = soup.select(
        "nav[aria-label*='breadcrumb' i] a, .breadcrumb a, .breadcrumbs a"
    )
    if bc:
      record["category_breadcrumb"] = " > ".join(
          [clean_text(a) for a in bc if clean_text(a)]
      )

    # Specifications / key-value tables
    specs = []
    for tr in soup.select("table tr"):
      cols = [clean_text(td) for td in tr.select("th, td")]
      if len(cols) >= 2 and cols[0] and cols[1]:
        specs.append(f"{cols[0]}: {cols[1]}")
    if specs:
      record["specifications"] = " | ".join(specs)

    # Fallback description container if still empty
    if not record["description"]:
      for selector in [
          "[class*='description' i]",
          "[class*='detail' i]",
          "article",
          "main p",
      ]:
        el = soup.select_one(selector)
        txt = clean_text(el)
        if len(txt) > 30:
          record["description"] = txt
          break

    print(f"[{idx + 1}/{total}] OK: {list_name}")

  except Exception as e:
    record["scrape_status"] = f"error: {e}"
    print(f"[{idx + 1}/{total}] ERROR ({url}): {e}")

  results.append(record)

  # Save checkpoint every 25 products
  if (idx + 1) % 25 == 0 or (idx + 1) == total:
    out_df = pd.DataFrame(results)
    out_df.to_csv(OUTPUT_CSV, index=False, encoding="utf-8-sig")
    out_df.to_excel(OUTPUT_XLSX, index=False)
    print(f"  -> Checkpoint saved ({idx + 1}/{total})")

  time.sleep(0.5)  # Polite delay (~7–8 mins total for 713 URLs)

print(f"\nFinished! Saved to {OUTPUT_XLSX} and {OUTPUT_CSV}")