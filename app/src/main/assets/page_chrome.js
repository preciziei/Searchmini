// page_chrome.js
//
// Hides the Google search-mode strip (AI Mode, All, Images, Videos, News).
// Injected at document start and again from injectAllOverrides. The second
// run no-ops. Subframes and non-search Google pages are ignored.
//
// Class names on this page are not stable, so the tab strip is detected from
// role="tablist" / role="navigation" plus udm= / tbm= links. A MutationObserver
// re-applies the hide because AI Mode re-renders as a single-page app.

(function () {
  if (window !== window.top) return;
  if (window.__searchminiPageChrome) return;

  var host = (location.hostname || "").toLowerCase();
  if (!/(^|\.)google\./.test(host)) return;
  if (/^(accounts|myaccount|consent|mail|drive|docs|ogs)\./.test(host)) return;

  var path = location.pathname || "";
  if (path !== "/" && path !== "/ai" && path.indexOf("/ai/") !== 0 &&
      path !== "/search" && path.indexOf("/search/") !== 0) {
    return;
  }

  window.__searchminiPageChrome = true;

  var MODE_LABELS = {
    "ai mode": 1,
    "all": 1,
    "images": 1,
    "videos": 1,
    "news": 1,
    "books": 1,
    "shopping": 1,
    "short videos": 1,
    "forums": 1,
    "web": 1,
    "maps": 1,
    "flights": 1,
    "finance": 1
  };
  var SPECIFIC_LABELS = {
    "ai mode": 1,
    "images": 1,
    "videos": 1,
    "news": 1,
    "books": 1,
    "shopping": 1,
    "short videos": 1,
    "forums": 1
  };

  var scheduled = false;
  var started = false;

  function entryLabel(el) {
    var text = el.getAttribute("aria-label") || el.textContent || "";
    return text.replace(/\s+/g, " ").trim().toLowerCase();
  }

  function modeScore(container) {
    var nodes = container.querySelectorAll('a, button, [role="tab"], [role="link"]');
    var hits = 0;
    var hrefHits = 0;
    var specific = 0;
    for (var i = 0; i < nodes.length; i++) {
      var href = nodes[i].getAttribute("href") || "";
      var label = entryLabel(nodes[i]);
      var hrefHit = /[?&#]udm=/.test(href) || /[?&#]tbm=/.test(href);
      var labelHit = !!MODE_LABELS[label];
      if (!hrefHit && !labelHit) continue;
      hits++;
      if (hrefHit) hrefHits++;
      if (SPECIFIC_LABELS[label]) specific++;
    }
    return { hits: hits, hrefHits: hrefHits, specific: specific };
  }

  function isModeBar(el) {
    var score = modeScore(el);
    return score.hits >= 3 && (score.hrefHits >= 1 || score.specific >= 2);
  }

  function tightModeBar(root) {
    if (!isModeBar(root)) return null;
    var children = root.children;
    for (var i = 0; i < children.length; i++) {
      if (isModeBar(children[i])) return tightModeBar(children[i]);
    }
    return root;
  }

  function hideModeBars() {
    var lists = document.querySelectorAll('[role="tablist"], [role="navigation"]');
    for (var i = 0; i < lists.length; i++) {
      var bar = tightModeBar(lists[i]);
      if (!bar) continue;
      bar.setAttribute("data-searchmini-tabs", "1");
      bar.style.setProperty("display", "none", "important");
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    var raf = window.requestAnimationFrame || function (fn) { setTimeout(fn, 16); };
    raf(function () {
      scheduled = false;
      hideModeBars();
    });
  }

  function start() {
    if (started || !document.documentElement) return;
    started = true;
    hideModeBars();
    if (!window.MutationObserver) return;
    var observer = new MutationObserver(schedule);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["href", "role", "aria-label"]
    });
  }

  if (document.documentElement) start();
  else document.addEventListener("readystatechange", start);
})();
