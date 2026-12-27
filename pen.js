/*
 * The hero: a fountain pen that writes any word in the handwriting font.
 *
 * data/glyphs.js holds, per character, the font outline plus a recovered centreline.
 * The pen follows the centrelines; ink is stroked onto a 2D canvas clipped to the real
 * outline, so what is left on the page is exactly the font. That canvas feeds the paper
 * shader, which treats it as a wet film: domed, glossy, and drying to a red sheen.
 */
(function () {
  "use strict";
  var G = window.FountainGlyphs, T = window.THREE;
  var hero = document.querySelector(".hero"), canvas = document.getElementById("desk");
  var flat = document.getElementById("flat-word");
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function goFlat() {
    hero.classList.add("flat");
    window.FountainPen = { write: function (w) {
      flat.textContent = w;
      flat.style.fontSize = Math.min(21, 170 / Math.max(w.length, 1)) + "vw";
    } };
  }
  if (!G || !T) return goFlat();
  var renderer;
  try { renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true }); } catch (e) { return goFlat(); }

  var INK_LIFE = 40;                    // seconds covered by the 8-bit time stamp in the ink
  var scene = new T.Scene(), camera = new T.PerspectiveCamera(28, 1, 0.1, 80);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.VSMShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  /* ---------- studio light, for reflections ---------- */
  (function () {
    var s = new T.Scene(); s.background = new T.Color(0x76849f);
    function soft(x, y, z, w, h, c, k) {
      var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    }
    soft(-6, 5, 7, 3, 12, 0xffffff, 9); soft(7, 6, 5, 2, 9, 0xffffff, 5); soft(0, 0, -8, 24, 24, 0xffffff, 0.35);
    soft(0, -9, 2, 14, 4, 0x5a68d8, 0.9); soft(3, 0, 10, 5, 2, 0xffffff, 3);
    var p = new T.PMREMGenerator(renderer); scene.environment = p.fromScene(s, 0.02).texture; p.dispose();
  })();
  var sun = new T.DirectionalLight(0xffffff, 1.6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 7; sun.shadow.blurSamples = 16; sun.shadow.bias = -0.0005;
  var sc = sun.shadow.camera; sc.left = -4; sc.right = 13; sc.top = 9; sc.bottom = -5; sc.near = 1; sc.far = 30;
  scene.add(sun, sun.target);

  /* ---------- paper and ink ---------- */
  var ink = document.createElement("canvas"); ink.width = ink.height = 4;
  var ictx = ink.getContext("2d"), inkTex;
  function newTexture() {
    if (inkTex) inkTex.dispose();
    inkTex = new T.CanvasTexture(ink);
    inkTex.colorSpace = T.NoColorSpace; inkTex.premultiplyAlpha = true; inkTex.generateMipmaps = true;
    inkTex.minFilter = T.LinearMipmapLinearFilter; inkTex.magFilter = T.LinearFilter; inkTex.anisotropy = 4;
    paper.uniforms.ink.value = inkTex; paper.uniforms.px.value.set(1 / ink.width, 1 / ink.height);
  }
  var paper = new T.ShaderMaterial({
    uniforms: {
      ink: { value: null }, px: { value: new T.Vector2(1, 1) }, rect: { value: [0, 0, 1, 1] },
      now: { value: 0 }, life: { value: INK_LIFE }, lamp: { value: new T.Vector3(-3, 4, 5) },
      eye: { value: new T.Vector3() }, lines: { value: new T.Vector3(0, 1, 2) }, fade: { value: 1 }
    },
    vertexShader: "varying vec3 p; void main(){ p = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p,1.); }",
    fragmentShader: [
      "uniform sampler2D ink; uniform vec2 px; uniform vec4 rect; uniform float now, life, fade; uniform vec3 lamp, eye, lines; varying vec3 p;",
      "float h21(vec2 q){ q = fract(q*vec2(123.34,456.21)); q += dot(q,q+45.32); return fract(q.x*q.y); }",
      "float ns(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }",
      "vec4 at(vec2 u, float l){ return textureLod(ink, u, l); }",
      "float rule(float y, float w){ float a = fwidth(p.y); return 1. - smoothstep(w, w+a*1.2, abs(p.y-y)); }",
      "void main(){",
      "  float fibre = ns(p.xy*vec2(26.,60.))*.5 + ns(p.yx*vec2(34.,90.)+7.)*.5;",
      "  vec3 col = vec3(1.) - (fibre-.5)*.018;",
      // printed guides: tinted x-height band, dotted cap line, solid baseline
      "  float a = fwidth(p.y);",
      "  float band = smoothstep(lines.x-a,lines.x,p.y) * (1.-smoothstep(lines.y,lines.y+a,p.y));",
      "  col = mix(col, vec3(.863,.953,.98), band);",
      "  col = mix(col, vec3(.42,.75,.85), rule(lines.x,.007));",
      "  col = mix(col, vec3(.55,.82,.9), rule(lines.y,.004)*step(.4,fract(p.x*4.)));",
      "  col = mix(col, vec3(.55,.82,.9), rule(lines.z,.006)*step(.72,fract(p.x*9.)));",
      "  vec2 uv = (p.xy-rect.xy)/rect.zw;",
      "  if (uv.x>0. && uv.x<1. && uv.y>0. && uv.y<1.) {",
      "    uv += (vec2(ns(p.xy*38.), ns(p.yx*38.+3.))-.5)*px*.9;",             // feathering into the fibres
      "    vec4 s = at(uv,0.); float cov = smoothstep(.12,.88,s.a);",
      "    float t = s.g/max(s.a,.01)*life; float age = max(now-t,0.);",
      "    float wet = exp(-age*.42);",
      "    float d = 5.; float e = 3.;",
      "    vec2 g = vec2(at(uv+vec2(px.x*d,0.),e).a-at(uv-vec2(px.x*d,0.),e).a, at(uv+vec2(0.,px.y*d),e).a-at(uv-vec2(0.,px.y*d),e).a);",
      "    vec3 n = normalize(vec3(-g*(.9+1.6*wet), 1.));",
      "    vec3 v = normalize(eye-p), l = normalize(lamp-p), hv = normalize(l+v);",
      "    float nh = max(dot(n,hv),0.);",
      "    float pool = smoothstep(.45,1.,at(uv,4.5).a)*.6 + ns(p.xy*3.2)*.4;",
      "    vec3 body = mix(vec3(.12,.17,.9), vec3(.07,.08,.62), pool);",
      "    body = mix(body, vec3(.04,.05,.5), wet*.4);",
      "    float sheen = pow(nh, 60.) * (.3+.7*pool);",
      "    body = mix(body, vec3(1.,.27,.27), clamp(sheen*(.5-.3*wet),0.,.5));",
      "    body += vec3(1.,.97,1.)*pow(nh, 260.)*wet*1.3;",
      "    body += vec3(.5,.6,1.)*pow(max(dot(n,normalize(vec3(.5,.62,.6))),0.),60.)*wet*.5;",
      "    float under = at(uv+vec2(-px.x,px.y)*5.,3.).a*(1.-cov)*wet;",         // the film's own tiny shadow
      "    col *= 1.-under*.18;",
      "    col = mix(col, body, cov*fade);",
      "  }",
      "  gl_FragColor = vec4(col,1.);",
      "}"].join("\n")
  });
  newTexture();
  var desk = new T.Mesh(new T.PlaneGeometry(80, 60), paper); scene.add(desk);
  var shade = new T.Mesh(new T.PlaneGeometry(80, 60), new T.ShadowMaterial({ color: 0x0c0f4a, opacity: 0.3 }));
  shade.position.z = 0.004; shade.receiveShadow = true; scene.add(shade);

  /* ---------- the pen: tip at the origin, body along +Y, nib face towards +Z ---------- */
  var pen = new T.Group();
  (function () {
    var V = function (a) { return a.map(function (q) { return new T.Vector2(q[0], q[1]); }); };
    var resin = new T.MeshPhysicalMaterial({ color: 0xff4636, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.75 });
    var steel = new T.MeshStandardMaterial({ color: 0xe9edf5, metalness: 1, roughness: 0.2, side: T.DoubleSide });
    var dark = new T.MeshPhysicalMaterial({ color: 0x090a26, roughness: 0.35, clearcoat: 0.6 });
    function lathe(pts, mat) { var m = new T.Mesh(new T.LatheGeometry(V(pts), 72), mat); m.castShadow = true; pen.add(m); return m; }

    // Nib: a sheet of steel rolled round the feed, drawn to a point.
    var L = 1.5, R = 0.235, pos = [], idx = [], NU = 28, NV = 60;
    function half(t) {                    // half width along the nib
      if (t < 0.56) return 0.012 + 0.262 * Math.pow(t / 0.56, 0.86) * (1 - 0.1 * Math.sin(Math.PI * t / 0.56));
      return 0.274 - 0.07 * Math.sin(Math.min((t - 0.56) / 0.2, 1) * Math.PI / 2);
    }
    function skin(t, u, lift) {
      var a = u * half(t) / R, r = R + (lift || 0), drop = 0.235 * Math.pow(1 - Math.min(t / 0.62, 1), 1.5);
      return [Math.sin(a) * r, t * L, Math.cos(a) * r - drop - 0.002];
    }
    for (var j = 0; j <= NV; j++) for (var i = 0; i <= NU; i++) pos.push.apply(pos, skin(j / NV, i / NU * 2 - 1));
    for (j = 0; j < NV; j++) for (i = 0; i < NU; i++) { var a = j * (NU + 1) + i, b = a + NU + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    var nib = new T.Mesh(g, steel); nib.castShadow = true; pen.add(nib);

    // Slit and breather hole, laid on the skin.
    pos = []; idx = [];
    for (j = 0; j <= 30; j++) { var t = 0.015 + j / 30 * 0.5, w = 0.0055 / half(t); pos.push.apply(pos, skin(t, -w, 0.004)); pos.push.apply(pos, skin(t, w, 0.004)); if (j < 30) idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2); }
    var c = pos.length / 3; pos.push.apply(pos, skin(0.54, 0, 0.005));
    for (j = 0; j <= 28; j++) { var q = j / 28 * Math.PI * 2, ht = 0.54 + Math.sin(q) * 0.03; pos.push.apply(pos, skin(ht, Math.cos(q) * 0.045 / half(ht), 0.005)); if (j) idx.push(c, c + j, c + j + 1); }
    g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    pen.add(new T.Mesh(g, new T.MeshBasicMaterial({ color: 0x05061c, side: T.DoubleSide })));

    var ball = new T.Mesh(new T.SphereGeometry(0.02, 20, 16), steel); ball.position.y = 0.012; pen.add(ball);
    var feed = lathe([[0.001, 0.3], [0.05, 0.42], [0.13, 0.75], [0.18, 1.1], [0.2, 1.6]], dark); feed.position.z = -0.045; feed.scale.z = 0.8;
    // grip, trim, barrel
    lathe([[0.2, 1.33], [0.262, 1.335], [0.275, 1.37], [0.27, 1.42], [0.262, 1.6], [0.285, 2.1], [0.335, 2.62], [0.345, 2.66]], dark);
    lathe([[0.345, 2.66], [0.385, 2.67], [0.392, 2.72], [0.385, 2.77], [0.37, 2.785]], steel);
    lathe([[0.37, 2.785], [0.41, 2.8], [0.425, 2.84], [0.47, 4.2], [0.49, 6], [0.485, 8], [0.46, 9.6], [0.4, 10.4], [0, 10.7]], resin);
    lathe([[0.489, 5.9], [0.505, 5.91], [0.508, 5.95], [0.505, 5.99], [0.489, 6]], steel);
  })();
  scene.add(pen);
  var tip = { x: 0, y: 0, z: 0.8, lean: 0 };
  var X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), M = new T.Matrix4();
  function placePen(time) {
    Y.set(0.62 + tip.lean + Math.sin(time * 0.9) * 0.008, 0.62 + Math.cos(time * 0.7) * 0.008, 0.78).normalize();
    Z.set(0, 0, 1).addScaledVector(Y, -Y.z).normalize(); X.crossVectors(Y, Z);
    M.makeBasis(X, Y, Z); pen.quaternion.setFromRotationMatrix(M);
    pen.position.set(tip.x, tip.y, tip.z + 0.018);
    sun.target.position.set(tip.x + 1.2, tip.y + 1, 0); sun.position.set(tip.x - 2.6, tip.y + 5.4, 9);
  }

  /* ---------- layout ---------- */
  var view = { w: 10, h: 7 }, word = "Hello,", job = null, dirty = true;
  function resize() {
    var w = hero.clientWidth, h = hero.clientHeight, narrow = w < 860;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false);
    camera.aspect = w / h; view.h = 7; view.w = 7 * camera.aspect;
    var dist = 3.5 / Math.tan(camera.fov * Math.PI / 360);
    // Tilted a little so the page recedes; shifted so the writing sits above the copy.
    var cy = narrow ? -1.35 : -0.75;
    camera.position.set(0, cy - dist * 0.2, dist * 0.98); camera.lookAt(0, cy, 0); camera.updateProjectionMatrix();
    paper.uniforms.eye.value.copy(camera.position);
    pen.scale.setScalar(narrow ? 0.62 : 1);
  }

  /* ---------- writing ---------- */
  var ruler = document.createElement("canvas").getContext("2d");
  function kern(a, b) {                   // read the font's own kerning
    ruler.font = "1000px 'Vinit Hand Natural'";
    var k = ruler.measureText(a + b).width - ruler.measureText(a).width - ruler.measureText(b).width;
    return Math.abs(k) < 200 ? k : 0;
  }
  function plan(text) {
    var pen0 = 0, prev = "", items = [], minX = 1e9, maxX = -1e9;
    Array.from(text).forEach(function (ch) {
      var g = G[ch]; if (!g) return;
      if (prev) pen0 += kern(prev, ch);
      items.push({ g: g, x: pen0 });
      g.s.forEach(function (s) { for (var i = 0; i < s.length; i += 2) { minX = Math.min(minX, s[i] + pen0); maxX = Math.max(maxX, s[i] + pen0); } });
      pen0 += g.w; prev = ch;
    });
    if (minX > maxX) return null;
    var units = maxX - minX, slim = view.w < 5, room = Math.min(view.w * (slim ? 0.86 : 0.72), 13);
    var em = Math.min(room / units, (slim ? 2.5 : 3.7) / 1000);
    var ox = slim ? -units * em / 2 : -view.w * 0.44, base = slim ? -0.35 : -1.1;   // wide: lines up with the headline
    // ink canvas hugs the word
    var pad = 0.35, W = units * em + pad * 2, H = 1450 * em, ppu = Math.min(2560 / W, 300);
    ink.width = Math.ceil(W * ppu); ink.height = Math.ceil(H * ppu);
    var x0 = ox - pad, top = base + 960 * em;
    paper.uniforms.rect.value = [x0, top - H, W, H];
    newTexture();
    // pen path with timestamps
    var ev = [], time = 0, speed = 3400, last = null;
    items.forEach(function (it, gi) {
      it.path = new Path2D(it.g.d);
      it.g.s.forEach(function (s) {
        var x = s[0] + it.x, y = s[1];
        if (last) time += 0.055 + Math.hypot(x - last[0], y - last[1]) / 6500;
        ev.push({ t: time, x: x, y: y, down: false, g: gi });
        for (var i = 2; i < s.length; i += 2) {
          var nx = s[i] + it.x, ny = s[i + 1], turn = 1;
          if (i + 3 < s.length) { var ax = nx - x, ay = ny - y, bx = s[i + 2] + it.x - nx, by = s[i + 3] - ny; turn = 1 + 0.9 * (1 - (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) + 1e-6)); }
          time += Math.hypot(nx - x, ny - y) / speed * turn;
          ev.push({ t: time, x: nx, y: ny, down: true, g: gi }); x = nx; y = ny;
        }
        last = [x, y];
      });
    });
    return { items: items, ev: ev, i: 1, dur: time, clock: 0, em: em, ppu: ppu,
      wx: function (u) { return (u - minX) * em + ox; }, wy: function (v) { return base - v * em; },
      cx: function (u) { return ((u - minX) * em + pad) * ppu; }, cy: function (v) { return (960 + v) * em * ppu; } };
  }
  function brush(j, e0, e1) {             // one segment, clipped to the true outline
    var it = j.items[e1.g], k = j.em * j.ppu;
    ictx.save();
    ictx.setTransform(k, 0, 0, k, j.cx(it.x), j.cy(0)); ictx.clip(it.path);
    ictx.strokeStyle = "rgb(0," + Math.round(Math.min(e1.t / INK_LIFE, 1) * 255) + ",0)";
    ictx.lineWidth = (it.g.p || 40) * 1.75; ictx.lineCap = ictx.lineJoin = "round";
    ictx.beginPath(); ictx.moveTo(e0.x - it.x, e0.y); ictx.lineTo(e1.x - it.x, e1.y); ictx.stroke();
    ictx.restore();
  }
  function advance(j, clock) {
    j.clock = clock;
    while (j.i < j.ev.length && j.ev[j.i].t <= clock) {
      if (j.ev[j.i].down) { brush(j, j.ev[j.i - 1], j.ev[j.i]); dirty = true; }
      j.i++;
    }
    var a = j.ev[Math.min(j.i, j.ev.length) - 1], b = j.ev[Math.min(j.i, j.ev.length - 1)];
    var f = b.t > a.t ? Math.min((clock - a.t) / (b.t - a.t), 1) : 1;
    tip.x = j.wx(a.x + (b.x - a.x) * f); tip.y = j.wy(a.y + (b.y - a.y) * f);
    tip.z = b.down || a === b ? 0 : Math.sin(f * Math.PI) * 0.22;
    return j.i >= j.ev.length;
  }
  var tl;
  function write(text, instant) {
    var j = plan(text); if (!j) return false;
    word = text; job = null; if (tl) tl.kill();
    var U = paper.uniforms, y = [j.wy(0), j.wy(-448), j.wy(-700)];
    U.now.value = 0; U.fade.value = 1; dirty = true;
    var restX = Math.min(j.wx(j.ev[j.ev.length - 1].x) + 0.6, view.w * 0.36), restY = j.wy(-120);
    if (view.w < 5) { restX = view.w * 0.4; restY = j.wy(560); }      // phones: clear of the word
    if (instant) {
      U.lines.value.set(y[0], y[1], y[2]); advance(j, j.dur + 1); U.now.value = j.dur + 8;
      tip.x = restX; tip.y = restY; tip.z = 0.5; tip.lean = -0.26; draw(0); return true;
    }
    tl = gsap.timeline();
    tl.to(U.lines.value, { x: y[0], y: y[1], z: y[2], duration: 0.6, ease: "power3.inOut" }, 0)
      .to(tip, { x: j.wx(j.ev[0].x), y: j.wy(j.ev[0].y), duration: 0.75, ease: "power3.inOut" }, 0)
      .to(tip, { lean: 0, duration: 0.7 }, 0).to(tip, { z: 0.6, duration: 0.3, ease: "power2.out" }, 0).to(tip, { z: 0, duration: 0.4, ease: "power2.in" }, 0.38)
      .add(function () { job = j; })
      .to({}, { duration: j.dur / 1 })
      .to(tip, { x: restX, y: restY, z: 0.5, lean: -0.26, duration: 1.1, ease: "power3.inOut" }, "+=0.15")
      ;
    return true;
  }

  /* ---------- frame ---------- */
  var aim = { x: -3, y: 4 }, lamp = paper.uniforms.lamp.value;
  hero.addEventListener("pointermove", function (e) {
    aim.x = (e.clientX / hero.clientWidth - 0.5) * view.w * 1.3; aim.y = (0.5 - e.clientY / hero.clientHeight) * view.h * 1.5 + 2;
  }, { passive: true });
  function draw(t) {
    placePen(t);
    if (dirty) { inkTex.needsUpdate = true; dirty = false; }
    renderer.render(scene, camera);
  }
  var visible = true, before = 0;
  function frame(ms) {
    if (!visible || still) return;
    requestAnimationFrame(frame);
    var t = ms / 1000, dt = Math.min(t - before, 0.1); before = t;
    if (job) {
      paper.uniforms.now.value += dt;
      if (job.i < job.ev.length) advance(job, job.clock + dt);
    }
    lamp.x += (aim.x - lamp.x) * 0.06; lamp.y += (aim.y - lamp.y) * 0.06;
    draw(t);
  }
  new IntersectionObserver(function (es) {
    var was = visible; visible = es[es.length - 1].isIntersecting;
    if (visible && !was) requestAnimationFrame(frame);
  }).observe(hero);
  var lastW = 0, lastH = 0, timer;
  addEventListener("resize", function () {
    if (hero.clientWidth === lastW && Math.abs(hero.clientHeight - lastH) < 90) return;  // phone toolbars
    clearTimeout(timer); timer = setTimeout(function () { lastW = hero.clientWidth; lastH = hero.clientHeight; resize(); write(word, still); }, 180);
  });
  canvas.addEventListener("webglcontextlost", function () { visible = false; goFlat(); window.FountainPen.write(word); });

  window.FountainPen = { write: function (w, instant) { return write(w, still || instant); } };
  lastW = hero.clientWidth; lastH = hero.clientHeight;
  resize(); tip.x = view.w * 0.5; tip.y = 1; draw(0);
  document.fonts.load("40px 'Vinit Hand Natural'").catch(function () {}).then(function () {
    write(word, still); requestAnimationFrame(frame);
  });
})();
