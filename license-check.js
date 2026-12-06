(function () {
  "use strict";

  var LICENSE_URL = "https://unimportant-license-api.medelinor.workers.dev/";

  var TIER_ORDER = ["free", "premium", "pro"];

  var FEATURES = {
    readingProgress:    "premium",
    copyShareBox:       "premium",
    autoSources:        "premium",
    autoTOC:            "premium",
    codeBox:            "premium",
    readingTime:        "premium",
    featuredSourceCard: "premium",
    wideImageMobile:    "premium",
    removeFooterCredit: "premium",
    loadMoreNoReload:   "pro",
    structuredDataAuto: "pro"
  };

  function tierRank(tier) {
    var i = TIER_ORDER.indexOf(tier);
    return i === -1 ? 0 : i;
  }

  function applyTier(tier) {
    document.documentElement.setAttribute("data-license-tier", tier);

    var ev;
    try {
      ev = new CustomEvent("unimportant:licenseReady", {
        detail: { tier: tier }
      });
    } catch (e) {
      ev = document.createEvent("CustomEvent");
      ev.initCustomEvent(
        "unimportant:licenseReady",
        true,
        true,
        { tier: tier }
      );
    }

    document.dispatchEvent(ev);
  }

  window.Unimportant = window.Unimportant || {};

  window.Unimportant.hasFeature = function (name) {
    var required = FEATURES[name] || "free";
    var current =
      document.documentElement.getAttribute("data-license-tier") || "free";

    return tierRank(current) >= tierRank(required);
  };

  var settled = false;
  var FALLBACK_MS = 2500;

  setTimeout(function () {
    if (!settled) {
      settled = true;
      applyTier("free");
    }
  }, FALLBACK_MS);

  var host = location.hostname.toLowerCase().replace(/^www\./, "");

  fetch(
    LICENSE_URL + "?domain=" + encodeURIComponent(host),
    { cache: "no-store" }
  )
    .then(function (response) {
      if (!response.ok) {
        throw new Error("License request failed");
      }
      return response.json();
    })
    .then(function (data) {
      if (settled) return;

      var tier = data && data.tier;

      if (TIER_ORDER.indexOf(tier) === -1) {
        tier = "free";
      }

      settled = true;
      applyTier(tier);
    })
    .catch(function () {
      if (!settled) {
        settled = true;
        applyTier("free");
      }
    });
})();
