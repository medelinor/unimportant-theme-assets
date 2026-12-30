/*
  Unimportant Theme | License Gate v2.0.0
  Owner: arsoporte.com
  يُستدعى في إصداري Pro وPremium فقط. يحدّد كل إصدار مستواه عبر window.UM_EDITION.

  التغيير عن v1:
  - الخادم (الـ Worker) أصبح يتحقّق من ترويسة Origin الحقيقية بدل الاعتماد فقط على
    قيمة ?domain= المُرسَلة من هذه الصفحة، ويُعيد رمزًا موقّعًا (HMAC) قصير العمر.
  - هذا الملف يحفظ الرمز ويكشفه عبر window.Unimportant.token و
    window.Unimportant.loadModule(name, minTier) لاستخدامه لاحقًا من أي ميزة
    تُخدَّم من الخادم (بدل أن تُكتب كل ميزة مدفوعة داخل القالب نفسه).
  - فلسفة الفشل لم تتغيّر: تعطّل الشبكة/الخادم لا يُغلق الصفحة (حالة "unverified")؛
    فقط رفض صريح من الخادم (نطاق غير مرخّص فعليًا) يُظهر رسالة الترخيص.
*/
(function () {
  "use strict";
  var d = document, w = window, html = d.documentElement;
  if (!d.body || d.body.id === "layout") { return; }

  var WORKER = "https://unimportant-license-api.medelinor.workers.dev/";
  var BUY_URL = "https://unimportant.arsoporte.com/p/store.html"; /* احتياطي: الرابط الفعلي يأتي من الـ Worker */
  var RANK = { free: 0, pro: 1, premium: 2 };
  var KEY = "um_lic_v2";
  var FRESH_MS = 24 * 3600 * 1000;      /* ترخيص محفوظ حديث: يُعتمد فورًا ويُجدَّد بالخلفية */
  var GRACE_MS = 7 * 24 * 3600 * 1000;  /* مهلة السماح عند تعذّر الاتصال */
  var TIMEOUT_MS = 3500;

  var host = (location.hostname || "").toLowerCase().replace(/^www\./, "");
  var need = RANK[w.UM_EDITION];
  if (need === undefined || need < 1) { need = 2; } /* إصدار مجهول = الأعلى */

  var done = false;

  function readCache() {
    try {
      var c = JSON.parse(w.localStorage.getItem(KEY) || "null");
      if (c && c.h === host && RANK[c.t] !== undefined && typeof c.ts === "number") { return c; }
    } catch (e) {}
    return null;
  }
  function writeCache(tier, token) {
    try { w.localStorage.setItem(KEY, JSON.stringify({ h: host, t: tier, tok: token || null, ts: Date.now() })); } catch (e) {}
  }
  function clearCache() { try { w.localStorage.removeItem(KEY); } catch (e) {} }

  function grant(tier, token) {
    done = true;
    w.Unimportant = w.Unimportant || {};
    w.Unimportant.tier = tier;
    w.Unimportant.token = token || null;
    w.Unimportant.edition = need === 2 ? "premium" : "pro";
    w.Unimportant.loadModule = loadModule;
    html.setAttribute("data-license-tier", tier);
    html.classList.add("um-ok");
    var ev;
    try { ev = new CustomEvent("unimportant:licenseReady", { detail: { tier: tier } }); }
    catch (e) { ev = d.createEvent("CustomEvent"); ev.initCustomEvent("unimportant:licenseReady", true, true, { tier: tier }); }
    d.dispatchEvent(ev);
  }

  function lock(buy) {
    done = true;
    clearCache();
    var url = (typeof buy === "string" && /^https:\/\//.test(buy)) ? buy : BUY_URL;
    html.classList.add("um-ok");
    d.body.innerHTML =
      '<div style="visibility:visible;max-width:520px;margin:12vh auto;padding:32px 24px;text-align:center;font:16px/2 Tahoma,Arial,sans-serif;direction:rtl">' +
      '<h1 style="font-size:22px;margin:0 0 8px">هذا الإصدار غير مرخّص لهذا النطاق</h1>' +
      '<p style="margin:0 0 20px">لاستخدام قالب “غير مهم” على هذا الموقع يلزم الحصول على ترخيص.</p>' +
      '<a href="' + url.replace(/"/g, "&quot;") + '" rel="noopener" style="display:inline-block;padding:10px 26px;background:#111;color:#fff;border-radius:999px;text-decoration:none;font-weight:700">شراء القالب</a>' +
      "</div>";
  }

  /* تعذّر التحقّق (شبكة/خادم): لا نعطّل موقعًا قد يكون مرخّصًا */
  function onFailure(background) {
    if (background || done) { return; }
    var c = readCache();
    if (c && RANK[c.t] >= need && Date.now() - c.ts < GRACE_MS) { grant(c.t, c.tok); }
    else { grant("unverified", null); }
  }

  function verify(background) {
    var ctl = w.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) { ctl.abort(); } onFailure(background); }, TIMEOUT_MS);
    fetch(WORKER + "?domain=" + encodeURIComponent(host), { cache: "no-store", signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        if (r.status === 400) { return r.json().then(function (j) { j = j || {}; j.tier = "free"; return j; }); }
        if (!r.ok) { throw new Error("license"); }
        return r.json();
      })
      .then(function (j) {
        clearTimeout(timer);
        var tier = j && j.tier;
        if (RANK[tier] === undefined) { throw new Error("license"); }
        if (RANK[tier] >= need) {
          writeCache(tier, j.token);
          if (!done) { grant(tier, j.token); }
        } else {
          /* رفض صريح من الخادم لهذا النطاق: هذه ليست حالة تعطّل، بل ترخيص غير كافٍ فعليًا */
          lock(j.buy);
        }
      })
      .catch(function () { clearTimeout(timer); onFailure(background); });
  }

  /* تحميل ميزة واحدة مخدومة من الخادم، فقط إن وُجد رمز صالح لهذه الجلسة */
  function loadModule(name, minTier) {
    var tok = w.Unimportant && w.Unimportant.token;
    if (!tok || !name) { return Promise.resolve(false); }
    var url = WORKER + "module?name=" + encodeURIComponent(name) +
      "&token=" + encodeURIComponent(tok) +
      "&min=" + encodeURIComponent(minTier || "pro");
    return fetch(url, { cache: "no-store" })
      .then(function (r) { if (!r.ok) { throw new Error("module"); } return r.text(); })
      .then(function (code) {
        var s = d.createElement("script");
        s.textContent = code;
        d.body.appendChild(s);
        return true;
      })
      .catch(function () { return false; });
  }

  var c = readCache();
  if (c && RANK[c.t] >= need && Date.now() - c.ts < FRESH_MS) {
    grant(c.t, c.tok);
    verify(true);
  } else {
    verify(false);
  }
})();
