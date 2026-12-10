/* Builder Wrapped · the tarot front (Dec 2026, from cards/archetype-tarot). Two lenticular views on the v4 card
   (card-v3.js's 720×1008 layout and type): 1 the archetype's tarot scene, 2 the year's woven ring (spokes are days,
   the braid is weekdays, the core is hours), drawn from the person's own data.
   Each view's ground is its window's picture carried on past the window's edges, so the picture runs into the card
   with no seam: colour for colour at the window's edge, softer further out. The picture's lower part dissolves into
   paper (a long eased veil from 120 px inside the window to 28 px under it, where the moves begin), so the foot has no edge either. The name takes ink or paper, whichever its ground needs changed least, and only the colours
   that don't reach 4.6:1 behind it are lightened or deepened (hue kept), easing to nothing at the window: contrast from
   the colours, not a scrim. One grain field covers card and window, the same in both views, so a cross-fade never
   shimmers. paint() returns each view whole (base) and its window alone (win), feathered to nothing at its edges: the
   story's card lays them on one canvas and slides the window a few px as it turns (proto.tsx, drawLens), and the
   feather keeps that slide from ever showing the window's edge. */
(function (g) {
  "use strict";
  const V3 = g.CardV3, W = 720, H = 1008, INK = "#1A1A1F", PAPER = "#F4EFE6";
  const WIN = { x: 48, y: 136, w: 624, h: 468, r: 16 };
  // View 2's inks, per type. ground: [window, top-left, top-right, bottom-left, bottom-right] (the window's colour, with
  // its corners stronger; the card's ground carries them on); day and end: weekday and weekend spokes; strands: the braid, Sunday to Saturday;
  // core: the hours, morning to evening to night; peak: the peak hour; dot: the core's halftone; frost: how much paper
  // frosts the window.
  const RING = {
    weekend: { ground: ["#F0B49B", "#CF4316", "#F58A3E", "#D8B4A4", "#E4B39D"], day: "#2E5E6F", end: "#A63323",
      strands: ["#C4513A", "#B49061", "#6E8E98", "#8D7484", "#B39B6B", "#5F7F8C", "#A63C28"], core: ["#C09868", "#8C7381", "#55788A"], peak: "#A02C1C", dot: "#EE9D72", rule: "#BDBDBD", frost: 0.3 },
    sunrise: { ground: ["#F7D58F", "#D68A05", "#FBBE3E", "#E2C4A2", "#F3BD86"], day: "#6F4313", end: "#6F4313",
      strands: ["#B84E3A", "#8F5F4E", "#DDA03E", "#9E6E3E", "#C98B4A", "#7E5636", "#B05A36"], core: ["#E0A33C", "#B26C3A", "#7A4E2E"], peak: "#B8361A", dot: "#E9A447", rule: "#C2B8A8", frost: 0.3 },
    steady: { ground: ["#B7DBB3", "#4C9C43", "#2BC173", "#A8C1B4", "#8BD3A9"], day: "#3C8A63", end: "#3C8A63",
      strands: ["#4E6F7F", "#4E8F6F", "#8DB6A6", "#6C9C8A", "#3D6E77", "#A9CDBD", "#5A8E86"], core: ["#5E9F79", "#4A8A80", "#3C6D79"], peak: "#1E4D3A", dot: "#7CB58F", rule: "#B6C2BA", frost: 0.12 },
    midnight: { ground: ["#A1AEB1", "#365F6E", "#6F96A8", "#AEB4B0", "#ADBFC4"], day: "#21505F", end: "#21505F",
      strands: ["#5E7F8F", "#4E6F7F", "#6F8F9F", "#89A5B3", "#3D5363", "#7A93A0", "#56707E"], core: ["#8E9CA8", "#5E7B8D", "#2D5365"], peak: "#C99A2E", dot: "#8EA5B1", rule: "#B4BCC0", frost: 0.1 },
  };
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const ctx = (c, read) => { const x = c.getContext("2d", read ? { willReadFrequently: true } : undefined); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; return x; };
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const rgba = (h, a) => { const [r, gg, b] = hex(h); return `rgba(${r},${gg},${b},${a})`; };
  const shade = (h, k) => { const c = hex(h).map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)); return `rgb(${c[0]},${c[1]},${c[2]})`; };
  const lum = (r, gg, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b); };
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  function cover(o, img, x, y, w, h) { const s = Math.max(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s; o.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); }

  const FS = 0.25; // the ground is worked at a quarter of the card: it is soft colour, and the window is drawn over it
  /** a box blur of an RGB float field, rows then columns, edges held; three passes come close to a Gaussian */
  function blur(A, w, h, r, passes) {
    const a = Float32Array.from(A), b = new Float32Array(A.length), n = 2 * r + 1;
    for (let pass = 0; pass < passes; pass++) {
      for (let j = 0; j < h; j++) for (let c = 0; c < 3; c++) {
        const row = j * w; let acc = 0;
        for (let k = -r; k <= r; k++) acc += a[(row + Math.min(w - 1, Math.max(0, k))) * 3 + c];
        for (let i = 0; i < w; i++) { b[(row + i) * 3 + c] = acc / n; acc += a[(row + Math.min(w - 1, i + r + 1)) * 3 + c] - a[(row + Math.max(0, i - r)) * 3 + c]; }
      }
      for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) {
        let acc = 0;
        for (let k = -r; k <= r; k++) acc += b[(Math.min(h - 1, Math.max(0, k)) * w + i) * 3 + c];
        for (let j = 0; j < h; j++) { a[(j * w + i) * 3 + c] = acc / n; acc += b[(Math.min(h - 1, j + r + 1) * w + i) * 3 + c] - b[(Math.max(0, j - r) * w + i) * 3 + c]; }
      }
    }
    return a;
  }
  /** The picture carried on past the window: each point outside takes the colour just inside the window's nearest edge
      (the top edge carries up, the sides out, the corners into the card's corners). Beside the window that is barely
      blurred, so it meets the picture colour for colour; away from it, more and more, to soft colour (within 26 px above
      the window, where the name is close; 56 px elsewhere). */
  function bleedField(src) {
    const fw = Math.round(W * FS), fh = Math.round(H * FS), sw = Math.round(WIN.w * FS), sh = Math.round(WIN.h * FS), IN = 6;
    const sc = mk(sw, sh), sx = ctx(sc, true); sx.drawImage(src, 0, 0, sw, sh); const s = sx.getImageData(0, 0, sw, sh).data, E = new Float32Array(fw * fh * 3);
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
      const qx = Math.min(WIN.x + WIN.w - IN, Math.max(WIN.x + IN, (i + 0.5) / FS)), qy = Math.min(WIN.y + WIN.h - IN, Math.max(WIN.y + IN, (j + 0.5) / FS));
      const u = Math.min(sw - 1, Math.max(0, (qx - WIN.x) * FS - 0.5)), v = Math.min(sh - 1, Math.max(0, (qy - WIN.y) * FS - 0.5));
      const u0 = Math.floor(u), v0 = Math.floor(v), u1 = Math.min(sw - 1, u0 + 1), v1 = Math.min(sh - 1, v0 + 1), fu = u - u0, fv = v - v0;
      for (let c = 0; c < 3; c++) {
        const t = s[(v0 * sw + u0) * 4 + c] * (1 - fu) + s[(v0 * sw + u1) * 4 + c] * fu, b = s[(v1 * sw + u0) * 4 + c] * (1 - fu) + s[(v1 * sw + u1) * 4 + c] * fu;
        E[(j * fw + i) * 3 + c] = t * (1 - fv) + b * fv;
      }
    }
    const fine = blur(E, fw, fh, 1, 2), soft = blur(E, fw, fh, 10, 3), L = mk(fw, fh), x = ctx(L, true), img = x.createImageData(fw, fh), p = img.data;
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
      const cx = (i + 0.5) / FS, cy = (j + 0.5) / FS, dx = Math.max(WIN.x - cx, 0, cx - WIN.x - WIN.w), dy = Math.max(WIN.y - cy, 0, cy - WIN.y - WIN.h);
      const t = Math.min(1, Math.hypot(dx, dy) / (cy < WIN.y ? 26 : 56)), wt = t * t * (3 - 2 * t), k = j * fw + i;
      for (let c = 0; c < 3; c++) p[k * 4 + c] = fine[k * 3 + c] * (1 - wt) + soft[k * 3 + c] * wt;
      p[k * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0); return L;
  }
  const hsl = (r, gg, b) => { r /= 255; gg /= 255; b /= 255; const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l];
    const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn), h = mx === r ? (gg - b) / d + (gg < b ? 6 : 0) : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4; return [h / 6, s, l]; };
  const rgbOf = (h, s, l) => { if (!s) return [l * 255, l * 255, l * 255]; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]; };
  const LI = lum(...hex(INK)), LP = lum(...hex(PAPER)), Y_INK = 4.6 * (LI + 0.05) - 0.05, Y_PAPER = (LP + 0.05) / 4.6 - 0.05; // grounds ink and paper read on at 4.6:1
  /** The name row: ink or paper, whichever needs its ground changed least (paper on a dark top, ink on a light one, as
      card-v3.js's pickText chose; ink unless paper is clearly less). Then only the colours behind it that don't reach
      4.6:1 are lightened or deepened, hue and saturation kept: fully behind the name, easing to nothing at the window's
      top edge so the ground still meets the picture there. Changes the field in place; returns the colour and the lowest
      contrast left behind the name. */
  function nameRow(L) {
    const x = ctx(L, true), w = L.width, f = w / W, img = x.getImageData(0, 0, w, L.height), p = img.data;
    const i0 = Math.floor(WIN.x * f), i1 = Math.ceil((WIN.x + WIN.w) * f), j0 = Math.floor(60 * f), j1 = Math.ceil(118 * f);
    let toInk = 0, toPaper = 0;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = (j * w + i) * 4, Y = lum(p[k], p[k + 1], p[k + 2]); toInk += Math.max(0, Y_INK - Y); toPaper += Math.max(0, Y - Y_PAPER); }
    const light = toPaper < toInk * 0.6, color = light ? PAPER : INK;
    for (let j = 0; j < Math.ceil(WIN.y * f); j++) {
      const t = Math.min(1, (WIN.y - (j + 0.5) / f) / 18); if (t <= 0) continue; const wt = t * t * (3 - 2 * t);
      for (let i = 0; i < w; i++) {
        const k = (j * w + i) * 4, Y = lum(p[k], p[k + 1], p[k + 2]); if (light ? Y <= Y_PAPER : Y >= Y_INK) continue;
        const [h, s, l] = hsl(p[k], p[k + 1], p[k + 2]); let lo = light ? 0 : l, hi = light ? l : 1;
        for (let n = 0; n < 16; n++) { const m = (lo + hi) / 2, Ym = lum(...rgbOf(h, s, m)); if (light ? Ym > Y_PAPER : Ym >= Y_INK) hi = m; else lo = m; }
        const c = rgbOf(h, s, l + ((light ? lo : hi) - l) * wt); p[k] = c[0]; p[k + 1] = c[1]; p[k + 2] = c[2];
      }
    }
    x.putImageData(img, 0, 0);
    const Lc = light ? LP : LI; let worst = 99;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = (j * w + i) * 4; worst = Math.min(worst, ratio(Lc, lum(p[k], p[k + 1], p[k + 2]))); }
    return { color, ratio: +worst.toFixed(2) };
  }
  // The picture's foot dissolves into paper: a veil eased at both ends (smootherstep), from 120 px inside the window to
  // 28 px under it, so it is all but whole paper by the first move's capitals (about 620 px).
  const VEIL = { from: WIN.y + WIN.h - 120, to: WIN.y + WIN.h + 28 };
  const veilAt = (y) => { const t = Math.min(1, Math.max(0, (y - VEIL.from) / (VEIL.to - VEIL.from))); return t * t * t * (t * (t * 6 - 15) + 10); };
  function veil(o) {
    const f = o.createLinearGradient(0, VEIL.from, 0, VEIL.to);
    for (let k = 0; k <= 16; k++) f.addColorStop(k / 16, rgba(PAPER, veilAt(VEIL.from + ((VEIL.to - VEIL.from) * k) / 16)));
    o.fillStyle = f; o.fillRect(0, VEIL.from, W, H - VEIL.from);
  }
  // Edges eased to nothing: the sliding window's over 40 px, so its slide never shows an edge; the tarot picture's own over
  // 32 px, so its detail softens into the ground that carries it on (no line where the sharp picture stops). The ring
  // view's window needs none: its ground is the same soft colour inside and out.
  const FEATHER = 40, ART_FEATHER = 32;
  /** fade a window-sized canvas's alpha to nothing at its edges over F card px (a rounded rectangle's own distance, eased) */
  function feather(c, S, F0 = FEATHER) {
    const w = c.width, h = c.height, x = ctx(c, true), img = x.getImageData(0, 0, w, h), p = img.data, F = F0 * S, r = WIN.r * S;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const qx = Math.min(i + 0.5, w - i - 0.5), qy = Math.min(j + 0.5, h - j - 0.5), d = qx < r && qy < r ? r - Math.hypot(r - qx, r - qy) : Math.min(qx, qy);
      const t = Math.max(0, Math.min(1, d / F)), k = (j * w + i) * 4 + 3; p[k] = Math.round(p[k] * t * t * (3 - 2 * t));
    }
    x.putImageData(img, 0, 0);
  }
  /** the ground: the field (the veil goes over it and the window's picture together, after) */
  function ground(o, L) { o.drawImage(L, 0, 0, W, H); }
  /* Art printed on paper (the halftone illustrations, their paper set to the card's) sits on plain paper: stretching its
     edges outward would smear any ink that touches the window's edge. A full-bleed painting keeps the bleed field. */
  function onPaper(c) {
    const w = c.width, h = c.height, d = ctx(c, true).getImageData(0, 0, w, h).data, P = hex(PAPER); let n = 0, far = 0;
    const at = (i, j) => { const k = (j * w + i) * 4; n++; if (Math.max(Math.abs(d[k] - P[0]), Math.abs(d[k + 1] - P[1]), Math.abs(d[k + 2] - P[2])) > 24) far++; };
    for (let i = 0; i < w; i += 4) { at(i, 0); at(i, h - 1); } for (let j = 0; j < h; j += 4) { at(0, j); at(w - 1, j); }
    return far / n < 0.25;
  }
  function paperField() { const L = mk(Math.round(W * FS), Math.round(H * FS)), x = ctx(L); x.fillStyle = PAPER; x.fillRect(0, 0, L.width, L.height); return L; }
  /** the lowest contrast ink has on the ground behind the first move, the text nearest the window (from 634 px down) */
  function lowerContrast(L) {
    const x = ctx(L, true), w = L.width, f = w / W, p = x.getImageData(0, 0, w, L.height).data, P = hex(PAPER); let worst = 99;
    for (let j = Math.floor(618 * f); j < Math.ceil(700 * f); j++) { // the first rows of the lower type (card-v3.js lowerType)
      const a = veilAt((j + 0.5) / f);
      for (let i = Math.floor(WIN.x * f); i < Math.ceil((WIN.x + WIN.w) * f); i++) { const k = (j * w + i) * 4; worst = Math.min(worst, ratio(LI, lum(p[k] + (P[0] - p[k]) * a, p[k + 1] + (P[1] - p[k + 1]) * a, p[k + 2] + (P[2] - p[k + 2]) * a))); }
    }
    return +worst.toFixed(2);
  }
  /** view 2's window ground: the type's colour, its corners k strong (frosted after, more toward the foot) */
  function ringGround(o, R, k) {
    const [base, tl, tr, bl, br] = R.ground, w = WIN.w, h = WIN.h;
    o.fillStyle = base; o.fillRect(0, 0, w, h);
    [[tl, 0, 0, 0.78 * w, 1], [tr, w, 0, 0.62 * w, 1], [bl, 0, h, 0.5 * w, 0.9], [br, w, h, 0.5 * w, 0.9]].forEach(([c, x, y, r, a]) => {
      const gr = o.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(c, a * k)); gr.addColorStop(0.5, rgba(c, a * k * 0.45)); gr.addColorStop(1, rgba(c, 0)); o.fillStyle = gr; o.fillRect(0, 0, w, h); });
  }
  // The ring's measures, in window units: the base line, the braid, the core's halftone, and the farthest a spoke can
  // reach from the centre (a weekend spoke on a lobe). The story's breakdown frame sizes and guides by these.
  const RING_GEOM = { R0: 146, Rb: 0.63 * 146, core: 56, reach: 232 };
  const ringCenter = (d) => [WIN.w / 2, WIN.h / 2 + (d.rhythm === "midnight" ? 8 : 0)];
  /** The year's woven ring, in window units on a transparent layer (multiplied onto the window after). p, for the
      story's breakdown frame, draws it part by part, each from 0 to 1 (left out, all 1): line, the base line round from
      twelve o'clock; spokes, the days, clockwise; braid, the weekdays, woven round; core, the halftone from the centre
      out; hours, the 24 bars from midnight; shape, how far the type has shaped it (0 round and plain; 1 its lobes,
      its lean, its longer weekend spokes or its even pace). */
  // the ring's shape at angle a (from twelve o'clock, clockwise), as a factor on a radius: lobes for an archetype that has
