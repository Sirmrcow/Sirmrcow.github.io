/* A working model of the Cinder desktop for the home page:
   boot sequence, windows you can drag, a Terminal that runs real Cinder
   commands, Files, Notes, Settings, App Store, Spotlight and the lock screen. */
(function () {
  "use strict";

  var screen = document.getElementById("screen");
  if (!screen) return;

  var desktop = document.getElementById("desktop");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem("cinder." + k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("cinder." + k, v); } catch (e) {} },
  };
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  /* ---------- Clock ---------- */
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var LONGDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var LONGMONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var h24 = store.get("h24", "1") === "1";
  function timeText(d) {
    var m = String(d.getMinutes()).padStart(2, "0");
    if (h24) return String(d.getHours()).padStart(2, "0") + ":" + m;
    var h = d.getHours() % 12 || 12;
    return h + ":" + m + (d.getHours() < 12 ? " AM" : " PM");
  }
  function tick() {
    var d = new Date();
    $("#clock").textContent = DAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()] + " " + timeText(d);
    $("#lock-time").textContent = timeText(d).replace(/ [AP]M$/, "");
    $("#lock-date").textContent = LONGDAYS[d.getDay()] + " " + d.getDate() + " " + LONGMONTHS[d.getMonth()];
  }
  tick();
  setInterval(tick, 10000);

  /* ---------- Window manager ---------- */
  var wins = {};
  $all(".win", desktop).forEach(function (w) { wins[w.dataset.app] = w; });
  var z = 10;
  var appLabel = $("#mb-app");

  function updateDock() {
    $all("#dock button").forEach(function (b) {
      var w = wins[b.dataset.open];
      b.classList.toggle("running", !!w && w.dataset.running === "1");
    });
  }
  function topWindow() {
    var best = null;
    Object.keys(wins).forEach(function (k) {
      var w = wins[k];
      if (!w.hidden && (!best || +w.style.zIndex > +best.style.zIndex)) best = w;
    });
    return best;
  }
  function focusWin(w) {
    Object.keys(wins).forEach(function (k) { wins[k].classList.remove("active"); });
    if (!w) { appLabel.textContent = "Desktop"; return; }
    w.style.zIndex = ++z;
    w.classList.add("active");
    appLabel.textContent = w.dataset.title;
    if (w.dataset.app === "terminal") setTimeout(focusTerm, 0);
  }
  function openApp(name) {
    var w = wins[name];
    if (!w) return;
    closeMenu();
    var wasHidden = w.hidden;
    w.hidden = false;
    if (wasHidden && !reduced) {
      w.classList.remove("opening");
      void w.offsetWidth;
      w.classList.add("opening");
    }
    if (w.dataset.running !== "1") {
      w.dataset.running = "1";
      var b = $('#dock button[data-open="' + name + '"]');
      if (b && !reduced) {
        b.classList.remove("bounce");
        void b.offsetWidth;
        b.classList.add("bounce");
        setTimeout(function () { b.classList.remove("bounce"); }, 1300);
      }
      if (name === "files") renderFiles();
      if (name === "store") renderStore();
    }
    focusWin(w);
    updateDock();
  }
  function closeApp(w) {
    w.hidden = true;
    w.classList.remove("zoomed");
    w.dataset.running = "0";
    focusWin(topWindow());
    updateDock();
  }
  function minimizeApp(w) {
    w.hidden = true;
    focusWin(topWindow());
  }

  Object.keys(wins).forEach(function (k) {
    var w = wins[k];
    w.dataset.running = w.hidden ? "0" : "1";
    w.style.zIndex = ++z;
    w.addEventListener("pointerdown", function () { if (!w.classList.contains("active")) focusWin(w); });
    $(".l-close", w).addEventListener("click", function (e) { e.stopPropagation(); closeApp(w); });
    $(".l-min", w).addEventListener("click", function (e) { e.stopPropagation(); minimizeApp(w); });
    $(".l-max", w).addEventListener("click", function (e) { e.stopPropagation(); w.classList.toggle("zoomed"); });

    var title = $(".win-title", w);
    title.addEventListener("dblclick", function (e) { if (!e.target.closest(".lights")) w.classList.toggle("zoomed"); });
    title.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 || e.target.closest(".lights") || w.classList.contains("zoomed")) return;
      if (window.matchMedia("(max-width: 640px)").matches) return;
      var dr = desktop.getBoundingClientRect();
      var wr = w.getBoundingClientRect();
      var dx = e.clientX - wr.left, dy = e.clientY - wr.top;
      title.setPointerCapture(e.pointerId);
      function move(ev) {
        var x = Math.max(-wr.width + 60, Math.min(dr.width - 60, ev.clientX - dr.left - dx));
        var y = Math.max(dr.height * 0.055, Math.min(dr.height - 40, ev.clientY - dr.top - dy));
        w.style.left = (x / dr.width) * 100 + "%";
        w.style.top = (y / dr.height) * 100 + "%";
      }
      function up() {
        title.removeEventListener("pointermove", move);
        title.removeEventListener("pointerup", up);
        title.removeEventListener("pointercancel", up);
      }
      title.addEventListener("pointermove", move);
      title.addEventListener("pointerup", up);
      title.addEventListener("pointercancel", up);
    });
  });

  $all("[data-open]", desktop).forEach(function (b) {
    b.addEventListener("click", function () {
      var w = wins[b.dataset.open];
      if (b.closest("#dock") && w && !w.hidden && w.classList.contains("active")) { minimizeApp(w); return; }
      openApp(b.dataset.open);
    });
  });
  updateDock();
  focusWin(wins.terminal);

  /* ---------- Cinder menu ---------- */
  var menu = $("#menu");
  var logo = $("#mb-logo");
  function closeMenu() { menu.hidden = true; logo.setAttribute("aria-expanded", "false"); }
  logo.addEventListener("click", function (e) {
    e.stopPropagation();
    var open = menu.hidden;
    menu.hidden = !open;
    logo.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) $("button", menu).focus();
  });
  menu.addEventListener("keydown", function (e) {
    var items = $all("button", menu);
    var i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    if (e.key === "Escape") { closeMenu(); logo.focus(); }
  });
  $all("[data-action]", menu).forEach(function (b) {
    b.addEventListener("click", function () { closeMenu(); doAction(b.dataset.action); });
  });
  desktop.addEventListener("pointerdown", function (e) {
    if (!e.target.closest("#menu") && !e.target.closest("#mb-logo")) closeMenu();
    if (!e.target.closest("#spotlight") && !e.target.closest("#mb-search")) closeSpot();
  });

  /* ---------- Lock and sleep ---------- */
  var lock = $("#lock"), sleepEl = $("#sleep");
  function doAction(a) {
    if (a === "lock") { lock.hidden = false; lock.focus(); }
    if (a === "sleep") { sleepEl.hidden = false; sleepEl.focus(); }
  }
  function wake(el) {
    return function () {
      el.hidden = true;
      if (el === sleepEl && store.get("locked-on-wake", "0") === "1") doAction("lock");
      else focusWin(topWindow());
    };
  }
  lock.addEventListener("click", wake(lock));
  lock.addEventListener("keydown", function (e) { e.preventDefault(); wake(lock)(); });
  sleepEl.addEventListener("click", wake(sleepEl));
  sleepEl.addEventListener("keydown", function (e) { e.preventDefault(); wake(sleepEl)(); });

  /* ---------- File system (a small model of a Cinder USB stick) ---------- */
  var FS = {
    "/": ["Apps/", "Desktop/", "EFI/", "System/", "NOTES.TXT 96 B", "CALENDAR.DAT 1 KB", "TASKS.DAT 412 B"],
    "/Apps": ["HELLO/"],
    "/Apps/HELLO": ["HELLO.BIP 3 KB"],
    "/Desktop": [],
    "/EFI": ["BOOT/"],
    "/EFI/BOOT": ["BOOTX64.EFI 18 KB"],
    "/System": ["Apps/", "WALLPAPR/", "Cinder.efi 1.4 MB", "CINDER.CFG 2 KB", "CINDEROS.ID 64 B"],
    "/System/Apps": ["APPSTORE/", "BEATS/", "BROWSER/", "CALC/", "CALENDAR/", "CLOCK/", "EDITOR/", "FILES/", "GAMES/", "HELP/", "IMAGE/", "MUSIC/", "NOTES/", "PAINT/", "SETTINGS/", "SYSINFO/", "TASKS/"],
    "/System/WALLPAPR": ["THUMBS/", "APRICOT.BMP 5.9 MB", "DAYBREAK.BMP 5.9 MB", "LAGOON.BMP 5.9 MB", "MEADOW.BMP 5.9 MB", "SILVER.BMP 5.9 MB"],
  };
  function fsList(path) {
    path = normPath(path);
    if (FS[path]) return FS[path];
    var m = path.match(/^\/System\/Apps\/([A-Z]+)$/);
    if (m && FS["/System/Apps"].indexOf(m[1] + "/") >= 0) return [m[1] + ".BIP"];
    if (path === "/System/WALLPAPR/THUMBS") return FS["/System/WALLPAPR"].slice(1).map(function (f) { return f.split(" ")[0] + " 40 KB"; });
    return null;
  }
  function normPath(p) {
    p = ("/" + (p || "")).replace(/\/+/g, "/");
    if (p.length > 1) p = p.replace(/\/$/, "");
    var parts = [];
    p.split("/").forEach(function (s) {
      if (!s || s === ".") return;
      if (s === "..") parts.pop();
      else {
        var dir = "/" + parts.join("/");
        var match = (fsList(dir === "/" ? "/" : dir) || []).map(function (e) { return e.split(" ")[0].replace(/\/$/, ""); })
          .filter(function (n) { return n.toLowerCase() === s.toLowerCase(); })[0];
        parts.push(match || s);
      }
    });
    return "/" + parts.join("/");
  }

  var filesPath = "/";
  function renderFiles() {
    var list = $("#files-list");
    var entries = fsList(filesPath) || [];
    $("#files-path").textContent = filesPath;
    $("#files-back").disabled = filesPath === "/";
    var dirs = entries.filter(function (e) { return /\/$/.test(e); });
    var files = entries.filter(function (e) { return !/\/$/.test(e); });
    list.innerHTML = dirs.concat(files).map(function (e) {
      var isDir = /\/$/.test(e);
      var parts = e.replace(/\/$/, "").split(" ");
      var name = parts[0], size = parts.slice(1).join(" ");
      return '<li><button data-name="' + esc(name) + '" data-dir="' + (isDir ? 1 : 0) + '"><svg><use href="#' + (isDir ? "i-folder" : "i-doc") + '"/></svg><span>' + esc(name) + "</span><small>" + esc(isDir ? "Folder" : size) + "</small></button></li>";
    }).join("") || '<li style="padding:0.6em;color:var(--ink-soft)">This folder is empty.</li>';
  }
  $("#files-list").addEventListener("dblclick", openEntry);
  $("#files-list").addEventListener("keydown", function (e) {
    var items = $all("button", $("#files-list"));
    var i = items.indexOf(document.activeElement);
    if (e.key === "Enter") openEntry(e);
    else if (e.key === "ArrowDown" && i < items.length - 1) { e.preventDefault(); items[i + 1].focus(); }
    else if (e.key === "ArrowUp" && i > 0) { e.preventDefault(); items[i - 1].focus(); }
    else if (e.key === "Backspace") { e.preventDefault(); goUp(); }
  });
  function openEntry(e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.dir === "1") {
      filesPath = normPath(filesPath + "/" + b.dataset.name);
      renderFiles();
      var first = $("#files-list button");
      if (first) first.focus();
    } else if (b.dataset.name === "NOTES.TXT") openApp("notes");
  }
  function goUp() {
    if (filesPath === "/") return;
    filesPath = normPath(filesPath + "/..");
    renderFiles();
  }
  $("#files-back").addEventListener("click", goUp);

  /* ---------- Notes: saves two seconds after you stop typing ---------- */
  var notes = $("#notes"), notesStatus = $("#notes-status"), saveTimer;
  notes.value = store.get("notes", notes.value);
  function saveNotes() { store.set("notes", notes.value); notesStatus.textContent = "Saved to NOTES.TXT"; }
  notes.addEventListener("input", function () {
    notesStatus.textContent = "Not saved yet";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNotes, 2000);
  });
  notes.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); clearTimeout(saveTimer); saveNotes(); }
  });

  /* ---------- Settings ---------- */
  var WALLS = ["Daybreak", "Lagoon", "Apricot", "Meadow", "Silver"];
  var wall = store.get("wall", "Daybreak");
  function setWall(name) {
    wall = name;
    store.set("wall", name);
    desktop.style.setProperty("--wall", 'url("img/' + name.toLowerCase() + '.jpg")');
    $all("#walls button").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.wall === name ? "true" : "false"); });
  }
  $("#walls").innerHTML = WALLS.map(function (n) {
    return '<button data-wall="' + n + '" aria-pressed="false"><img src="img/' + n.toLowerCase() + '-thumb.jpg" alt="">' + n + "</button>";
  }).join("");
  $all("#walls button").forEach(function (b) { b.addEventListener("click", function () { setWall(b.dataset.wall); }); });
  setWall(WALLS.indexOf(wall) >= 0 ? wall : "Daybreak");

  $all(".settings-side button").forEach(function (b) {
    b.addEventListener("click", function () {
      $all(".settings-side button").forEach(function (o) { o.setAttribute("aria-selected", o === b ? "true" : "false"); });
      $all(".settings-pane").forEach(function (p) { p.hidden = p.dataset.pane !== b.dataset.pane; });
    });
  });

  var bright = $("#bright");
  function setBrightness(n) {
    n = Math.max(10, Math.min(100, n));
    bright.value = n;
    desktop.style.filter = n >= 100 ? "" : "brightness(" + (0.25 + 0.75 * n / 100) + ")";
    return n;
  }
  bright.addEventListener("input", function () { setBrightness(+bright.value); });

  var h24btn = $("#h24");
  h24btn.setAttribute("aria-checked", h24 ? "true" : "false");
  h24btn.addEventListener("click", function () {
    h24 = !h24;
    store.set("h24", h24 ? "1" : "0");
    h24btn.setAttribute("aria-checked", h24 ? "true" : "false");
    tick();
  });

  /* ---------- App Store ---------- */
  var compilerInstalled = store.get("compiler", "0") === "1";
  function renderStore() {
    $("#store-list").innerHTML =
      '<li><button id="store-compiler" style="grid-template-columns:2.4em 1fr auto"><svg style="width:2.2em;height:2.2em"><use href="#i-term"/></svg>' +
      "<span><b>C Compiler</b><br><small>Build C apps and games inside Cinder</small></span>" +
      '<small style="color:var(--ember-deep);font-weight:600">' + (compilerInstalled ? "Open" : "Install") + "</small></button></li>";
    $("#store-compiler").addEventListener("click", function () {
      if (!compilerInstalled) { compilerInstalled = true; store.set("compiler", "1"); renderStore(); }
      else { openApp("terminal"); print('<span class="dim">C Compiler: type a project folder such as /MYAPP and choose Build.</span>'); }
    });
  }

  /* ---------- Terminal ---------- */
  var term = $("#term"), out = $("#term-out"), typed = $("#typed"), input = $("#term-input"), line = $("#term-line");
  var history = [], hpos = 0, busy = true;

  function focusTerm() {
    if (busy || wins.terminal.hidden) return;
    input.focus({ preventScroll: true });
  }
  function print(html) {
    out.innerHTML += html + "\n";
    term.scrollTop = term.scrollHeight;
  }
  term.addEventListener("click", focusTerm);
  input.addEventListener("focus", function () { term.classList.add("focused"); });
  input.addEventListener("blur", function () { term.classList.remove("focused"); });
  input.addEventListener("input", function () { typed.textContent = input.value; term.scrollTop = term.scrollHeight; });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      var cmd = input.value;
      input.value = "";
      typed.textContent = "";
      print('<span class="p">cinder&gt;</span> <span class="k">' + esc(cmd) + "</span>");
      if (cmd.trim()) { history.push(cmd); hpos = history.length; }
      run(cmd.trim());
    } else if (e.key === "ArrowUp" && history.length) {
      e.preventDefault();
      hpos = Math.max(0, hpos - 1);
      input.value = history[hpos];
      typed.textContent = input.value;
    } else if (e.key === "ArrowDown" && history.length) {
      e.preventDefault();
      hpos = Math.min(history.length, hpos + 1);
      input.value = history[hpos] || "";
      typed.textContent = input.value;
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      out.innerHTML = "";
    }
  });

  var APPS = ["APPSTORE", "BEATS", "BROWSER", "CALC", "CALENDAR", "CLOCK", "EDITOR", "FILES", "GAMES", "HELP", "IMAGE", "MUSIC", "NOTES", "PAINT", "SETTINGS", "SYSINFO", "TASKS", "HELLO"];
  var COMMANDS = {
    help: function () {
      return [
        '<span class="k">help</span>          this list',
        '<span class="k">about</span>         system information',
        '<span class="k">apps</span>          installed programs',
        '<span class="k">run NAME</span>      start a program, e.g. <span class="k">run hello</span>',
        '<span class="k">ls [FOLDER]</span>   list a folder',
        '<span class="k">files</span>, <span class="k">notes</span>, <span class="k">settings</span>   open those apps',
        '<span class="k">brightness N</span>  10 to 100',
        '<span class="k">battery</span>, <span class="k">mem</span>, <span class="k">crash</span>',
        '<span class="k">lock</span>, <span class="k">sleep</span>, <span class="k">clear</span>',
      ];
    },
    about: function () {
      return ["Cinder OS 0.6 for x86-64", "Booted from UEFI, 8 logical CPUs", "Display 2560x1600, BIP API 19.3"];
    },
    apps: function () {
      var rows = [];
      for (var i = 0; i < APPS.length; i += 5) rows.push(APPS.slice(i, i + 5).map(function (a) { return a.padEnd(9); }).join(""));
      return rows.concat(['<span class="dim">' + APPS.length + " programs. Start one with run NAME.</span>"]);
    },
    ls: function (arg) {
      var path = normPath(arg ? (arg.charAt(0) === "/" ? arg : "/" + arg) : "/");
      var list = fsList(path);
      if (!list) return ['<span class="err">No folder called ' + esc(arg) + ".</span>"];
      if (!list.length) return ['<span class="dim">' + esc(path) + " is empty.</span>"];
      return list.map(function (e) {
        var p = e.split(" ");
        return /\/$/.test(p[0]) ? '<span class="k">' + esc(p[0]) + "</span>" : esc(p[0].padEnd(16)) + '<span class="dim">' + esc(p.slice(1).join(" ")) + "</span>";
      });
    },
    run: function (arg) {
      var name = (arg || "").toUpperCase();
      if (!name) return ["Usage: run NAME"];
      if (name === "HELLO") return ["Hello from my first Cinder app!", "1 squared is 1", "2 squared is 4", "3 squared is 9", '<span class="dim">Exit status: 0</span>'];
      var map = { FILES: "files", NOTES: "notes", SETTINGS: "settings", APPSTORE: "store", SYSINFO: "about" };
      if (map[name]) { openApp(map[name]); return ['<span class="dim">Started ' + name + ".</span>"]; }
      if (APPS.indexOf(name) >= 0) return ['<span class="dim">' + name + " runs in the real Cinder. Download it to try.</span>"];
      return ['<span class="err">No program called ' + esc(name) + ". Type apps for the list.</span>"];
    },
    files: function () { openApp("files"); return []; },
    notes: function () { openApp("notes"); return []; },
    settings: function () { openApp("settings"); return []; },
    brightness: function (arg) {
      if (!arg) return ["Brightness: " + bright.value];
      var n = parseInt(arg, 10);
      if (isNaN(n)) return ["Usage: brightness N, from 10 to 100"];
      return ["Brightness: " + setBrightness(n)];
    },
    battery: function () { return ["No battery. This computer runs on mains power."]; },
    mem: function () { return ["Memory: 8192 MiB usable, 7731 MiB free", "Pages in use: 118,016"]; },
    crash: function (arg) {
      if (arg === "test") return ['<span class="err">Not here. crash test restarts the real Cinder on purpose.</span>'];
      return ["No crash report. Cinder hasn't crashed."];
    },
    lock: function () { setTimeout(function () { doAction("lock"); }, 150); return []; },
    sleep: function () { setTimeout(function () { doAction("sleep"); }, 150); return []; },
    clear: function () { out.innerHTML = ""; return null; },
    theme: function () { return ["Themes change in the real Cinder. Try Settings, Wallpaper here."]; },
    profile: function () { return ["The profile report goes to the serial log, which this page doesn't have."]; },
    install: function () { return ["The installer needs real disks. Download Cinder to try it."]; },
  };
  function run(cmd) {
    if (!cmd) return;
    var parts = cmd.split(/\s+/);
    var name = parts[0].toLowerCase();
    var fn = COMMANDS[name];
    var lines = fn ? fn(parts.slice(1).join(" ")) : ['<span class="err">Unknown command: ' + esc(parts[0]) + ". Type help for the list.</span>"];
    if (lines) lines.forEach(print);
  }

  /* Type a few commands by themselves, then hand the keyboard over. */
  function autoType(cmds, done) {
    var i = 0;
    (function next() {
      if (i >= cmds.length) { done(); return; }
      var cmd = cmds[i++], c = 0;
      (function key() {
        typed.textContent = cmd.slice(0, c);
        if (c++ < cmd.length) { setTimeout(key, 70 + Math.random() * 60); return; }
        setTimeout(function () {
          typed.textContent = "";
          print('<span class="p">cinder&gt;</span> <span class="k">' + esc(cmd) + "</span>");
          run(cmd);
          setTimeout(next, 650);
        }, 260);
      })();
    })();
  }
  function ready() {
    busy = false;
    print('<span class="dim">Your turn. Type help to see what you can do.</span>');
  }

  /* ---------- Spotlight ---------- */
  var spot = $("#spotlight"), spotInput = $("#spot-input"), spotResults = $("#spot-results"), spotSel = 0, spotItems = [];
  var SPOT = [
    { label: "Terminal", icon: "i-term", go: function () { openApp("terminal"); } },
    { label: "Files", icon: "i-files", go: function () { openApp("files"); } },
    { label: "Notes", icon: "i-notes", go: function () { openApp("notes"); } },
    { label: "Settings", icon: "i-set", go: function () { openApp("settings"); } },
    { label: "App Store", icon: "i-store", go: function () { openApp("store"); } },
    { label: "Wallpaper", icon: "i-set", hint: "Settings", go: function () { openApp("settings"); } },
    { label: "About Cinder", icon: "i-chip", go: function () { openApp("about"); } },
    { label: "Lock Screen", icon: "i-chip", hint: "Action", go: function () { doAction("lock"); } },
    { label: "Sleep", icon: "i-chip", hint: "Action", go: function () { doAction("sleep"); } },
  ];
  function openSpot() {
    closeMenu();
    spot.hidden = false;
    spotInput.value = "";
    renderSpot();
    spotInput.focus();
  }
  function closeSpot() { spot.hidden = true; }
  function calc(q) {
    if (!/^[\d\s.+\-*/()%]+$/.test(q) || !/\d/.test(q) || !/[+\-*/%]/.test(q)) return null;
    try {
      var v = Function('"use strict";return (' + q + ")")();
      if (typeof v !== "number" || !isFinite(v)) return null;
      return Math.round(v * 1e10) / 1e10;
    } catch (e) { return null; }
  }
  function renderSpot() {
    var q = spotInput.value.trim();
    var v = calc(q);
    spotItems = [];
    if (v !== null) {
      spotItems.push({ label: "= " + v, icon: "i-chip", hint: "Enter copies", go: function () { if (navigator.clipboard) navigator.clipboard.writeText(String(v)).catch(function () {}); } });
    } else if (q) {
      var lq = q.toLowerCase();
      spotItems = SPOT.filter(function (s) { return s.label.toLowerCase().indexOf(lq) >= 0; });
    }
    spotSel = 0;
    spotResults.innerHTML = spotItems.map(function (s, i) {
      return '<li role="option" data-i="' + i + '"' + (i === 0 ? ' class="sel" aria-selected="true"' : "") + '><svg class="ico"><use href="#' + s.icon + '"/></svg>' + esc(s.label) + (s.hint ? "<small>" + esc(s.hint) + "</small>" : "") + "</li>";
    }).join("");
  }
  function pickSpot(i) {
    var s = spotItems[i];
    if (!s) return;
    var isCalc = /^= /.test(s.label);
    s.go();
    if (!isCalc) closeSpot();
    else { spotResults.querySelector("small").textContent = "Copied"; }
  }
  spotInput.addEventListener("input", renderSpot);
  spotInput.addEventListener("keydown", function (e) {
    var lis = $all("li", spotResults);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!lis.length) return;
      spotSel = (spotSel + (e.key === "ArrowDown" ? 1 : lis.length - 1)) % lis.length;
      lis.forEach(function (l, i) { l.classList.toggle("sel", i === spotSel); l.setAttribute("aria-selected", i === spotSel ? "true" : "false"); });
    } else if (e.key === "Enter") { e.preventDefault(); pickSpot(spotSel); }
    else if (e.key === "Escape") {
      e.preventDefault();
      if (spotInput.value) { spotInput.value = ""; renderSpot(); } else { closeSpot(); focusWin(topWindow()); }
    }
  });
  spotResults.addEventListener("click", function (e) { var li = e.target.closest("li"); if (li) pickSpot(+li.dataset.i); });
  $("#mb-search").addEventListener("click", function (e) { e.stopPropagation(); spot.hidden ? openSpot() : closeSpot(); });

  /* Shortcuts while you are using the model desktop */
  var inScreen = false;
  screen.addEventListener("pointerenter", function () { inScreen = true; });
  screen.addEventListener("pointerleave", function () { inScreen = false; });
  document.addEventListener("keydown", function (e) {
    if (busy) return;
    var here = inScreen || screen.contains(document.activeElement);
    if (!here || !lock.hidden || !sleepEl.hidden) return;
    if (e.ctrlKey && (e.code === "Space" || e.key === " ")) { e.preventDefault(); spot.hidden ? openSpot() : closeSpot(); }
    else if (e.ctrlKey && e.key === "Escape") { e.preventDefault(); logo.click(); }
    else if (e.key === "F1" ) { e.preventDefault(); openApp("notes"); }
    else if (e.key === "F2") { e.preventDefault(); openApp("terminal"); }
    else if (e.key === "F4") { e.preventDefault(); openApp("settings"); }
  });

  /* ---------- Boot sequence ---------- */
  var firmware = $("#firmware"), boot = $("#boot"), bar = $("#bootbar");
  var fwLines = [
    "BOOTX64.EFI: starting \\System\\Cinder.efi",
    "loader: GOP framebuffer 2560x1600, 32 bpp",
    "loader: memory map, 41 regions, exiting boot services",
    "kernel: GDT, TSS, IDT ready",
    "kernel: page tables built, framebuffer write-combining",
    "acpi: MADT 8 CPUs, I/O APIC at 0xfec00000",
    "smp: 8 cores online",
    "pci: xHCI, AHCI, HD Audio, SVGA II",
    "usb: keyboard, mouse, mass storage",
    "fat: FAT32 volume mounted, System/CINDEROS.ID found",
  ];
  function runBoot() {
    var i = 0;
    (function nextLine() {
      if (i < fwLines.length) { firmware.textContent += fwLines[i++] + "\n"; setTimeout(nextLine, 90); return; }
      setTimeout(function () {
        firmware.classList.add("is-hidden");
        var p = 0;
        (function fill() {
          p += 4 + Math.random() * 7;
          bar.style.width = Math.min(p, 100) + "%";
          if (p < 100) { setTimeout(fill, 45); return; }
          setTimeout(function () {
            boot.classList.add("is-hidden");
            setTimeout(function () { autoType(["about"], ready); }, 600);
          }, 250);
        })();
      }, 350);
    })();
  }
  if (reduced) {
    firmware.classList.add("is-hidden");
    boot.classList.add("is-hidden");
    run("about");
    ready();
  } else {
    var started = false;
    var start = function () { if (!started) { started = true; runBoot(); } };
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); start(); }
      }, { threshold: 0.35 });
      io.observe(screen);
    } else start();
  }

  /* ---------- The Clicker demo beside its code ---------- */
  var demoBtn = $("#demo-btn");
  if (demoBtn) {
    var clicks = 0, best = +store.get("clicker-best", "0");
    var cEl = $("#demo-clicks"), bEl = $("#demo-best");
    bEl.textContent = best;
    var count = function () {
      clicks++;
      if (clicks > best) { best = clicks; store.set("clicker-best", String(best)); }
      cEl.textContent = clicks;
      bEl.textContent = best;
    };
    demoBtn.addEventListener("click", count);
    $("#demo").addEventListener("keydown", function (e) {
      if (e.key === " " && e.target !== demoBtn) { e.preventDefault(); count(); }
    });
  }
})();
