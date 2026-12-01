// page_chrome.js
//
// Hides the Google search-mode strip (AI Mode, All, Images, Videos, News)
// and keeps the empty /ai home screen from scrolling until a query is sent.
// Injected at document start and again from injectAllOverrides. The second
// run no-ops. Subframes and non-search Google pages are ignored.
//
// Class names on this page are not stable, so the tab strip is detected from
// role="tablist" / role="navigation" plus udm= / tbm= links. A MutationObserver
// re-applies both behaviors because AI Mode re-renders as a single-page app.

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

  var sent = false;
  var lastPath = location.pathname || "";
  var locked = [];
  var scheduled = false;
  var lastScan = 0;
  var started = false;

  function queryText() {
    try {
      var q = new URLSearchParams(location.search).get("q");
      return q && q.trim() ? q.trim() : "";
    } catch (e) {
      return "";
    }
  }

  function isHome() {
    var p = location.pathname || "";
    return p === "/ai" || p === "/ai/";
  }

  function shouldLock() {
    if (queryText()) return false;
    if (!isHome()) return false;
    return !sent;
  }

  function onUrlChange() {
    var nextPath = location.pathname || "";
    var arrivedHome = (nextPath === "/ai" || nextPath === "/ai/") &&
        (lastPath !== "/ai" && lastPath !== "/ai/");
    lastPath = nextPath;
    if (arrivedHome && !queryText()) sent = false;
    if (queryText()) sent = true;
    apply();
  }

  var origPush = history.pushState;
  var origReplace = history.replaceState;
  if (origPush) {
    history.pushState = function () {
      var ret = origPush.apply(this, arguments);
      onUrlChange();
      return ret;
    };
  }
  if (origReplace) {
    history.replaceState = function () {
      var ret = origReplace.apply(this, arguments);
      onUrlChange();
      return ret;
    };
  }
  window.addEventListener("popstate", onUrlChange);
  window.addEventListener("hashchange", onUrlChange);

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

  function isEditable(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = el.tagName;
    if (tag === "TEXTAREA" || tag === "SELECT") return true;
    if (tag === "INPUT") {
      var type = (el.getAttribute("type") || "text").toLowerCase();
      return type === "text" || type === "search" || type === "";
    }
    if (el.getAttribute("contenteditable") === "true") return true;
    if (el.getAttribute("role") === "textbox") return true;
    return false;
  }

  function composerField(node) {
    var n = node;
    while (n && n !== document) {
      if (isEditable(n)) return n;
      n = n.parentNode;
    }
    return null;
  }

  function fieldValue(field) {
    if (!field) return "";
    if (typeof field.value === "string") return field.value;
    return field.textContent || "";
  }

  function findComposerNear(node) {
    var root = node && node.parentNode;
    for (var depth = 0; root && depth < 5; depth++, root = root.parentNode) {
      if (root === document.body || root === document.documentElement) break;
      if (!root.querySelector) continue;
      // The composer is the bottom pill, not a page-sized ancestor that
      // happens to contain both a header button and the text field.
      if (root.clientHeight > 280) continue;
      var field = root.querySelector(
        'textarea, input[type="text"], input[type="search"], input:not([type]), [contenteditable="true"], [role="textbox"]'
      );
      if (field && field !== node) return field;
    }
    return null;
  }

  function controlLabel(el) {
    return (
      (el.getAttribute("aria-label") || "") + " " +
      (el.getAttribute("title") || "") + " " +
      (el.textContent || "")
    ).replace(/\s+/g, " ").trim().toLowerCase();
  }

  function isSendControl(node) {
    var btn = node;
    while (btn && btn !== document && btn.nodeType === 1) {
      var tag = btn.tagName;
      var role = btn.getAttribute("role");
      if (tag === "BUTTON" || role === "button" || btn.getAttribute("type") === "submit") break;
      btn = btn.parentNode;
    }
    if (!btn || btn === document || btn.nodeType !== 1) return false;
    var label = controlLabel(btn);
    if (/send|submit/.test(label)) return true;
    if (/mic|microphone|voice|camera|lens|upload|attach|add|plus|gallery|image/.test(label)) {
      return false;
    }
    var field = findComposerNear(btn);
    return !!(field && fieldValue(field).trim());
  }

  function markSent() {
    sent = true;
    apply();
  }

  document.addEventListener("submit", function (e) {
    var t = e.target;
    if (!t || !t.querySelector) return;
    if (t.querySelector('textarea, input, [contenteditable="true"], [role="textbox"]')) {
      markSent();
    }
  }, true);

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (composerField(e.target)) markSent();
  }, true);

  document.addEventListener("click", function (e) {
    if (isSendControl(e.target)) markSent();
  }, true);

  function inComposer(node) {
    return !!composerField(node);
  }

  document.addEventListener("touchmove", function (e) {
    if (!shouldLock()) return;
    if (inComposer(e.target)) return;
    e.preventDefault();
  }, { passive: false, capture: true });

  document.addEventListener("wheel", function (e) {
    if (!shouldLock()) return;
    if (inComposer(e.target)) return;
    e.preventDefault();
  }, { passive: false, capture: true });

  document.addEventListener("scroll", function (e) {
    if (!shouldLock()) return;
    var t = e.target;
    if (!t || t === document) {
      window.scrollTo(0, 0);
      return;
    }
    if (t.scrollTop) t.scrollTop = 0;
    if (t.scrollLeft) t.scrollLeft = 0;
  }, true);

  function remember(el) {
    if (el.getAttribute("data-searchmini-scroll-lock") === "1") return;
    el.setAttribute("data-searchmini-scroll-lock", "1");
    el.setAttribute("data-searchmini-overflow", el.style.overflow || "");
    el.setAttribute("data-searchmini-overflow-y", el.style.overflowY || "");
    locked.push(el);
  }

  function forceLock(el) {
    el.style.setProperty("overflow", "hidden", "important");
    el.style.setProperty("overflow-y", "hidden", "important");
    if (el.scrollTop) el.scrollTop = 0;
    if (el.scrollLeft) el.scrollLeft = 0;
  }

  function forceUnlock(el) {
    if (!el || el.getAttribute("data-searchmini-scroll-lock") !== "1") return;
    var overflow = el.getAttribute("data-searchmini-overflow");
    var overflowY = el.getAttribute("data-searchmini-overflow-y");
    if (overflow) el.style.overflow = overflow;
    else el.style.removeProperty("overflow");
    if (overflowY) el.style.overflowY = overflowY;
    else el.style.removeProperty("overflow-y");
    el.removeAttribute("data-searchmini-scroll-lock");
  }

  function findScrollers() {
    var out = [];
    if (document.documentElement) out.push(document.documentElement);
    if (document.body) out.push(document.body);
    if (!document.body) return out;
    var all = document.body.querySelectorAll("*");
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (isEditable(el)) continue;
      if (el.scrollHeight <= el.clientHeight + 8) continue;
      var style;
      try { style = getComputedStyle(el); } catch (e) { continue; }
      var oy = style.overflowY;
      if (oy === "auto" || oy === "scroll") out.push(el);
    }
    return out;
  }

  function syncScrollLock(forceScan) {
    var lock = shouldLock();
    if (!lock) {
      for (var u = 0; u < locked.length; u++) forceUnlock(locked[u]);
      locked = [];
      return;
    }
    var now = Date.now();
    if (forceScan || now - lastScan > 200 || locked.length === 0) {
      lastScan = now;
      var next = findScrollers();
      var keep = [];
      for (var i = 0; i < locked.length; i++) {
        if (next.indexOf(locked[i]) === -1) forceUnlock(locked[i]);
        else keep.push(locked[i]);
      }
      locked = keep;
      for (var j = 0; j < next.length; j++) {
        remember(next[j]);
        forceLock(next[j]);
      }
      return;
    }
    for (var k = 0; k < locked.length; k++) forceLock(locked[k]);
  }

  function apply() {
    hideModeBars();
    syncScrollLock(false);
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    var raf = window.requestAnimationFrame || function (fn) { setTimeout(fn, 16); };
    raf(function () {
      scheduled = false;
      apply();
    });
  }

  function start() {
    if (started || !document.documentElement) return;
    started = true;
    apply();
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
