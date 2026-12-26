/** Blue Whale Inc. site settings. Load before all other scripts. */
let liveWhatsappNumber = "9779863037607"; // used until site_config supplies one

window.SITE_CONFIG = Object.freeze({
  siteName: "Blue Whale Inc.",
  siteUrl: "https://www.bluewhaleinc.com.np",
  // Accessor pair: the object stays frozen, but cms.js can still update the number
  get whatsappNumber() {
    return liveWhatsappNumber;
  },
  set whatsappNumber(value) {
    liveWhatsappNumber = value;
  },
  formspreeEndpoint: "https://formspree.io/f/YOUR_FORM_ID",

  /* Published CSV links: File > Share > Publish to web > pick the tab > CSV.
     Anyone can read a published tab, so keep private data out. */
  sheets: Object.freeze({
    tools:
      "https://docs.google.com/spreadsheets/d/e/2PACX-1vS0tNdi4siqQ6_SP6lCdrVUrCmLJeWL-rGVZspz9tsa2EE3niPlxK5kemNp_JueAuBk3KjUkqALbEw5/pub?gid=0&single=true&output=csv",
    tech: "https://docs.google.com/spreadsheets/d/e/2PACX-1vS0tNdi4siqQ6_SP6lCdrVUrCmLJeWL-rGVZspz9tsa2EE3niPlxK5kemNp_JueAuBk3KjUkqALbEw5/pub?gid=1001&single=true&output=csv",
    homeSettings:
      "https://docs.google.com/spreadsheets/d/e/2PACX-1vS0tNdi4siqQ6_SP6lCdrVUrCmLJeWL-rGVZspz9tsa2EE3niPlxK5kemNp_JueAuBk3KjUkqALbEw5/pub?gid=1002&single=true&output=csv",
    aboutPage:
      "https://docs.google.com/spreadsheets/d/e/2PACX-1vS0tNdi4siqQ6_SP6lCdrVUrCmLJeWL-rGVZspz9tsa2EE3niPlxK5kemNp_JueAuBk3KjUkqALbEw5/pub?gid=1003&single=true&output=csv",
    siteInfo:
      "https://docs.google.com/spreadsheets/d/e/2PACX-1vS0tNdi4siqQ6_SP6lCdrVUrCmLJeWL-rGVZspz9tsa2EE3niPlxK5kemNp_JueAuBk3KjUkqALbEw5/pub?gid=1004&single=true&output=csv",
    pageContent:
      "https://docs.google.com/spreadsheets/d/e/2PACX-1vS0tNdi4siqQ6_SP6lCdrVUrCmLJeWL-rGVZspz9tsa2EE3niPlxK5kemNp_JueAuBk3KjUkqALbEw5/pub?gid=248230834&single=true&output=csv",
  }),

  currency: "NPR",
  imageKitTransform: Object.freeze({
    card: "?tr=w-480,q-80,f-auto",
    detail: "?tr=w-1000,q-85,f-auto",
  }),
});
