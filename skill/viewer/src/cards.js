/* Builder Wrapped · archetype card painter (Canvas 2D, no deps).
   One data object in, 720×1008 card faces out (the Profile lenticular frame size, 5:7).
   noun  → glyph + composition      rhythm → ink pair + ground pattern + motion
   Layers per face: ink A (warm accent) and ink B (structure), each with a crisp
   "solid" pass and a "tone" pass that is halftoned; inks multiply like a riso
   print; ink B is misregistered by a couple of px; the lockup is a third,
   near-black ink pass; B6 grain goes over everything. */
(function (global) {
  "use strict";
  const W = 720, H = 1008, U = 8, M = 48;
  const PAPER = [244, 239, 230], INK = "#1A1A1F";
  const FONT = { sans: '"Instrument Sans", "Helvetica Neue", sans-serif', serif: '"Instrument Serif", Georgia, serif', mono: '"JetBrains Mono", ui-monospace, monospace' };
  const CX = 360, CY = 368; // glyph centre: optical middle of the art zone (y 96–760)

  const RHYTHMS = {
    weekend:  { label: "Weekend",  a: "#F25C2A", b: "#1F5F7A", aName: "Ember",     bName: "Teal",        ground: "twoHills", rule: "Sat + Sun share ÷ 28.6% is the highest index", motion: "Two-beat bob, then rest; settle spring 150/17 (one small give)" },
    midnight: { label: "Midnight", a: "#F3C74D", b: "#3D5588", aName: "Butter",    bName: "Federal blue", ground: "dome",     rule: "10 PM–4 AM share ÷ 25% is the highest index", motion: "Slow drift (11.3 s), calm spring 320/36, no overshoot" },
    sunrise:  { label: "Sunrise",  a: "#FFB511", b: "#E0483C", aName: "Sunflower", bName: "Bright red",   ground: "rising",   rule: "5–9 AM share ÷ 16.7% is the highest index", motion: "Rises into place (enter ease, 1200 ms), then a gentle lift" },
    steady:   { label: "Steady",   a: "#00A95C", b: "#1F5F7A", aName: "Green",     bName: "Teal",        ground: "stripes",  rule: "Active days ÷ days in the year ≥ 55% and no index above 1.2×", motion: "Even metronome turns every 8 s, critically damped" },
  };

  const NOUNS = {
    shapeshifter: { label: "Shapeshifter",       code: "SH", glyph: "One form mid-morph through the screens you shipped to: browser, phone, cross-platform circle, Mac squircle", data: "One shape per surface shipped (4)", rule: "Shipped to 3+ surfaces" },
    sketchbook:   { label: "Sketchbook Starter", code: "SK", glyph: "A fanned hand of blank cards with seed dots above it", data: "Cards = new repos ÷ 3 (max 9); seeds = new repos", rule: "15+ new repos, most active under 2 weeks" },
    flagship:     { label: "Flagship Keeper",    code: "FK", glyph: "Tree rings, one per active month, with a lighthouse beam", data: "Rings = active months; beam width = flagship share", rule: "One project has 50%+ of commits for 6+ months" },
    gardener:     { label: "Systems Gardener",   code: "SG", glyph: "A token grid with stems growing into leaves", data: "Grid = components documented; leaves = systems shipped", rule: "High share of tokens, components and docs" },
    refiner:      { label: "Refiner",            code: "RF", glyph: "A crescent built from fine polishing strokes", data: "Strokes = refine and fix commits", rule: "Refine or fix verbs at 35%+ of commit verbs" },
    conductor:    { label: "Agent Conductor",    code: "AC", glyph: "A baton tip with threads fanning out to agent nodes", data: "Threads = agents you worked with + 2", rule: "20%+ of commits authored or co-authored by agents" },
    crowd:        { label: "Crowd Pleaser",      code: "CP", glyph: "One drop and the ripples it sends out", data: "Rings = launches with reach; spacing = interactions", rule: "Top quartile of interactions per thing shipped" },
    pair:         { label: "Pair Builder",       code: "PB", glyph: "Two circles that only make the shape together", data: "Overlap = share of the flagship built by collaborators", rule: "40%+ of a flagship's commits from collaborators" },
  };

  // ---------- utilities ----------
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  function mk(w = W, h = H) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function layer() { const c = mk(); return { c, x: c.getContext("2d", { willReadFrequently: true }) }; }
  function layers() { return { a: { s: layer(), t: layer() }, b: { s: layer(), t: layer() } }; }
  const K = (a) => `rgba(0,0,0,${a})`;
  function rr(x, y, w, h, r) { const p = new Path2D(); p.roundRect(x - w / 2, y - h / 2, w, h, r); return p; }
  function circ(x, y, r) { const p = new Path2D(); p.arc(x, y, r, 0, Math.PI * 2); return p; }
  function valueNoise(seed, cell) {
    const r = rng(seed), gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2, g = new Float32Array(gw * gh);
    for (let i = 0; i < g.length; i++) g[i] = r();
    return (x, y) => { const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), i0 = iy * gw + ix;
      const a = g[i0] + (g[i0 + 1] - g[i0]) * sx, b = g[i0 + gw] + (g[i0 + gw + 1] - g[i0 + gw]) * sx; return a + (b - a) * sy; };
  }
  function alphaOf(ctx) { const d = ctx.getImageData(0, 0, W, H).data, out = new Float32Array(W * H); for (let i = 0; i < out.length; i++) out[i] = d[i * 4 + 3] / 255; return out; }

  // ---------- halftone / dither / ascii ----------
  function halftone(tone, solidCtx, angleDeg, cell) {
    const a = (angleDeg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), R = Math.hypot(W, H);
    solidCtx.fillStyle = "#000";
    for (let v = -R; v < R; v += cell) for (let u = -R; u < R; u += cell) {
      const x = CXc + u * ca - v * sa, y = CYc + u * sa + v * ca;
      if (x < -cell || y < -cell || x > W + cell || y > H + cell) continue;
      const xi = Math.min(W - 1, Math.max(0, x | 0)), yi = Math.min(H - 1, Math.max(0, y | 0));
      const d = tone[yi * W + xi]; if (d < 0.03) continue;
      const r = cell * 0.5 * Math.sqrt(d) * 1.28; solidCtx.beginPath(); solidCtx.arc(x, y, r, 0, Math.PI * 2); solidCtx.fill();
    }
  }
  const CXc = W / 2, CYc = H / 2;
  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  function bayer(tone, solidCtx, cell, gap) {
    solidCtx.fillStyle = "#000";
    for (let j = 0; j < H / cell; j++) for (let i = 0; i < W / cell; i++) {
      const x = i * cell + cell / 2, y = j * cell + cell / 2, d = tone[(Math.min(H - 1, y | 0)) * W + Math.min(W - 1, x | 0)];
      if (d > BAYER4[(j % 4) * 4 + (i % 4)]) solidCtx.fillRect(i * cell, j * cell, cell - gap, cell - gap);
    }
  }
  const RAMP = " .:-=+*xX08S#@";
  function asciiInto(dA, dB, ctxA, ctxB, cell, y0, y1) {
    const cw = Math.round(cell * 0.62);
    for (const c of [ctxA, ctxB]) { c.font = `600 ${cell}px ${FONT.mono}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#000"; }
    for (let y = y0 + cell / 2; y < y1; y += cell) for (let x = cw / 2; x < W; x += cw) {
      let sa = 0, sb = 0, n = 0;
      for (let yy = y - cell / 2; yy < y + cell / 2; yy += 3) for (let xx = x - cw / 2; xx < x + cw / 2; xx += 3) { const k = (yy | 0) * W + (xx | 0); sa += dA[k]; sb += dB[k]; n++; }
      sa /= n; sb /= n; const d = Math.max(sa, sb); if (d < 0.1) continue;
      const ch = RAMP[Math.max(1, Math.min(RAMP.length - 1, Math.round(d * (RAMP.length - 1))))];
      (sa >= sb ? ctxA : ctxB).fillText(ch, x, y);
      if (sa > 0.25 && sb > 0.25) (sa >= sb ? ctxB : ctxA).fillText(ch, x + 1, y); // overprint where both inks are
    }
  }

  // ---------- glyphs (draw into L.a/L.b solid + tone) ----------
  const GLYPHS = {
    shapeshifter(L, d, r) {
      const kinds = (d.surfaces || ["Web", "iOS", "Expo", "Mac"]).slice(0, 5);
      const SH = { Web: [236, 152, 14], iOS: [126, 248, 30], Expo: [184, 184, 92], Mac: [168, 168, 46], Widget: [120, 120, 30], Watch: [104, 124, 32] };
      const n = kinds.length, step = 76;
      L.b.s.x.lineWidth = 3; L.b.s.x.strokeStyle = "#000";
      L.b.s.x.beginPath(); L.b.s.x.ellipse(CX, CY + 6, 250, 92, -0.22, 0, Math.PI * 2); L.b.s.x.stroke();
      kinds.forEach((k, i) => {
        const [w, h, rad] = SH[k] || SH.Mac, t = i - (n - 1) / 2;
        const x = CX + t * step, y = CY + t * -14 + (i % 2 ? 10 : -10);
        if (i % 2) { L.b.t.x.fillStyle = K(0.82); L.b.t.x.fill(rr(x, y, w, h, rad)); }
        else { L.a.s.x.fillStyle = K(0.9); L.a.s.x.fill(rr(x, y, w, h, rad)); }
      });
      const dot = (n % 2 ? L.a : L.b); dot.s.x.fillStyle = K(1); dot.s.x.fill(circ(CX - 196, CY + 92, 18));
      L.a.t.x.fillStyle = K(0.5); L.a.t.x.fill(circ(CX + 150, CY - 150, 40));
    },
    sketchbook(L, d, r) {
      const n = Math.max(3, Math.min(9, Math.round((d.newRepos || 21) / 3))), px = CX, py = CY + 250;
      for (let i = 0; i < n; i++) {
        const a = (-38 + (76 * i) / (n - 1)) * Math.PI / 180, x = px + Math.sin(a) * 250, y = py - Math.cos(a) * 250;
        for (const [ink, al] of [[i % 2 ? L.b : L.a, 0.9]]) { ink.s.x.save(); ink.s.x.translate(x, y); ink.s.x.rotate(a); ink.s.x.fillStyle = K(al); ink.s.x.fill(rr(0, 0, 112, 160, 10));
          ink.s.x.globalCompositeOperation = "destination-out"; ink.s.x.fillStyle = K(1); ink.s.x.fill(rr(0, 0, 112 - 12, 160 - 12, 6)); ink.s.x.restore(); }
      }
      const front = L.b.s.x; front.save(); front.translate(px, py - 250); front.fillStyle = K(0.92); front.fill(rr(0, 0, 112, 160, 10)); front.restore();
      const seeds = Math.min(40, d.newRepos || 21);
      for (let i = 0; i < seeds; i++) { const a = (-60 + 120 * r()) * Math.PI / 180, rad = 330 + r() * 60;
        L.a.s.x.fillStyle = K(1); L.a.s.x.fill(circ(px + Math.sin(a) * rad, py - Math.cos(a) * rad + 16, 3 + r() * 4)); }
    },
    flagship(L, d, r) {
      const rings = Math.max(4, Math.min(13, d.activeMonths || 12)), share = d.flagship ? d.flagship.share : 0.54;
      const beam = share * 100 * Math.PI / 180, dir = -0.32;
      const g = L.a.t.x.createRadialGradient(CX, CY, 20, CX, CY, 300); g.addColorStop(0, K(0.95)); g.addColorStop(1, K(0));
      L.a.t.x.fillStyle = g; L.a.t.x.beginPath(); L.a.t.x.moveTo(CX, CY); L.a.t.x.arc(CX, CY, 300, dir - beam / 2, dir + beam / 2); L.a.t.x.closePath(); L.a.t.x.fill();
      L.b.s.x.strokeStyle = "#000";
      for (let i = 0; i < rings; i++) { const rad = 34 + (i * 160) / (rings - 1); L.b.s.x.lineWidth = 1.5 + 3.5 * (0.3 + 0.7 * Math.abs(Math.sin(i * 1.7 + 0.4)));
        L.b.s.x.beginPath(); L.b.s.x.ellipse(CX + Math.sin(i) * 3, CY, rad, rad * 0.985, 0, 0, Math.PI * 2); L.b.s.x.stroke(); }
      L.a.s.x.fillStyle = K(1); L.a.s.x.fill(circ(CX, CY, 16));
    },
    gardener(L, d, r) {
      const g = 4, s = 38, gap = 8, x0 = CX - (g * s + (g - 1) * gap) / 2 + s / 2, y0 = CY + 40;
      const lit = new Set([1, 6, 11, 12]);
      for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) { const ink = lit.has(j * g + i) ? L.a : L.b; ink.s.x.fillStyle = K(0.92); ink.s.x.fill(rr(x0 + i * (s + gap), y0 + j * (s + gap), s, s, 6)); }
      L.b.s.x.strokeStyle = "#000"; L.b.s.x.lineWidth = 3; L.b.s.x.lineCap = "round";
      const tips = [[-150, -170], [-60, -230], [30, -250], [120, -200], [170, -120]];
      tips.forEach(([tx, ty], k) => { const sx = x0 + Math.min(g - 1, Math.round((k * (g - 1)) / (tips.length - 1))) * (s + gap), sy = y0 - s / 2;
        L.b.s.x.beginPath(); L.b.s.x.moveTo(sx, sy); L.b.s.x.bezierCurveTo(sx, sy - 80, CX + tx, CY + ty + 90, CX + tx, CY + ty + 30); L.b.s.x.stroke();
        L.a.s.x.save(); L.a.s.x.translate(CX + tx, CY + ty); L.a.s.x.rotate(tx / 260); L.a.s.x.fillStyle = K(0.92); L.a.s.x.beginPath(); L.a.s.x.ellipse(0, 0, 26, 40, 0, 0, Math.PI * 2); L.a.s.x.fill(); L.a.s.x.restore(); });
    },
    refiner(L, d, r) {
      const outer = circ(CX - 10, CY, 178), n = Math.max(20, Math.min(70, Math.round((d.refine || 132) / 3)));
      for (const ink of [L.b.s.x]) { ink.save(); ink.clip(outer); ink.beginPath(); ink.arc(CX + 70, CY - 46, 158, 0, Math.PI * 2); ink.rect(W, 0, -W, H); ink.clip("evenodd");
        ink.strokeStyle = "#000"; ink.lineWidth = 2; for (let i = 0; i < n; i++) { const o = -260 + (520 * i) / n; ink.beginPath(); ink.moveTo(CX + o - 200, CY + 200); ink.lineTo(CX + o + 200, CY - 200); ink.stroke(); } ink.restore(); }
      L.a.s.x.save(); L.a.s.x.clip(outer); L.a.s.x.strokeStyle = "#000"; L.a.s.x.lineWidth = 22; L.a.s.x.beginPath(); L.a.s.x.arc(CX + 70, CY - 46, 169, 0, Math.PI * 2); L.a.s.x.stroke(); L.a.s.x.restore();
      for (let i = 0; i < 16; i++) { const a = r() * Math.PI * 2, rad = 210 + r() * 90; L.b.s.x.fillStyle = K(1); L.b.s.x.fill(circ(CX + Math.cos(a) * rad, CY + Math.sin(a) * rad * 0.8 - 30, 1.5 + r() * 2)); }
    },
    conductor(L, d, r) {
      const n = Math.max(3, Math.min(7, (d.agents || 3) + 2)), tx = CX - 170, ty = CY + 110;
      L.b.s.x.strokeStyle = "#000"; L.b.s.x.lineCap = "round";
      for (let i = 0; i < n; i++) { const ex = CX + 180 - i * 10, ey = CY - 170 + i * 52; const ink = i === 0 ? L.a.s.x : L.b.s.x; ink.strokeStyle = "#000"; ink.lineWidth = 3;
        ink.beginPath(); ink.moveTo(tx, ty); ink.bezierCurveTo(tx + 120, ty - 40 - i * 6, ex - 160, ey + 40, ex, ey); ink.stroke(); L.b.s.x.fillStyle = K(1); L.b.s.x.fill(circ(ex, ey, 10)); }
      L.a.s.x.fillStyle = K(1); L.a.s.x.fill(circ(tx, ty, 22));
      const g = L.a.t.x.createRadialGradient(tx, ty, 10, tx, ty, 120); g.addColorStop(0, K(0.6)); g.addColorStop(1, K(0)); L.a.t.x.fillStyle = g; L.a.t.x.fill(circ(tx, ty, 120));
    },
    crowd(L, d, r) {
      for (let i = 0; i < 6; i++) { const rad = 58 + i * 34; L.b.t.x.strokeStyle = K(0.95 - i * 0.13); L.b.t.x.lineWidth = 14 - i; L.b.t.x.beginPath(); L.b.t.x.ellipse(CX, CY, rad * 1.18, rad * 0.62, 0, 0, Math.PI * 2); L.b.t.x.stroke(); }
      L.a.s.x.fillStyle = K(1); L.a.s.x.fill(circ(CX, CY, 28));
    },
    pair(L, d, r) {
      L.a.s.x.fillStyle = K(0.9); L.a.s.x.fill(circ(CX - 64, CY + 10, 124));
      L.b.s.x.fillStyle = K(0.9); L.b.s.x.fill(circ(CX + 64, CY - 10, 124));
      const arrow = (ctx, x, y, s, rot) => { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 26); ctx.lineTo(7, 20); ctx.lineTo(12, 31); ctx.lineTo(17, 29); ctx.lineTo(12, 18); ctx.lineTo(21, 18); ctx.closePath(); ctx.fillStyle = K(1); ctx.fill(); ctx.restore(); };
      arrow(L.a.s.x, CX - 236, CY + 128, 1.3, -0.2); arrow(L.b.s.x, CX + 214, CY - 168, 1.3, 0.3);
    },
  };

  // ---------- grounds (rhythm pattern, tone layers) ----------
  function softFill(ctx, path, y0, y1, stops, blur) {
    const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, a]) => g.addColorStop(o, K(a)));
    ctx.save(); ctx.filter = `blur(${blur}px)`; ctx.fillStyle = g; ctx.fill(path); ctx.restore();
  }
  function hill(fn) { const p = new Path2D(); p.moveTo(-40, H); for (let x = -40; x <= W + 40; x += 8) p.lineTo(x, fn(x)); p.lineTo(W + 40, H); p.closePath(); return p; }
  function fadeSides(ctx, bottom) { ctx.save(); ctx.globalCompositeOperation = "destination-in"; const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, K(1)); g.addColorStop(bottom / H, K(1)); g.addColorStop(Math.min(1, (bottom + 24) / H), K(0)); g.addColorStop(1, K(0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  const GROUNDS = {
    twoHills(G) { // Saturday + Sunday
      const f = (x) => 720 - 120 * Math.exp(-(((x - 250) / 150) ** 2)) - 160 * Math.exp(-(((x - 520) / 170) ** 2));
      softFill(G.a, hill(f), 560, 760, [[0, 0.85], [0.45, 0.45], [1, 0]], 8);
      softFill(G.b, hill((x) => f(x) + 56), 600, 768, [[0, 0], [0.3, 0.66], [0.8, 0.36], [1, 0.03]], 8);
      fadeSides(G.a, 744); fadeSides(G.b, 752);
    },
    dome(G) { // a low night horizon
      const f = (x) => 650 + 0.00055 * (x - 360) ** 2;
      softFill(G.b, hill(f), 640, 768, [[0, 0.95], [0.6, 0.7], [1, 0.1]], 6);
      softFill(G.a, hill((x) => f(x) - 14), 630, 680, [[0, 0.9], [0.5, 0.3], [1, 0]], 4);
      fadeSides(G.a, 744); fadeSides(G.b, 752);
    },
    rising(G) { // a sun coming up, with venetian bands
      G.a.save(); G.a.filter = "blur(4px)"; const g = G.a.createLinearGradient(0, 540, 0, 760); g.addColorStop(0, K(0.95)); g.addColorStop(1, K(0.5)); G.a.fillStyle = g; G.a.fill(circ(CX, 780, 230)); G.a.restore();
      G.a.save(); G.a.globalCompositeOperation = "destination-out"; for (let i = 0; i < 7; i++) { const y = 640 + i * 18; G.a.fillRect(0, y, W, 2 + i * 1.6); } G.a.restore();
      softFill(G.b, hill(() => 712), 700, 768, [[0, 0.9], [1, 0.2]], 4);
      fadeSides(G.a, 744); fadeSides(G.b, 752);
    },
    stripes(G) { // an even beat: rows of dots on one pitch, warm on top, cool below
      for (let j = 0; j < 8; j++) for (let x = M + 6; x < W - M; x += 16) { const y = 600 + j * 18, t = j / 7, rad = 5.2 - 1.6 * Math.abs(t - 0.5) * 2;
        const ink = t < 0.5 ? G.as : G.bs; ink.fillStyle = K(1); ink.beginPath(); ink.arc(x + (j % 2) * 8, y, rad, 0, 7); ink.fill(); }
    },
  };

  // ---------- frames ----------
  function yearRing(L, d) {
    const days = d.days || [], n = days.length || 366, mx = Math.max(1, ...days);
    for (let i = 0; i < n; i++) { const v = days[i] || 0, a = (i / n) * Math.PI * 2 - Math.PI / 2, t = i / (n - 1);
      const r0 = 132, len = v ? 10 + 70 * Math.sqrt(v / mx) : 3, x0 = CX + Math.cos(a) * r0, y0 = CY + Math.sin(a) * r0, x1 = CX + Math.cos(a) * (r0 + len), y1 = CY + Math.sin(a) * (r0 + len);
      for (const [ink, al] of [[L.a.s.x, 1 - t], [L.b.s.x, t]]) { if (al < 0.05) continue; ink.strokeStyle = K(Math.min(1, al * 1.3)); ink.lineWidth = v ? 2.2 : 1.4; ink.lineCap = "round"; ink.beginPath(); ink.moveTo(x0, y0); ink.lineTo(x1, y1); ink.stroke(); } }
    const g = L.a.t.x.createRadialGradient(CX, CY, 20, CX, CY, 124); g.addColorStop(0, K(0)); g.addColorStop(1, K(0.35)); L.a.t.x.fillStyle = g; L.a.t.x.fill(circ(CX, CY, 124));
    const g2 = L.b.t.x.createRadialGradient(CX, CY, 60, CX, CY, 124); g2.addColorStop(0, K(0)); g2.addColorStop(1, K(0.3)); L.b.t.x.fillStyle = g2; L.b.t.x.fill(circ(CX, CY, 124));
  }
  function hoursDial(L, d) {
    const hrs = d.hours || new Array(24).fill(1), mx = Math.max(...hrs), peak = d.peakHour ?? hrs.indexOf(mx);
    for (let h = 0; h < 24; h++) { const a = (h / 24) * Math.PI * 2 - Math.PI / 2, len = 8 + 150 * (hrs[h] / mx), ink = h === peak ? L.a.s.x : L.b.s.x;
      ink.strokeStyle = "#000"; ink.lineCap = "round"; ink.lineWidth = 16; ink.beginPath(); ink.moveTo(CX + Math.cos(a) * 64, CY + Math.sin(a) * 64); ink.lineTo(CX + Math.cos(a) * (64 + len), CY + Math.sin(a) * (64 + len)); ink.stroke(); }
    L.b.s.x.strokeStyle = "#000"; L.b.s.x.lineWidth = 2; L.b.s.x.beginPath(); L.b.s.x.arc(CX, CY, 46, 0, Math.PI * 2); L.b.s.x.stroke();
  }

  function fitSize(ctx, text, font, sizes, maxW) { for (const s of sizes) { ctx.font = font(s); if (ctx.measureText(text).width <= maxW) return s; } return sizes[sizes.length - 1]; }
  function hourLabel(h) { return h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`; }
  function receipts(d) {
    if (d.receipts) return d.receipts;
    return [`${(d.surfaces || []).length} SURFACES`, `${Math.round((d.weekendShare || 0) * 100)}% WEEKENDS`, `${d.contributions} CONTRIBUTIONS`].join("  ·  ");
  }
  function serial(d) { return `${RHYTHMS[d.rhythm].label.slice(0, 2).toUpperCase()}·${NOUNS[d.noun].code}  No. ${String(d.serial || 1).padStart(4, "0")}`; }

  function lockup(ctx, d, color, opts = {}) {
    const R = RHYTHMS[d.rhythm], N = NOUNS[d.noun];
    ctx.save(); ctx.fillStyle = color; ctx.textBaseline = "alphabetic";
    ctx.font = `500 14px ${FONT.mono}`; ctx.letterSpacing = "1.1px"; ctx.textAlign = "left"; ctx.fillText("BUILDER WRAPPED", M, 64); ctx.textAlign = "right"; ctx.fillText(String(d.year), W - M, 64);
    ctx.letterSpacing = "0px"; ctx.textAlign = "left";
    ctx.font = `italic 400 44px ${FONT.serif}`; ctx.fillText(`The ${R.label}`, M - 2, 808);
    const ns = fitSize(ctx, N.label, (s) => `600 ${s}px ${FONT.sans}`, [69, 55, 44], W - 2 * M); ctx.font = `600 ${ns}px ${FONT.sans}`; ctx.letterSpacing = `${(-0.03 * ns).toFixed(1)}px`; ctx.fillText(N.label, M - 3, 872);
    ctx.letterSpacing = "0px"; ctx.font = `500 22px ${FONT.sans}`; ctx.fillText(d.name, M, 912);
    ctx.font = `500 12px ${FONT.mono}`; ctx.letterSpacing = "0.7px"; ctx.globalAlpha = 0.8; ctx.fillText(receipts(d), M, 960); ctx.textAlign = "right"; ctx.fillText(serial(d), W - M, 960);
    ctx.restore();
  }

  function composite(out, inks, misreg, mottleSeed) {
    const img = out.createImageData(W, H), px = img.data, cov = inks.map((k) => alphaOf(k.ctx)), cols = inks.map((k) => hex(k.color).map((v) => v / 255));
    const mot = valueNoise(mottleSeed, 28), r = rng(mottleSeed + 7);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let R = PAPER[0] / 255, G = PAPER[1] / 255, B = PAPER[2] / 255; const m = 0.86 + 0.14 * mot(x, y), speck = r() < 0.025 ? 0.55 : 1;
      for (let k = 0; k < inks.length; k++) {
        const [ox, oy] = misreg[k]; const xx = Math.min(W - 1, Math.max(0, x - ox)), yy = Math.min(H - 1, Math.max(0, y - oy));
        const c = cov[k][yy * W + xx] * m * speck; if (c <= 0) continue; const C = cols[k];
        R *= 1 - c * (1 - C[0]); G *= 1 - c * (1 - C[1]); B *= 1 - c * (1 - C[2]);
      }
      px[i * 4] = R * 255; px[i * 4 + 1] = G * 255; px[i * 4 + 2] = B * 255; px[i * 4 + 3] = 255;
    }
    out.putImageData(img, 0, 0);
  }
  // B6 grain (D-08): mono Gaussian, sigma 32/255 at midtones, weight 0.45 + 2.2 L (1 − L), every pixel
  function grain(ctx, seed, amount = 32 / 255) {
    const img = ctx.getImageData(0, 0, W, H), p = img.data, r = rng(seed);
    for (let i = 0; i < p.length; i += 4) { const L = (0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2]) / 255, w = 0.45 + 2.2 * L * (1 - L);
      const g = Math.sqrt(-2 * Math.log(Math.max(r(), 1e-6))) * Math.cos(6.2831853 * r()) * amount * w * 255; p[i] += g; p[i + 1] += g; p[i + 2] += g; }
    ctx.putImageData(img, 0, 0);
  }

  /** Paint one front frame. kind: "riso" | "ascii" | "year" | "hours" | "illustrated" */
  function front(d, kind = "riso", opts = {}) {
    const R = RHYTHMS[d.rhythm], seed = hashStr(d.login + d.noun + d.rhythm), r = rng(seed);
    const out = mk(), o = out.getContext("2d", { willReadFrequently: true }), Lg = layers(), Gd = { a: layer(), b: layer(), as: layer(), bs: layer() };
    GROUNDS[R.ground]({ a: Gd.a.x, b: Gd.b.x, as: Gd.as.x, bs: Gd.bs.x });
    if (kind === "riso" || kind === "ascii") GLYPHS[d.noun](Lg, d, r);
    if (kind === "year") yearRing(Lg, d);
    if (kind === "hours") hoursDial(Lg, d);
    const inkA = layer(), inkB = layer();
    if (kind === "ascii") {
      const dA = alphaOf(Lg.a.s.x), dB = alphaOf(Lg.b.s.x), tA = alphaOf(Lg.a.t.x), tB = alphaOf(Lg.b.t.x);
      for (let i = 0; i < dA.length; i++) { dA[i] = Math.max(dA[i], tA[i] * 0.8); dB[i] = Math.max(dB[i], tB[i] * 0.8); }
      asciiInto(dA, dB, inkA.x, inkB.x, 14, 96, 640);
      bayer(alphaOf(Gd.a.x), inkA.x, 6, 2); bayer(alphaOf(Gd.b.x), inkB.x, 6, 2); inkA.x.drawImage(Gd.as.c, 0, 0); inkB.x.drawImage(Gd.bs.c, 0, 0);
    } else {
      inkA.x.drawImage(Lg.a.s.c, 0, 0); inkB.x.drawImage(Lg.b.s.c, 0, 0); inkA.x.drawImage(Gd.as.c, 0, 0); inkB.x.drawImage(Gd.bs.c, 0, 0);
      halftone(alphaOf(Lg.a.t.x), inkA.x, 15, 7); halftone(alphaOf(Lg.b.t.x), inkB.x, 75, 7);
      halftone(alphaOf(Gd.a.x), inkA.x, 15, 7); halftone(alphaOf(Gd.b.x), inkB.x, 75, 7);
    }
    if (kind === "illustrated" && opts.art) { o.fillStyle = `rgb(${PAPER})`; o.fillRect(0, 0, W, H); const s = opts.art; o.drawImage(s.img, s.sx, s.sy, s.sw, s.sh, 72, 112, 576, 576); }
    else composite(o, [{ ctx: inkA.x, color: R.a }, { ctx: inkB.x, color: R.b }], [[0, 0], [3, -2]], seed);
    // text lockup as a third ink pass (multiply)
    o.save(); o.globalCompositeOperation = "multiply";
    if (kind === "year" || kind === "hours") {
      o.fillStyle = INK; o.textAlign = "center"; o.textBaseline = "alphabetic";
      if (kind === "year") { o.font = `italic 400 55px ${FONT.serif}`; o.fillText(String(d.contributions), CX, CY + 12); o.font = `500 12px ${FONT.mono}`; o.letterSpacing = "0.7px"; o.fillText("CONTRIBUTIONS", CX, CY + 40); }
      else { o.font = `500 12px ${FONT.mono}`; o.letterSpacing = "0.7px"; o.fillText(hourLabel(d.peakHour), CX, CY + 5); o.fillText("PEAK", CX + Math.cos((d.peakHour / 24) * Math.PI * 2 - Math.PI / 2) * 250, CY + Math.sin((d.peakHour / 24) * Math.PI * 2 - Math.PI / 2) * 250); }
      o.letterSpacing = "0px";
    }
    lockup(o, d, INK); o.restore();
    grain(o, seed + 101);
    return out;
  }

  /** Direction B: the glyph as light on the story's dark grainy gradient, ASCII/dither only in the light (D-09). */
  function frontDark(d, overlay = "ascii") {
    const R = RHYTHMS[d.rhythm], seed = hashStr(d.login + d.noun + d.rhythm + "dark"), r = rng(seed);
    const out = mk(), o = out.getContext("2d", { willReadFrequently: true }), Lg = layers(), Gd = { a: layer(), b: layer() };
    GLYPHS[d.noun](Lg, d, r); Gd.as = layer(); Gd.bs = layer(); GROUNDS[R.ground]({ a: Gd.a.x, b: Gd.b.x, as: Gd.as.x, bs: Gd.bs.x }); Gd.a.x.drawImage(Gd.as.c, 0, 0); Gd.b.x.drawImage(Gd.bs.c, 0, 0);
    const A = hex(R.a).map((v) => v / 255), B = hex(R.b).map((v) => v / 255), base = [14 / 255, 13 / 255, 18 / 255];
    const gA = alphaOf(Lg.a.s.x), gB = alphaOf(Lg.b.s.x), tA = alphaOf(Lg.a.t.x), tB = alphaOf(Lg.b.t.x), hA = alphaOf(Gd.a.x), hB = alphaOf(Gd.b.x);
    // blur glyph coverage into a glow field
    const glow = mk(), gx = glow.getContext("2d", { willReadFrequently: true }); gx.filter = "blur(14px)"; gx.drawImage(Lg.a.s.c, 0, 0); gx.drawImage(Lg.b.s.c, 0, 0); gx.drawImage(Lg.a.t.c, 0, 0); gx.drawImage(Lg.b.t.c, 0, 0); const gl = alphaOf(gx);
    const img = o.createImageData(W, H), p = img.data, lum = new Float32Array(W * H), colr = new Float32Array(W * H * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, u = x / W, v = y / H;
      const k1 = Math.exp(-(((u - 0.25) ** 2) + ((v - 0.78) ** 2)) / 0.06) * 0.55, k2 = Math.exp(-(((u - 0.85) ** 2) + ((v - 0.2) ** 2)) / 0.05) * 0.35;
      let c = base.slice();
      const scr = (c, col, k) => c.map((cv, j) => 1 - (1 - cv) * (1 - k * col[j]));
      c = scr(c, A, k1); c = scr(c, B.map((q) => Math.min(1, q * 1.6)), k2);
      const ga = Math.max(gA[i], tA[i] * 0.8), gb = Math.max(gB[i], tB[i] * 0.8), ha = hA[i] * 0.7, hb = hB[i] * 0.6, g = gl[i] * 0.35;
      c = scr(c, A, Math.max(ga, ha) * 0.92); c = scr(c, B.map((q) => Math.min(1, 0.35 + q)), Math.max(gb, hb) * 0.85); c = scr(c, [1, 0.96, 0.9], g);
      colr[i * 3] = c[0]; colr[i * 3 + 1] = c[1]; colr[i * 3 + 2] = c[2]; lum[i] = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      p[i * 4] = c[0] * 255; p[i * 4 + 1] = c[1] * 255; p[i * 4 + 2] = c[2] * 255; p[i * 4 + 3] = 255;
    }
    o.putImageData(img, 0, 0);
    const th = 0.38;
    if (overlay === "ascii") {
      const cell = 14, cw = Math.round(cell * 0.62); o.font = `600 ${cell}px ${FONT.mono}`; o.textAlign = "center"; o.textBaseline = "middle";
      for (let y = cell / 2; y < 780; y += cell) for (let x = cw / 2; x < W; x += cw) { const i = (y | 0) * W + (x | 0), L = lum[i]; if (L < th) continue;
        const vv = Math.min(1, ((L - th) / (1 - th)) * 1.3), m = Math.min(1, (L - th) / 0.15);
        o.globalAlpha = 0.5 * m; o.fillStyle = "#000"; o.fillRect(x - cw / 2, y - cell / 2, cw, cell);
        const c = [colr[i * 3], colr[i * 3 + 1], colr[i * 3 + 2]].map((q) => Math.round((q + (1 - q) * 0.45) * 255)); o.globalAlpha = Math.min(1, (0.5 + 0.5 * vv) * m); o.fillStyle = `rgb(${c})`;
        o.fillText(RAMP[Math.max(1, Math.round(vv * (RAMP.length - 1)))], x, y); }
    } else {
      const s = 4; for (let j = 0; j < 780 / s; j++) for (let i2 = 0; i2 < W / s; i2++) { const x = i2 * s + 2, y = j * s + 2, i = y * W + x, L = lum[i]; if (L < th) continue;
        const vv = Math.min(0.88, ((L - th) / (1 - th)) * 1.3), m = Math.min(1, (L - th) / 0.15); o.globalAlpha = 0.5 * m; o.fillStyle = "#000"; o.fillRect(i2 * s, j * s, s, s);
        if (vv > BAYER4[(j % 4) * 4 + (i2 % 4)]) { const c = [colr[i * 3], colr[i * 3 + 1], colr[i * 3 + 2]].map((q) => Math.round((q + (1 - q) * 0.55) * 255)); o.globalAlpha = m; o.fillStyle = `rgb(${c})`; o.fillRect(i2 * s, j * s, s, s); } }
    }
    o.globalAlpha = 1;
    // scrim under the lockup (D-11)
    const sg = o.createLinearGradient(0, 760, 0, H); sg.addColorStop(0, "rgba(14,13,18,0)"); sg.addColorStop(0.3, "rgba(14,13,18,0.74)"); sg.addColorStop(1, "rgba(14,13,18,0.84)"); o.fillStyle = sg; o.fillRect(0, 740, W, H - 740);
    lockup(o, d, "#F4EDE4");
    grain(o, seed + 5);
    return out;
  }

  /** Card back: matte paper stat bento (WS-B). */
  function back(d) {
    const R = RHYTHMS[d.rhythm], N = NOUNS[d.noun], seed = hashStr(d.login + "back");
    const out = mk(), o = out.getContext("2d", { willReadFrequently: true }), A = layer(), B = layer();
    const col = 144, gut = 16, X = (c) => M + c * (col + gut), Wd = (n) => n * col + (n - 1) * gut;
    const tiles = { hero: [0, 192, 2, 2], peak: [2, 192, 2, 1], streak: [2, 352, 2, 1], surf: [0, 512, 2, 1], flag: [2, 512, 2, 1], lang: [0, 672, 4, 1] };
    const box = (t) => [X(t[0]), t[1], Wd(t[2]), t[3] * col + (t[3] - 1) * gut];
    // tile tints: ink B flat 12% tone (halftoned), hero solid ink A
    const tone = layer();
    for (const [k, t] of Object.entries(tiles)) { const [x, y, w, h] = box(t); if (k === "hero") { A.x.fillStyle = K(0.94); A.x.beginPath(); A.x.roundRect(x, y, w, h, 20); A.x.fill(); } else { tone.x.fillStyle = K(0.1); tone.x.beginPath(); tone.x.roundRect(x, y, w, h, 20); tone.x.fill(); } }
    halftone(alphaOf(tone.x), B.x, 75, 3);
    // mini viz in inks
    { const [x, y, w, h] = box(tiles.peak), hrs = d.hours, mx = Math.max(...hrs); for (let i = 0; i < 24; i++) { const n = Math.max(1, Math.round((hrs[i] / mx) * 5)); for (let k = 0; k < 5; k++) { const ink = i === d.peakHour ? A.x : B.x; ink.fillStyle = K(k < n ? 1 : 0.25); ink.beginPath(); ink.arc(x + 20 + i * ((w - 40) / 23), y + h - 22 - k * 10, 3.2, 0, 7); ink.fill(); } } }
    { const [x, y, w, h] = box(tiles.streak); for (let i = 0; i < d.streak; i++) { A.x.fillStyle = K(1); A.x.fillRect(x + 20 + i * ((w - 40 - 4) / (d.streak - 1)), y + h - 44, 4, 24); } }
    { const [x, y, w, h] = box(tiles.flag); B.x.fillStyle = K(0.35); B.x.beginPath(); B.x.roundRect(x + 20, y + h - 32, w - 40, 12, 6); B.x.fill(); A.x.fillStyle = K(1); A.x.beginPath(); A.x.roundRect(x + 20, y + h - 32, (w - 40) * d.flagship.share, 12, 6); A.x.fill(); }
    { const [x, y, w, h] = box(tiles.lang), tot = d.languages.reduce((s, l) => s + l[1], 0); let cx = x + 20; d.languages.forEach((l, i) => { const lw = (w - 40 - 3 * (d.languages.length - 1)) * (l[1] / tot), ink = i === 0 ? A.x : B.x; ink.fillStyle = K(i === 0 ? 1 : Math.max(0.3, 0.9 - i * 0.15)); ink.beginPath(); ink.roundRect(cx, y + h - 40, lw, 16, 6); ink.fill(); cx += lw + 3; }); }
    { const [x, y, w, h] = box(tiles.surf), shapes = { Web: [44, 28, 4], iOS: [22, 40, 6], Expo: [32, 32, 16], Mac: [34, 34, 9] }; d.surfaces.forEach((s, i) => { const [sw, sh, rad] = shapes[s] || [30, 30, 6], ink = i % 2 ? B.x : A.x; ink.fillStyle = K(0.92); ink.beginPath(); ink.roundRect(x + w - 40 - (d.surfaces.length - 1 - i) * 52 - sw / 2, y + h - 32 - sh, sw, sh, rad); ink.fill(); }); }
    composite(o, [{ ctx: A.x, color: R.a }, { ctx: B.x, color: R.b }], [[0, 0], [2, -1]], seed);
    o.save(); o.globalCompositeOperation = "multiply"; o.fillStyle = INK; o.textBaseline = "alphabetic";
    o.font = `500 14px ${FONT.mono}`; o.letterSpacing = "1.1px"; o.fillText("BUILDER WRAPPED", M, 64); o.textAlign = "right"; o.fillText(String(d.year), W - M, 64); o.textAlign = "left"; o.letterSpacing = "0px";
    o.font = `italic 400 44px ${FONT.serif}`; o.fillText(d.title || `The ${R.label} ${N.label}`, M - 2, 128);
    o.font = `500 18px ${FONT.sans}`; o.fillText(d.login ? `${d.name} · @${d.login}` : d.name, M, 160);
    const label = (t, x, y) => { o.font = `500 12px ${FONT.mono}`; o.letterSpacing = "0.7px"; o.fillText(t.toUpperCase(), x, y); o.letterSpacing = "0px"; };
    const val = (t, x, y, s) => { o.font = `600 ${s}px ${FONT.sans}`; o.letterSpacing = `${(-0.03 * s).toFixed(1)}px`; o.fillText(t, x, y); o.letterSpacing = "0px"; };
    { const [x, y] = box(tiles.hero); label(d.unit || "Contributions", x + 24, y + 40); val(String(d.contributions), x + 20, y + 200, 108); label(`${d.prev} the year before`, x + 24, y + 264); }
    { const [x, y] = box(tiles.peak); label("Peak hour", x + 20, y + 32); val(hourLabel(d.peakHour), x + 20, y + 80, 44); }
    { const [x, y] = box(tiles.streak); label("Longest streak", x + 20, y + 32); val(`${d.streak} days`, x + 20, y + 80, 44); }
    { const [x, y] = box(tiles.surf); label("Surfaces", x + 20, y + 32); val(String(d.surfaces.length), x + 20, y + 80, 44); o.font = `500 12px ${FONT.mono}`; o.textAlign = "center"; d.surfaces.forEach((s, i) => o.fillText(s, x + Wd(2) - 40 - (d.surfaces.length - 1 - i) * 52, y + 132)); o.textAlign = "left"; }
    { const [x, y] = box(tiles.flag); label(`Flagship · ${d.flagship.name}`, x + 20, y + 32); val(`${Math.round(d.flagship.share * 100)}%`, x + 20, y + 80, 44); }
    { const [x, y, w] = box(tiles.lang), tot = d.languages.reduce((s, l) => s + l[1], 0); label("Languages by commit", x + 20, y + 32); val(`${d.languages[0][0]} ${Math.round((d.languages[0][1] / tot) * 100)}%`, x + 20, y + 80, 44);
      o.font = `500 12px ${FONT.mono}`; o.textAlign = "right"; o.fillText(d.languages.slice(1, 4).map((l) => `${l[0]} ${Math.round((l[1] / tot) * 100)}%`).join("  "), x + w - 20, y + 80); o.textAlign = "left"; }
    o.font = `400 18px ${FONT.sans}`;
    const why = d.why || [`Why this card: ${Math.round(d.weekendShare * 100)}% of your contributions landed on a weekend,`, `${d.weekendIndex}× an even week, and you shipped to ${d.surfaces.length} kinds of screens.`];
    o.fillText(why[0], M, 864); o.fillText(why[1], M, 892);
    o.globalAlpha = 0.8; label(d.footer || `${d.window} · GitHub`, M, 960); o.textAlign = "right"; o.font = `500 12px ${FONT.mono}`; o.letterSpacing = "0.7px"; o.fillText(d.serialText || serial(d), W - M, 960);
    o.restore();
    grain(o, seed + 3);
    return out;
  }

  global.BuilderCards = { W, H, RHYTHMS, NOUNS, front, frontDark, back, hourLabel, grain, rng, valueNoise };
})(typeof window !== "undefined" ? window : globalThis);
