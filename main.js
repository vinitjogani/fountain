(function () {
  "use strict";
  var G = window.FountainGlyphs || {}, gsap = window.gsap;
  var $ = function (id) { return document.getElementById(id); };
  var LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  var NS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, parent) {
    var el = document.createElementNS(NS, tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }

  /* ---------- hero: type a word, the pen writes it ---------- */
  var note = $("try-note"), hint = note.textContent;
  $("try").addEventListener("submit", function (e) {
    e.preventDefault();
    var text = $("word").value.trim().replace(/\s+/g, " ").replace(/'/g, "\u2019");
    if (!text) { $("word").focus(); return; }
    var known = Array.from(text).filter(function (c) { return G[c]; }).join("");
    var missing = Array.from(new Set(Array.from(text).filter(function (c) { return !G[c]; })));
    note.textContent = missing.length ? "This font has no " + missing.join(" ") + " yet. Yours could." : hint;
    if (known.trim() && window.FountainPen) window.FountainPen.write(known.trim());
  });

  /* ---------- how: the sheet ---------- */
  var boxes = $("boxes");
  for (var i = 0; i < 63; i++) {
    var box = document.createElement("div"), ch = LETTERS[i]; box.className = "box";
    if (ch) {
      box.innerHTML = "<small></small><b><span></span></b><i class='cut'></i>";
      box.querySelector("small").textContent = ch; box.querySelector("span").textContent = ch; box.dataset.ch = ch;
    }
    boxes.appendChild(box);
  }
  // Split the sentence into lines and letters that can fly.
  var typed = $("typed"), lines = ["Now it types", "the way", "you write."];
  typed.textContent = "";
  lines.forEach(function (line) {
    var row = document.createElement("span"); row.className = "line";
    Array.from(line).forEach(function (c) { var el = document.createElement("i"); el.textContent = c; el.dataset.ch = c; row.appendChild(el); });
    typed.appendChild(row);
  });

  /* ---------- the font: glyph inspector ---------- */
  var pic = $("glyph"), info = $("glyph-info"), picker = $("picker"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function show(ch, animate) {
    var g = G[ch]; if (!g) return;
    var W = 1300, H = W / 1.08, ox = (W - g.w) / 2 + 20, oy = 752, on = [], off = [], arms = [], last = [0, 0];
    g.d.replace(/([MLHVQZ])([^MLHVQZ]*)/g, function (_, op, rest) {
      var n = (rest.match(/-?\d+/g) || []).map(Number), i;
      if (op === "M" || op === "L") for (i = 0; i < n.length; i += 2) on.push(last = [n[i], n[i + 1]]);
      if (op === "H") on.push(last = [n[0], last[1]]);
      if (op === "V") on.push(last = [last[0], n[0]]);
      if (op === "Q") for (i = 0; i < n.length; i += 4) {
        var c = [n[i], n[i + 1]], e = [n[i + 2], n[i + 3]];
        arms.push([last, c], [c, e]); off.push(c); on.push(last = e);
      }
    });
    pic.textContent = ""; pic.setAttribute("viewBox", "0 0 " + W + " " + H.toFixed(0));
    pic.setAttribute("aria-label", "Outline of " + ch + " with its curve points");
    [["cap height", -700, "2 14"], ["x-height", -448, "16 12"], ["baseline", 0, ""]].forEach(function (r) {
      svg("line", { x1: 0, x2: W, y1: oy + r[1], y2: oy + r[1], "class": "rule", "stroke-width": r[2] ? 2 : 3, "stroke-dasharray": r[2], "stroke-linecap": "round" }, pic);
      svg("text", { x: 28, y: oy + r[1] + (r[1] === -700 ? 32 : -12) }, pic).textContent = r[0];
    });
    var at = svg("g", { transform: "translate(" + ox + " " + oy + ")" }, pic);
    var fill = svg("path", { d: g.d, "class": "fill" }, at), edge = svg("path", { d: g.d, "class": "edge", "stroke-width": 3 }, at);
    var nodes = svg("g", {}, at);
    arms.forEach(function (a) { svg("line", { x1: a[0][0], y1: a[0][1], x2: a[1][0], y2: a[1][1], "class": "arm", "stroke-width": 2 }, nodes); });
    off.forEach(function (p) { svg("circle", { cx: p[0], cy: p[1], r: 5, "class": "off" }, nodes); });
    on.forEach(function (p) { svg("rect", { x: p[0] - 5, y: p[1] - 5, width: 10, height: 10, "class": "on", "stroke-width": 2.5 }, nodes); });
    info.textContent = on.length + off.length + " points, " + g.w + " units wide" + (LETTERS.indexOf(ch) >= 0 ? ", three alternate takes" : "");
    picker.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b.textContent === ch); });
    if (animate && gsap && !calm) {
      var len = edge.getTotalLength();
      gsap.timeline()
        .fromTo(edge, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.8, ease: "power2.inOut" })
        .from(nodes.childNodes, { opacity: 0, duration: 0.15, stagger: { amount: 0.45 } }, 0.25)
        .from(fill, { opacity: 0, duration: 0.45 }, 0.45);
    }
  }
  Array.from(LETTERS + "&?!@#").forEach(function (c) {
    var b = document.createElement("button"); b.type = "button"; b.textContent = c;
    b.addEventListener("click", function () { show(c, true); }); picker.appendChild(b);
  });
  show("g", false);

  /* ---------- closing: the same outlines, as one signature ---------- */
  var bye = $("farewell"), x = 0, wide = innerWidth > 640, parts = [], id = 0;
  (wide ? ["Keep it forever."] : ["Keep it", "forever."]).forEach(function (text, row) {
    x = 0;
    Array.from(text).forEach(function (c) {
      var g = G[c]; if (!g) return;
      if (g.d) {
        // Each outline is uncovered by a fat stroke along the pen's own path.
        var m = svg("mask", { id: "m" + (++id), maskUnits: "userSpaceOnUse", x: -300, y: -950, width: 1500, height: 1500 }, bye);
        g.s.forEach(function (s) { parts.push(svg("polyline", { points: s.join(" "), fill: "none", stroke: "#fff", "stroke-width": g.p * 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" }, m)); });
        svg("path", { d: g.d, fill: "#fff", mask: "url(#m" + id + ")", transform: "translate(" + x + " " + row * 1050 + ")" }, bye);
      }
      x += g.w;
    });
  });
  var bb = bye.getBBox(); bye.setAttribute("viewBox", [bb.x, bb.y, bb.width, bb.height].map(Math.round).join(" "));

  /* ---------- copy buttons ---------- */
  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () {
      var el = $(b.dataset.copy);
      function said(t) { b.textContent = t; setTimeout(function () { b.textContent = "Copy"; }, 1600); }
      function pick() { var r = document.createRange(); r.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r); said("Selected"); }
      if (navigator.clipboard) navigator.clipboard.writeText(el.textContent).then(function () { said("Copied"); }, pick); else pick();
    });
  });

  /* ---------- motion ---------- */
  if (!gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  var how = $("how"), stage = $("stage"), sheet = $("paper"), steps = gsap.utils.toArray(".steps li");
  var written = gsap.utils.toArray(".box b span"), cuts = gsap.utils.toArray(".cut"), rings = gsap.utils.toArray(".ring");
  var letters = gsap.utils.toArray(".typed i").filter(function (e) { return e.dataset.ch !== " "; });
  var mm = gsap.matchMedia();

  // Position inside the stage, ignoring transforms.
  function spot(el) { var x = 0, y = 0; for (var n = el; n && n !== stage; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x: x, y: y }; }
  function flight(el) {
    var src = boxes.querySelector('.box[data-ch="' + CSS.escape(el.dataset.ch) + '"]');
    if (!src) return { x: 0, y: 200, s: 0.2 };
    var s = sheet.offsetWidth * 0.079 / parseFloat(getComputedStyle(el).fontSize), a = spot(src), b = spot(el);
    // baselines meet: 76% down the box, and 71.4% down the letter's line box
    return { s: s, x: a.x + (src.offsetWidth - el.offsetWidth * s) / 2 - b.x, y: a.y + src.offsetHeight * 0.76 - b.y - el.offsetHeight * (1 - 0.286 * s) };
  }

  mm.add("(min-width: 861px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)", function () {
    how.classList.add("pinned");
    var now = -1;
    function step(n) { if (n === now) return; now = n; steps.forEach(function (li, i) { li.classList.toggle("on", i === n); }); }
    step(0);
    gsap.set(letters, { visibility: "hidden" });
    var tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: {
      trigger: how, pin: ".how-pin", start: "top top", end: "+=320%", scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1,
      onUpdate: function (s) { var t = s.progress * tl.duration(); step(t < 1.1 ? 0 : t < 3.5 ? 1 : 2); }
    } });
    tl.fromTo(sheet, { yPercent: 14, rotationX: 34, rotationZ: -9, scale: 0.94 }, { yPercent: 0, rotationX: 0, rotationZ: 0, scale: 1, duration: 1.1, ease: "power2.out" }, 0)
      .fromTo(written, { clipPath: "inset(-20% 110% -40% -10%)" }, { clipPath: "inset(-20% -20% -40% -10%)", duration: 0.12, stagger: 1.9 / written.length }, 1.2)
      // photographed at an angle...
      .to(sheet, { rotationX: 24, rotationY: -20, rotationZ: 6, scale: 0.86, duration: 0.6, ease: "power2.inOut" }, 3.4)
      .to(rings, { borderColor: "#ff5747", scale: 1.9, duration: 0.25, stagger: 0.06 }, 3.9)
      // ...straightened by its corner marks, and cut up
      .to(sheet, { rotationX: 0, rotationY: 0, rotationZ: 0, scale: 1, duration: 0.6, ease: "power2.inOut" }, 4.3)
      .to(rings, { scale: 1, duration: 0.3 }, 4.6)
      .to(cuts, { opacity: 1, duration: 0.1, stagger: 0.5 / cuts.length }, 4.7)
      .set(letters, { visibility: "visible" }, 5.4)
      .fromTo(letters, { x: function (i, e) { return flight(e).x; }, y: function (i, e) { return flight(e).y; }, scale: function (i, e) { return flight(e).s; } },
        { x: 0, y: 0, scale: 1, duration: 1, ease: "power2.inOut", stagger: 0.03 }, 5.5)
      // coral reads on the white sheet and on the blue behind it
      .fromTo(letters, { color: "#ff5747" }, { color: "#ffffff", duration: 0.3 }, 6.9)
      .to(sheet, { yPercent: 125, rotationZ: 7, duration: 1.1, ease: "power2.in" }, 5.5)
      .to({}, { duration: 0.7 });
    return function () { how.classList.remove("pinned"); steps.forEach(function (li) { li.classList.remove("on"); }); };
  });

  mm.add("(max-width: 860px) and (prefers-reduced-motion: no-preference)", function () {
    gsap.fromTo(written, { clipPath: "inset(-20% 110% -40% -10%)" }, { clipPath: "inset(-20% -20% -40% -10%)", duration: 0.12, stagger: 0.04, ease: "none",
      scrollTrigger: { trigger: sheet, start: "top 80%", end: "bottom 85%", scrub: 0.5 } });
  });

  mm.add("(prefers-reduced-motion: no-preference)", function () {
    // Notes settle onto the table as you arrive. They are visible throughout.
    gsap.utils.toArray(".thing").forEach(function (el, i) {
      gsap.from(el, { y: 28, rotation: [-6, 4, -4][i], ease: "none", scrollTrigger: { trigger: el.parentNode, start: "top bottom", end: "top 40%", scrub: 0.6 } });
    });
    // The closing line writes itself as it scrolls in.
    var lens = parts.map(function (p) { return p.getTotalLength() + 1; }), total = lens.reduce(function (a, b) { return a + b; }, 0);
    var write = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: bye, start: "top 82%", toggleActions: "play none none none" } });
    parts.forEach(function (p, i) { write.fromTo(p, { strokeDasharray: lens[i] + " 9999", strokeDashoffset: lens[i] + 60 }, { strokeDashoffset: 0, duration: 3.4 * lens[i] / total }); });
  });
  document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
})();