// them, the type's lean; m from round (0) to the type's own (1). The story's guides trace the same shape.
function ringShape(d, m) {
  const lobes = d.lobes >= 3 ? Math.min(6, d.lobes) : 0, lean = { midnight: Math.PI / 2, sunrise: Math.PI }[d.rhythm];
  return (a) => 1 + m * ((lobes ? 0.075 * Math.cos(lobes * (a + Math.PI / 2)) : 0) + (lean === undefined ? 0 : 0.05 * Math.cos(a - lean)));
}
function wovenRing(o, d, R, p) {
    const P = Object.assign({ line: 1, spokes: 1, braid: 1, core: 1, hours: 1, shape: 1 }, p), m = P.shape;
    const days = d.days && d.days.length ? d.days : [0], n = days.length, hours = d.hours && d.hours.length === 24 ? d.hours : new Array(24).fill(0);
    const [cx, cy] = ringCenter(d), TAU = Math.PI * 2;
    const start = d.from ? new Date(`${d.from}T12:00:00`) : null, dow0 = start && !isNaN(start.getTime()) ? start.getDay() : 1;
    // the shape: lobes for an archetype that has them (a Shapeshifter's surfaces, a Maestro's agents), and the type's lean
    const shape = ringShape(d, m);
    const angle = (k) => -Math.PI / 2 + k * TAU; // k in [0, 1): the year from twelve o'clock, clockwise
    const R0 = RING_GEOM.R0, max = Math.max(1, ...days), act = days.filter((v) => v > 0), avg = act.length ? act.reduce((a, b) => a + b, 0) / act.length : 0;
    const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3)); // a part grows in just behind its sweep
    const mix = (a, b, t) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(",")})`; };
    o.lineCap = "round"; o.lineJoin = "round";
    // the base line, then a spoke for each day with any work (the weekend's longer and in ember for a Weekend builder)
    if (P.line > 0) {
      const K = Math.max(1, Math.round(360 * Math.min(1, P.line)));
      o.beginPath(); for (let k = 0; k <= K; k++) { const a = angle(k / 360), r = (R0 - 3) * shape(a), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (k) o.lineTo(x, y); else o.moveTo(x, y); }
      if (K >= 360) o.closePath(); o.strokeStyle = R.rule; o.lineWidth = 1; o.stroke();
    }
    const spoke = (v) => 5 + 42 * Math.sqrt(v / max);
    o.lineWidth = 2;
    for (let i = 0; i < n; i++) {
      const v = days[i]; if (!v) continue; const grow = ease((P.spokes * 1.06 - i / n) / 0.06); if (grow <= 0) continue;
      const dow = (dow0 + i) % 7, end = dow === 0 || dow === 6, a = angle(i / n), r0 = R0 * shape(a);
      let len = spoke(v); if (d.rhythm === "steady") len += m * (0.5 * spoke(avg) - 0.5 * len); if (end && d.rhythm === "weekend") len *= 1 + 0.4 * m;
      len *= grow;
      o.strokeStyle = end ? (m >= 1 ? R.end : mix(R.day, R.end, m)) : R.day; o.beginPath(); o.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); o.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len)); o.stroke();
    }
    // the braid: one strand per weekday, as heavy as that day's share of the year, twisting round; it swells where the
    // year was busy (two weeks either side). Strands behind are drawn first, a little faded, then the ones in front.
    const wk = [0, 0, 0, 0, 0, 0, 0]; days.forEach((v, i) => { wk[(dow0 + i) % 7] += v; }); const wmax = Math.max(1, ...wk);
    const busy = days.map((_, i) => { let s = 0; for (let j = -14; j <= 14; j++) s += days[(i + j + n) % n] || 0; return s; }), bmax = Math.max(1, ...busy);
    const Rb = 0.63 * R0, K = 11, N = 600, runs = [], kmax = Math.round(N * Math.min(1, Math.max(0, P.braid)));
    for (let j = 0; j < 7 && kmax > 0; j++) {
      const ph = (j / 7) * TAU, wd = 0.9 + 1.1 * (wk[j] / wmax); let cur = null;
      for (let k = 0; k <= kmax; k++) {
        const a = angle(k / N), q = K * TAU * (k / N) + ph, day = Math.min(n - 1, Math.floor((k / N) * n));
        const amp = 3 + 9 * (d.rhythm === "steady" ? (busy[day] / bmax) * (1 - m) + 0.55 * m : busy[day] / bmax), r = Rb * shape(a) + amp * Math.sin(q), front = Math.cos(q) > 0, pt = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
        if (!cur || cur.front !== front) { const keep = cur ? cur.pts[cur.pts.length - 1] : null; if (cur) runs.push(cur); cur = { j, front, w: wd, pts: keep ? [keep] : [] }; }
        cur.pts.push(pt);
      }
      runs.push(cur);
    }
    for (const front of [false, true]) for (const r of runs) {
      if (r.front !== front || r.pts.length < 2) continue;
      const c = R.strands[r.j]; o.globalAlpha = front ? 1 : 0.5; o.beginPath(); r.pts.forEach(([x, y], i) => (i ? o.lineTo(x, y) : o.moveTo(x, y)));
      o.strokeStyle = shade(c, -0.3); o.lineWidth = r.w + 0.8; o.stroke(); o.strokeStyle = c; o.lineWidth = r.w; o.stroke();
      if (front && r.w > 1.5) { o.setLineDash([2.5, 3.5]); o.strokeStyle = "rgba(255,255,255,0.34)"; o.lineWidth = 0.6; o.stroke(); o.setLineDash([]); }
    }
    o.globalAlpha = 1;
    // the core: a halftone disc, then the 24 hours (midnight at the bottom, morning on the left), the peak in its own ink
    if (P.core > 0) {
      const rd = RING_GEOM.core, sp = 6.2, ext = rd * Math.SQRT2, frontR = rd * 1.2 * P.core; o.fillStyle = R.dot;
      for (let u = -ext; u <= ext; u += sp) for (let v = -ext; v <= ext; v += sp) {
        const x = (u - v) * Math.SQRT1_2, y = (u + v) * Math.SQRT1_2, rr = Math.hypot(x, y); if (rr > rd) continue;
        const gr = P.core >= 1 ? 1 : ease((frontR - rr) / (0.2 * rd)); if (gr <= 0) continue;
        o.beginPath(); o.arc(cx + x, cy + y, (0.35 + 1.45 * (1 - Math.pow(rr / rd, 1.6))) * gr, 0, TAU); o.fill();
      }
    }
    const hm = Math.max(1, ...hours);
    const coreInk = (h) => { const x = ((h - 8 + 24) % 24) / 24; // 8 AM → 0, 5 PM → .375, 1 AM → .708
      return x < 0.375 ? mix(R.core[0], R.core[1], x / 0.375) : x < 0.708 ? mix(R.core[1], R.core[2], (x - 0.375) / 0.333) : mix(R.core[2], R.core[0], (x - 0.708) / 0.292); };
    for (let h = 0; h < 24 && P.hours > 0; h++) {
      const gr = P.hours >= 1 ? 1 : ease((P.hours * 30 - h) / 6); if (gr <= 0) continue;
      const a = Math.PI / 2 + (h / 24) * TAU, pk = h === d.peakHour, len = (3 + 30 * (hours[h] / hm) + (pk ? 5 : 0)) * gr;
      o.strokeStyle = pk ? R.peak : coreInk(h); o.lineWidth = pk ? 5.6 : 4.6;
      o.beginPath(); o.moveTo(cx + Math.cos(a) * 17, cy + Math.sin(a) * 17); o.lineTo(cx + Math.cos(a) * (17 + len), cy + Math.sin(a) * (17 + len)); o.stroke();
    }
  }
  /* View 2's ring takes the room between the name and the moves. It is measured from what this year's ring draws (its
     farthest spoke, lobe or strand, never the most it could reach), scaled to fit RING_BOX but no more than RING_MAX,
     kept on the card's middle line and centred in the box's height. So it is as large as the card allows and never cut
     at any edge. It goes on after the veil, multiplied like a print, so its foot stays whole on the paper rather than
     dissolving with the window's ground; the window still slides with it as the card turns. */
  const RING_BOX = { x: 72, y: 150, w: 576, h: 438 }, RING_MAX = 1.25; // centred on the window, its foot clear of the first row
  function ringFit(d, R) {
    const N = 640, c = mk(N, N), x = ctx(c, true), [cx, cy] = ringCenter(d); x.translate(N / 2 - cx, N / 2 - cy); wovenRing(x, d, R);
    const p = x.getImageData(0, 0, N, N).data; let x0 = N, y0 = N, x1 = -1, y1 = -1;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (p[(j * N + i) * 4 + 3] > 12) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    if (x1 < 0) { x0 = y0 = N / 2 - 1; x1 = y1 = N / 2; }
    const half = Math.max(N / 2 - x0, x1 + 1 - N / 2), k = Math.min(RING_MAX, RING_BOX.w / 2 / half, RING_BOX.h / (y1 - y0 + 1));
    return { k, cx, cy, x: RING_BOX.x + RING_BOX.w / 2, y: RING_BOX.y + RING_BOX.h / 2 - k * ((y0 + y1 + 1) / 2 - N / 2) };
  }
  function ringOn(o, d, R, f, S) {
    const L = mk(W * S, H * S), y = ctx(L); y.setTransform(S * f.k, 0, 0, S * f.k, S * (f.x - f.k * f.cx), S * (f.y - f.k * f.cy)); wovenRing(y, d, R);
    o.save(); o.globalCompositeOperation = "multiply"; o.drawImage(L, 0, 0, W, H); o.restore();
  }
  /** grain over the whole canvas, in its own pixels (card-v3's B6 recipe), from one seed so both views match */
  function grain(o, seed, amount) {
    const c = o.canvas, img = o.getImageData(0, 0, c.width, c.height), p = img.data, r = g.BuilderCards.rng(seed);
    for (let i = 0; i < p.length; i += 4) {
      const L = (0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2]) / 255, w = 0.45 + 2.2 * L * (1 - L);
      const n = Math.sqrt(-2 * Math.log(Math.max(r(), 1e-6))) * Math.cos(6.2831853 * r()) * amount * w * 255; p[i] += n; p[i + 1] += n; p[i + 2] += n;
    }
    o.putImageData(img, 0, 0);
  }

  /** both views at S × the 720×1008 layout: { base: [view 1, view 2], win: [their windows], report } */
  async function paint(d, loadImg, S = 2) {
    const T = V3.TYPES[d.rhythm] || V3.TYPES.weekend, R = RING[d.rhythm] || RING.weekend, seed = ((d.xp | 0) * 7 + 3) >>> 0;
    const art = await loadImg(d.art[0]), ww = WIN.w * S, wh = WIN.h * S;
    const w1 = mk(ww, wh); cover(ctx(w1), art, 0, 0, ww, wh);
    const g2 = mk(ww, wh); { const x = ctx(g2); x.scale(S, S); ringGround(x, R, 0.7);
      const fr = x.createLinearGradient(0, 0, 0, WIN.h); fr.addColorStop(0, rgba(PAPER, R.frost)); fr.addColorStop(1, rgba(PAPER, Math.min(0.85, R.frost + 0.3))); x.fillStyle = fr; x.fillRect(0, 0, WIN.w, WIN.h); }
    const fit = ringFit(d, R); // view 2's ring, as large as its room allows (ringFit)
    const base = [], win = [], report = { id: d.id, name: [], lower: [] };
    const w1f = mk(ww, wh); ctx(w1f).drawImage(w1, 0, 0); feather(w1f, S, ART_FEATHER); const paperArt = onPaper(w1);
    for (const [src, show] of [[w1, w1f], [g2, g2]]) { // [what the ground carries on, what the window shows] (view 2: its ground; the ring goes on after the veil)
      const c = mk(W * S, H * S), o = ctx(c, true); o.scale(S, S); o.textBaseline = "alphabetic";
      const L = src === w1 && paperArt ? paperField() : bleedField(src), top = nameRow(L); report.name.push(`${top.color === INK ? "ink" : "paper"} ${top.ratio}`); report.lower.push(lowerContrast(L));
      ground(o, L);
      o.save(); o.beginPath(); o.roundRect(WIN.x, WIN.y, WIN.w, WIN.h, WIN.r); o.clip(); o.drawImage(show, WIN.x, WIN.y, WIN.w, WIN.h); o.restore();
      veil(o);
      if (src === g2) ringOn(o, d, R, fit, S);
      V3.nameRow(o, d, T, top.color, true); V3.lowerType(o, d, T, INK, "rgba(26,26,31,0.66)", "rgba(26,26,31,0.14)", true);
      grain(o, seed, 20 / 255);
      const out = mk(W * S, H * S), q = ctx(out); q.scale(S, S); q.beginPath(); q.roundRect(0, 0, W, H, 32); q.clip(); q.drawImage(c, 0, 0, W, H);
      const wc = mk(ww, wh); ctx(wc).drawImage(out, WIN.x * S, WIN.y * S, ww, wh, 0, 0, ww, wh); feather(wc, S);
      base.push(out); win.push(wc);
    }
    return { base, win, report };
  }
  g.CardTarot = { paint, WIN, RING, RING_GEOM, ringCenter, ringShape, ring: (o, d, p) => wovenRing(o, d, RING[d.rhythm] || RING.weekend, p) };
})(window);
