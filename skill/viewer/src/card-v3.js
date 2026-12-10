/* Builder Wrapped · v4 character card. 720×1008, 8 px grid, 48 px margin.
   Bottom half is identical in every version: moves 652 / 716 / 780 · weakness 844 · flavor 888 / 910 · footer 960.
   variant: "classic" (paper, type line + name + XP) or the gradient versions "bleed" | "frame" | "fade" | "dusk"
   (mesh gradient in the rhythm's inks + grain; the top is only name + XP). Only the window changes between lenticular views.
   The handle is never printed. The footer carries a Builder Wrapped mark, the card number and the type glyph. */
(function (g) {
  "use strict";
  const W = 720, H = 1008, M = 48, INK = "#1A1A1F", PAPER = "#F4EFE6", EMBER = "#F25C2A", TEAL = "#1F5F7A", BUTTER = "#F3C74D";
  const F = { sans: '"Instrument Sans", sans-serif', serif: '"Instrument Serif", Georgia, serif', mono: '"JetBrains Mono", monospace' };
  const TYPES = {
    weekend: { label: "WEEKEND", frame: EMBER, base: EMBER, blobs: [[TEAL, .1, .98, 640, 1], [TEAL, 1, .6, 420, .85], [BUTTER, .85, .04, 380, .8], [EMBER, .3, .55, 360, .7]] },
    midnight: { label: "MIDNIGHT", frame: TEAL, base: TEAL, blobs: [["#3D5588", .95, .92, 660, 1], ["#16303D", .05, .78, 520, .9], [BUTTER, .55, .6, 360, .55], ["#3D5588", .6, .08, 340, .8], ["#16303D", .1, .05, 320, .7], ["#16303D", .55, 0, 520, .8]] },
    sunrise: { label: "SUNRISE", frame: BUTTER, base: "#FFB511", blobs: [["#E0483C", .08, .95, 660, 1], ["#E0483C", 1, .55, 380, .8], [PAPER, .6, .02, 360, .5], ["#FF8F1F", .45, .5, 320, .6]] },
    steady: { label: "STEADY", frame: "#2E9D6A", base: "#00A95C", blobs: [[TEAL, .95, .92, 640, 1], [TEAL, .02, .7, 380, .7], [BUTTER, .15, .04, 340, .6], ["#00A95C", .5, .5, 300, .7]] },
  };
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const lum = (r, g2, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g2) + 0.0722 * f(b); };
  const hexRGB = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
  const mono = (o, t, x, y, align = "left", color = INK) => { g.BuilderCards.typeset(o, "label"); o.fillStyle = color; o.textAlign = align; o.fillText(t, x, y); const w = o.measureText(t).width; o.letterSpacing = "0px"; o.textAlign = "left"; return w; };
  function fit(o, text, font, sizes, maxW) { for (const s of sizes) { o.font = font(s); if (o.measureText(text).width <= maxW) return s; } return sizes[sizes.length - 1]; }

  /** soft mesh gradient in the rhythm's inks: overlapping radial blobs on a base ink (paper-grain-gradient look) */
  function mesh(o, T, seed, dark) {
    const r = g.BuilderCards.rng(seed);
    o.save(); o.fillStyle = dark ? "#10141B" : T.base; o.fillRect(0, 0, W, H);
    const blobs = T.blobs.map(([c, x, y, rad, a]) => [c, x + (r() - .5) * .16, y + (r() - .5) * .12, rad * (.9 + r() * .25), a]);
    blobs.forEach(([c, x, y, rad, a], i) => {
      const al = dark ? a * (i === 1 ? .75 : .6) : a, gr = o.createRadialGradient(x * W, y * H, 0, x * W, y * H, rad);
      gr.addColorStop(0, rgba(c, al)); gr.addColorStop(.45, rgba(c, al * .55)); gr.addColorStop(1, rgba(c, 0)); o.fillStyle = gr; o.fillRect(0, 0, W, H);
    });
    // soft light arc, like the story gradient's paper highlight
    const lx = .35 + r() * .3, ly = .2 + r() * .15, gr = o.createRadialGradient(lx * W, ly * H, 0, lx * W, ly * H, 420);
    gr.addColorStop(0, rgba(PAPER, dark ? .16 : .45)); gr.addColorStop(1, rgba(PAPER, 0)); o.fillStyle = gr; o.fillRect(0, 0, W, H); o.restore();
  }
  function glyph(o, rhythm, x, y, s, color) {      // type glyph, no circle: x,y = centre
    o.save(); o.fillStyle = color; o.strokeStyle = color; o.lineWidth = 1.6; o.beginPath(); const k = s / 20;
    if (rhythm === "weekend") { o.moveTo(x - 10 * k, y + 6 * k); o.quadraticCurveTo(x - 5 * k, y - 8 * k, x, y + 1 * k); o.quadraticCurveTo(x + 5 * k, y - 10 * k, x + 10 * k, y + 6 * k); o.closePath(); o.fill(); }
    if (rhythm === "midnight") { o.beginPath(); o.rect(0, 0, W, H); o.arc(x + 5 * k, y - 3 * k, 7 * k, 0, 7); o.clip("evenodd"); o.beginPath(); o.arc(x, y, 8 * k, 0, 7); o.fill(); }
    if (rhythm === "sunrise") { o.arc(x, y + 5 * k, 7 * k, Math.PI, 0); o.fill(); for (let i = 0; i < 5; i++) { const a = Math.PI + (i + .5) * Math.PI / 5; o.beginPath(); o.moveTo(x + Math.cos(a) * 10 * k, y + 5 * k + Math.sin(a) * 10 * k); o.lineTo(x + Math.cos(a) * 13 * k, y + 5 * k + Math.sin(a) * 13 * k); o.stroke(); } }
    if (rhythm === "steady") { for (let i = -1; i <= 1; i++) { o.beginPath(); o.arc(x + i * 7 * k, y, 2.8 * k, 0, 7); o.fill(); } }
    o.restore();
  }
  // the Builder Wrapped mark, the same as the story's and the site's: a 3×3 grid of Bayer dots in the ink, ember at the
  // centre (#FF6B3D, the brand's, not the card's print ember); x,y = top-left
  function bwMark(o, x, y, s, ink) {
    const c = (s * 3) / 11, p = (s * 4) / 11; o.save();
    [0, 5, 2, 7, 4, 1, 3, 8, 6].forEach((v, k) => { o.globalAlpha = v === 4 ? 1 : 0.35 + v * 0.08; o.fillStyle = v === 4 ? "#FF6B3D" : ink; o.fillRect(x + (k % 3) * p, y + Math.floor(k / 3) * p, c, c); });
    o.restore();
  }
  function footer(o, d, T, ink, soft, withLabel) {
    bwMark(o, M, 949, 13, soft); /* in the words' own ink, as in the story and on the site: never heavier than its name */ mono(o, d.brand || "BUILDER WRAPPED 2026", M + 24, 960, "left", soft);
    const txt = [d.example ? "EXAMPLE" : null, withLabel ? T.label : null, d.serial].filter(Boolean).join(" · ");
    mono(o, txt, W - M - 28, 960, "right", soft); glyph(o, d.rhythm, W - M - 10, 955, 20, ink);
  }
  function statsWindow(o, d, x0, y0, w, h, ink, panel) {
    if (!panel) { o.fillStyle = PAPER; o.fillRect(x0, y0, w, h); }
    const cx = x0 + w / 2, cy = y0 + h / 2, days = d.days, n = days.length, mx = Math.max(1, ...days);
    o.save(); o.globalCompositeOperation = "multiply"; o.lineCap = "round";
    for (let i = 0; i < n; i++) { const v = days[i], a = (i / n) * Math.PI * 2 - Math.PI / 2, t = i / (n - 1), r0 = 140, len = v ? 8 + 48 * Math.sqrt(v / mx) : 2;
      o.strokeStyle = t < 0.5 ? EMBER : TEAL; o.globalAlpha = 0.55 + 0.9 * Math.abs(t - 0.5); o.lineWidth = v ? 2 : 1.2;
      o.beginPath(); o.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); o.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len)); o.stroke(); }
    o.globalAlpha = 1; const hm = Math.max(...d.hours);
    for (let hr = 0; hr < 24; hr++) { const a = (hr / 24) * Math.PI * 2 - Math.PI / 2, len = 6 + 58 * (d.hours[hr] / hm); o.strokeStyle = hr === d.peakHour ? EMBER : TEAL; o.lineWidth = 8;
      o.beginPath(); o.moveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60); o.lineTo(cx + Math.cos(a) * (60 + len), cy + Math.sin(a) * (60 + len)); o.stroke(); }
    o.restore();
    o.fillStyle = ink; o.textAlign = "center"; o.font = `italic 400 44px ${F.serif}`; o.fillText(String(d.xp), cx, cy + 8); mono(o, "XP", cx, cy + 30, "center", ink);
    const [a, b, c, e] = d.stats;
    mono(o, d.dayLabel || "2026, DAY BY DAY", x0 + 16, y0 + 28, "left", ink); mono(o, d.peakLabel || "HOURS · 11 PM PEAK", x0 + w - 16, y0 + 28, "right", ink);
    mono(o, a, x0 + 16, y0 + h - 40, "left", ink); mono(o, c, x0 + 16, y0 + h - 20, "left", ink); mono(o, b, x0 + w - 16, y0 + h - 40, "right", ink); mono(o, e, x0 + w - 16, y0 + h - 20, "right", ink);
  }
  /** divide out the art's cream paper so only the ink remains, then it can multiply onto any ground */
  function unprint(img, ww, wh) {
    const t = document.createElement("canvas"); t.width = ww; t.height = wh; const x = t.getContext("2d", { willReadFrequently: true });
    const s = Math.max(ww / img.width, wh / img.height), iw = img.width * s, ih = img.height * s; x.drawImage(img, (ww - iw) / 2, (wh - ih) / 2, iw, ih);
    const px = x.getImageData(0, 0, ww, wh), p = px.data, pick = (X, Y) => { const i = (Y * ww + X) * 4; return [p[i], p[i + 1], p[i + 2]]; };
    const cs = [pick(8, 8), pick(ww - 9, 8), pick(8, 40), pick(ww - 9, 40)], bg = [0, 1, 2].map((k) => cs.reduce((a, c) => a + c[k], 0) / 4);
    for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) p[i + k] = Math.min(255, p[i + k] / bg[k] * 255);
    x.putImageData(px, 0, 0); return t;
  }
  /** pick ink or paper for text over a region of the painted ground; returns the colour and the worst contrast */
  function pickText(o, x, y, w, h) {
    const p = o.getImageData(x, y, w, h).data, ratios = { ink: [], paper: [] }, Li = lum(...hexRGB(INK)), Lp = lum(...hexRGB(PAPER));
    for (let i = 0; i < p.length; i += 4 * 7) { const L = lum(p[i], p[i + 1], p[i + 2]); ratios.ink.push((Math.max(L, Li) + .05) / (Math.min(L, Li) + .05)); ratios.paper.push((Math.max(L, Lp) + .05) / (Math.min(L, Lp) + .05)); }
    const q = (a) => a.sort((m, n) => m - n)[Math.floor(a.length * .03)], ri = q(ratios.ink), rp = q(ratios.paper);
    return ri >= rp ? { color: INK, ratio: ri } : { color: PAPER, ratio: rp };
  }
  /** name + XP on the top row (and the type line in classic). In card units, so the context may be scaled. */
  function nameRow(o, d, T, topInk, grad) {
    const base = grad ? 104 : 112, big = g.BuilderCards.CT.display.s, ts = (r, f, z) => g.BuilderCards.typeset(o, r, f, z);
    if (!grad) {
      mono(o, `${T.label} TYPE`, M, 56);
      if (d.example) { g.BuilderCards.typeset(o, "label"); const tw = o.measureText("EXAMPLE STATS").width; o.letterSpacing = "0px"; o.strokeStyle = INK; o.lineWidth = 1.25; o.beginPath(); o.roundRect(W - M - tw - 16, 40, tw + 16, 24, 12); o.stroke(); mono(o, "EXAMPLE STATS", W - M - 8, 56, "right"); }
      else mono(o, d.stage, W - M, 56, "right");
    }
    ts("display", "serifI"); const xs = String(d.xp), xw = o.measureText(xs).width; o.fillStyle = topInk; o.textAlign = "right"; let xpW;
    if (grad) { ts("heading"); const lw = o.measureText("XP").width; o.fillText("XP", W - M, base); ts("display", "serifI"); o.fillText(xs, W - M - lw - 8, base); o.textAlign = "left"; xpW = xw + lw + 8; }
    else { o.fillText(xs, W - M - 30, base); o.textAlign = "left"; mono(o, "XP", W - M, base, "right"); xpW = xw + 30; }
    let ns = big; for (const z of [big, 48, 40]) { ns = z; ts("display", null, z); if (o.measureText(d.name).width <= W - 2 * M - xpW - 32) break; }
    ts("display", null, ns); o.fillStyle = topInk; o.fillText(d.name, M, base); o.letterSpacing = "0px";
  }
  /** moves, weakness, flavour and footer: the lower half, the same in every version (card units too). On the type scale
      (cards.js CT): a row is its name (heading) with its second line (caption) 28 below and its figure on the right; the
      weakness is a fourth row, built like a move. The rows start just under the picture, where the veil has turned it to
      paper, and sit 68 apart with a hairline halfway between; a last hairline closes them, and the flavour line (one line of
      body in the serif) is centred between that hairline and the footer's capitals, with clear room on both sides. */
  function lowerType(o, d, T, ink, soft, rule, grad) {
    const B = g.BuilderCards, ts = (r, f, z) => B.typeset(o, r, f, z);
    const hair = (y) => { o.strokeStyle = rule; o.lineWidth = 1; o.beginPath(); o.moveTo(M, y); o.lineTo(W - M, y); o.stroke(); };
    const row = (name, text, value, b) => {
      ts("figure"); const room = W - 2 * M - (value ? o.measureText(value).width + 24 : 0);
      o.fillStyle = ink; ts("heading"); o.fillText(B.clipTo(o, name, room), M, b);
      o.fillStyle = soft; ts("caption"); o.fillText(B.clipTo(o, text, room), M, b + 28);
      if (value) { o.fillStyle = ink; ts("figure"); o.textAlign = "right"; o.fillText(value, W - M, b + 21); o.textAlign = "left"; } // centred on the name and its second line
      o.letterSpacing = "0px";
    };
    const [wDay, wRest = ""] = d.weakness || [], wm = /^(\S+×)\s+(.*)$/.exec(wRest); // "0.27× a Sunday" → "0.27×", "a Sunday"
    const rows = [...d.moves.map((m) => [m.name, m.text, m.value]), ["Weakness", wm ? `${wDay}, against ${wm[2]}` : `${wDay} · ${wRest}`, wm ? wm[1] : ""]];
    rows.forEach((r, i) => { const b = 637 + i * 68; if (i) hair(b - 27); row(r[0], r[1], r[2], b); });
    hair(882);
    o.fillStyle = ink; ts("body", "serifI"); o.fillText(B.wrap(o, d.flavor, W - 2 * M, 1)[0] || "", M, 922); o.letterSpacing = "0px";
    footer(o, d, T, ink, soft, grad);
  }
  const GRAD = { bleed: 1, frame: 1, fade: 1, dusk: 1 };
  async function paint(d, view, loadImg, variant = "classic") {
    const T = TYPES[d.rhythm], c = mk(), o = c.getContext("2d", { willReadFrequently: true }), grad = !!GRAD[variant], dusk = variant === "dusk";
    o.textBaseline = "alphabetic"; const report = { variant, id: d.id, view };
    const ink = dusk ? PAPER : INK, soft = dusk ? "rgba(244,239,230,0.74)" : "rgba(26,26,31,0.66)", rule = dusk ? "rgba(244,239,230,0.2)" : "rgba(26,26,31,0.14)";
    const seed = d.xp * 7 + variant.length * 131;
    // ---------- ground
    if (!grad) {
      o.fillStyle = T.frame; o.beginPath(); o.roundRect(0, 0, W, H, 32); o.fill();
      const r = g.BuilderCards.rng(d.xp); o.save(); o.globalCompositeOperation = "multiply"; o.fillStyle = "rgba(26,26,31,0.06)"; for (let i = 0; i < 900; i++) { o.beginPath(); o.arc(r() * W, r() * H, 1 + r() * 3, 0, 7); o.fill(); } o.restore();
      o.fillStyle = PAPER; o.beginPath(); o.roundRect(16, 16, W - 32, H - 32, 20); o.fill();
    } else {
      o.save(); o.beginPath(); o.roundRect(0, 0, W, H, 32); o.clip(); mesh(o, T, seed, dusk);
      if (variant === "frame") { const f = o.createLinearGradient(0, 24, 0, 700); f.addColorStop(0, rgba(PAPER, .5)); f.addColorStop(.86, rgba(PAPER, .5)); f.addColorStop(1, rgba(PAPER, .9)); o.fillStyle = f; o.beginPath(); o.roundRect(24, 24, W - 48, H - 48, 16); o.fill(); }
      if (variant === "bleed") { o.fillStyle = PAPER; o.beginPath(); o.roundRect(16, 620, W - 32, 372, 20); o.fill(); }
      if (variant === "fade") { const f = o.createLinearGradient(0, 520, 0, 700); f.addColorStop(0, rgba(PAPER, 0)); f.addColorStop(1, rgba(PAPER, 1)); o.fillStyle = f; o.fillRect(0, 520, W, H - 520); }
      o.restore();
    }
    // ---------- top: name + XP (+ type line in classic)
    let topInk = ink;
    if (grad) { const pt = variant === "frame" ? { color: INK, ratio: 15 } : pickText(o, M, 56, W - 2 * M, 60); topInk = pt.color; report.topContrast = +pt.ratio.toFixed(2); report.topInk = pt.color; }
    nameRow(o, d, T, topInk, grad);
    // ---------- window
    const wx = M, wy = 136, ww = 624, wh = 468, rad = grad ? 16 : 12;
    o.save(); o.beginPath(); o.roundRect(wx, wy, ww, wh, rad); o.clip();
    if (grad) {
      o.fillStyle = rgba(PAPER, dusk ? 1 : { bleed: .66, frame: .5, fade: .6 }[variant]); o.fillRect(wx, wy, ww, wh);
    } else o.fillStyle = PAPER, o.fillRect(wx, wy, ww, wh);
    if (view === "stats") statsWindow(o, d, wx, wy, ww, wh, INK, true);
    else { const img = await loadImg(d.art[view] || d.art[0]); if (grad && !dusk) { o.globalCompositeOperation = "multiply"; o.drawImage(unprint(img, ww, wh), wx, wy); o.globalCompositeOperation = "source-over"; } else { const s = Math.max(ww / img.width, wh / img.height), iw = img.width * s, ih = img.height * s; o.drawImage(img, wx + (ww - iw) / 2, wy + (wh - ih) / 2, iw, ih); } }
    o.restore();
    if (!grad || variant === "frame" || dusk) { o.strokeStyle = dusk ? PAPER : INK; o.lineWidth = 1.5; o.beginPath(); o.roundRect(wx, wy, ww, wh, rad); o.stroke(); }
    if (grad && d.example) { g.BuilderCards.typeset(o, "label"); const tw = o.measureText("EXAMPLE STATS").width; o.letterSpacing = "0px"; o.fillStyle = PAPER; o.beginPath(); o.roundRect(wx + 16, wy + 16, tw + 20, 24, 12); o.fill(); o.strokeStyle = INK; o.lineWidth = 1.25; o.stroke(); mono(o, "EXAMPLE STATS", wx + 26, wy + 32, "left", INK); }
    lowerType(o, d, T, ink, soft, rule, grad);
    g.BuilderCards.grain(o, d.xp + (view === "stats" ? 99 : view) + variant.length, (grad ? 20 : 16) / 255);
    // re-clip the corners so the grain doesn't print outside the card
    const out = mk(), q = out.getContext("2d"); q.beginPath(); q.roundRect(0, 0, W, H, 32); q.clip(); q.drawImage(c, 0, 0);
    out.report = report; return out;
  }
  g.CardV3 = { paint, TYPES, W, H, nameRow, lowerType };
})(window);
