/** Contact page: prefill, validation and Formspree submission. */
document.addEventListener("DOMContentLoaded", () => {
  "use strict";
  const CFG = window.SITE_CONFIG;
  const $ = (id) => document.getElementById(id);
  const form = $("contact-form");
  const button = $("submit-btn");
  const status = $("form-status");

  /* ---------- Prefill from ?product= and ?sku= ---------- */
  const params = new URLSearchParams(window.location.search);
  const product = params.get("product")?.trim().slice(0, 120);
  const sku = params.get("sku")?.trim().slice(0, 60);
  const ref = [...new Set([product, sku].filter(Boolean))].join(" / ");
  if (ref) {
    $("product-ref").value = ref;
    $("inquiry").value = "Product Quote";
    // Add the product name when the reference is a known SKU
    window.CatalogData.getProductById(sku || product)
      .then((p) => {
        if (p && $("product-ref").value === ref)
          $("product-ref").value = `${p.id} - ${p.name}`;
      })
      .catch(() => {
        /* the SKU alone is enough */
      });
  }

  /* ---------- Validation ---------- */
  const RULES = {
    name: (v) => (v ? "" : "Enter your name."),
    phone: (v) =>
      (v.match(/\p{Nd}/gu) || []).length >= 7
        ? ""
        : "Enter a phone number with at least 7 digits.",
    email: (v) =>
      !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
        ? ""
        : "Check the email address, or leave it blank.",
    message: (v) => (v ? "" : "Tell us what you need."),
  };

  function validate(id) {
    const field = $(id);
    const error = RULES[id](field.value.trim());
    field.setAttribute("aria-invalid", String(Boolean(error)));
    $(`${id}-error`).textContent = error;
    return !error;
  }

  form.addEventListener("input", (e) => {
    if (e.target.getAttribute("aria-invalid") === "true") validate(e.target.id);
  });

  /* ---------- Status banner ---------- */
  function show(type, text, link) {
    status.className = `alert alert--${type}`;
    status.textContent = text;
    if (!link) return;
    const a = Object.assign(document.createElement("a"), {
      href: link,
      target: "_blank",
      rel: "noopener",
      textContent: "Send it on WhatsApp",
    });
    status.append(" ", a);
  }

  // Carries what was typed, so a failed or unconfigured form loses nothing
  function whatsappLink() {
    const d = new FormData(form);
    const text = [
      `Hello ${CFG.siteName},`,
      `Name: ${d.get("name")}`,
      `Phone: ${d.get("phone")}`,
      `Inquiry: ${d.get("inquiry_type")}`,
      d.get("product") ? `Product: ${d.get("product")}` : "",
      d.get("message"),
    ]
      .filter(Boolean)
      .join("\n");
    return `https://wa.me/${CFG.whatsappNumber}?text=${encodeURIComponent(text)}`;
  }

  /* ---------- Submit ---------- */
  form.noValidate = true;
  button.disabled = false;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    status.className = "";
    status.textContent = "";
    const invalid = Object.keys(RULES).filter((id) => !validate(id));
    if (invalid.length) return $(invalid[0]).focus();

    if (CFG.formspreeEndpoint.includes("YOUR_FORM_ID")) {
      return show(
        "warning",
        "The online form is not set up yet. (Site owner: add your Formspree ID in js/config.js.)",
        whatsappLink(),
      );
    }

    button.disabled = true;
    button.textContent = "Sending...";
    try {
      const body = new FormData(form);
      body.append(
        "_subject",
        `${body.get("inquiry_type")} from ${body.get("name")}`,
      );
      const res = await fetch(CFG.formspreeEndpoint, {
        method: "POST",
        body,
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout?.(15000),
      });
      if (!res.ok) throw new Error(`Formspree responded ${res.status}`);
      form.reset();
      show(
        "success",
        "Thank you. Your inquiry has been sent, and we will get back to you.",
      );
    } catch (err) {
      console.error(err);
      show(
        "error",
        "We could not confirm your inquiry was sent. Please try again.",
        whatsappLink(),
      );
    } finally {
      button.disabled = false;
      button.textContent = "Send Inquiry";
    }
  });
});
