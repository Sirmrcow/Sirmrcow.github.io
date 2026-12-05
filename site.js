/* Shared site behaviour: code copy buttons, docs search and contents,
   the live App Store catalog and the latest release. */
(function () {
  "use strict";

  var APPS_REPO = "Sirmrcow/cinder-apps";
  var RELEASES_REPO = "Sirmrcow/CinderOS-releases";
  window.CINDER_SITE = { APPS_REPO: APPS_REPO, RELEASES_REPO: RELEASES_REPO };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  /* ---------- Copy buttons on code blocks ---------- */
  $all("pre.code").forEach(function (pre) {
    if (pre.closest(".make")) return;
    var wrap = document.createElement("div");
    wrap.className = "code-wrap";
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(pre);
    var b = document.createElement("button");
    b.className = "copy";
    b.type = "button";
    b.textContent = "Copy";
    b.addEventListener("click", function () {
      var text = pre.innerText.replace(/\n$/, "");
      var done = function () {
        b.textContent = "Copied";
        b.classList.add("done");
        setTimeout(function () { b.textContent = "Copy"; b.classList.remove("done"); }, 1600);
      };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () {});
    });
    wrap.appendChild(b);
  });

  /* ---------- Docs ---------- */
  var toc = $(".toc");
  if (toc) {
    var links = $all(".toc-groups a[href^='#']");
    var targets = links.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });

    var spy = function () {
      var y = window.scrollY + 120;
      var current = 0;
      targets.forEach(function (t, i) { if (t && t.getBoundingClientRect().top + window.scrollY <= y) current = i; });
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 4) current = targets.length - 1;
      links.forEach(function (a, i) { a.classList.toggle("active", i === current); });
    };
    window.addEventListener("scroll", spy, { passive: true });
    spy();

    /* Link icon on each heading */
    $all(".doc h2[id]").forEach(function (h) {
      var a = document.createElement("a");
      a.className = "anchor";
      a.href = "#" + h.id;
      a.setAttribute("aria-label", "Link to " + h.textContent);
      a.textContent = "#";
      h.appendChild(a);
    });

    /* Search: every h2 section and h3 subsection becomes an entry */
    var index = [];
    $all(".doc h2[id], .doc h3[id]").forEach(function (h) {
      var text = "";
      var n = h.nextElementSibling;
      while (n && !/^H[23]$/.test(n.tagName)) { text += " " + n.textContent; n = n.nextElementSibling; }
      var parent = h.tagName === "H3" ? h.closest("section").querySelector("h2") : null;
      index.push({
        id: h.id,
        title: h.textContent.replace(/#$/, "").trim(),
        parent: parent ? parent.textContent.replace(/#$/, "").trim() : "",
        text: text.replace(/\s+/g, " ").trim(),
      });
    });
    var input = $("#doc-search");
    var results = $("#search-results");
    var groups = $(".toc-groups");
    var sel = 0;

    var snippet = function (text, q) {
      var i = text.toLowerCase().indexOf(q);
      if (i < 0) return esc(text.slice(0, 90)) + (text.length > 90 ? "…" : "");
      var start = Math.max(0, i - 35);
      var s = (start ? "…" : "") + text.slice(start, i) + "\u0001" + text.slice(i, i + q.length) + "\u0002" + text.slice(i + q.length, i + q.length + 55) + "…";
      return esc(s).replace("\u0001", "<mark>").replace("\u0002", "</mark>");
    };
    var search = function () {
      var q = input.value.trim().toLowerCase();
      if (!q) { results.hidden = true; groups.hidden = false; return; }
      var words = q.split(/\s+/);
      var hits = index.map(function (e) {
        var t = e.title.toLowerCase(), b = e.text.toLowerCase();
        var score = 0;
        for (var i = 0; i < words.length; i++) {
          var w = words[i];
          if (t.indexOf(w) >= 0) score += 10;
          else if (b.indexOf(w) >= 0) score += 2;
          else return null;
        }
        return { e: e, score: score };
      }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).slice(0, 8);
      groups.hidden = true;
      results.hidden = false;
      sel = 0;
      results.innerHTML = hits.length
        ? hits.map(function (h, i) {
            return '<li><a href="#' + h.e.id + '"' + (i === 0 ? ' class="sel"' : "") + ">" + esc(h.e.parent ? h.e.parent + ": " + h.e.title : h.e.title) + "<small>" + snippet(h.e.text, words[0]) + "</small></a></li>";
          }).join("")
        : '<li class="search-empty">Nothing matches "' + esc(input.value.trim()) + '". Try fewer words.</li>';
    };
    var go = function (a) {
      if (!a) return;
      var id = a.getAttribute("href").slice(1);
      var el = document.getElementById(id);
      history.replaceState(null, "", "#" + id);
      el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      el.classList.remove("flash");
      void el.offsetWidth;
      el.classList.add("flash");
      closeToc();
    };
    input.addEventListener("input", search);
    input.addEventListener("keydown", function (e) {
      var as = $all("a", results);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!as.length) return;
        sel = (sel + (e.key === "ArrowDown" ? 1 : as.length - 1)) % as.length;
        as.forEach(function (a, i) { a.classList.toggle("sel", i === sel); });
      } else if (e.key === "Enter") { e.preventDefault(); go(as[sel]); }
      else if (e.key === "Escape") { input.value = ""; search(); input.blur(); }
    });
    results.addEventListener("click", function (e) {
      var a = e.target.closest("a");
      if (a) { e.preventDefault(); go(a); }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
        e.preventDefault();
        openToc();
        input.focus();
      }
    });

    var toggle = $(".toc-toggle");
    function openToc() { toc.classList.add("open"); if (toggle) { toggle.setAttribute("aria-expanded", "true"); toggle.textContent = "Hide contents"; } }
    function closeToc() {
      if (window.innerWidth > 900) return;
      toc.classList.remove("open");
      if (toggle) { toggle.setAttribute("aria-expanded", "false"); toggle.textContent = "Search and contents"; }
    }
    if (toggle) {
      toggle.addEventListener("click", function () { toc.classList.contains("open") ? closeToc() : openToc(); });
      links.forEach(function (a) { a.addEventListener("click", closeToc); });
    }
  }

  /* ---------- Publish page: the live catalog ---------- */
  var catalogEl = $("#catalog");
  if (catalogEl) {
    fetch("https://raw.githubusercontent.com/" + APPS_REPO + "/main/catalog.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (cat) {
        var apps = (cat && cat.apps) || [];
        if (!apps.length) {
          catalogEl.innerHTML = '<p class="catalog-empty">No apps yet. Yours could be the first.</p>';
          return;
        }
        catalogEl.innerHTML = '<ul class="apps">' + apps.map(function (a) {
          return "<li><b>" + esc(a.name) + "</b><span>" + esc(a.description || "") + "</span><span>Version " + esc(a.version) + (a.developer ? " by " + esc(a.developer) : "") + "</span></li>";
        }).join("") + "</ul>";
      })
      .catch(function () {
        catalogEl.innerHTML = '<p class="catalog-empty">The list of published apps couldn\'t load. You can see it on <a href="https://github.com/' + APPS_REPO + '">GitHub</a>.</p>';
      });
  }

  /* ---------- Download page: the latest release ---------- */
  var relEl = $("#release-info");
  if (relEl) {
    fetch("https://api.github.com/repos/" + RELEASES_REPO + "/releases/latest")
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (rel) {
        var d = new Date(rel.published_at);
        relEl.textContent = (rel.name || rel.tag_name) + ", released " + d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
        (rel.assets || []).forEach(function (a) {
          var el = document.querySelector('[data-size="' + a.name + '"]');
          if (el) el.textContent = (a.size / 1048576).toFixed(a.size > 10485760 ? 0 : 1) + " MB";
        });
      })
      .catch(function () { relEl.textContent = "Latest release"; });
  }
})();
