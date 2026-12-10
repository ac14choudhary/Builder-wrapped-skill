// ---- Background engine (v5): engine4 per-scene light + moving luminance-masked ASCII/dither (A1-style flow) + B6 grain + scene transitions
type RGB = [number, number, number];
type Blob = { c: RGB; x: number; y: number; s: number; w: number; ax: number; ay: number; per: number; ph: number };
type Glow = { x: number; y: number; R: number; w: number; i: number; c: RGB; ax: number; ay: number; per: number; ph: number };
type Ov = { mode: "ascii" | "bayer" | "diffuse"; ramp?: string; cell: number; th: number; gain: number; gap: number; inv?: boolean; flow: number };
type SceneBg = { light?: boolean; base: RGB; blobs: Blob[]; glow: Glow | null; ov: Ov | null };
type TransKind = "dither" | "wipe" | "dissolve";

const BG_RAMPS: Record<string, string> = { classic: " .:-=+*xX08S#@", sparse: " .:-+*", binary: " 01" };
const BG_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v: number) => (v + 0.5) / 16);
const BC: Record<string, RGB> = { ember: [255, 107, 61], amber: [255, 181, 71], cool: [95, 225, 217], paper: [244, 237, 228], rose: [232, 110, 128], ice: [120, 150, 230], violet: [150, 125, 255], rt: [31, 95, 122], rb: [243, 199, 77], re: [242, 92, 42] };
const TAU = Math.PI * 2;
const bb = (c: RGB, x: number, y: number, s: number, w: number, ax: number, ay: number, per: number, ph: number): Blob => ({ c, x, y, s, w, ax, ay, per, ph });
// Periods are half of the mood board's (14-30 s) so the drift reads as motion, not a still; DRIFT_* below scales them all.
const SCENE_BG: Record<number, SceneBg> = {
  0: { base: [14, 12, 16], blobs: [bb(BC.ember, .5, .88, .30, .95, .12, .06, 20, 0), bb(BC.amber, .62, .97, .10, .55, .07, .04, 16, 1.2), bb(BC.cool, .10, .12, .22, .28, .06, .06, 26, 2)], glow: { x: 1.0, y: -.12, R: .78, w: .30, i: .9, c: [255, 196, 150], ax: .10, ay: .08, per: 30, ph: 0 }, ov: { mode: "ascii", ramp: "binary", cell: 12, th: .40, gain: 1.3, gap: 0, flow: 14 } },
  1: { base: [16, 12, 10], blobs: [bb(BC.amber, .5, 1.0, .55, .8, 0.064, 0.032, 16, 0), bb(BC.ember, .12, .70, .28, .7, 0.064, 0.056, 20, 2), bb(BC.cool, .92, .12, .14, .22, 0.040, 0.040, 28, 1)], glow: { x: .5, y: 2.1, R: 1.55, w: .42, i: .42, c: [255, 214, 150], ax: 0.032, ay: 0.032, per: 16, ph: 0 }, ov: { mode: "bayer", cell: 4, th: .36, gain: 1.4, gap: 0, flow: 0 } },
  2: { base: [10, 12, 18], blobs: [bb(BC.cool, .5, .18, .34, .6, .16, .05, 24, 0), bb(BC.ice, .15, .55, .20, .3, .06, .07, 30, 1), bb(BC.ember, .88, .92, .14, .45, .06, .05, 22, 2.4)], glow: { x: 0, y: 0, R: .60, w: .30, i: .56, c: [170, 240, 235], ax: .08, ay: .08, per: 24, ph: 1 }, ov: null },
  3: { base: [13, 12, 14], blobs: [bb(BC.ember, .78, .88, .20, .55, .05, .07, 20, 0), bb(BC.paper, .05, .5, .10, .2, .04, .12, 22, 1)], glow: { x: -.30, y: .5, R: .78, w: .26, i: .5, c: [255, 176, 140], ax: .16, ay: .22, per: 16, ph: 0 }, ov: { mode: "ascii", ramp: "classic", cell: 14, th: .26, gain: 1.3, gap: 0, flow: 10 } },
  4: { base: [9, 11, 17], blobs: [bb(BC.cool, .22, .30, .26, .55, .08, .07, 18, 0), bb(BC.amber, .82, .82, .12, .5, .06, .06, 22, 1.5), bb(BC.ice, .70, .15, .12, .28, .06, .06, 25, 2)], glow: { x: -.1, y: 1.15, R: .62, w: .26, i: .67, c: [255, 190, 140], ax: .08, ay: .06, per: 18, ph: 2 }, ov: { mode: "bayer", cell: 7, th: .36, gain: 1.4, gap: 2, flow: 0 } },
  5: { base: [10, 13, 15], blobs: [bb(BC.cool, .5, .95, .42, .8, .12, .05, 20, 0), bb(BC.ember, .9, .15, .16, .5, .06, .07, 24, 1)], glow: { x: .5, y: -.55, R: .95, w: .30, i: .63, c: [150, 235, 228], ax: .12, ay: .06, per: 20, ph: 1.4 }, ov: { mode: "ascii", ramp: "sparse", cell: 20, th: .40, gain: 1.6, gap: 0, flow: 8 } },
  7: { base: [13, 12, 16], blobs: [bb(BC.ember, .12, .45, .26, .75, 0.048, 0.096, 18, 0), bb(BC.cool, .9, .55, .26, .6, 0.048, 0.096, 18, Math.PI), bb(BC.paper, .5, .5, .06, .08, 0.096, 0.016, 18, 0)], glow: { x: .5, y: .5, R: 0, w: .34, i: .39, c: [255, 235, 220], ax: 0.080, ay: 0.000, per: 18, ph: 0 }, ov: null },
  // Last 30 days: a closer look at the agents, in violet with a little cool and ember, under a fine dither
  10: { base: [12, 11, 18], blobs: [bb(BC.violet, .18, .82, .30, .75, .06, .06, 20, 0), bb(BC.cool, .88, .16, .14, .30, .05, .06, 26, 1.5), bb(BC.ember, .84, .92, .10, .35, .05, .05, 22, 2.6)], glow: { x: .5, y: -.4, R: .9, w: .30, i: .5, c: [205, 190, 255], ax: .10, ay: .05, per: 20, ph: .6 }, ov: { mode: "bayer", cell: 5, th: .38, gain: 1.4, gap: 1, flow: 0 } },
  8: { base: [16, 10, 9], blobs: [bb(BC.ember, .5, .52, .32, 1.0, .05, .05, 14, 0), bb(BC.amber, .5, .52, .07, .5, .04, .04, 12, 1), bb(BC.rose, .15, .1, .12, .22, .05, .05, 25, 2)], glow: { x: .5, y: .52, R: 0, w: .34, i: .26, c: [255, 214, 170], ax: .03, ay: .03, per: 14, ph: 0 }, ov: { mode: "diffuse", cell: 3, th: .30, gain: 1.3, gap: 0, flow: 0 } },
  9: { light: true, base: [244, 239, 230], blobs: [bb(BC.re, .25, .30, .30, .55, .08, .07, 24, 0), bb(BC.rt, .8, .75, .26, .45, .07, .07, 28, 1.4), bb(BC.rb, .7, .18, .20, .55, .06, .06, 22, 2.5)], glow: null, ov: { mode: "bayer", cell: 7, th: .18, gain: 1.3, gap: 2, inv: true, flow: 0 } },
};
// Legibility grade for the dark scenes. Every line of story text is light on the field, so the field's luminance
// is held under the level where that text keeps WCAG AA contrast (G_MAX leaves room for the grain, which lifts
// 12 px patches by about 0.01). Nothing is laid behind the text: bright light is compressed with a soft knee, and
// the more a colour is compressed the deeper it gets (warm light leans toward ember as it dims, and everything
// gains saturation), so the glows stay colour rather than turning grey. The ASCII and dither overlay still reads
// the ungraded field, so its glyphs keep their light; it stays clear of text through the knock-out rects.
const G_KNEE = 0.05, G_MAX = 0.1, G_SAT = 1.2, G_WARM = 0.6;
const G_LIN = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const v = i / 1023; G_LIN[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
const G_ENC = new Uint8ClampedArray(4096); for (let i = 0; i < 4096; i++) { const v = i / 4095; G_ENC[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); }
function gradeInto(buf: Float32Array, d: Uint8ClampedArray) {
  const span = G_MAX - G_KNEE;
  for (let p = 0, q = 0; p < buf.length; p += 3, q += 4) {
    let R = G_LIN[(buf[p] * 1023 + 0.5) | 0], G = G_LIN[(buf[p + 1] * 1023 + 0.5) | 0], B = G_LIN[(buf[p + 2] * 1023 + 0.5) | 0];
    const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    if (Y > G_KNEE) {
      const Yt = G_KNEE + span * (1 - Math.exp(-(Y - G_KNEE) / span)); const k = Yt / Y, c = 1 - k;
      R *= k; G *= k; B *= k;
      if (R > G && G > B) G -= (G - B) * G_WARM * c * Math.min(1, (4 * (R - G)) / (R - B)); // yellow → amber → ember
      const Y1 = 0.2126 * R + 0.7152 * G + 0.0722 * B, sat = 1 + G_SAT * c;
      R = Math.max(0, Y1 + (R - Y1) * sat); G = Math.max(0, Y1 + (G - Y1) * sat); B = Math.max(0, Y1 + (B - Y1) * sat);
      const Y2 = 0.2126 * R + 0.7152 * G + 0.0722 * B; if (Y2 > 0) { const f = Yt / Y2; R *= f; G *= f; B *= f; }
    }
    d[q] = G_ENC[Math.min(4095, (R * 4095 + 0.5) | 0)]; d[q + 1] = G_ENC[Math.min(4095, (G * 4095 + 0.5) | 0)]; d[q + 2] = G_ENC[Math.min(4095, (B * 4095 + 0.5) | 0)]; d[q + 3] = 255;
  }
}
const bgSS = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bgShoulder = (v: number) => (v < 0.68 ? v : 0.68 + 0.22 * (1 - Math.exp(-(v - 0.68) / 0.22)));
// Drift: every blob and glow swings along its scene's path, with a slower second swing on top so it wanders instead
// of tracing the same loop. These scale every scene together (Dec 7: a little more travel, a little quicker), which
// also moves the ASCII and dither overlay more, since it reads the field.
const DRIFT_AMP = 1.15, DRIFT_RATE = 1.25, DRIFT_WANDER = 0.3;
const driftX = (a: number, tm: number, per: number, ph: number) => a * DRIFT_AMP * (Math.cos((tm * TAU) / per + ph) + DRIFT_WANDER * Math.sin((tm * TAU) / (per * 2.3) + ph * 2.1));
const driftY = (a: number, tm: number, per: number, ph: number) => a * DRIFT_AMP * (Math.sin((tm * TAU) / per + ph) + DRIFT_WANDER * Math.cos((tm * TAU) / (per * 2.9) + ph * 0.7));

function bgField(buf: Float32Array, W: number, H: number, t: number, S: SceneBg, aspect: number, span?: number[]) {
  const Wn = span ? span[0] : aspect >= 1 ? aspect : 1, Hn = span ? span[1] : aspect >= 1 ? 1 : 1 / aspect;
  const light = !!S.light, b = S.base; const tm = t * DRIFT_RATE;
  const bl = S.blobs.map((o: Blob) => ({ c: o.c, w: o.w, s: o.s, x: (o.x + driftX(o.ax, tm, o.per, o.ph)) * Wn, y: (o.y + driftY(o.ay, tm, o.per * 1.17, o.ph * 1.3)) * Hn }));
  const g = S.glow; let gx = 0, gy = 0;
  if (g) { gx = (g.x + driftX(g.ax, tm, g.per, g.ph)) * Wn; gy = (g.y + driftY(g.ay, tm, g.per * 0.9, g.ph)) * Hn; }
  for (let j = 0; j < H; j++) {
    const Y = (j / (H - 1)) * Hn;
    for (let i = 0; i < W; i++) {
      const X = (i / (W - 1)) * Wn;
      let r = b[0] / 255, gg = b[1] / 255, bl2 = b[2] / 255;
      for (const o of bl) {
        const k = Math.exp(-((X - o.x) ** 2 + (Y - o.y) ** 2) / o.s) * o.w; const c = o.c;
        if (light) { r *= 1 - k * (1 - c[0] / 255); gg *= 1 - k * (1 - c[1] / 255); bl2 *= 1 - k * (1 - c[2] / 255); }
        else { r = 1 - (1 - r) * (1 - (k * c[0]) / 255); gg = 1 - (1 - gg) * (1 - (k * c[1]) / 255); bl2 = 1 - (1 - bl2) * (1 - (k * c[2]) / 255); }
      }
      if (g) {
        const dist = Math.sqrt((X - gx) ** 2 + (Y - gy) ** 2); const dd = g.R > 0 ? dist - g.R : dist;
        const k = g.i * (0.8 * Math.exp(-((dd / (g.w * 0.75)) ** 2)) + 0.2 * Math.exp(-((dd / (g.w * 2.4)) ** 2))); const c = g.c;
        r = 1 - (1 - r) * (1 - (k * c[0]) / 255); gg = 1 - (1 - gg) * (1 - (k * c[1]) / 255); bl2 = 1 - (1 - bl2) * (1 - (k * c[2]) / 255);
      }
      const o = (j * W + i) * 3;
      if (light) { buf[o] = r; buf[o + 1] = gg; buf[o + 2] = bl2; } else { buf[o] = bgShoulder(r); buf[o + 1] = bgShoulder(gg); buf[o + 2] = bgShoulder(bl2); }
    }
  }
}

type BgEngine = { frame: (t: number) => void; size: () => void; setScene: (s: number, kind: TransKind | null) => void; setKo: (r: number[][]) => void; setOv: (target: number, rate: number, now?: boolean) => void; pulse: (x: number, y: number, speed?: number) => void };

function createBgEngine(canvas: HTMLCanvasElement, mono: string, reduced: boolean): BgEngine {
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const small = document.createElement("canvas"); const sctx = small.getContext("2d") as CanvasRenderingContext2D;
  const snap = document.createElement("canvas"); const snctx = snap.getContext("2d") as CanvasRenderingContext2D;
  // B6 grain: gaussian gray tiles, 128 +/- 32, overlay blend, re-rolled at 24 fps via tile + random offset
  const grains: CanvasPattern[] = [];
  for (let k = 0; k < 4; k++) {
    const gcv = document.createElement("canvas"); gcv.width = gcv.height = 256;
    const gc = gcv.getContext("2d") as CanvasRenderingContext2D; const img = gc.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() + Math.random() + Math.random() - 1.5) * 2; const v = Math.max(0, Math.min(255, 128 + n * 32)); img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    gc.putImageData(img, 0, 0); const p = ctx.createPattern(gcv, "repeat"); if (p) grains.push(p);
  }
  let W = 0, H = 0, buf = new Float32Array(3), img: ImageData | null = null, cw = 1, chh = 1;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let scene = 0, ko: number[][] = [];
  // Where words sit the field never opens a hole (a cut-out read as a glitch box): near them its tone thins (to KO_V), so the
  // ASCII walks down its ramp to the lightest characters and the dither to its sparsest dots, and what's left turns toward the
  // background, keeping KO_TONE of its contrast. koT is the target on a 6 px grid (0 under a word, back to 1 over KO_RAMP px); koM eases
  // toward it, so the shade fades in with the words and out when they leave.
  const KG = 6, KO_RAMP = 80, KO_TONE = 0.35, KO_V = 0.15; let kgW = 0, kgH = 0, koT = new Float32Array(1).fill(1), koM = new Float32Array(1).fill(1);
  function koBuild() {
    const w = Math.ceil(cw / KG) + 2, h = Math.ceil(chh / KG) + 2;
    if (w !== kgW || h !== kgH) { kgW = w; kgH = h; koT = new Float32Array(w * h); koM = new Float32Array(w * h).fill(1); }
    koT.fill(1);
    for (const r of ko) {
      const i0 = Math.max(0, Math.floor((r[0] - KO_RAMP) / KG)), i1 = Math.min(kgW - 1, Math.ceil((r[0] + r[2] + KO_RAMP) / KG));
      const j0 = Math.max(0, Math.floor((r[1] - KO_RAMP) / KG)), j1 = Math.min(kgH - 1, Math.ceil((r[1] + r[3] + KO_RAMP) / KG));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = i * KG, y = j * KG, dx = Math.max(r[0] - x, 0, x - (r[0] + r[2])), dy = Math.max(r[1] - y, 0, y - (r[1] + r[3]));
        const f = bgSS(0, KO_RAMP, Math.hypot(dx, dy)), k = j * kgW + i; if (f < koT[k]) koT[k] = f;
      }
    }
  }
  let ovAmt = 1, ovTarget = 1, ovRate = 1 / 1.6; let pulseS: { x: number; y: number; t0: number; v: number } | null = null; let pulseReq: { x: number; y: number; v: number } | null = null;
  let trans: { kind: TransKind; t0: number } | null = null; let lastT = 0; let grainI = 0, grainOx = 0, grainOy = 0, lastGrain = -1;
  function size() {
    cw = canvas.clientWidth || 390; chh = canvas.clientHeight || 844;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(chh * dpr); snap.width = canvas.width; snap.height = canvas.height;
    W = 120; H = Math.max(2, Math.round((120 * chh) / cw)); small.width = W; small.height = H; buf = new Float32Array(W * H * 3); img = sctx.createImageData(W, H); koBuild();
  }
  size();
  function setScene(s: number, kind: TransKind | null) {
    if (s === scene) return;
    if (kind && !reduced) { snctx.setTransform(1, 0, 0, 1, 0, 0); snctx.clearRect(0, 0, snap.width, snap.height); snctx.drawImage(canvas, 0, 0); trans = { kind, t0: lastT }; }
    else if (kind) { snctx.setTransform(1, 0, 0, 1, 0, 0); snctx.clearRect(0, 0, snap.width, snap.height); snctx.drawImage(canvas, 0, 0); trans = { kind: "dissolve", t0: lastT }; }
    scene = s; ovAmt = reduced ? 1 : 0; ovTarget = 1; ovRate = 1 / 1.6; // each scene's glyph/dither field eases in instead of popping
  }
  function setOv(target: number, rate: number, now?: boolean) { ovTarget = target; ovRate = rate; if (now || reduced) ovAmt = target; }
  function pulse(x: number, y: number, speed?: number) { pulseReq = { x, y, v: speed || 780 }; }
  function frame(t: number) {
    const dtE = Math.max(0, Math.min(0.1, t - lastT)); lastT = t; const S = SCENE_BG[scene] || SCENE_BG[0]; if (!img) return;
    if (reduced) ovAmt = ovTarget; else if (ovAmt < ovTarget) ovAmt = Math.min(ovTarget, ovAmt + dtE * ovRate); else if (ovAmt > ovTarget) ovAmt = Math.max(ovTarget, ovAmt - dtE * Math.max(ovRate, 1.2));
    if (pulseReq) { pulseS = { x: pulseReq.x, y: pulseReq.y, v: pulseReq.v, t0: t }; pulseReq = null; }
    if (pulseS && (t - pulseS.t0) * pulseS.v > Math.hypot(cw, chh) + 260) pulseS = null;
    const aG = bgSS(0, 1, ovAmt); const ps = pulseS;
    const ke = reduced ? 1 : 1 - Math.exp(-dtE / 0.16); if (ke > 0) for (let k = 0; k < koM.length; k++) koM[k] += (koT[k] - koM[k]) * ke;
    // per-cell overlay amount: the eased global amount, or the burst's wave front painting the field in behind it (soft 120 px edge)
    const camt = (x: number, y: number) => { if (!ps) return aG; const R = (t - ps.t0) * ps.v; const q = bgSS(0, 1, (R - Math.hypot(x - ps.x, y - ps.y)) / 120 + 0.15); return Math.max(aG, q); };
    const U = Math.min(cw, chh * 0.62); bgField(buf, W, H, t, S, cw / chh, [cw / U, chh / U]); // blobs keep the vertical story's size next to the words in every format (on a wide or square stage they had grown 2x and flooded it)
    const d = img.data;
    if (S.light) { for (let p = 0, q = 0; p < buf.length; p += 3, q += 4) { d[q] = buf[p] * 255; d[q + 1] = buf[p + 1] * 255; d[q + 2] = buf[p + 2] * 255; d[q + 3] = 255; } }
    else gradeInto(buf, d);
    sctx.putImageData(img, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(small, 0, 0, cw, chh);
    const kf = (x: number, y: number) => { const gx = Math.max(0, Math.min(kgW - 1.001, x / KG)), gy = Math.max(0, Math.min(kgH - 1.001, y / KG)); const i = gx | 0, j = gy | 0, fx = gx - i, k = j * kgW + i; const a = koM[k] + (koM[k + 1] - koM[k]) * fx, b = koM[k + kgW] + (koM[k + kgW + 1] - koM[k + kgW]) * fx; return a + (b - a) * (gy - j); };
    // a glyph or dot's colour: its own (r,g,b), or near a word pulled toward the background under it, keeping KO_TONE of the contrast
    const toneAt = (r: number, g: number, b: number, k: number, px: number, py: number) => { if (k < 0.999) { const i = Math.min(W - 1, Math.max(0, Math.floor((px / cw) * W))), j = Math.min(H - 1, Math.max(0, Math.floor((py / chh) * H))), o = (j * W + i) * 4, q = KO_TONE + (1 - KO_TONE) * k; r = d[o] / 255 + (r - d[o] / 255) * q; g = d[o + 1] / 255 + (g - d[o + 1] / 255) * q; b = d[o + 2] / 255 + (b - d[o + 2] / 255) * q; } return `rgb(${(r * 255) | 0},${(g * 255) | 0},${(b * 255) | 0})`; };
    const sample = (px: number, py: number): RGB => { const i = Math.min(W - 1, Math.max(0, Math.floor((px / cw) * W))), j = Math.min(H - 1, Math.max(0, Math.floor((py / chh) * H))); const k = (j * W + i) * 3; return [buf[k], buf[k + 1], buf[k + 2]]; };
    const V = S.ov;
    if (V) {
      const th = V.th, inv = !!V.inv, gain = V.gain, fade = 0.28; const knock = 0.45;
      const lum = (c: RGB) => { const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return inv ? 1 - L : L; };
      // A1-style movement: a travelling shimmer wave modulates the glyph/dither level, and ASCII rows flow upward
      const wave = (x: number, y: number) => (reduced ? 0 : 0.1 * Math.sin(x * 0.045 + y * 0.03 - t * 1.7) + 0.06 * Math.sin(x * 0.011 - y * 0.05 + t * 0.9));
      if (V.mode === "ascii") {
        const ramp = BG_RAMPS[V.ramp || "classic"] || BG_RAMPS.classic; const cwid = V.cell * 0.62, ch = V.cell;
        const off = reduced ? 0 : (t * V.flow) % ch;
        ctx.font = `500 ${Math.round(V.cell * 0.8)}px ${mono}`; ctx.textBaseline = "middle"; ctx.textAlign = "center";
        const rowSeed = reduced ? 0 : Math.floor((t * V.flow) / ch);
        for (let y = ch / 2 - off; y < chh + ch; y += ch) {
          const row = Math.round((y + off - ch / 2) / ch) + rowSeed;
          for (let x = cwid / 2; x < cw; x += cwid) {
            const am = camt(x, y); if (am <= 0.004) continue; const thE = th + (1 - am) * 0.2;
            const c = sample(x, y); const L = lum(c); if (L <= thE) continue;
            const m = bgSS(thE, thE + fade, L) * am; if (m <= 0.01) continue; // the field (and its dark backing) runs on under words; only the glyph's tone changes there
            const kk = kf(x, y); const v = Math.max(0, Math.min(1, ((L - thE) / (1 - thE)) * gain * (0.5 + 0.5 * am) + wave(x, y))) * (KO_V + (1 - KO_V) * kk);
            ctx.globalAlpha = knock * m * m; ctx.fillStyle = "#000"; ctx.fillRect(x - cwid / 2, y - ch / 2, cwid, ch);
            let idx = Math.max(1, Math.round(v * (ramp.length - 1)));
            if (V.ramp === "binary") idx = ((row * 7 + Math.round(x / cwid) * 13) % 5 < 2) ? 1 : 2; // binary stream: glyph pattern travels with the rows
            const lift = 0.45; ctx.fillStyle = toneAt(c[0] + (1 - c[0]) * lift, c[1] + (1 - c[1]) * lift, c[2] + (1 - c[2]) * lift, kk, x, y);
            ctx.globalAlpha = Math.min(1, (0.35 + 0.65 * v) * m); ctx.fillText(ramp[idx], x, y);
          }
        }
      } else {
        const s = V.cell, gap = V.gap; const gw = Math.ceil(cw / s), gh = Math.ceil(chh / s);
        const err = V.mode === "diffuse" ? new Float32Array((gw + 4) * (gh + 4)) : null;
        for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
          const am = camt(i * s + s / 2, j * s + s / 2); const thE = th + (1 - am) * 0.2;
          const c = sample(i * s + s / 2, j * s + s / 2); const L = lum(c); if (am <= 0.004 || L <= thE) continue;
          const kk = kf(i * s + s / 2, j * s + s / 2); const v = Math.max(0, Math.min(0.78, bgSS(thE, thE + 0.42, L) * gain * 0.9 * (0.5 + 0.5 * am) + wave(i * s, j * s))) * (KO_V + (1 - KO_V) * kk); let on: boolean, fz = 1;
          if (err) { const k = (j + 1) * (gw + 4) + (i + 1); const vv = v + err[k]; on = vv > 0.5; const e = (vv - (on ? 1 : 0)) / 8; err[k + 1] += e; err[k + 2] += e; err[k + gw + 3] += e; err[k + gw + 4] += e; err[k + gw + 5] += e; err[k + 2 * (gw + 4) + 1] += e; }
          else { const b4 = BG_BAYER[(j % 4) * 4 + (i % 4)]; fz = bgSS(b4, b4 + 0.06, v); on = fz > 0; } // a cell fades in over the last 0.06 above its threshold, so cells ease on and off as the field drifts instead of popping
          const m = bgSS(thE, thE + fade, L) * am; if (m <= 0.01) continue;
          if (inv) { if (!on) continue; ctx.globalAlpha = m * 0.9 * fz; ctx.fillStyle = toneAt(26 / 255, 26 / 255, 31 / 255, kk, i * s + s / 2, j * s + s / 2); ctx.fillRect(i * s, j * s, s - gap, s - gap); continue; }
          ctx.globalAlpha = knock * m * m * 0.8; ctx.fillStyle = "#000"; ctx.fillRect(i * s, j * s, s, s);
          if (!on) continue;
          const lift = 0.38; ctx.globalAlpha = m * fz; ctx.fillStyle = toneAt(c[0] + (1 - c[0]) * lift, c[1] + (1 - c[1]) * lift, c[2] + (1 - c[2]) * lift, kk, i * s + s / 2, j * s + s / 2);
          ctx.fillRect(i * s, j * s, s - gap, s - gap);
        }
      }
    }
    // scene transition: the previous scene's last frame dissolves away cell by cell with a soft 5-step alpha edge (no hard binary mask)
    if (trans) {
      const p = (t - trans.t0) / (reduced ? 0.4 : 1.1);
      if (p >= 1) trans = null;
      else {
        const cell = 10; const gw = Math.ceil(cw / cell), gh = Math.ceil(chh / cell); const LV = 5;
        const e = bgSS(0, 1, p) * 1.3 - 0.2; const buckets: number[][][] = Array.from({ length: LV }, () => []); const edge: number[][] = [];
        for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
          let k: number;
          if (trans.kind === "dither") k = BG_BAYER[(j % 4) * 4 + (i % 4)] * 0.45 + (j / gh) * 0.55; // sweeps top to bottom through a Bayer screen
          else if (trans.kind === "wipe") k = (i / gw) * 0.8 + (((i * 7 + j * 13) % 11) / 11) * 0.2; // left-to-right ASCII wipe
          else k = ((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1 + 1) % 1; // grain dissolve
          const a = Math.max(0, Math.min(1, (k - e) / 0.22)); if (a <= 0) continue;
          buckets[Math.min(LV - 1, Math.ceil(a * LV) - 1)].push([i, j]);
          if (a < 0.9 && trans.kind !== "dissolve") edge.push([i, j, a]);
        }
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
        for (let b = 0; b < LV; b++) { if (!buckets[b].length) continue; ctx.save(); ctx.beginPath(); for (const [i, j] of buckets[b]) ctx.rect(i * cell * dpr, j * cell * dpr, cell * dpr, cell * dpr); ctx.clip(); ctx.globalAlpha = (b + 1) / LV; ctx.drawImage(snap, 0, 0); ctx.restore(); }
        ctx.restore();
        if (edge.length) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.font = `500 10px ${mono}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = S.light ? "#1A1A1F" : "#F4EDE4";
          for (const [i, j, a] of edge) { ctx.globalAlpha = 0.7 * Math.sin(a * Math.PI); ctx.fillText((i + j) % 3 ? "1" : "0", i * cell + cell / 2, j * cell + cell / 2); } ctx.globalAlpha = 1; }
      }
    }
    // grain last, refreshed at 24 fps
    const gi = Math.floor(t * 24);
    if (gi !== lastGrain) { lastGrain = gi; grainI = gi % grains.length; grainOx = Math.random() * 256; grainOy = Math.random() * 256; }
    ctx.globalAlpha = 0.6; ctx.globalCompositeOperation = "overlay"; const pat = grains[grainI]; // 0.6: the graded field is mostly mid-tones, where overlay grain is strongest
    if (pat) { ctx.setTransform(1, 0, 0, 1, -grainOx, -grainOy); ctx.fillStyle = pat; ctx.fillRect(grainOx, grainOy, canvas.width, canvas.height); }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  return { frame, size, setScene: setScene, setKo: (r: number[][]) => { ko = r; koBuild(); }, setOv, pulse };
}

// ---- Fx layer (above the background canvas, below the story text): the hold-to-compile dither orb and the glyph burst that carries into the first frame.
type FxApi = { frame: (t: number) => void; size: () => void; hold: (p: number) => void; burst: () => void; reset: () => void; busy: () => boolean; pocket: (hw: number, hh: number) => void };
let FX_CX = 195, FX_CY = 442; // the start orb's centre; the story moves it for the square and wide formats
function setFxCenter(x: number, y: number) { FX_CX = x; FX_CY = y; }
const FX_GLYPHS = "0101010101#*+=/<>";
function fxHash(i: number, j: number) { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); }
function createFx(canvas: HTMLCanvasElement, mono: string, reduced: boolean): FxApi {
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D; const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let cw = 390, chh = 844, prog = 0, shown = 0, bT0 = -1, lastT = 0, dirty = false, armed = false, idleK = 0;
  let pkW = 44, pkH = 20, pkWT = 44, pkHT = 20; // half the size of what sits in the orb's clearing, measured by the start frame and eased
  function pocket(hw: number, hh: number) { pkWT = hw; pkHT = hh; dirty = true; }
  type P = { a: number; r0: number; v: number; life: number; ch: string; sz: number; ci: number; sp: number };
  let parts: P[] = [];
  const COL: RGB[] = [[255, 107, 61], [255, 181, 71], [244, 237, 228], [255, 150, 110]];
  const lift = (c: RGB, k: number) => `rgb(${(c[0] + (255 - c[0]) * k) | 0},${(c[1] + (255 - c[1]) * k) | 0},${(c[2] + (255 - c[2]) * k) | 0})`;
  function size() { cw = canvas.clientWidth || 390; chh = canvas.clientHeight || 844; canvas.width = Math.round(cw * dpr); canvas.height = Math.round(chh * dpr); dirty = true; }
  size();
  function hold(p: number) { if (p < 0) { prog = 0; armed = false; return; } prog = Math.max(0, Math.min(1, p)); if (bT0 < 0) armed = true; } // hold(-1) disarms (frame left without compiling)
  function reset() { prog = 0; shown = 0; bT0 = -1; parts = []; armed = false; idleK = 0; dirty = true; }
  function burst() {
    if (bT0 >= 0) return; bT0 = lastT; parts = []; armed = false; prog = 0;
    const n = reduced ? 0 : 640;
    for (let i = 0; i < n; i++) { const u = Math.random(); parts.push({ a: Math.random() * Math.PI * 2, r0: Math.sqrt(Math.random()) * 120, v: 240 + Math.pow(Math.random(), 1.6) * 900, life: 1.1 + Math.random() * 0.8, ch: FX_GLYPHS[Math.floor(Math.random() * FX_GLYPHS.length)], sz: 11 + Math.floor(u * 8), ci: Math.random() < 0.55 ? 0 : Math.random() < 0.6 ? 1 : Math.random() < 0.7 ? 2 : 3, sp: (Math.random() - 0.5) * 0.9 }); }
  }
  const BURST_END = 2.0;
  function frame(t: number) {
    const dt = Math.max(0, Math.min(0.1, t - lastT)); lastT = t;
    const bt = bT0 >= 0 ? t - bT0 : -1; if (bt > BURST_END) { bT0 = -1; parts = []; shown = 0; idleK = 0; dirty = true; }
    idleK += ((armed ? 1 : 0) - idleK) * Math.min(1, dt * 3); if (!armed && idleK < 0.004) idleK = 0;
    const active = prog > 0.002 || shown > 0.002 || bT0 >= 0 || idleK > 0;
    if (!active && !dirty) return; dirty = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, chh); if (!active) return;
    // orb strength follows the hold smoothly (rises with the hold, drains softly on release)
    const target = bT0 >= 0 ? 1 : prog; shown += (target - shown) * Math.min(1, dt * (target > shown ? 9 : 5)); if (shown < 0.002 && target === 0) shown = 0;
    const burstK = bt >= 0 ? bt : -1;
    const orbA = burstK < 0 ? Math.max(idleK, Math.min(1, shown * 6)) : 1 - bgSS(0.0, 0.45, burstK);
    const grow = burstK < 0 || reduced ? 1 : 1 + burstK * 1.1;
    const P = shown; const e = P * P * (3 - 2 * P); const rIdle = 114, rFull = 150; // the fill grows out to the progress ring (radius 156 in the start frame) and fills it, touching it at most, until the burst carries it out
    const R = (rIdle + (rFull - rIdle) * e) * grow; const dens = (0.2 + 0.8 * e);
    const T = reduced ? 0 : t; const s = 6;
    pkW += (pkWT - pkW) * Math.min(1, dt * 6); pkH += (pkHT - pkH) * Math.min(1, dt * 6);
    // The clearing the label (then the percentage) sits in: an ellipse through the corners of its box plus a 6 px margin,
    // kept from going flatter than 3:2. The dither fills the ring between it and the orb's rim on every side, densest next to the words
    // and thinning outward; the clearing's edge only ever breathes outward, so no cell lands on the text.
    const cA = (pkW + 6) * Math.SQRT2, cB = Math.max((pkH + 6) * Math.SQRT2, cA * 0.66);
    if (orbA > 0.01) {
      // soft ember bloom behind the dither
      ctx.globalCompositeOperation = "lighter"; const g = ctx.createRadialGradient(FX_CX, FX_CY, 0, FX_CX, FX_CY, R); // the bloom ends at the rim g.addColorStop(0, `rgba(255,107,61,${0.28 * dens * orbA})`); g.addColorStop(0.55, `rgba(255,150,80,${0.1 * dens * orbA})`); g.addColorStop(1, "rgba(255,107,61,0)");
      ctx.fillStyle = g; ctx.fillRect(FX_CX - R, FX_CY - R, R * 2, R * 2); ctx.globalCompositeOperation = "source-over";
      const ext = R + 8; const x0 = Math.floor((FX_CX - ext) / s), x1 = Math.ceil((FX_CX + ext) / s), y0 = Math.floor((FX_CY - ext) / s), y1 = Math.ceil((FX_CY + ext) / s);
      ctx.font = `500 ${s + 3}px ${mono}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const x = i * s + s / 2, y = j * s + s / 2; const dx = x - FX_CX, dy = y - FX_CY; const d = Math.hypot(dx, dy); if (d < 1) continue; const ang = Math.atan2(dy, dx);
        const rb = d / Math.hypot(dx / cA, dy / cB); // the clearing's radius along this ray
        const rin = rb * grow * (1 + 0.05 * (1 + Math.sin(ang * 2 - T * 1.1))); if (d <= rin) continue;
        const br = 0.3 * (1 + Math.sin(ang * 3 + T * 1.3)) + 0.2 * (1 + Math.sin(ang * 5 - T * 2.1)); // 0..1
        const rr = R * (1 - (1 - e) * 0.12 * br); // the rim breathes inward only, and less as the circle fills, so nothing crosses it
        if (d >= rr) continue;
        const f = Math.pow(1 - (d - rin) / Math.max(1, rr - rin), 0.75);
        const ff = f + (1 - f) * e * 0.9; // filling: the falloff toward the rim flattens until the whole circle is full
        const edge = bgSS(0, 34, d - rin); // a dithered fade off the clearing's edge
        const v = (ff * (0.3 + 1.15 * dens) + 0.06 * Math.sin(i * 0.5 + T * 1.6) * ff) * edge * (0.6 + 0.4 * bgSS(0, 8, rr - d)); // light while waiting, full by the end; the last 8 px inside the rim stay a dithered edge
        const thr = BG_BAYER[(j & 3) * 4 + (i & 3)]; if (v <= thr) continue;
        const cc = f < 0.28 ? COL[(fxHash(i, j) < 0.5) ? 1 : 3] : COL[0]; const a = Math.min(1, 0.25 + ff * 1.1) * (0.55 + 0.45 * edge) * orbA;
        if (f < 0.3) { ctx.globalAlpha = a * 0.9; ctx.fillStyle = lift(cc, 0.35); ctx.fillText(fxHash(i + 3, j + 7) < 0.5 ? "0" : "1", x, y); }
        else { ctx.globalAlpha = a; ctx.fillStyle = lift(cc, 0.12 + 0.3 * f); ctx.fillRect(i * s, j * s, s - 1, s - 1); }
      }
      ctx.globalAlpha = 1;
    }
    if (burstK >= 0) {
      // brief ember flash at the centre (soft, under 0.35 s, small area)
      const fl = 1 - bgSS(0, 0.35, burstK); if (fl > 0.01 && !reduced) { ctx.globalCompositeOperation = "lighter"; const g = ctx.createRadialGradient(FX_CX, FX_CY, 0, FX_CX, FX_CY, 190); g.addColorStop(0, `rgba(255,214,170,${0.4 * fl})`); g.addColorStop(1, "rgba(255,107,61,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, cw, chh); ctx.globalCompositeOperation = "source-over"; }
      if (!reduced) {
        // shock wave: a band of dither cells and 0/1 glyphs expanding through the stage
        const Rw = 20 + 1500 * (1 - Math.exp(-burstK * 2.2)) / 2.2; const fade = 1 - bgSS(0.5, 1.7, burstK); const sw = 7; const bw = 46 + burstK * 40;
        const gx0 = 0, gx1 = Math.ceil(cw / sw), gy0 = 0, gy1 = Math.ceil(chh / sw); ctx.font = `500 11px ${mono}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        for (let j = gy0; j < gy1; j++) for (let i = gx0; i < gx1; i++) {
          const x = i * sw + sw / 2, y = j * sw + sw / 2; const d = Math.abs(Math.hypot(x - FX_CX, y - FX_CY) - Rw); if (d > bw * 1.6) continue;
          const b = Math.exp(-((d / bw) ** 2)); const thr = BG_BAYER[(j & 3) * 4 + (i & 3)]; if (b * 1.05 <= thr) continue;
          const a = fade * Math.min(1, b * 1.3); if (a < 0.02) continue;
          if (b < 0.7) { ctx.globalAlpha = a * 0.85; ctx.fillStyle = lift(COL[fxHash(i, j) < 0.5 ? 1 : 0], 0.4); ctx.fillText(fxHash(i + 9, j + 2) < 0.5 ? "0" : "1", x, y); }
          else { ctx.globalAlpha = a * 0.7; ctx.fillStyle = lift(COL[0], 0.08 + 0.2 * b); ctx.fillRect(i * sw, j * sw, sw - 1, sw - 1); }
        }
        // glyph particles
        for (const p of parts) {
          const k = burstK / p.life; if (k >= 1) continue; const dist = p.r0 + p.v * (1 - Math.exp(-burstK * 1.7)) / 1.7;
          const x = FX_CX + Math.cos(p.a + p.sp * burstK * 0.4) * dist, y = FX_CY + Math.sin(p.a + p.sp * burstK * 0.4) * dist; if (x < -20 || x > cw + 20 || y < -20 || y > chh + 20) continue;
          const a = Math.min(1, burstK / 0.06) * (1 - bgSS(0.35, 1, k)); ctx.globalAlpha = a * 0.85; ctx.fillStyle = lift(COL[p.ci], 0.3); ctx.font = `500 ${p.sz}px ${mono}`; ctx.fillText(p.ch, x, y);
        }
        ctx.globalAlpha = 1;
      }
    }
  }
  return { frame, size, hold, burst, reset, busy: () => bT0 >= 0, pocket };
}
