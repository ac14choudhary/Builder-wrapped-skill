import { useState, useEffect, useLayoutEffect, useRef } from "grok/canvas";
import type { ReactNode, CSSProperties } from "grok/canvas";
//@@BODY
// ---- Builder Wrapped: the story player. Its numbers come from wrapped-data.js, which the scanner writes on your computer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const BWD = (window as unknown as { __BW__: { story: any; card: any; art: Record<string, string> } }).__BW__;
const D = BWD.story;
// Enough commits on this computer for the frames only they can fill (hours, repos, languages, agents); older data has no flag
const LOCAL = D.localOk !== false;
const PER = (v: number) => (v === 1 ? String(D.unit).replace(/s$/, "") : String(D.unit)); // "commits" or "contributions", as counted
// the hero numerals are sized for three digits; longer numbers shrink to fit the 326 px column
const heroFit = (n: number): CSSProperties | null => { const t = Math.round(n).toLocaleString("en-US"); const w = t.replace(/,/g, "").length + 0.4 * (t.split(",").length - 1); const f = Math.min(160, Math.floor(326 / (w * 0.6))); return f < 160 ? { fontSize: f, lineHeight: `${Math.round(f * 0.9)}px` } : null; };
const HOUR_FULL = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

// ---- type scale (8 px grid, ratio about 1.4-1.6). Inter Light for display, Inter Regular for body, Geist Mono for labels.
const F_SANS = "'BW Inter', Inter, 'Helvetica Neue', Arial, sans-serif";
const F_MONO = "'BW Geist Mono', 'Geist Mono', ui-monospace, Menlo, monospace";
const TS: Record<string, CSSProperties> = {
  label: { fontFamily: F_MONO, fontWeight: 500, fontSize: 14, lineHeight: "16px", letterSpacing: "0.08em", textTransform: "uppercase" },
  body: { fontFamily: F_SANS, fontWeight: 400, fontSize: 20, lineHeight: "28px", letterSpacing: "-0.005em", textWrap: "pretty" } as CSSProperties,
  note: { fontFamily: F_SANS, fontWeight: 400, fontSize: 16, lineHeight: "24px", letterSpacing: "0", textWrap: "pretty" } as CSSProperties, // a frame's footnote: smaller and quieter than its data
  lead: { fontFamily: F_SANS, fontWeight: 300, fontSize: 28, lineHeight: "36px", letterSpacing: "-0.01em", textWrap: "balance" } as CSSProperties,
  title: { fontFamily: F_SANS, fontWeight: 300, fontSize: 40, lineHeight: "48px", letterSpacing: "-0.02em", textWrap: "balance" } as CSSProperties,
  stat: { fontFamily: F_SANS, fontWeight: 300, fontSize: 64, lineHeight: "64px", letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" },
  display: { fontFamily: F_SANS, fontWeight: 300, fontSize: 96, lineHeight: "96px", letterSpacing: "-0.04em" }, // names: no tabular figures (below)
  hero: { fontFamily: F_SANS, fontWeight: 300, fontSize: 160, lineHeight: "144px", letterSpacing: "-0.05em", fontVariantNumeric: "tabular-nums" },
  tick: { fontFamily: F_MONO, fontWeight: 500, fontSize: 12, lineHeight: "14px", letterSpacing: "0.08em", textTransform: "uppercase" },
};
// One role, one size, on every frame:
//   hero 160     the frame's one number (fitted down only to fit the column)
//   display 96   the frame's one name: your name, the flagship, the word of the year, your builder type (fitted)
//   stat 64      figures in a set (the surfaces, the agents pair, the type's two stats) and a hero's unit
// Hero and stat count up, so their figures are tabular and don't jitter. Names never are: in Inter, tabular figures also
// set - . , : ; + ( ) in figure-wide slots, which opened a gap before every hyphen of a repo name ("enterprise -").
//   title 40     the frame's headline, on its own or right after its number or name
//   lead 28      quoted words (lyrics), and a prompt or an instruction (guess the hour, tilt the card)
//   body 20      rows in a list, and the words under a figure
//   note 16      a frame's one footnote, and a row's second line
//   label 14     kickers, row labels and values, chart axes, buttons
//   tick 12      words inside a drawing: the dial, the ring, the calendar, the ridgeline
const WB = { textWrap: "balance" } as unknown as CSSProperties; const WP = { textWrap: "pretty" } as unknown as CSSProperties; // headings balance, body avoids orphans
const NB = (s: string) => s.replace(/(\d) (AM|PM)/g, "$1\u00A0$2"); // keep "11:51 PM" together
const INK = { paper: "#F4EDE4", ember: "#FF6B3D", accentLg: "#FFA680" /* ember for text 24 px and up */, accentSm: "#FFDACA" /* and under 24 px: light enough for 4.5:1 on the brightest glow with the grain on it (about 4.6:1 at worst) */, amber: "#FFB547", cool: "#5FE1D9", base: "#0E0D12", riso: "#1A1A1F" };
const EASE = "cubic-bezier(.2,.8,.2,1)";
// ms between the items of a cascade (bars and their rows), so one thing starts at a time; ?beat= (150 to 500) to compare
const BEAT = (() => { try { const b = Number(new URLSearchParams(location.search).get("beat")); return b >= 150 && b <= 500 ? b : 260; } catch (e) { return 260; } })();
// The same curve as a function of time, for motion drawn frame by frame (the AI tools ring's sweep), and its inverse:
// when the curve reaches a given progress
function bezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (u: number) => ((ax * u + bx) * u + cx) * u, Y = (u: number) => ((ay * u + by) * u + cy) * u;
  return (t: number) => { if (t <= 0) return 0; if (t >= 1) return 1; let lo = 0, hi = 1, u = t;
    for (let i = 0; i < 28; i++) { const x = X(u); if (Math.abs(x - t) < 1e-6) break; if (x < t) lo = u; else hi = u; u = (lo + hi) / 2; }
    return Y(u); };
}
const EASE_FN = bezier(0.2, 0.8, 0.2, 1);
const easeAt = (s: number) => { let lo = 0, hi = 1; for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; if (EASE_FN(m) < s) lo = m; else hi = m; } return hi; };
const SW = 390, SH = 844, M = 32;
// ---- Formats. Vertical is the phone story (390 x 844). Square (764 x 764) and Wide, on a wide window, set each
// frame in two columns of the same 326 px: the headline and footnote on the left, the frame's picture on the right.
// Wide fills the browser window (never the screen: the tabs and address bar stay): two columns on a wide one, the
// vertical story stretched to fit on a tall one. Its key stays "full", so old links and saved picks still work.
type Fmt = "vertical" | "square" | "full";
const FMTS: Fmt[] = ["vertical", "square", "full"]; const FMT_NAME: Record<Fmt, string> = { vertical: "Vertical", square: "Square", full: "Wide" };
const FMT = { kind: "vertical" as Fmt, w: SW, h: SH, two: false, fill: false, colX: M, gap: 48 };
function layoutFor(f: Fmt, ww: number, wh: number) {
  if (f === "square") return { kind: f, w: 764, h: 764, two: true, fill: false, colX: M, gap: 48 };
  if (f === "full" && ww >= wh) { const h = 764, w = Math.max(764, Math.round((h * ww) / Math.max(1, wh))); const gap = Math.max(48, Math.min(200, w - 2 * M - 652)); return { kind: f, w, h, two: true, fill: true, colX: Math.round((w - 652 - gap) / 2), gap }; }
  if (f === "full") return { kind: f, w: SW, h: Math.max(700, Math.round((SW * wh) / Math.max(1, ww))), two: false, fill: true, colX: M, gap: 48 };
  return { kind: f, w: SW, h: SH, two: false, fill: false, colX: M, gap: 48 };
}

function useReduced(): boolean {
  const [r, setR] = useState(false);
  useEffect(() => { try { const q = window.matchMedia("(prefers-reduced-motion: reduce)"); setR(q.matches); const f = () => setR(q.matches); q.addEventListener("change", f); return () => q.removeEventListener("change", f); } catch (e) { return undefined; } }, []);
  return r;
}
function useFonts() {
  // re-render once the fonts are in, so text measured for fitting uses them
  const [, setReady] = useState(false);
  useEffect(() => {
    try {
      const add = (fam: string, b64: string, w: string) => new FontFace(fam, `url(data:font/woff2;base64,${b64})`, { weight: w }).load().then((ff: FontFace) => { (document.fonts as unknown as { add: (x: FontFace) => void }).add(ff); }).catch(() => undefined);
      Promise.all([add("BW Inter", FONT_interLight, "300"), add("BW Inter", FONT_interRegular, "400"), add("BW Geist Mono", FONT_geistMono, "500")]).then(() => setReady(true));
    } catch (e) { /* system fallback */ }
  }, []);
}
function useLater(delay: number): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => { const id = window.setTimeout(() => setOn(true), delay); return () => window.clearTimeout(id); }, [delay]);
  return on;
}
function Fade(p: { d?: number; y?: number; children: ReactNode; style?: CSSProperties; ko?: boolean }) {
  const on = useLater(p.d || 0); const still = useReduced() || on;
  return <div data-ko={p.ko ? "1" : undefined} style={{ ...p.style, opacity: on ? 1 : 0, transform: still ? "none" : `translateY(${p.y == null ? 24 : p.y}px)`, filter: still ? "none" : "blur(6px)", transition: `opacity 560ms ${EASE}, transform 640ms ${EASE}, filter 560ms ${EASE}` }}>{p.children}</div>;
}
function Later(p: { d: number; children: ReactNode; style?: CSSProperties }) { // a number that arrives once its graphic has
  const on = useLater(p.d); return <span style={{ ...p.style, opacity: on ? 1 : 0, transform: on ? "none" : "translateY(6px)", transition: `opacity 420ms ${EASE}, transform 520ms ${EASE}` }}>{p.children}</span>;
}
const fmtN = (v: number, dp?: number) => v.toLocaleString("en-US", { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 });
function Count(p: { to: number; from?: number; d?: number; dur?: number; suffix?: string; dp?: number }) {
  const r = useReduced(); const final = `${fmtN(p.to, p.dp)}${p.suffix || ""}`;
  return <><span style={SR}>{final}</span><span aria-hidden="true">{r ? final : <CountRaw {...p} />}</span></>;
}
function CountRaw(p: { to: number; from?: number; d?: number; dur?: number; suffix?: string; dp?: number }) {
  const [v, setV] = useState(p.from || 0);
  useEffect(() => {
    let raf = 0; const t0 = performance.now() + (p.d || 0); const dur = p.dur || 1400; const from = p.from || 0;
    SND.count(from, p.to, dur, p.d || 0, p.dp || 0); // a click for each value it shows, on the same curve
    const step = (now: number) => { const k = Math.max(0, Math.min(1, (now - t0) / dur)); const e = 1 - Math.pow(1 - k, 4); const q = Math.pow(10, p.dp || 0); setV(Math.round((from + (p.to - from) * e) * q) / q); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [p.to]);
  return <>{fmtN(v, p.dp)}{p.suffix || ""}</>;
}
const GLYPHS = "01#*+-=/<>";
function Scramble(p: { text: string; d?: number; dur?: number }) {
  const r = useReduced(); const shown = soft(p.text); // drawn with the breaks fitPx planned for; read out whole
  return <><span style={SR}>{p.text}</span><span aria-hidden="true">{r ? shown : <ScrambleRaw {...p} text={shown} />}</span></>;
}
function ScrambleRaw(p: { text: string; d?: number; dur?: number }) {
  const [out, setOut] = useState(p.text.replace(/[^\s\u200B]/g, " "));
  useEffect(() => {
    let raf = 0; const t0 = performance.now() + (p.d || 0); const dur = p.dur || 900; const n = p.text.length;
    SND.decode(n, p.d || 0, dur);
    const step = (now: number) => {
      const k = (now - t0) / dur; let s = "";
      for (let i = 0; i < n; i++) { const ch = p.text[i]; const at = i / n; if (ch === " " || ch === "\u200B") s += ch; else if (k > at + 0.25) s += ch; else if (k > at - 0.05) s += GLYPHS[(Math.floor(now / 50) + i) % GLYPHS.length]; else s += " "; }
      setOut(s); if (k < 1.3) raf = requestAnimationFrame(step); else setOut(p.text);
    };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [p.text]);
  return <>{out}</>;
}

type FxCtl = { hold: (p: number) => void; burst: () => void; pocket: (hw: number, hh: number) => void };
type FrameCtx = { fx: FxCtl; light: boolean; unlock: () => void; next: () => void; replay: () => void; card: CardSlotProps; reduced: boolean; expand: (from: DOMRect) => void; focused: boolean; hold: () => void; back: boolean; setBack: (b: boolean) => void; pose: CardPose };
// The card's side and tilt, shared by the story's card and the enlarged one, so opening or closing it keeps the side and
// the view you were looking at (a turn caught halfway settles on the nearer view) and it moves on from there
type CardPose = { ry: number };
type LiveCard = { base: HTMLCanvasElement[]; win: HTMLCanvasElement[] }; // each view whole, and its window alone (card-tarot.js)
type CardSlotProps = { front: string; views: string[]; back: string; backLit?: string; renderImg: (src: string, alt: string) => ReactNode; live?: LiveCard };
const SR: CSSProperties = { position: "absolute", width: 1, height: 1, margin: -1, padding: 0, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 };
// Display text is drawn for short words. A long name, repo or role shrinks until it fits the column: on one line
// down to half its size, then wrapping after spaces, hyphens and soft()'s places onto up to `wrap` lines; never below 24px.
// Where a long name may also break, besides spaces and hyphens: after _ and /, after a dot before a letter, and between
// the words of a camelCase name of 12 or more letters (iOS or TypeScript never split). Repo names are often one long
// word, which the browser would cut anywhere ("servi / ce_v2") and the fit below could only shrink to its floor.
const soft = (s: string) => s.replace(/([_/])(?=\S)/g, "$1\u200B").replace(/\.(?=[A-Za-z])/g, ".\u200B").replace(/\S{12,}/g, (t: string) => t.replace(/(\S[a-z0-9])(?=[A-Z][a-z])/g, "$1\u200B"));
function Wb(p: { s: string }) { return <>{soft(p.s).split("\u200B").flatMap((x: string, i: number) => (i ? [<wbr key={i} />, x] : [x]))}</>; }
const FIT_CTX = document.createElement("canvas").getContext("2d");
type Fit = { max?: number; wrap?: number };
function fitPx(text: string, base: CSSProperties, o: Fit = {}): number {
  const size = Number(base.fontSize) || 16; const max = (o.max || 326) * 0.97; const wrap = o.wrap || 3;
  if (!FIT_CTX || !text) return size;
  FIT_CTX.font = `${base.fontWeight || 400} ${size}px ${base.fontFamily}`;
  const ls = String(base.letterSpacing || "").endsWith("em") ? parseFloat(String(base.letterSpacing)) * size : 0;
  const w = (t: string) => FIT_CTX.measureText(t).width + ls * t.length; const space = w(" ");
  const words = soft(text).trim().split(/\s+/).map((x: string) => x.replace(/-/g, "-\u0000").replace(/\u200B/g, "\u0000").split("\u0000").filter(Boolean).map(w));
  const lines = (k: number) => { let n = 1, x = 0;
    words.forEach((pieces: number[], i: number) => pieces.forEach((pc: number, j: number) => { const pw = pc * k; const g = i > 0 && j === 0 ? space * k : 0;
      if (pw > max) n = 99; else if (x > 0 && x + g + pw > max) { n++; x = pw; } else x += (x > 0 ? g : 0) + pw; }));
    return n; };
  for (let f = size; f >= Math.max(24, size / 2); f -= 2) if (lines(f / size) <= 1) return f;
  for (let f = size; f > 24; f -= 2) if (lines(f / size) <= wrap) return f;
  return 24;
}
function fitStyle(f: number, base: CSSProperties): CSSProperties {
  const size = Number(base.fontSize) || 16; if (f >= size) return {};
  const lh = parseFloat(String(base.lineHeight)) / size || 1.1; return { fontSize: f, lineHeight: `${Math.round(f * lh)}px` };
}
const fitSize = (text: string, base: CSSProperties, o?: Fit) => fitStyle(fitPx(text, base, o), base);
const fitAll = (texts: string[], base: CSSProperties, o?: Fit) => fitStyle(Math.min(...texts.map((t: string) => fitPx(t, base, o))), base);
const NUM = (v: number) => v.toLocaleString("en-US");
// shares of a whole, but none under `min`: the ones below it get `min` and the rest share what's left in proportion
// (the ring's tools, the language bar), so a sliver still gets a segment of its own; legends keep the true numbers
const spans = (v: number[], min: number): number[] => { const t = v.reduce((a: number, b: number) => a + b, 0) || 1, raw = v.map((x: number) => x / t), lo = raw.map(() => false);
  for (let k = 0; k <= v.length; k++) { const rest = raw.reduce((a: number, x: number, i: number) => a + (lo[i] ? 0 : x), 0), room = 1 - min * lo.filter(Boolean).length; let moved = false;
    raw.forEach((x: number, i: number) => { if (!lo[i] && (rest > 0 ? (x / rest) * room : 0) < min) { lo[i] = true; moved = true; } });
    if (!moved) return raw.map((x: number, i: number) => (lo[i] ? min : (x / rest) * room)); }
  return raw.map(() => 1 / v.length); };
const col = (light: boolean, a: number) => (light ? `rgba(26,26,31,${a})` : `rgba(244,237,228,${a})`);
const fg = (light: boolean) => (light ? INK.riso : INK.paper);
// Each chapter's tint, taken from its own light, for the progress bars: one bar a frame, the chapters set apart by tint and
// a wider gap. Softened toward paper on the dark scenes (slight, not a rainbow), deepened toward ink on the light one.
const TINT: Record<number, number[]> = { 0: [244, 237, 228], 1: [255, 181, 71], 2: [95, 225, 217], 3: [255, 166, 128], 4: [140, 162, 240], 5: [120, 224, 178], 7: [255, 107, 61], 10: [178, 160, 255], 8: [236, 120, 142], 9: [26, 26, 31] };
function tint(scene: number, light: boolean, a: number): string {
  const c = TINT[scene] || TINT[0]; const to = light ? [26, 26, 31] : [244, 237, 228]; const k = light ? 0.5 : 0.62;
  return `rgba(${c.map((v: number, i: number) => Math.round(v * k + to[i] * (1 - k))).join(",")},${a})`;
}
// Product marks, so a tool reads at a glance: one-colour paths from Simple Icons 15.22.0 (CC0). The marks belong to their
// owners and only name the tools you used; they aren't covered by this repo's licence (see art/README.md).
const LOGO: Record<string, string> = {
  // share destinations and more harnesses (Simple Icons 15.22.0, CC0; LinkedIn isn't in it, so it gets a monogram)
  x: "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z",
  threads: "M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.589 12c.027 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.31-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.964-.065-1.19.408-2.285 1.33-3.082.88-.76 2.119-1.207 3.583-1.291a13.853 13.853 0 0 1 3.02.142c-.126-.742-.375-1.332-.75-1.757-.513-.586-1.308-.883-2.359-.89h-.029c-.844 0-1.992.232-2.721 1.32L7.734 7.847c.98-1.454 2.568-2.256 4.478-2.256h.044c3.194.02 5.097 1.975 5.287 5.388.108.046.216.094.321.142 1.49.7 2.58 1.761 3.154 3.07.797 1.82.871 4.79-1.548 7.158-1.85 1.81-4.094 2.628-7.277 2.65Zm1.003-11.69c-.242 0-.487.007-.739.021-1.836.103-2.98.946-2.916 2.143.067 1.256 1.452 1.839 2.784 1.767 1.224-.065 2.818-.543 3.086-3.71a10.5 10.5 0 0 0-2.215-.221z",
  bluesky: "M5.202 2.857C7.954 4.922 10.913 9.11 12 11.358c1.087-2.247 4.046-6.436 6.798-8.501C20.783 1.366 24 .213 24 3.883c0 .732-.42 6.156-.667 7.037-.856 3.061-3.978 3.842-6.755 3.37 4.854.826 6.089 3.562 3.422 6.299-5.065 5.196-7.28-1.304-7.847-2.97-.104-.305-.152-.448-.153-.327 0-.121-.05.022-.153.327-.568 1.666-2.782 8.166-7.847 2.97-2.667-2.737-1.432-5.473 3.422-6.3-2.777.473-5.899-.308-6.755-3.369C.42 10.04 0 4.615 0 3.883c0-3.67 3.217-2.517 5.202-1.026",
  windsurf: "M23.55 5.067c-1.2038-.002-2.1806.973-2.1806 2.1765v4.8676c0 .972-.8035 1.7594-1.7597 1.7594-.568 0-1.1352-.286-1.4718-.7659l-4.9713-7.1003c-.4125-.5896-1.0837-.941-1.8103-.941-1.1334 0-2.1533.9635-2.1533 2.153v4.8957c0 .972-.7969 1.7594-1.7596 1.7594-.57 0-1.1363-.286-1.4728-.7658L.4076 5.1598C.2822 4.9798 0 5.0688 0 5.2882v4.2452c0 .2147.0656.4228.1884.599l5.4748 7.8183c.3234.462.8006.8052 1.3509.9298 1.3771.313 2.6446-.747 2.6446-2.0977v-4.893c0-.972.7875-1.7593 1.7596-1.7593h.003a1.798 1.798 0 0 1 1.4718.7658l4.9723 7.0994c.4135.5905 1.05.941 1.8093.941 1.1587 0 2.1515-.9645 2.1515-2.153v-4.8948c0-.972.7875-1.7594 1.7596-1.7594h.194a.22.22 0 0 0 .2204-.2202v-4.622a.22.22 0 0 0-.2203-.2203Z",
  zedindustries: "M2.25 1.5a.75.75 0 0 0-.75.75v16.5H0V2.25A2.25 2.25 0 0 1 2.25 0h20.095c1.002 0 1.504 1.212.795 1.92L10.764 14.298h3.486V12.75h1.5v1.922a1.125 1.125 0 0 1-1.125 1.125H9.264l-2.578 2.578h11.689V9h1.5v9.375a1.5 1.5 0 0 1-1.5 1.5H5.185L2.562 22.5H21.75a.75.75 0 0 0 .75-.75V5.25H24v16.5A2.25 2.25 0 0 1 21.75 24H1.655C.653 24 .151 22.788.86 22.08L13.19 9.75H9.75v1.5h-1.5V9.375A1.125 1.125 0 0 1 9.375 8.25h5.314l2.625-2.625H5.625V15h-1.5V5.625a1.5 1.5 0 0 1 1.5-1.5h13.19L21.438 1.5z",
  jetbrains: "M2.345 23.997A2.347 2.347 0 0 1 0 21.652V10.988C0 9.665.535 8.37 1.473 7.433l5.965-5.961A5.01 5.01 0 0 1 10.989 0h10.666A2.347 2.347 0 0 1 24 2.345v10.664a5.056 5.056 0 0 1-1.473 3.554l-5.965 5.965A5.017 5.017 0 0 1 13.007 24v-.003H2.345Zm8.969-6.854H5.486v1.371h5.828v-1.371ZM3.963 6.514h13.523v13.519l4.257-4.257a3.936 3.936 0 0 0 1.146-2.767V2.345c0-.678-.552-1.234-1.234-1.234H10.989a3.897 3.897 0 0 0-2.767 1.145L3.963 6.514Zm-.192.192L2.256 8.22a3.944 3.944 0 0 0-1.145 2.768v10.664c0 .678.552 1.234 1.234 1.234h10.666a3.9 3.9 0 0 0 2.767-1.146l1.512-1.511H3.771V6.706Z",
  warp: "M12.035 2.723h9.253A2.712 2.712 0 0 1 24 5.435v10.529a2.712 2.712 0 0 1-2.712 2.713H8.047Zm-1.681 2.6L6.766 19.677h5.598l-.399 1.6H2.712A2.712 2.712 0 0 1 0 18.565V8.036a2.712 2.712 0 0 1 2.712-2.712Z",
  claude: "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z",
  openai: "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z",
  cursor: "M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23",
  githubcopilot: "M23.922 16.997C23.061 18.492 18.063 22.02 12 22.02 5.937 22.02.939 18.492.078 16.997A.641.641 0 0 1 0 16.741v-2.869a.883.883 0 0 1 .053-.22c.372-.935 1.347-2.292 2.605-2.656.167-.429.414-1.055.644-1.517a10.098 10.098 0 0 1-.052-1.086c0-1.331.282-2.499 1.132-3.368.397-.406.89-.717 1.474-.952C7.255 2.937 9.248 1.98 11.978 1.98c2.731 0 4.767.957 6.166 2.093.584.235 1.077.546 1.474.952.85.869 1.132 2.037 1.132 3.368 0 .368-.014.733-.052 1.086.23.462.477 1.088.644 1.517 1.258.364 2.233 1.721 2.605 2.656a.841.841 0 0 1 .053.22v2.869a.641.641 0 0 1-.078.256Zm-11.75-5.992h-.344a4.359 4.359 0 0 1-.355.508c-.77.947-1.918 1.492-3.508 1.492-1.725 0-2.989-.359-3.782-1.259a2.137 2.137 0 0 1-.085-.104L4 11.746v6.585c1.435.779 4.514 2.179 8 2.179 3.486 0 6.565-1.4 8-2.179v-6.585l-.098-.104s-.033.045-.085.104c-.793.9-2.057 1.259-3.782 1.259-1.59 0-2.738-.545-3.508-1.492a4.359 4.359 0 0 1-.355-.508Zm2.328 3.25c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm-5 0c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm3.313-6.185c.136 1.057.403 1.913.878 2.497.442.544 1.134.938 2.344.938 1.573 0 2.292-.337 2.657-.751.384-.435.558-1.15.558-2.361 0-1.14-.243-1.847-.705-2.319-.477-.488-1.319-.862-2.824-1.025-1.487-.161-2.192.138-2.533.529-.269.307-.437.808-.438 1.578v.021c0 .265.021.562.063.893Zm-1.626 0c.042-.331.063-.628.063-.894v-.02c-.001-.77-.169-1.271-.438-1.578-.341-.391-1.046-.69-2.533-.529-1.505.163-2.347.537-2.824 1.025-.462.472-.705 1.179-.705 2.319 0 1.211.175 1.926.558 2.361.365.414 1.084.751 2.657.751 1.21 0 1.902-.394 2.344-.938.475-.584.742-1.44.878-2.497Z",
  googlegemini: "M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81",
  github: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
};
const TOOL_LOGO: Record<string, string> = { "Claude Code": "claude", Codex: "openai", Cursor: "cursor", "GitHub Copilot": "githubcopilot", "Gemini CLI": "googlegemini" , Windsurf: "windsurf", Zed: "zedindustries", "JetBrains AI": "jetbrains", Junie: "jetbrains", Warp: "warp", Claude: "claude", Copilot: "githubcopilot", Gemini: "googlegemini" }; // agents named in commits use the short names
function Logo(p: { k?: string; size?: number; name?: string }) {
  const d = p.k ? LOGO[p.k] : ""; const s = p.size || 20;
  if (!d) return p.name ? <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none", display: "block" }}><circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><text x="12" y="16.3" textAnchor="middle" fontSize="12" fontFamily={F_SANS} fill="currentColor">{p.name.trim().charAt(0).toUpperCase()}</text></svg> : null; // a harness without a mark: its initial in a ring
  return <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none", display: "block" }}><path d={d} fill="currentColor" /></svg>;
}

// Frame shell: one idea per frame, 32 px margins, content under the 64 px chrome.
// solo: a hero frame (kicker, one big thing, a footnote) keeps the phone's single column in square and wide, on the left
// column's edge, so it reads top to bottom instead of zig-zagging across two columns
// center: the card frames in square and wide put the card in the middle, larger, its words centred above and below
// side / sideLast: in square and wide a solo frame's picture takes the right column (a graphic of its own, or its last block)
// span: in square and wide the words run across both columns from the left one's edge (the start's headline, your name),
// so they keep their size and their line, instead of the phone's column in the middle of a wide screen
function Shell(p: { children: ReactNode; justify?: CSSProperties["justifyContent"]; gap?: number; single?: boolean; solo?: boolean; center?: boolean; span?: boolean; side?: ReactNode; sideLast?: boolean }) {
  const col: CSSProperties = { position: "absolute", top: 88, bottom: 48, display: "flex", flexDirection: "column", justifyContent: p.justify || "space-between", gap: p.gap || 0, overflowWrap: "anywhere" };
  if (!FMT.two) return <div style={{ ...col, left: M, right: M }}>{p.children}</div>;
  if (p.single) return <div style={{ ...col, left: Math.round((FMT.w - 326) / 2), width: 326 }}>{p.children}</div>;
  if (p.span) return <div style={{ ...col, left: FMT.colX, width: 652 + FMT.gap }}>{p.children}</div>;
  if (p.side || p.sideLast) {
    const kids = (Array.isArray(p.children) ? p.children : [p.children]).filter((k: unknown) => k !== null && k !== undefined && k !== false) as ReactNode[];
    const main = p.sideLast ? [...kids.slice(0, -1), <div key="sp" />] : kids, aside = p.sideLast ? kids[kids.length - 1] : p.side;
    return <><div style={{ ...col, left: FMT.colX, width: 326 }}>{main}</div>
      <div style={{ position: "absolute", left: FMT.colX + 326 + FMT.gap, width: 326, top: 88, bottom: 48, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center" }}>{aside}</div></>;
  }
  if (p.solo) return <div style={{ ...col, left: FMT.colX, width: 326 }}>{p.children}</div>;
  if (p.center) return <div style={{ ...col, left: Math.round((FMT.w - 560) / 2), width: 560, alignItems: "center", textAlign: "center" }}>{p.children}</div>;
  const kids = (Array.isArray(p.children) ? p.children : [p.children]).filter((k: unknown) => k !== null && k !== undefined && k !== false) as ReactNode[];
  const n = kids.length, head = kids[0], foot = n >= 3 ? kids[n - 1] : null, mid = kids.slice(1, n >= 3 ? n - 1 : n);
  return <div style={{ position: "absolute", left: FMT.colX, width: 652 + FMT.gap, top: 88, bottom: 48, display: "grid", gridTemplateColumns: "326px 326px", gridTemplateRows: "auto 1fr auto", columnGap: FMT.gap, overflowWrap: "anywhere" }}>
    <div style={{ gridColumn: 1, gridRow: 1, minWidth: 0 }}>{head}</div>
    <div style={{ gridColumn: 2, gridRow: "1 / span 3", alignSelf: "center", minWidth: 0, display: "flex", flexDirection: "column", gap: p.gap || 0 }}>{mid}</div>
    {foot ? <div style={{ gridColumn: 1, gridRow: 3, alignSelf: "end", minWidth: 0 }}>{foot}</div> : null}
  </div>;
}
function Label(p: { children: ReactNode; light?: boolean; color?: string; style?: CSSProperties }) {
  return <div style={{ ...TS.label, color: p.color || col(!!p.light, 0.92), ...p.style }}>{p.children}</div>;
}
function Bar(p: { v: number; max: number; color: string; d?: number; track: string; quiet?: boolean; pan?: number }) { // quiet: it moves with a number, whose roll is its sound. pan: in the right column, -1 to 1
  const on = useLater(p.d || 0); useEffect(() => { if (!p.quiet) SND.bar(p.d || 0, p.v / Math.max(1e-9, p.max), p.pan || 0); }, []);
  return <div style={{ height: 12, borderRadius: 6, background: p.track, overflow: "hidden" }}><div style={{ height: 12, borderRadius: 6, background: p.color, width: on ? `${Math.max(2, (p.v / p.max) * 100)}%` : "0%", transition: `width 900ms ${EASE}` }} /></div>;
}

// ---------- 0 · Compile
// Press and hold to start: the orb (drawn by the fx layer, createFx) fills only while it's held, and letting go before
// it's full drains it back, so the start builds anticipation. Full, it bursts into glyphs and a wave that carries into
// the first story frame. Enter or Space (and a screen reader's activate) still run it on their own: holding a key for
// two seconds would be a timing barrier.
const START = { current: null as null | (() => void) }; // the first frame registers how to start the build
function FrameCompile(c: FrameCtx) {
  const [prog, setProg] = useState(0); const holding = useRef(false); const auto = useRef(false); const [hint, setHint] = useState(false); const hintT = useRef(0);
  useEffect(() => { START.current = () => { auto.current = true; }; return () => { START.current = null; }; }, []); const progRef = useRef(0); const done = useRef(false);
  useEffect(() => {
    let raf = 0; let last = performance.now();
    const step = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!done.current) { progRef.current = Math.max(0, Math.min(1, progRef.current + (holding.current || auto.current ? dt / 1.8 : -dt / 0.9))); setProg(progRef.current); c.fx.hold(progRef.current);
        if (progRef.current >= 1) { done.current = true; c.fx.burst(); if (navigator.vibrate) navigator.vibrate(16); window.setTimeout(() => c.next(), c.reduced ? 120 : 520); } }
      raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => { cancelAnimationFrame(raf); window.clearTimeout(hintT.current); if (!done.current) c.fx.hold(-1); };
  }, []);
  const ri = Math.min(D.repoNames.length - 1, Math.floor(prog * D.repoNames.length));
  const cells = 20, filled = Math.round(prog * cells); const burst = done.current;
  const RING = 156, RL = 2 * Math.PI * RING;
  // the orb keeps a clearing the size of the words at its centre (the largest they have been, so it never shrinks under them)
  const mid = useRef<HTMLSpanElement | null>(null); const pk = useRef({ w: 0, h: 0 });
  useEffect(() => { const el = mid.current; if (!el) return;
    const ro = new ResizeObserver(() => { pk.current = { w: Math.max(pk.current.w, el.offsetWidth / 2), h: Math.max(pk.current.h, el.offsetHeight / 2) }; c.fx.pocket(pk.current.w, pk.current.h); });
    ro.observe(el); return () => ro.disconnect(); }, []);
  const down = (e: { stopPropagation: () => void; preventDefault: () => void }) => { e.stopPropagation(); e.preventDefault(); holding.current = true; window.clearTimeout(hintT.current); setHint(false); };
  // let go early and it drains back; the words then say to keep holding for a moment
  const up = (e: { stopPropagation: () => void }) => { e.stopPropagation(); if (!holding.current) return; holding.current = false;
    if (!done.current && !auto.current && progRef.current < 1) { setHint(true); window.clearTimeout(hintT.current); hintT.current = window.setTimeout(() => setHint(false), 2600); } };
  // the orb is the start, in the middle of the screen in every format. The words sit at the top and the count at the foot:
  // on the phone in its column, in square and wide from the left column's edge across both, so the headline keeps one line
  return <Shell span>
    <Fade d={100} ko><Label>Builder Wrapped</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>Your year as a builder.</div></Fade>
    <Fade d={300} style={{ position: "absolute", left: FX_CX - (FMT.two ? FMT.colX : M) - 163, top: FX_CY - 88 - 160, width: 326, height: 320, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <button data-interactive="1" data-start="1" aria-label="Press and hold to start your Builder Wrapped, until the circle fills" onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} onClick={(e: { detail: number; stopPropagation: () => void }) => { e.stopPropagation(); if (e.detail === 0) auto.current = true; /* a keyboard or screen reader activate: run on its own */ }} onContextMenu={(e: { preventDefault: () => void }) => e.preventDefault()} onKeyDown={(e: { key: string; preventDefault: () => void; stopPropagation: () => void }) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); holding.current = true; auto.current = true; } }} onKeyUp={() => { holding.current = false; }}
        style={{ all: "unset", position: "relative", width: 320, height: 320, borderRadius: 160, cursor: "pointer", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", transform: holding.current && !burst ? "scale(0.96)" : "scale(1)", opacity: burst ? 0 : 1, transition: `transform 200ms ${EASE}, opacity 300ms linear`, touchAction: "none", outlineOffset: 4 }}>
        <svg width={320} height={320} viewBox="0 0 320 320" style={{ position: "absolute", inset: 0 }}>
          <circle cx={160} cy={160} r={RING} fill="none" stroke="rgba(244,237,228,0.14)" strokeWidth={1.5} strokeDasharray="1 7" strokeLinecap="round" />
          <circle cx={160} cy={160} r={RING} fill="none" stroke={INK.ember} strokeWidth={3} strokeLinecap="round" strokeDasharray={`${RL * prog} ${RL}`} transform="rotate(-90 160 160)" />
        </svg>
        <span style={{ position: "absolute", left: 0, right: 0, top: 160 - 24, height: 48, display: "flex", alignItems: "center", justifyContent: "center", color: INK.paper }}>
          <span ref={mid} style={{ display: "inline-flex", flexDirection: "column", alignItems: "center" }}>
            {prog > 0.01 ? <span style={{ ...TS.lead, fontVariantNumeric: "tabular-nums" }}>{Math.round(prog * 100)}%</span>
              : (hint ? ["Keep", "holding"] : ["Press", "and hold", "to start"]).map((t: string) => <span key={t} style={{ ...TS.label, lineHeight: "20px" }}>{t}</span>)} {/* three short lines, so the clearing they keep in the orb stays the size it was */}
          </span>
        </span>
      </button>
    </Fade>
    <Fade d={500} ko>
      <div style={{ ...TS.label, color: col(false, 0.92), textTransform: "none", letterSpacing: "0.02em", height: 16, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{prog > 0.01 ? `compiling ${D.repoNames.length ? D.repoNames[ri % D.repoNames.length] : "your year"}` : `${D.repos > 0 ? `${D.repos} repo${D.repos === 1 ? "" : "s"}` : `${NUM(D.contributions)} ${PER(D.contributions)}`} · ${D.window}`}</div>
      <div aria-hidden="true" style={{ ...TS.label, color: INK.ember, letterSpacing: "0.1em", marginTop: 8 }}>{"█".repeat(filled)}<span style={{ color: col(false, 0.24) }}>{"░".repeat(cells - filled)}</span></div>
    </Fade>
  </Shell>;
}
function FrameReady(c: FrameCtx) {
  const nf = fitPx(`${D.name},`, TS.display, { max: FMT.two ? 652 + FMT.gap : 326 }); const tail = nf < 40 ? { fontSize: nf, lineHeight: `${Math.round(nf * 1.2)}px` } : {};
  // three levels: a small label, the name, its headline (as on the flagship); the frame moves on by itself, so it asks for nothing.
  // Square and wide: from the left column's edge across both, as the start frame's words
  return <Shell span justify="center" gap={16}>
    <Fade d={450} ko><Label>Build complete · 0 errors</Label></Fade>
    <div data-ko="1" style={{ ...TS.display, ...fitStyle(nf, TS.display), color: INK.paper }}><Scramble text={`${D.name},`} d={600} /></div>
    <Fade d={1000} ko><div style={{ ...TS.title, ...tail, color: INK.paper }}>here’s what you made this year.</div></Fade>
  </Shell>;
}
// ---------- 1 · Glow-up
function FrameGlow(c: FrameCtx) {
  return <Shell solo side={FMT.two && D.before ? <YearBars d={2200} /> : undefined}>
    <Fade d={100} ko><Label>{D.glow.label}</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.hero, ...heroFit(D.contributions), color: INK.paper }}><Count to={D.contributions} from={D.prev} d={300} dur={1800} /></div>
      <Fade d={1900}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}>Last year: <span style={{ color: INK.accentLg }}>{NUM(D.prev)}</span>.</div></Fade></div>
    <Fade d={2400} ko><div style={{ ...TS.note, color: col(false, 0.88) }}>{D.glow.sub}</div></Fade>
  </Shell>;
}
// The surge: a number frame like the others (kicker, the six months' total, its headline, a footnote), with the year by
// month as its picture: under the headline on the phone, in the right column in square and wide.
const MONTH_FULL: Record<string, string> = { Jan: "January", Feb: "February", Mar: "March", Apr: "April", May: "May", Jun: "June", Jul: "July", Aug: "August", Sep: "September", Oct: "October", Nov: "November", Dec: "December" };
function FrameSurge(c: FrameCtx) {
  const S = D.surge, two = FMT.two; const range = String(S.range).replace(/\b[A-Z][a-z]{2}\b/g, (m: string) => MONTH_FULL[m] || m);
  const vs = /^vs (.+) before$/.exec(S.vs || ""), all = /^of (.+) all year$/.exec(S.vs || "");
  const note = vs ? `${vs[1]} in the months before.` : all ? `Out of ${all[1]} all year.` : S.vs;
  const chart = <SurgeChart h={two ? 392 : 256} />;
  return <Shell solo side={two ? chart : undefined}>
    <Fade d={100} ko><Label>{D.unit === "contributions" ? "Contributions" : "Commits"} · by month</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.hero, ...heroFit(S.total), color: INK.paper }}><Count to={S.total} d={200} dur={1200} /></div>
      <Fade d={1100}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}>from {range}.</div></Fade></div>
    {two ? null : chart}
    <Fade d={1500} ko><div style={{ ...TS.note, color: col(false, 0.88) }}>{note}</div></Fade>
  </Shell>;
}
const MONTH_D = 1500, MONTH_STEP = 110; // the months rise after the total lands, one at a time, each with a bell
function SurgeChart(p: { h: number }) { // each month's bar rises first; the busiest month's count lands on it after
  const S = D.surge, max = S.max, H = p.h, BW = 18; const pitch = (326 - BW) / (D.months.length - 1);
  useEffect(() => { SND.seq(MONTH_D, D.months.map(([, v]: [string, number], i: number) => [i * MONTH_STEP, v / Math.max(1, max), i === S.hot ? 1 : 0]).filter((it: number[]) => it[1] > 0), FMT.two ? 0.3 : 0); }, []);
  return <div data-ko="1" role="img" aria-label={`${D.unit === "contributions" ? "Contributions" : "Commits"} each month; the busiest month had ${max}`} style={{ position: "relative", width: 326, height: H + 8 + 16 }}>
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", height: H }}>
      {D.months.map(([m, v]: [string, number], i: number) => <MonthCol key={i} v={v} max={max} h={H} w={BW} d={MONTH_D + i * MONTH_STEP} hot={i === S.hot} surge={i >= S.from && i <= S.to} />)}
    </div>
    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, height: 16 }}>
      {D.months.map(([m]: [string, number], i: number) => <span key={i} style={{ ...TS.label, width: BW, textAlign: "center", color: col(false, i === S.hot ? 1 : i >= S.from && i <= S.to ? 0.92 : 0.82) }}>{m}</span>)}
    </div>
    <Later d={MONTH_D + S.hot * MONTH_STEP + 900} style={{ ...TS.label, position: "absolute", left: pitch * S.hot + BW / 2 - 24, width: 48, top: -2, color: INK.accentSm, textAlign: "center" }}>{NUM(max)}</Later>
  </div>;
}
function MonthCol(p: { v: number; max: number; h: number; w: number; d: number; hot: boolean; surge: boolean }) {
  const on = useLater(p.d);
  return <div style={{ display: "flex", alignItems: "flex-end", height: p.h, width: p.w }}>
    <div style={{ width: p.w, borderRadius: p.w / 2, background: p.hot ? INK.ember : p.surge ? "rgba(255,107,61,0.56)" : "rgba(244,237,228,0.5)", height: on ? Math.max(p.w * 0.4, (p.v / p.max) * (p.h - 28)) : 4, transition: `height 900ms ${EASE}` }} />
  </div>;
}
// GitHub beyond the calendar: pull requests, reviews and issues, when they were a real part of the year
function FrameGitHub(c: FrameCtx) {
  const G = D.github; const mx = Math.max(1, ...G.rows.map((r: [string, number]) => r[1]));
  return <Shell>
    <Fade d={100} ko><Label style={{ display: "flex", alignItems: "center", gap: 8 }}><Logo k="github" size={16} />{`On GitHub · ${String(D.glow.label).split(" · ").slice(1).join(" · ") || D.year}`}</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{G.title}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 32 }}>
      {G.rows.map(([l, v]: [string, number], i: number) => <Fade key={l} d={400 + i * BEAT} y={16}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, marginBottom: 12 }}><span style={{ ...TS.body, color: INK.paper, minWidth: 0 }}>{l}</span><span style={{ ...TS.label, color: i === 0 ? INK.accentSm : col(false, 0.92), flex: "none", whiteSpace: "nowrap" }}>{NUM(v)}</span></div>
        <Bar v={v} max={mx} color={i === 0 ? INK.ember : "rgba(244,237,228,0.82)"} d={500 + i * BEAT} track="rgba(244,237,228,0.12)" /></Fade>)}
    </div>
    <Fade d={1300} ko><div style={{ ...TS.note, color: col(false, 0.88), minHeight: 24 }}>{G.sub}</div></Fade>
  </Shell>;
}
// ---------- 2 · Shipped
function FrameSurfaces(c: FrameCtx) {
  const px = Math.min(64, Math.floor(580 / Math.max(1, D.surfaces.length)) - 40); const base = { ...TS.stat, fontSize: px, lineHeight: `${px}px`, fontVariantNumeric: "normal" }; // names, so not tabular
  const row = { ...base, ...fitAll(D.surfaces, base, { max: 270, wrap: 1 }) };
  return <Shell>
    <Fade d={100} ko><div style={{ ...TS.title, color: INK.paper }}>{D.surfacesTitle}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {D.surfaces.map((s: string, i: number) => <Fade key={s} d={500 + i * 160} y={16}><div style={{ display: "flex", alignItems: "baseline", gap: 24, borderTop: "1px solid rgba(244,237,228,0.16)", paddingTop: 16 }}>
        <span style={{ ...TS.label, color: INK.accentSm }}>{`0${i + 1}`}</span><span style={{ ...row, color: INK.paper }}>{s}</span></div></Fade>)}
    </div>
  </Shell>;
}
function FrameFlagship(c: FrameCtx) {
  return <Shell solo sideLast>
    <Fade d={100} ko><Label>Flagship</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.display, ...fitSize(D.flagship.name, TS.display), color: INK.paper }}><Scramble text={D.flagship.name} d={200} /></div>
      <Fade d={1300}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}><Count to={D.flagship.commits} d={1300} /> of {NUM(D.commits)} commits</div></Fade></div>
    <Fade d={1100} ko><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16, width: FMT.two ? 326 : undefined }}><Label>Share of your year</Label><Label color={INK.accentSm}>{`${D.flagship.share}%`}</Label></div>
      {FMT.two ? <ShareWaffle /> : <Bar v={D.flagship.commits} max={D.commits} color={INK.ember} d={2800} track="rgba(244,237,228,0.16)" />}</Fade>
  </Shell>;
}
function ShareWaffle() { // a hundred squares, one for each percent of the year's commits, the flagship's share filling in ember
  const k = Math.round(D.flagship.share), SD = 2800; const on = useLater(SD); // it fills once the count has landed
  useEffect(() => { if (k < 1) return; const rows = Math.ceil(k / 10), items: number[][] = []; // a bell as each row starts filling, rising, and the last square rings on
    for (let r = 0; r < rows; r++) if ((k - 1) * 14 - r * 140 >= 150) items.push([r * 140, 0.2 + (0.6 * r) / Math.max(1, rows - 1), 0]);
    SND.seq(SD, items.concat([[(k - 1) * 14, 1, 1]]), 0.3); }, []);
  return <div role="img" aria-label={`${D.flagship.share}% of your commits went to ${D.flagship.name}`} style={{ width: 326, display: "grid", gridTemplateColumns: "repeat(10, 1fr)", gap: 6 }}>
    {Array.from({ length: 100 }, (_: unknown, i: number) => <span key={i} style={{ aspectRatio: "1", borderRadius: 6, background: on && i < k ? INK.ember : "rgba(244,237,228,0.14)", transition: `background 260ms ${EASE} ${i < k ? i * 14 : 0}ms` }} />)}
  </div>;
}
function FrameTop5(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><div style={{ ...TS.title, color: INK.paper }}>{D.top5Title}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 32 }}>
      {D.top5.map(([r, v]: [string, number], i: number) => <Fade key={r} d={400 + i * BEAT} y={16}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, marginBottom: 12 }}><span style={{ ...TS.body, color: INK.paper, minWidth: 0 }}><Wb s={r} /></span><span style={{ ...TS.label, color: i === 0 ? INK.accentSm : col(false, 0.92), flex: "none", whiteSpace: "nowrap" }}>{i === 0 ? `${NUM(v)} commits` : NUM(v)}</span></div>
        <Bar v={v} max={D.top5[0][1]} color={i === 0 ? INK.ember : "rgba(244,237,228,0.82)"} d={500 + i * BEAT} track="rgba(244,237,228,0.12)" /></Fade>)}
    </div>
  </Shell>;
}
function FrameNewRepos(c: FrameCtx) {
  return <Shell solo>
    <Fade d={100} ko><Label>New repos</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.hero, ...heroFit(D.newRepos), color: INK.paper }}><Count to={D.newRepos} d={200} dur={1200} /></div>
      <Fade d={1200}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}>{D.newRepos === 1 ? "new thing started." : "new things started."}</div></Fade></div>
    <Fade d={1600} ko><div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {(D.lastNew && D.lastNew !== D.firstNew ? [["First", D.firstNew], ["Latest", D.lastNew]] : [["Started", D.firstNew]]).map(([k, v]: string[]) => <RepoRow key={k} k={k} v={v} />)}
    </div></Fade>
  </Shell>;
}
// a dated row, as on the tour: its label in a column of its own, the repo's name, then the date under it, quieter
function RepoRow(p: { k: string; v: string }) {
  const cut = p.v.lastIndexOf(", "); const name = cut > 0 ? p.v.slice(0, cut) : p.v, date = cut > 0 ? p.v.slice(cut + 2) : "";
  return <div style={{ display: "flex", alignItems: "baseline", gap: 24, borderTop: "1px solid rgba(244,237,228,0.16)", paddingTop: 16 }}>
    <div style={{ ...TS.label, width: 80, flex: "none", color: col(false, 0.92) }}>{p.k}</div>
    <div style={{ minWidth: 0 }}><div style={{ ...TS.body, color: INK.paper }}><Wb s={name} /></div>{date ? <div style={{ ...TS.note, color: col(false, 0.88), marginTop: 4 }}>{date}</div> : null}</div>
  </div>;
}
// ---------- 3 · Own words
const LYRIC_MS = 2600;
function FrameLyrics(c: FrameCtx) {
  const [i, setI] = useState(0); const [k, setK] = useState(0);
  useEffect(() => { let raf = 0; const t0 = performance.now() + 400; SND.lyrics(400, D.lyrics.length, LYRIC_MS);
    const step = (now: number) => { const e = Math.max(0, now - t0); const li = Math.min(D.lyrics.length - 1, Math.floor(e / LYRIC_MS)); setI(li); setK(Math.min(1, (e - li * LYRIC_MS) / (LYRIC_MS * 0.7))); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf); }, []);
  const pitch = 168;
  return <Shell solo>
    <Fade d={100} ko><Label>Your own words · commits</Label></Fade>
    <div data-ko="1" style={{ position: "relative", height: 504, overflow: "hidden", WebkitMaskImage: "linear-gradient(transparent, #000 22%, #000 78%, transparent)", maskImage: "linear-gradient(transparent, #000 22%, #000 78%, transparent)" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${pitch - i * pitch}px)`, transition: `transform 700ms ${EASE}` }}>
        {D.lyrics.map(([text, meta]: [string, string], li: number) => {
          const words = text.split(" "); const cur = li === i; const past = li < i;
          return <div key={li} data-ko={cur ? "1" : undefined} style={{ height: pitch, display: "flex", flexDirection: "column", justifyContent: "center", gap: 12, opacity: cur ? 1 : 0.2, transition: `opacity 500ms ${EASE}` }}>
            <div data-quote="1" style={{ ...(text.length > 60 ? TS.body : TS.lead), color: INK.paper, ...WP }}>{words.map((w: string, wi: number) => <span key={wi} style={{ opacity: past || (cur && wi / words.length <= k) ? 1 : 0.32, transition: "opacity 180ms linear" }}>{w}{wi < words.length - 1 ? " " : ""}</span>)}</div>
            <div style={{ ...TS.label, textTransform: "none", letterSpacing: "0.02em", color: cur ? INK.accentSm : col(false, 0.92) }}><Wb s={meta} /></div>
          </div>; })}
      </div>
    </div>
    <Fade d={300} ko><Label>{`${i + 1} / ${D.lyrics.length}`}</Label></Fade>
  </Shell>;
}
function FrameVerbs(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>First word of each commit</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>Your favourite verb was <span style={{ color: INK.accentLg }}>{D.verbs[0][0]}</span>.</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 32 }}>
      {D.verbs.map(([w, v]: [string, number], i: number) => <Fade key={w} d={400 + i * BEAT} y={16}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, marginBottom: 12 }}><span style={{ ...TS.body, color: INK.paper, minWidth: 0 }}>{w}</span><span style={{ ...TS.label, color: i === 0 ? INK.accentSm : col(false, 0.92), flex: "none", whiteSpace: "nowrap" }}>{NUM(v)}</span></div>
        <Bar v={v} max={D.verbs[0][1]} color={i === 0 ? INK.ember : "rgba(244,237,228,0.82)"} d={500 + i * BEAT} track="rgba(244,237,228,0.12)" /></Fade>)}
    </div>
  </Shell>;
}
function FrameWord(c: FrameCtx) {
  return <Shell solo>
    <Fade d={100} ko><Label>Word of the year</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.display, ...fitSize(D.topWord, TS.display), color: INK.paper }}><Scramble text={D.topWord} d={300} dur={1100} /></div>
      <Fade d={1900}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}><Count to={D.topWordCount} d={1900} /> commit messages mention it.</div></Fade></div>
    <div />
  </Shell>;
}
// ---------- 4 · Ship nights
function FrameTour(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>{D.tourLabel}</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{D.tourTitle}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {D.tour.map(([d, t, title, sub]: [string, string, string, string], i: number) => <Fade key={d} d={400 + i * 180} y={16}>
        <div style={{ display: "flex", gap: 24, borderTop: "1px solid rgba(244,237,228,0.16)", paddingTop: 16 }}>
          <div style={{ width: 80, flex: "none" }}><div style={{ ...TS.label, color: i === D.tourHead ? INK.accentSm : INK.paper }}>{d}</div><div style={{ ...TS.label, color: col(false, 0.92), marginTop: 8, whiteSpace: "nowrap" }}>{NB(t)}</div></div>
          <div style={{ minWidth: 0 }}><div style={{ ...TS.body, color: INK.paper }}><Wb s={title} /></div><div style={{ ...TS.note, color: col(false, 0.92), marginTop: 4 }}><Wb s={sub} /></div></div>
        </div></Fade>)}
    </div>
  </Shell>;
}
function FrameBigStat(p: { label: string; value: number; dp?: number; suffix?: string; line: string; sub: string; extra?: ReactNode; graph?: ReactNode }) {
  const wide = FMT.two && !!p.graph;
  return <Shell solo side={wide ? p.graph : undefined}>
    <Fade d={100} ko><Label>{p.label}</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.hero, ...heroFit(p.value), color: INK.paper }}><Count to={p.value} d={200} dur={1200} dp={p.dp} />{p.suffix ? <span style={{ ...TS.stat, color: INK.accentLg, marginLeft: 8 }}>{p.suffix}</span> : null}</div>
      <Fade d={1100}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}>{p.line}</div></Fade></div>
    <Fade d={1500} ko>{wide ? null : p.extra}<div style={{ ...TS.note, ...WB, color: col(false, 0.88), marginTop: p.extra && !wide ? 24 : 0 }}>{p.sub}</div></Fade>
  </Shell>;
}
// ---- pictures for the right column in square and wide, each from the story's own data
// a streak lights day by day: a bell as each week starts (every other week when there are many), rising, and the last
// day, in ember, rings on
const streakNotes = (n: number, step: number, off: number) => {
  const weeks = Math.ceil((off + n) / 7), every = weeks > 10 ? 2 : 1, out: number[][] = [];
  for (let w = 0; w < weeks; w += every) { const i = Math.max(0, w * 7 - off); if ((n - 1 - i) * step > 120) out.push([i * step, w / Math.max(1, weeks - 1), 0]); }
  return out.concat([[(n - 1) * step, 1, 1]]);
};
const CLOCK_STEP = 40; // ms between the dial's hours as they draw
// the dial draws: in bars, a bell for each three hours as they draw, louder for more commits, and the busiest block of
// night hours (in ember) rings on; as a span, a bell where the day starts and one, ringing on, where it ends
const clockNotes = (p: { bars?: number[]; hot?: (h: number) => boolean; span?: number[] }) => {
  if (p.span) return [[0, p.span[0] / 24, 0], [700, p.span[1] / 24, 1]];
  const b = p.bars || [], sums = [0, 1, 2, 3, 4, 5, 6, 7].map((k: number) => (b[k * 3] || 0) + (b[k * 3 + 1] || 0) + (b[k * 3 + 2] || 0)), mx = Math.max(1, ...sums);
  let hb = -1, hv = 0; sums.forEach((v: number, k: number) => { if (v > hv && [0, 1, 2].some((j: number) => !!p.hot && p.hot(k * 3 + j))) { hv = v; hb = k; } });
  return sums.map((v: number, k: number) => [k * 3 * CLOCK_STEP, v / mx, k === hb ? 1 : 0]).filter((it: number[]) => it[1] > 0);
};
const TOD = (t: string) => { const m = /(\d+):(\d+)\s*([AP])/i.exec(t || ""); return m ? (Number(m[1]) % 12) + (m[3].toUpperCase() === "P" ? 12 : 0) + Number(m[2]) / 60 : 0; };
function StreakCal(p: { d: number }) { // the streak as weeks on a calendar, Monday first, each day lighting in turn and the last in ember
  const n = Math.min(D.streak.n, 140); const st = new Date(`${D.streak.fromIso}T12:00:00`); const off = isNaN(st.getTime()) ? 0 : (st.getDay() + 6) % 7;
  const cols = Math.ceil((off + n) / 7), gap = cols > 10 ? 4 : 8, cell = Math.min(30, Math.floor((326 - 28 - (cols - 1) * gap) / cols));
  const step = Math.min(32, 2000 / n); useEffect(() => { SND.seq(p.d, streakNotes(n, step, off), FMT.two ? 0.3 : 0); }, []);
  return <div data-ko="1" role="img" aria-label={`${D.streak.n} days in a row, ${D.streak.from} to ${D.streak.to}`} style={{ display: "flex", gap: 12 }}>
    <div style={{ display: "grid", gridTemplateRows: `repeat(7, ${cell}px)`, rowGap: gap }}>{["M", "T", "W", "T", "F", "S", "S"].map((d: string, i: number) => <span key={i} style={{ ...TS.tick, lineHeight: `${cell}px`, width: 16, color: col(false, 0.86) }}>{d}</span>)}</div>
    <div style={{ display: "grid", gridTemplateRows: `repeat(7, ${cell}px)`, gridAutoFlow: "column", gridAutoColumns: `${cell}px`, gap }}>{Array.from({ length: cols * 7 }, (_: unknown, k: number) => <CalCell key={k} i={k - off} n={n} size={cell} d={p.d} step={step} />)}</div>
  </div>;
}
function CalCell(p: { i: number; n: number; size: number; d: number; step: number }) { const day = p.i >= 0 && p.i < p.n; const on = useLater(day ? p.d + p.i * p.step : 0) && day;
  return <span style={{ width: p.size, height: p.size, borderRadius: p.size / 2, background: on ? (p.i === p.n - 1 ? INK.ember : "rgba(244,237,228,0.86)") : "transparent", boxShadow: on ? "none" : `inset 0 0 0 1px rgba(244,237,228,${day ? 0.24 : 0.08})`, transition: `background 260ms ${EASE}, box-shadow 260ms` }} />; }
// a 24-hour dial (midnight at the top): commits by hour as bars round it, or the span of one day as an arc
function Clock24(p: { label: string; bars?: number[]; hot?: (h: number) => boolean; span?: number[]; ends?: string[]; d?: number }) {
  const S = 326, C = S / 2, r0 = 80, L = 64, d0 = p.d || 500; const on = useLater(d0);
  useEffect(() => { SND.seq(d0, clockNotes(p), FMT.two ? 0.3 : 0); }, []);
  const pt = (h: number, r: number) => { const a = (h / 24) * Math.PI * 2 - Math.PI / 2; return [C + Math.cos(a) * r, C + Math.sin(a) * r]; };
  const max = p.bars ? Math.max(1, ...p.bars) : 1; const T = { fontFamily: F_MONO, fontWeight: 500, fontSize: 12, letterSpacing: "0.08em" }; // TS.tick, for SVG text
  let arc: ReactNode = null;
  if (p.span) { const [f, l] = p.span, R = r0 + 36, [x1, y1] = pt(f, R), [x2, y2] = pt(l, R), big = ((l - f + 24) % 24) > 12 ? 1 : 0;
    arc = <g><path d={`M${x1.toFixed(1)} ${y1.toFixed(1)}A${R} ${R} 0 ${big} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`} fill="none" stroke={INK.ember} strokeWidth={10} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={on ? 0 : 1} style={{ transition: `stroke-dashoffset 1000ms ${EASE}` }} />
      {[f, l].map((h: number, i: number) => { const [x, y] = pt(h, R + 22); return <text key={i} x={x} y={y + 4} textAnchor={x >= C ? "start" : "end"} style={{ ...T, fill: INK.paper, opacity: on ? 1 : 0, transition: `opacity 400ms ${i ? 700 : 0}ms` }}>{(p.ends || [])[i]}</text>; })}</g>; }
  return <svg data-ko="1" role="img" aria-label={p.label} width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ display: "block", overflow: "visible" }}>
    {Array.from({ length: 24 }, (_: unknown, h: number) => { const [x1, y1] = pt(h, r0 - (h % 6 ? 7 : 12)), [x2, y2] = pt(h, r0 - 2); return <line key={`t${h}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(244,237,228,0.44)" strokeWidth={h % 6 ? 1 : 1.5} />; })}
    {[0, 6, 12, 18].map((h: number) => { const [x, y] = pt(h, r0 - 30); return <text key={`l${h}`} x={x} y={y + 4} textAnchor="middle" style={{ ...T, fill: "rgba(244,237,228,0.86)" }}>{["12 AM", "6 AM", "12 PM", "6 PM"][h / 6]}</text>; })}
    {p.bars ? p.bars.map((v: number, h: number) => { const len = Math.max(2, (v / max) * L), [x1, y1] = pt(h + 0.5, r0 + 8), [x2, y2] = pt(h + 0.5, r0 + 8 + len);
      return <line key={`b${h}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={p.hot && p.hot(h) ? INK.ember : "rgba(244,237,228,0.72)"} strokeWidth={9} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={on ? 0 : 1} style={{ transition: `stroke-dashoffset 700ms ${EASE} ${h * CLOCK_STEP}ms` }} />; }) : null}
    {arc}
  </svg>;
}
// this year's contributions against every year before it, combined
function YearBars(p: { d: number }) {
  const m = /(\d{4})\D+(\d{4})/.exec(D.glow.sub || ""); const was = m ? `${m[1]}–${m[2]}` : "Before"; const on = useLater(p.d);
  const rows: [string, number, boolean][] = [[was, D.before, false], [String(D.year), D.contributions, true]]; const max = Math.max(1, ...rows.map((r: [string, number, boolean]) => r[1])); const H = 280;
  useEffect(() => { SND.seq(p.d, rows.map(([, v, now]: [string, number, boolean], i: number) => [i * BEAT, v / max, now ? 1 : 0]), 0.3); }, []);
  return <div data-ko="1" role="img" aria-label={`${NUM(D.contributions)} contributions in ${D.year}, against ${NUM(D.before)} in ${was} combined`} style={{ display: "flex", alignItems: "flex-end", gap: 40 }}>
    {rows.map(([l, v, now]: [string, number, boolean], i: number) => <div key={l} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, width: 96 }}>
      <Later d={p.d + i * BEAT + 900} style={{ ...TS.label, color: now ? INK.accentSm : col(false, 0.9) }}>{NUM(v)}</Later>
      <div style={{ width: 96, height: Math.max(6, (v / max) * H), borderRadius: 12, background: now ? INK.ember : "rgba(244,237,228,0.5)", transformOrigin: "50% 100%", transform: on ? "scaleY(1)" : "scaleY(0)", transition: `transform 1000ms ${EASE} ${i * BEAT}ms` }} />
      <span style={{ ...TS.label, color: col(false, 0.9), whiteSpace: "nowrap", opacity: on ? 1 : 0, transition: `opacity 400ms ${EASE} ${i * BEAT}ms` }}>{l}</span>
    </div>)}
  </div>;
}
function StreakDots() {
  const n = Math.min(D.streak.n, 120), step = Math.min(30, 2000 / n); useEffect(() => { SND.seq(1500, streakNotes(n, step, 0), 0); }, []);
  return <div style={{ display: "flex", flexWrap: "wrap", gap: 6, width: 326 }}>{Array.from({ length: n }, (_: unknown, i: number) => <StreakDot key={i} i={i} step={step} />)}</div>;
}
function StreakDot(p: { i: number; step: number }) { const on = useLater(1500 + p.i * p.step); return <div style={{ width: 10, height: 10, borderRadius: 5, background: on ? (p.i === Math.min(D.streak.n, 120) - 1 ? INK.ember : "rgba(244,237,228,0.86)") : "rgba(244,237,228,0.14)", transition: "background 200ms" }} />; }
// ---------- 5 · Hours (vertical stack)
const HOUR_LBL = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "A" : "P"}`;
function FrameHours(c: FrameCtx) {
  const [guess, setGuess] = useState<number | null>(null); const [rev, setRev] = useState(false); const [hov, setHov] = useState<number | null>(null);
  const pick = (h: number) => { if (rev) return; SND.pick(h / 23); setGuess(h); window.setTimeout(() => { setRev(true); c.unlock(); }, 760); };
  const max = Math.max(1, ...D.hours), DOTS = 18; const PK = D.peakHour;
  // the reveal fills the hours RS ms apart: a bell for each three hours, louder for more commits, then the peak rings
  // (or, if you knew it, a small resolve)
  const RS = 40;
  useEffect(() => { if (!rev) return; const sums = [0, 1, 2, 3, 4, 5, 6, 7].map((k: number) => D.hours[k * 3] + D.hours[k * 3 + 1] + D.hours[k * 3 + 2]), mx = Math.max(1, ...sums);
    SND.seq(0, sums.map((v: number, k: number) => [k * 3 * RS, v / mx, 0]).filter((it: number[]) => it[1] > 0).concat(guess === PK ? [] : [[PK * RS + 160, 1, 1]]), 0);
    if (guess === PK) SND.knew(PK * RS + 160); }, [rev]);
  const two = FMT.two;
  // Skip sits by the question: top right on the phone story, under the question in two columns (inside its clearing)
  const skip = !rev && guess === null ? <button data-interactive="1" onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); SND.tap(); setRev(true); c.unlock(); }} style={{ all: "unset", ...TS.label, color: col(false, 0.92), ...(two ? { display: "inline-block", margin: "16px -8px -8px" } : { position: "absolute", right: 0, top: 0, margin: -8 }), padding: 8, cursor: "pointer" }}>Skip</button> : null;
  return <div style={two ? { position: "absolute", left: FMT.colX, width: 652 + FMT.gap, top: 88, bottom: 48, display: "grid", gridTemplateColumns: "326px 326px", columnGap: FMT.gap, alignItems: "center" } : { position: "absolute", left: M, right: M, top: 88, bottom: 48 }}>
    <div data-ko="1" style={{ height: two ? "auto" : 104, alignSelf: two ? "start" : undefined }}>
      <Label style={{ paddingRight: !rev && guess === null && !two ? 56 : 0 }}>{`When you ship · ${D.tz.long}`}</Label>
      <div style={{ ...TS.lead, color: INK.paper, marginTop: 16 }}>{rev ? <><span style={{ color: INK.accentLg, whiteSpace: "nowrap" }}>{HOUR_FULL(PK)}</span>. {D.hours[PK]} commits, your peak{guess === PK ? ". You knew." : "."}</> : "Tap the hour you think you ship most."}</div>
      {two ? skip : null}
    </div>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", marginTop: two ? 0 : 8 }}>
      {D.hours.map((v: number, h: number) => { const n = Math.round((v / max) * DOTS); const peak = h === PK; const g = guess === h; const open = !rev && guess === null; const hv = open && hov === h;
        // Pointing at an hour lifts its row; picking it fills its dots and turns its hour into a chip, which stays on through the reveal
        return <button key={h} data-interactive="1" onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); pick(h); }} onPointerEnter={() => setHov(h)} onPointerLeave={() => setHov((o: number | null) => (o === h ? null : o))}
          aria-label={rev ? `${HOUR_FULL(h)}: ${v} commits${g ? ", your guess" : ""}` : `Guess ${HOUR_FULL(h)}`} aria-pressed={g || undefined}
          style={{ all: "unset", cursor: open ? "pointer" : "default", display: "flex", alignItems: "center", height: 24, gap: 16, margin: "0 -8px", padding: "0 8px", borderRadius: 12, background: hv ? "rgba(244,237,228,0.08)" : "transparent", transition: "background 160ms" }}>
          <span style={{ width: 40, flex: "none", display: "flex", justifyContent: "flex-end" }}><span style={{ ...TS.label, height: 20, lineHeight: "20px", padding: "0 6px", marginRight: -6, borderRadius: 10, background: g ? (peak && rev ? INK.ember : INK.paper) : "transparent", color: g ? INK.riso : peak && rev ? INK.accentSm : hv ? INK.paper : col(false, 0.92), transition: `background 200ms ${EASE}, color 200ms` }}>{HOUR_LBL(h)}</span></span>
          <span style={{ display: "flex", gap: 4, flex: 1 }}>{Array.from({ length: DOTS }, (_: unknown, i: number) => { const lit = rev ? i < n : g;
            return <span key={i} style={{ width: 8, height: 8, borderRadius: 4, background: lit ? (rev ? (peak ? INK.ember : "rgba(244,237,228,0.88)") : INK.paper) : "transparent", boxShadow: lit ? "none" : `inset 0 0 0 1px rgba(244,237,228,${hv ? 0.44 : 0.16})`, transition: rev ? `background 240ms ${EASE} ${h * RS + i * 12}ms, box-shadow 240ms ${EASE} ${h * RS + i * 12}ms` : `background 200ms ${EASE} ${i * 12}ms, box-shadow 200ms ${EASE} ${i * 12}ms` }} />; })}</span>
          <span style={{ ...TS.label, width: 40, textAlign: "right", color: peak ? INK.accentSm : col(false, 0.92), opacity: rev ? 1 : 0, transition: `opacity 300ms ${h * RS + 300}ms` }}>{NUM(v)}</span>
        </button>; })}
    </div>
    {two ? null : skip}
  </div>;
}
function FrameWeek(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>{`${PER(2)} by weekday`}</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{D.weekTitle}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {D.weekdays.map(([d, v]: [string, number], i: number) => <Fade key={d} d={400 + i * BEAT} y={12}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}><span style={{ ...TS.label, width: 40, color: i === D.topDay ? INK.accentSm : col(false, 0.92) }}>{d}</span>
          <div style={{ flex: 1 }}><Bar v={v} max={D.weekdays[D.topDay][1]} color={i === D.topDay ? INK.ember : "rgba(244,237,228,0.82)"} d={500 + i * BEAT} track="rgba(244,237,228,0.1)" /></div>
          <span style={{ ...TS.label, width: 40, textAlign: "right", color: col(false, 0.92) }}>{NUM(v)}</span></div></Fade>)}
    </div>
    <Fade d={1300} ko><div style={{ ...TS.note, color: col(false, 0.88) }}>{D.weekSub}</div></Fade>
  </Shell>;
}
// ---------- 7 · How you built
function FrameLang(c: FrameCtx) {
  const tot = D.langTotal; const colors = [INK.ember, INK.amber, INK.cool, "rgba(244,237,228,0.82)", "rgba(244,237,228,0.36)"];
  // the bar (phone): each language its share of all your commits, other languages left empty at the end, but never under
  // a short pill (two round ends and 4 px between), so one with a commit or two doesn't thin to a hairline beside its gaps
  const vals = D.langs.map(([, v]: [string, number]) => v); const shown = Math.min(1, vals.reduce((a: number, b: number) => a + b, 0) / (tot || 1));
  const room = 326 - 4 * (vals.length - 1); const share = spans(vals, 16 / (room * shown)).map((f: number) => f * shown * room);
  const on = useLater(1300);
  return <Shell solo sideLast>
    <Fade d={100} ko><Label>Languages · by commit</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.hero, color: INK.paper }}><Count to={D.langShare} d={200} dur={1200} /><span style={{ ...TS.stat, color: INK.accentLg, marginLeft: 8 }}>%</span></div>
      <Fade d={1000}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}>{D.langLine}</div></Fade></div>
    {FMT.two ? <div data-ko="1" style={{ width: 326, display: "flex", flexDirection: "column", gap: 28 }}>
      {D.langs.map(([l, v]: [string, number], i: number) => <Fade key={l} d={1400 + i * BEAT} y={12}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, marginBottom: 12 }}><span style={{ ...TS.body, color: INK.paper }}>{l}</span><Later d={1500 + i * BEAT + 700} style={{ ...TS.label, color: i === 0 ? INK.accentSm : col(false, 0.92), whiteSpace: "nowrap" }}>{NUM(v)}</Later></div>
        <Bar v={v} max={D.langs[0][1]} color={colors[i]} d={1500 + i * BEAT} track="rgba(244,237,228,0.12)" /></Fade>)}
    </div> : <Fade d={1300} ko>
      <div style={{ display: "flex", gap: 4, height: 12 }}>{D.langs.map(([l]: [string, number], i: number) => <div key={l} style={{ height: 12, borderRadius: 6, flex: "none", background: colors[i], width: on ? share[i] : 0, transition: `width 900ms ${EASE} ${i * 80}ms` }} />)}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 24px", marginTop: 24 }}>{D.langs.map(([l, v]: [string, number], i: number) => <span key={l} style={{ ...TS.label, color: col(false, 0.92), display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: colors[i] }} />{l} {NUM(v)}</span>)}</div>
    </Fade>}
  </Shell>;
}
const SHORT_LANG: Record<string, string> = { TypeScript: "TS", JavaScript: "JS", "Objective-C": "Obj-C" };
function FrameRidge(c: FrameCtx) {
  const keys: string[] = D.ridgeKeys; const W = 326, rowH = 88, amp = 80; const mlab: string[] = D.ridgeLabels; const NM = mlab.length - 1; const RMAX = Math.max(1, ...keys.flatMap((k: string) => D.langMonths[k]));
  const on = useLater(400);
  const path = (vals: number[], base: number) => { const pts = vals.map((v: number, i: number) => [72 + (i / NM) * (W - 72), base - Math.sqrt(v / RMAX) * amp]);
    let d = `M ${pts[0][0]} ${base} L ${pts[0][0]} ${pts[0][1]}`; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const mx = (x0 + x1) / 2; d += ` C ${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`; } return d + ` L ${pts[pts.length - 1][0]} ${base} Z`; };
  return <Shell>
    <Fade d={100} ko><Label>Languages · by month</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{D.ridgeLine}</div></Fade>
    <svg data-ko="1" role="img" aria-label={`Commits each month in ${keys.join(", ")}`} width={W} height={keys.length * rowH + 40} viewBox={`0 0 ${W} ${keys.length * rowH + 40}`} style={{ overflow: "visible" }}>
      {keys.map((k: string, ri: number) => { const base = 24 + (ri + 1) * rowH; const hot = k === keys[0];
        return <g key={k} style={{ opacity: on ? 1 : 0, transform: on ? "none" : "translateY(12px)", transition: `opacity 600ms ${EASE} ${ri * 140}ms, transform 700ms ${EASE} ${ri * 140}ms` }}>
          <path d={path(D.langMonths[k], base)} fill={hot ? "rgba(255,107,61,0.88)" : "rgba(244,237,228,0.16)"} stroke={hot ? INK.ember : "rgba(244,237,228,0.82)"} strokeWidth={1.5} />
          <text x={0} y={base - 6} fill={hot ? INK.accentSm : "rgba(244,237,228,0.92)"} style={{ font: `500 12px ${F_MONO}`, letterSpacing: "0.08em" }}>{(SHORT_LANG[k] || k).toUpperCase()}</text>
        </g>; })}
      {mlab.map((m: string, i: number) => i % 3 !== 0 ? null : <text key={i} x={72 + (i / NM) * (W - 72)} y={keys.length * rowH + 40} textAnchor={i === NM ? "end" : "middle"} fill="rgba(244,237,228,0.92)" style={{ font: `500 12px ${F_MONO}`, letterSpacing: "0.08em" }}>{m}</text>)}
    </svg>
    <Fade d={1100} ko><div style={{ ...TS.note, color: col(false, 0.88) }}>{D.ridgeSub}</div></Fade>
  </Shell>;
}
function FrameAgents(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>Who wrote the commits</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{D.agentsTitle}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 40 }}>
      <div><div style={{ ...TS.stat, color: INK.paper }}><Count to={D.commits} d={300} /></div><div style={{ ...TS.body, color: INK.paper, marginTop: 8 }}>by you</div><div style={{ marginTop: 16 }}><Bar v={D.commits} max={D.commits + D.agents} color="rgba(244,237,228,0.88)" d={300} quiet track="rgba(244,237,228,0.1)" /></div></div>
      <div><div style={{ ...TS.stat, color: INK.accentLg }}><Count to={D.withAgents} d={1900} /></div><div style={{ ...TS.body, color: INK.paper, marginTop: 8 }}>with coding agents</div><div style={{ marginTop: 16 }}><Bar v={D.withAgents} max={D.commits + D.agents} color={INK.ember} d={1900} quiet track="rgba(244,237,228,0.1)" /></div></div>
    </div>
    <Fade d={1400} ko><div style={{ ...TS.note, color: col(false, 0.88) }}>{D.agentsSub}</div></Fade>
  </Shell>;
}
// Harness ring: each AI tool's share of the days it was used, drawn from twelve o'clock in one sweep, its mark in a chip
// of its segment's colour just outside (a harness with no mark gets its initial). The legend carries the same chips.
const RING_INK = [INK.ember, INK.amber, INK.cool, INK.paper, "#9A948C"]; // solid, so a dark mark on any of them clears 4.5:1
const pcts = (v: number[]) => { const t = v.reduce((a: number, b: number) => a + b, 0) || 1, raw = v.map((x: number) => (x / t) * 100), fl = raw.map((x: number) => Math.floor(x)); let left = 100 - fl.reduce((a: number, b: number) => a + b, 0);
  raw.map((x: number, i: number) => [x - fl[i], i]).sort((a: number[], b: number[]) => b[0] - a[0]).forEach(([, i]: number[]) => { if (left > 0) { fl[i]++; left--; } }); return fl; }; // whole percents that add up to 100
type Tool = { name: string; days: number; events: number; unit: string };
function Chip(p: { name: string; i: number; size: number }) {
  return <span style={{ width: p.size, height: p.size, borderRadius: p.size / 2, flex: "none", background: RING_INK[p.i % RING_INK.length], color: INK.base, display: "flex", alignItems: "center", justifyContent: "center" }}><Logo k={TOOL_LOGO[p.name]} name={p.name} size={Math.round(p.size * 0.56)} /></span>;
}
function HarnessRing(p: { tools: Tool[]; size: number; pct: number[]; reduced: boolean }) {
  const S = p.size, C = S / 2, chip = 40, sw = S > 300 ? 24 : 20, R = C - chip - 10 - sw / 2, on = useLater(500), T = 1400;
  const n = p.tools.length, L = 2 * Math.PI * R, gap = n > 1 ? 3 / 360 : 0; // a little ring left open between segments
  // a tool with a sliver of the days still gets a short pill of its own (its two round ends and 4 px between them), so
  // small segments never shrink to dots that run into each other and their chips stay beside them; the legend keeps the
  // true percentages
  const share = spans(p.tools.map((t: Tool) => t.days), n > 1 ? gap + (sw + 4) / L : 0);
  const at = (a: number, r: number) => { const th = a * Math.PI * 2 - Math.PI / 2; return [C + Math.cos(th) * r, C + Math.sin(th) * r]; };
  // each segment's drawn line runs s0 to s1, inside its share a0 to a1 by half the gap and its round end at each side
  const cap = sw / 2 / L; let cum = 0;
  const segs = share.map((f: number) => { const a0 = cum; cum += f; let s0 = a0 + gap / 2 + cap, s1 = cum - gap / 2 - cap; if (s1 <= s0) s0 = s1 = (a0 + cum) / 2; if (s1 - s0 > 0.999) s1 = s0 + 0.999; return { a0, a1: cum, s0, s1 }; });
  const Rc = R + sw / 2 + 10 + chip / 2, sep = (chip + 8) / (2 * Math.PI * Rc); const mids = segs.map((g: { a0: number; a1: number }) => (g.a0 + g.a1) / 2);
  for (let k = 0; k < 24 && mids.length > 1; k++) for (let i = 0; i < mids.length; i++) { const j = (i + 1) % mids.length; let d = mids[j] - mids[i]; if (j === 0) d += 1; if (d < sep) { const push = (sep - d) / 2; mids[i] -= push; mids[j] += push; } } // keep chips from touching
  const path = (a0: number, a1: number) => { if (n === 1) { const [x0, y0] = at(0, R), [x1, y1] = at(0.5, R); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 1 1 ${x1.toFixed(2)} ${y1.toFixed(2)}A${R} ${R} 0 1 1 ${x0.toFixed(2)} ${y0.toFixed(2)}`; } // one tool: a closed ring, no seam where its ends meet
    const [x0, y0] = at(a0, R), [x1, y1] = at(a1, R); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 ${a1 - a0 > 0.5 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
  // One sweep from twelve o'clock on the story's curve (EASE), drawn frame by frame so its speed carries across the
  // segments: it starts quick and slows into place. Each segment's round end leads at the sweep: its first dot fades in
  // as the sweep crosses it (no pop, no wait at a joint), then the line grows from it.
  const segEl = useRef<(SVGPathElement | null)[]>([]);
  useEffect(() => {
    if (!on) return undefined;
    const show = (P: number) => segs.forEach((g: { s0: number; s1: number }, i: number) => { const el = segEl.current[i]; if (!el) return;
      const o = clampN((P - (n === 1 ? 0 : g.s0 - cap)) / (2 * cap), 0, 1), f = n === 1 ? P : clampN((P - g.s0 - cap) / Math.max(1e-6, g.s1 - g.s0), 0, 1);
      el.style.strokeDashoffset = String(1 - Math.max(f, 1e-4)); el.style.opacity = String(o); }); // a hair of line, so the dot shows while it fades in
    if (p.reduced) { show(1); return undefined; }
    SND.ring(segs.map((g: { s0: number; s1: number }) => { const a = T * easeAt(Math.max(0, g.s0)), b = T * easeAt(Math.min(1, g.s1)), len = Math.max(260, b - a);
      return [Math.max(0, Math.round((a + b) / 2 - len / 2)), Math.round(len)]; }), -1, 1, 1.4); // each segment swells as the sweep draws it, as the year ring's parts do
    let raf = 0, t0 = -1; // timed from its first frame, on the frames' own clock
    const step = (now: number) => { if (t0 < 0) t0 = now; const t = Math.min(1, (now - t0) / T); show(EASE_FN(t)); if (t < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [on]);
  const done = (g: { s1: number }) => (p.reduced ? 0 : Math.round(T * easeAt(n === 1 ? 1 : g.s1 + cap)) + 60); // when the sweep finishes a segment, its chip comes in
  const T9 = { fontFamily: F_MONO, fontWeight: 500, fontSize: 12, letterSpacing: "0.08em" }; // TS.tick, for SVG text
  return <svg data-ko="1" role="img" aria-label={`Share of the days each AI tool was used: ${p.tools.map((t: Tool, i: number) => `${t.name} ${p.pct[i]}%`).join(", ")}`} width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ display: "block", overflow: "visible", alignSelf: "center" }}>
    <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(244,237,228,0.08)" strokeWidth={sw} />
    {segs.map((g: { s0: number; s1: number }, i: number) => <path key={i} ref={(el: SVGPathElement | null) => { segEl.current[i] = el; }} d={path(g.s0, g.s1)} fill="none" stroke={RING_INK[i % RING_INK.length]} strokeWidth={sw} strokeLinecap="round" pathLength={1} strokeDasharray="1 2" strokeDashoffset={1} style={{ opacity: 0 }} />)}{/* the gap twice the line, so no next dash sits at its end as a dot */}
    {segs.map((g: { s1: number }, i: number) => { const [x, y] = at(mids[i], Rc), t = p.tools[i];
      return <g key={`c${i}`} style={{ opacity: on ? 1 : 0, transform: on || p.reduced ? "scale(1)" : "scale(0.6)", transformOrigin: `${x}px ${y}px`, transition: `opacity 360ms ${EASE} ${done(g)}ms, transform 520ms ${EASE} ${done(g)}ms` }}>
        <foreignObject x={x - chip / 2} y={y - chip / 2} width={chip} height={chip}><Chip name={t.name} i={i} size={chip} /></foreignObject></g>; })}
    <text x={C} y={C - 3} textAnchor="middle" style={{ ...T9, fill: "rgba(244,237,228,0.86)", opacity: on ? 1 : 0, transition: "opacity 500ms 300ms" }}>BY DAYS</text>
    <text x={C} y={C + 13} textAnchor="middle" style={{ ...T9, fill: "rgba(244,237,228,0.86)", opacity: on ? 1 : 0, transition: "opacity 500ms 300ms" }}>USED</text>
  </svg>;
}
function FrameTools(c: FrameCtx) {
  const tools: Tool[] = D.aiTools.slice(0, 5), pct = pcts(tools.map((t: Tool) => t.days)), many = tools.length > 3;
  const ring = <HarnessRing tools={tools} pct={pct} size={FMT.two ? 326 : many ? 260 : 300} reduced={c.reduced} />;
  const legend = <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: many ? 12 : 20 }}>
    {tools.map((t: Tool, i: number) => <Fade key={t.name} d={400 + i * 140} y={16}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <Chip name={t.name} i={i} size={28} />
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ ...TS.body, color: INK.paper }}>{t.name}</div>
          <div style={{ ...TS.note, color: col(false, 0.88) }}>{[`${NUM(t.days)} ${t.days === 1 ? "day" : "days"}`, t.events ? `${NUM(t.events)} ${t.events === 1 ? String(t.unit).replace(/s$/, "") : t.unit}` : ""].filter(Boolean).join(" · ")}</div></div>
        <span style={{ ...TS.label, lineHeight: "28px", color: i === 0 ? INK.accentSm : col(false, 0.92), flex: "none", whiteSpace: "nowrap" }}>{`${pct[i]}%`}</span>
      </div></Fade>)}
  </div>;
  const title = <Fade d={100} ko><div style={{ ...TS.title, color: INK.paper }}>{D.aiTitle}</div></Fade>;
  return FMT.two ? <Shell solo side={ring}>{title}{legend}</Shell> : <Shell>{title}{ring}{legend}</Shell>;
}
// When each AI tool joined the year: a lane per tool across the twelve months with a mark for each day it was used,
// the lanes in the order the tools arrived, each in its ring colour. One sweep runs across every lane from the year's
// first day, so a tool's name comes in as the sweep reaches the day it joined.
type CrewRow = { name: string; i: number; note: string; days: number[] };
function FrameCrew(c: FrameCtx) {
  const K = D.crew, W = 326, N = Math.max(1, K.span - 1), T = 1800, on = useLater(450);
  const at = (r: CrewRow) => (c.reduced ? 0 : 450 + Math.round(T * easeAt(r.days.length ? Math.min(...r.days) / N : 0)));
  useEffect(() => { if (c.reduced) return; SND.seq(0, K.rows.map((r: CrewRow, j: number) => [at(r), 0.45 + (0.55 * j) / Math.max(1, K.rows.length - 1), 0]), 0); }, []); // a bell as the sweep reaches each tool's first day, as its name comes in
  return <Shell>
    <Fade d={100} ko><Label>When each tool joined</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{K.title}</div></Fade>
    <div data-ko="1" role="img" aria-label={`Days each AI tool was used across the year: ${K.rows.map((r: CrewRow) => `${r.name}, ${r.note.toLowerCase()}, ${r.days.length} days`).join("; ")}`} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {K.rows.map((r: CrewRow) => <div key={r.name}>
        <Fade d={at(r)} y={8}><div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}><Chip name={r.name} i={r.i} size={24} /><span style={{ ...TS.body, color: INK.paper, flex: 1, minWidth: 0 }}>{r.name}</span><span style={{ ...TS.label, color: col(false, 0.88), whiteSpace: "nowrap" }}>{r.note}</span></div></Fade>
        <div style={{ position: "relative", height: 16 }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: 7.5, height: 1, background: "rgba(244,237,228,0.16)" }} />
          <div style={{ position: "absolute", inset: 0, clipPath: on || c.reduced ? "inset(0 0 0 0)" : "inset(0 100% 0 0)", transition: c.reduced ? "none" : `clip-path ${T}ms ${EASE}` }}>
            <svg width={W} height={16} viewBox={`0 0 ${W} 16`} style={{ display: "block" }}>{r.days.map((d: number) => <rect key={d} x={(d / N) * (W - 2)} y={0} width={2} height={16} rx={1} fill={RING_INK[r.i % RING_INK.length]} />)}</svg>
          </div>
        </div>
      </div>)}
      <div style={{ position: "relative", height: 14 }}>{K.ticks.map(([l, d]: [string, number], k: number) => { const x = (d / N) * W, end = x > W - 24;
        return <span key={k} style={{ ...TS.tick, position: "absolute", top: 0, left: end ? undefined : x, right: end ? 0 : undefined, transform: x === 0 || end ? "none" : "translateX(-50%)", color: col(false, 0.86) }}>{l}</span>; })}</div>
    </div>
    <Fade d={1500} ko><div style={{ ...TS.note, color: col(false, 0.88) }}>{K.sub}</div></Fade>
  </Shell>;
}
// ---------- 10 · Last 30 days: the details only the agents' own detailed logs keep, for every agent over the same
// 30 days (Claude Code keeps its for 30 days by default). What they did, the models, the tokens.
type RecentTool = { name: string; i: number; acts: number; models: [string, number][]; read: number; wrote: number; readShort: string; wroteShort: string };
function Legend(p: { tools: RecentTool[] }) {
  return <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px" }}>{p.tools.map((t: RecentTool) => <span key={t.name} style={{ ...TS.note, display: "inline-flex", alignItems: "center", gap: 8, color: INK.paper }}><Chip name={t.name} i={t.i} size={20} />{t.name}</span>)}</div>;
}
// a kind's bar: its length against the largest kind, split by agent in the ring's colours
function StackBar(p: { per: number[]; ids: number[]; total: number; max: number; d: number }) {
  const on = useLater(p.d); useEffect(() => { SND.bar(p.d, p.total / Math.max(1e-9, p.max)); }, []);
  return <div style={{ height: 12, borderRadius: 6, background: "rgba(244,237,228,0.1)", overflow: "hidden" }}>
    <div style={{ display: "flex", gap: 2, height: 12, width: on ? `${Math.max(2, (p.total / p.max) * 100)}%` : "0%", transition: `width 900ms ${EASE}` }}>
      {p.per.map((v: number, k: number) => (v > 0 ? <div key={k} style={{ flex: `${v} 0 0`, minWidth: 4, borderRadius: 6, background: RING_INK[p.ids[k] % RING_INK.length] }} /> : null))}
    </div></div>;
}
function FrameDid(c: FrameCtx) {
  const R = D.recent, kinds: [string, number, number[]][] = R.kinds.slice(0, 6), max = kinds[0][1], ids = R.tools.map((t: RecentTool) => t.i);
  const doers = R.tools.filter((t: RecentTool) => t.acts > 0);
  return <Shell>
    <Fade d={100} ko><Label>{`${R.label} · What they did`}</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{R.didTitle}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: kinds.length > 4 ? 16 : 24 }}>
      {kinds.map(([l, n, per]: [string, number, number[]], k: number) => <Fade key={l} d={300 + k * BEAT} y={12}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, marginBottom: 8 }}><span style={{ ...TS.body, color: INK.paper }}>{l}</span><span style={{ ...TS.label, color: k === 0 ? INK.accentSm : col(false, 0.92) }}>{NUM(n)}</span></div>
        <StackBar per={per} ids={ids} total={n} max={max} d={500 + k * BEAT} />
      </Fade>)}
    </div>
    <Fade d={1300} ko>{doers.length > 1 ? <Legend tools={doers} /> : null}<div style={{ ...TS.note, color: col(false, 0.88), marginTop: doers.length > 1 ? 12 : 0 }}>{R.didSub}</div></Fade>
  </Shell>;
}
// each agent's models as one bar, its colour fading from its main model to the rest
const MODEL_FADE = [1, 0.55, 0.32];
function ModelBar(p: { shares: number[]; i: number; d: number }) {
  const on = useLater(p.d), fade = MODEL_FADE; useEffect(() => { SND.bar(p.d, 1); }, []);
  return <div style={{ display: "flex", gap: 2, height: 12, width: on ? "100%" : "0%", transition: `width 900ms ${EASE}` }}>
    {p.shares.map((s: number, k: number) => <div key={k} style={{ flex: `${s} 0 0`, minWidth: 6, borderRadius: 6, background: RING_INK[p.i % RING_INK.length], opacity: fade[k] || 0.25 }} />)}</div>;
}
function FrameModels(c: FrameCtx) {
  const R = D.recent, rows = R.tools.filter((t: RecentTool) => R.models.includes(t.name));
  return <Shell>
    <Fade d={100} ko><Label>{`${R.label} · Models`}</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{R.modelsTitle}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: rows.length > 3 ? 20 : 28 }}>
      {rows.map((t: RecentTool, k: number) => <Fade key={t.name} d={300 + k * BEAT} y={12}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}><Chip name={t.name} i={t.i} size={28} /><span style={{ ...TS.body, color: INK.paper }}>{t.name}</span></div>
        <ModelBar shares={t.models.map((m: [string, number]) => m[1])} i={t.i} d={500 + k * BEAT} />
        <div style={{ ...TS.note, color: col(false, 0.88), marginTop: 8, display: "flex", flexWrap: "wrap", columnGap: 16, rowGap: 2 }}>
          {t.models.map(([m, s]: [string, number], j: number) => <span key={m} style={{ display: "inline-flex", alignItems: "center", gap: 7, whiteSpace: "nowrap" }}>
            <span aria-hidden="true" style={{ width: 10, height: 6, borderRadius: 3, background: RING_INK[t.i % RING_INK.length], opacity: MODEL_FADE[j] || 0.25 }} />{`${m} ${s}%`}</span>)}
        </div>
      </Fade>)}
    </div>
    <Fade d={1300} ko><div style={{ ...TS.note, color: col(false, 0.88) }}>{R.modelsSub}</div></Fade>
  </Shell>;
}
// the tokens each agent read, as bars against the one that read the most
function TokenRows(p: { d: number }) {
  const rows = D.recent.tools.filter((t: RecentTool) => t.read > 0), max = Math.max(1, ...rows.map((t: RecentTool) => t.read));
  return <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 16, width: FMT.two ? 326 : undefined }}>
    {rows.map((t: RecentTool, k: number) => <div key={t.name}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}><Chip name={t.name} i={t.i} size={20} /><span style={{ ...TS.body, color: INK.paper, flex: 1 }}>{t.name}</span><span style={{ ...TS.label, color: col(false, 0.92) }}>{t.readShort}</span></div>
      <Bar v={t.read} max={max} color={RING_INK[t.i % RING_INK.length]} d={p.d + k * BEAT} track="rgba(244,237,228,0.1)" pan={FMT.two ? 0.3 : 0} />
    </div>)}
  </div>;
}
// ---------- 8 · Archetype: the second-last frame names the type, one name in two halves (when you build, then what you
// build), each half with the number behind it in the same order
function FrameArchetype(c: FrameCtx) {
  return <Shell solo sideLast>
    <Fade d={100} ko><Label>Your builder type</Label></Fade>
    <div data-ko="1" style={{ ...TS.display, ...fitAll(D.archetype, TS.display, { wrap: 1 }), color: INK.amber }}><div><Scramble text={D.archetype[0]} d={300} dur={1000} /></div><div><Scramble text={D.archetype[1]} d={1500} dur={1100} /></div></div>
    <Fade d={1700} ko><div style={{ display: "grid", gridTemplateColumns: "minmax(120px, max-content) 1fr", columnGap: 16, rowGap: 24, alignItems: "baseline" }}>
      {[D.archetypeStats[1], D.archetypeStats[0]].map(([v, l]: [string, string]) => [<span key={`v${l}`} style={{ ...TS.stat, color: INK.paper }}>{v}</span>, <span key={`l${l}`} style={{ ...TS.body, color: col(false, 0.92) }}><Wb s={l} /></span>])}
    </div></Fade>
  </Shell>;
}
// Card slot: the character card, painted from your data when the page opens. It appears once, on the last frame.
// The front is lenticular, with the tarot fronts' motion (cards/archetype-tarot): view 1, the archetype's tarot scene,
// shows with the card turned a little one way, and view 2, your year's woven ring, the other way. The views cross-fade
// as it turns, the window slides a few pixels against the card, and a glare and a faint holo sheen follow the light.
// Hover or drag turns it; left alone it floats and turns over every few seconds (not under reduced motion); the bars
// under it pick a view; a tap flips it to the back. The front is one canvas using the canvas's own blend modes:
// CSS blending inside a 3D-flipped face is unreliable in Safari.
const CARD_ALT = `${BWD.card.xp} XP. ${BWD.card.moves.map((m: { name: string; text: string; value: string }) => `${m.name}: ${m.text}, ${m.value}`).join(". ")}. Weakness: ${BWD.card.weakness.join(", ")}.`;
const CARD_DESC = `${D.archetype.join(" ")} card. ${CARD_ALT}`;
const LENS = { yaw: 14, maxY: 18, maxX: 9, hold: 5200, turn: 1500, first: 3400 }; // degrees; ms
const VIEW_LABEL = ["Tarot view", "Year ring view"];
const cardViews = (c: CardSlotProps) => (c.live ? c.live.base.length : 1);
const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smoothstep = (x: number) => { const c = clampN(x, 0, 1); return c * c * (3 - 2 * c); };
const HOLO: [number, string][] = [[0.18, "rgba(255,255,255,0)"], [0.32, "rgba(255,120,80,0.55)"], [0.42, "rgba(255,215,100,0.55)"], [0.52, "rgba(70,210,150,0.5)"], [0.62, "rgba(90,160,255,0.55)"], [0.78, "rgba(255,255,255,0)"]];
// The views scaled once to the size a card shows them at (the enlarged card is another size), so a frame copies
// pixels rather than resampling the 2× paintings.
const LENS_SIZED = new WeakMap<LiveCard, Map<number, LiveCard>>();
function sizedFor(L: LiveCard, cw: number): LiveCard {
  let m = LENS_SIZED.get(L); if (!m) { m = new Map(); LENS_SIZED.set(L, m); }
  const hit = m.get(cw); if (hit) return hit;
  const at = (src: HTMLCanvasElement, w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h); const x = c.getContext("2d");
    if (x) { x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); } return c; };
  const k = cw / 720, out = { base: L.base.map((b: HTMLCanvasElement) => at(b, cw, cw * 1008 / 720)), win: L.win.map((b: HTMLCanvasElement) => at(b, 624 * k, 468 * k)) };
  if (m.size > 2) m.clear(); m.set(cw, out); return out;
}
// One frame of the live front, in card units. Each view is laid out whole (its card, then its window slid a few px as the
// card turns, feathered to nothing at its edges so no edge ever shows), and the two cross-fade as wholes, so the window
// and the card around it always mix the same; then the holo band (dodged) and the glare (soft light).
const LENS_TURN = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>(); // view 2 laid out alone while the card turns
function drawLens(cv: HTMLCanvasElement, src: LiveCard, t: number, ry: number, rx: number, gx: number, gy: number) {
  const o = cv.getContext("2d"); if (!o) return; const k = cv.width / 720, w1 = smoothstep((t - 0.25) / 0.5), L = sizedFor(src, cv.width);
  const view = (x: CanvasRenderingContext2D, i: number) => { x.drawImage(L.base[i], 0, 0, 720, 1008); const dx = (i - t) * -5; if (Math.abs(dx) > 0.02) x.drawImage(L.win[i], 48 + dx, 136, 624, 468); };
  o.setTransform(1, 0, 0, 1, 0, 0); o.globalAlpha = 1; o.globalCompositeOperation = "source-over"; o.clearRect(0, 0, cv.width, cv.height);
  o.setTransform(k, 0, 0, k, 0, 0); o.imageSmoothingEnabled = true; o.imageSmoothingQuality = "high";
  o.save(); o.beginPath(); o.roundRect(0, 0, 720, 1008, 32); o.clip();
  if (w1 < 0.998) view(o, 0);
  if (w1 >= 0.998) view(o, 1);
  else if (w1 > 0.002) {
    let c2 = LENS_TURN.get(cv); if (!c2 || c2.width !== cv.width || c2.height !== cv.height) { c2 = document.createElement("canvas"); c2.width = cv.width; c2.height = cv.height; LENS_TURN.set(cv, c2); }
    const x = c2.getContext("2d");
    if (x) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c2.width, c2.height); x.setTransform(k, 0, 0, k, 0, 0); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; view(x, 1);
      o.save(); o.setTransform(1, 0, 0, 1, 0, 0); o.globalAlpha = w1; o.drawImage(c2, 0, 0); o.restore(); }
  }
  // the holo: a rainbow band 2.6× the card, placed against the light like a CSS background (115°, so it runs diagonally)
  const bw = 720 * 2.6, bh = 1008 * 2.6, mx = (720 - bw) * (1 - gx / 100) + bw / 2, my = (1008 - bh) * (1 - gy / 100) + bh / 2;
  const a = (115 * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a), half = (Math.abs(bw * dx) + Math.abs(bh * dy)) / 2;
  const hg = o.createLinearGradient(mx - dx * half, my - dy * half, mx + dx * half, my + dy * half); HOLO.forEach(([s, c]: [number, string]) => hg.addColorStop(s, c));
  o.globalAlpha = 0.22 + Math.min(0.28, (Math.abs(ry) + Math.abs(rx)) / 60); o.globalCompositeOperation = "color-dodge"; o.fillStyle = hg; o.fillRect(0, 0, 720, 1008);
  const lx = (gx / 100) * 720, ly = (gy / 100) * 1008, R = Math.max(Math.hypot(lx, ly), Math.hypot(720 - lx, ly), Math.hypot(lx, 1008 - ly), Math.hypot(720 - lx, 1008 - ly));
  const gg = o.createRadialGradient(lx, ly, 0, lx, ly, R); gg.addColorStop(0, "rgba(255,255,255,0.55)"); gg.addColorStop(0.22, "rgba(255,246,230,0.22)"); gg.addColorStop(0.52, "rgba(255,255,255,0)");
  o.globalAlpha = 1; o.globalCompositeOperation = "soft-light"; o.fillStyle = gg; o.fillRect(0, 0, 720, 1008);
  o.restore(); o.globalCompositeOperation = "source-over"; o.globalAlpha = 1;
}
// The back is glossy plastic: a band of its lit copy shows through this mask, and the band slides a little as the card tilts.
const GLOSS = "linear-gradient(105deg, transparent 36%, rgba(0,0,0,0.4) 44%, #000 48%, rgba(0,0,0,0.36) 51%, transparent 57%, transparent 61%, rgba(0,0,0,0.5) 62.5%, transparent 64%)";
function CardSlot(p: { card: CardSlotProps; w: number; flip?: boolean; lenticular?: boolean; light: boolean; descId?: string; corner?: (turning: boolean) => ReactNode; onFlip?: (back: boolean) => void;
  side?: boolean; pose?: CardPose; still?: boolean /* side: which face shows, when the story keeps it; still: hidden under the enlarged card, so its motion waits */ }) {
  const desc = p.descId || "bw-card-desc"; const reduced = useReduced();
  const live = p.lenticular ? p.card.live : undefined; const n = live ? live.base.length : 1;
  const Y = n > 1 ? LENS.yaw : 0, MY = n > 1 ? LENS.maxY : 8, MX = n > 1 ? LENS.maxX : 8;
  const [own, setOwn] = useState(false); const flipped = p.side !== undefined ? p.side : own; const [press, setPress] = useState(false); const [vi, setVi] = useState(0);
  const [turning, setTurning] = useState(false); const turnT = useRef(0);
  const tiltEl = useRef<HTMLDivElement | null>(null); const cv = useRef<HTMLCanvasElement | null>(null); const gloss = useRef<HTMLDivElement | null>(null);
  // the motion's state lives outside React: one frame loop writes the transform and draws the front
  const s = useRef({ ry: -Y, rx: 0, tRy: -Y, tRx: 0, gx: 50, gy: 30, tGx: 50, tGy: 30, hover: false, drag: false, moved: 0, dragged: false, lastX: 0, lastY: 0,
    next: 0, tw: null as null | { a: number; b: number; t0: number }, press: false, flipped: false, vi: 0, drawn: "" }).current;
  s.press = press; s.flipped = flipped;
  const h = Math.round(p.w * 1008 / 720);
  useEffect(() => () => window.clearTimeout(turnT.current), []);
  // a layout effect, and its first frame drawn at once: the card shows again (after the enlarged one closes) already at
  // the view and tilt it's handed, never for a frame at the one it was hidden at
  useLayoutEffect(() => {
    if (p.still) return undefined;
    let raf = 0, last = performance.now(); const t0 = last; s.next = last + LENS.first;
    // the card arrives (or changes, or comes back from being enlarged) at the view it was left on: view 1 the first time
    if (!s.hover && !s.drag) { const r = p.pose ? clampN(p.pose.ry, -Y, Y) : -Y; s.ry = r; s.tRy = Y ? (r > 0 ? Y : -Y) : 0; s.tw = null; }
    // the canvas at the size it is shown: the story's stage scales the card to fit the screen, so measure it (by height,
    // which the turn barely changes; again now and then, as the frame settles or the window changes), at up to 2× the
    // pixels and never past the painted views
    const el = cv.current; let fr = 0;
    const size = () => { if (!el || !live) return; const k = Math.max(1, el.getBoundingClientRect().height / Math.max(1, el.offsetHeight)), d = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.min(live.base[0].width, Math.round(p.w * d * k)); if (Math.abs(cw - el.width) > 2) { el.width = cw; el.height = Math.round((cw * 1008) / 720); } };
    size();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000), time = (now - t0) / 1000; last = now; if (++fr % 30 === 0) size();
      // left alone, it turns to the other view every few seconds, easing over LENS.turn
      if (Y && !reduced && !s.hover && !s.drag && !s.flipped && now > s.next) { s.tw = { a: s.tRy, b: s.tRy > 0 ? -Y : Y, t0: now }; s.next = now + LENS.turn + LENS.hold; }
      if (s.tw) { const q = Math.min(1, (now - s.tw.t0) / LENS.turn); s.tRy = s.tw.a + (s.tw.b - s.tw.a) * smoothstep(q); if (q >= 1) s.tw = null; }
      const f = 1 - Math.exp(-dt * (reduced ? 60 : 9)), fl = 1 - Math.exp(-dt * 12);
      s.ry += (s.tRy - s.ry) * f; s.rx += (s.tRx - s.rx) * f; s.gx += (s.tGx - s.gx) * fl; s.gy += (s.tGy - s.gy) * fl; if (p.pose) p.pose.ry = s.ry;
      const idle = !reduced && !s.drag && !s.hover; // and it floats: a little sway and lift
      const ry = s.ry + (idle ? Math.sin(time * 0.9) * 2.2 : 0), rx = s.rx + (idle ? Math.sin(time * 0.7 + 1) * 1.6 : 0), lift = reduced ? 0 : Math.sin(time * 1.1) * 6 * (p.w / 430);
      if (tiltEl.current) tiltEl.current.style.transform = `translate3d(0,${lift.toFixed(2)}px,0) scale(${s.press ? 0.96 : 1}) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      if (gloss.current) { const m = `${(50 + ry * 1.25).toFixed(1)}% 0`; gloss.current.style.setProperty("mask-position", m); gloss.current.style.setProperty("-webkit-mask-position", m); }
      const t = Y ? clampN((ry + Y) / (2 * Y), 0, 1) : 0, v = t < 0.5 ? 0 : 1;
      if (v !== s.vi) { s.vi = v; setVi(v); }
      if (live && el && !s.flipped) { // drawn only when something moved (under reduced motion, only on input)
        const gx = s.hover ? s.gx : clampN(50 + (ry / LENS.maxY) * 48, 0, 100), gy = s.hover ? s.gy : clampN(30 - (rx / LENS.maxX) * 30 + (reduced ? 0 : Math.sin(time * 0.6) * 4), 0, 100);
        const key = `${el.width}|${t.toFixed(3)}|${ry.toFixed(2)}|${rx.toFixed(2)}|${gx.toFixed(1)}|${gy.toFixed(1)}`;
        if (key !== s.drawn) { s.drawn = key; drawLens(el, live, t, ry, rx, gx, gy); }
      } else s.drawn = "";
      raf = requestAnimationFrame(tick);
    };
    tick(performance.now()); return () => cancelAnimationFrame(raf);
  }, [live, p.w, h, reduced, Y, p.still]);
  const toView = (i: number, hold: number) => { s.tw = null; s.tRy = i ? Y : -Y; s.tRx = 0; s.next = performance.now() + hold; };
  const settle = () => toView(s.ry > 0 ? 1 : 0, 1800); // let go between views: back to the nearer one
  type PE = { pointerType: string; currentTarget: HTMLDivElement; clientX: number; clientY: number };
  const onMove = (e: PE) => {
    const r = e.currentTarget.getBoundingClientRect(), px = clampN((e.clientX - r.left) / r.width, 0, 1), py = clampN((e.clientY - r.top) / r.height, 0, 1);
    if (e.pointerType === "mouse") { s.hover = true; s.tw = null; s.tGx = px * 100; s.tGy = py * 100; s.tRy = (px - 0.5) * 2 * MY; s.tRx = -(py - 0.5) * 2 * MX * 0.7; return; }
    if (!s.drag) return; // a finger or pen turns it by dragging
    const dx = e.clientX - s.lastX, dy = e.clientY - s.lastY; s.lastX = e.clientX; s.lastY = e.clientY; s.moved += Math.abs(dx) + Math.abs(dy);
    s.tRy = clampN(s.tRy + dx * 0.3, -MY, MY); s.tRx = clampN(s.tRx - dy * 0.2, -MX, MX);
  };
  const face: CSSProperties = { position: "absolute", inset: 0, backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" };
  const Tag = (p.flip ? "button" : "div") as "button";
  const flip = (to: boolean) => { setOwn(to); SND.flip(to); if (p.onFlip) p.onFlip(to); s.next = performance.now() + LENS.hold; setTurning(true); window.clearTimeout(turnT.current); turnT.current = window.setTimeout(() => setTurning(false), 480); };
  return <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: n > 1 ? 6 : 16 }}>
    <div data-card-slot="1" style={{ perspective: 900, filter: p.light ? "drop-shadow(0 0 0.75px rgba(26,26,31,0.55)) drop-shadow(0 24px 32px rgba(26,26,31,0.24))" : "drop-shadow(0 24px 32px rgba(0,0,0,0.4))" /* light paper bodies (G3 Fade) need a hairline edge on the riso-paper scene */ }}>
      {/* the tilt (pointer, drag or the idle float) turns the card and its corner control together; the flip turns only the faces */}
      <div ref={tiltEl} onPointerMove={onMove}
        onPointerDown={(e: PE) => { if (e.pointerType === "mouse") return; s.drag = true; s.moved = 0; s.dragged = false; s.lastX = e.clientX; s.lastY = e.clientY; s.tw = null; }}
        onPointerUp={() => { if (!s.drag) return; s.drag = false; s.dragged = s.moved > 8; settle(); }}
        onPointerCancel={() => { if (!s.drag) return; s.drag = false; settle(); }}
        onPointerLeave={(e: PE) => { setPress(false); if (e.pointerType === "mouse" && s.hover) { s.hover = false; settle(); } }}
        style={{ position: "relative", width: p.w, height: h, transformStyle: "preserve-3d", touchAction: n > 1 ? "none" : undefined }}>
        <Tag data-interactive="1" data-ko="1" {...(p.flip ? { "aria-label": flipped ? "Show card front" : "Flip card to the back", "aria-describedby": desc } : { role: "img", "aria-label": CARD_DESC })}
          onPointerDown={() => setPress(true)} onPointerUp={() => setPress(false)}
          onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); if (s.dragged) { s.dragged = false; return; } if (p.flip) flip(!flipped); }}
          style={{ all: "unset", display: "block", cursor: p.flip ? "pointer" : "default", position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: `rotateY(${flipped ? 180 : 0}deg)`, transition: `transform 600ms ${EASE}` }}>
          <div style={face}>{live ? <canvas ref={cv} aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
            : p.card.front ? p.card.renderImg(p.card.front, `${D.archetype.join(" ")} card, front`) : null}</div>
          <div style={{ ...face, transform: "rotateY(180deg)" }}>{p.card.renderImg(p.card.back, `Card back: ${D.name}'s ${D.year} stats`)}
            {p.card.backLit ? <div ref={gloss} aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", WebkitMaskImage: GLOSS, maskImage: GLOSS, WebkitMaskSize: "300% 100%", maskSize: "300% 100%", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", WebkitMaskPosition: "50% 0", maskPosition: "50% 0" }}>{p.card.renderImg(p.card.backLit, "")}</div> : null}</div>
        </Tag>
        {/* the corner control sits on the card's corner, a little in front of it, so it moves with the card (and a touch more) */}
        {p.corner ? <div style={{ position: "absolute", top: -13, right: -13, transform: "translateZ(24px)" }}>{p.corner(turning)}</div> : null}
      </div>{p.flip ? <span id={desc} hidden>{CARD_DESC}</span> : null}
    </div>
    {/* the views' bars, which also pick a view (and bring the front round) */}
    {n > 1 ? <div data-interactive="1" style={{ display: "flex", gap: 4 }}>{VIEW_LABEL.slice(0, n).map((lab: string, i: number) => <button key={lab} aria-label={lab} aria-pressed={vi === i}
      onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); if (flipped) flip(false); toView(i, LENS.hold * 2); }} style={{ all: "unset", cursor: "pointer", padding: "10px 2px" }}>
      <span style={{ display: "block", width: 24, height: 4, borderRadius: 2, background: i === vi ? fg(p.light) : col(p.light, 0.24), transition: "background 160ms" }} /></button>)}</div> : null}
  </div>;
}
// ---------- 9 · Card (expand / share / save / replay)
// The card is the keepsake, so the frame ends on actions. Share and Save each offer the card's front, or its back under
// the builder's name: images painted from the story's data with the link to make your own printed on them, so it travels
// with the picture wherever it's posted. The corner button lifts the card to fill the window over a blur of everything else.
const REPO_URL = "https://github.com/ac14choudhary/Builder-wrapped-skill";
const REPO_SHOW = "github.com/ac14choudhary/Builder-wrapped-skill";
const CAPTION = `${D.share}\nMake your own: ${REPO_URL}`;
const MODAL = { current: null as null | (() => void) }; // an open sheet or the enlarged card: Escape closes it and the story's keys wait
const ICON: Record<string, string> = {
  share: "M8 9.5V2.2M5.2 5 8 2.2 10.8 5M3.5 8.5V13h9V8.5",
  save: "M8 2.2v7.5M5.2 6.9 8 9.7l2.8-2.8M3.5 13h9",
  replay: "M3.3 8a4.7 4.7 0 1 0 1.4-3.3M3.3 2.6v2.8h2.8",
  expand: "M9.6 2.6h3.8v3.8M13.4 2.6 9.3 6.7M6.4 13.4H2.6V9.6M2.6 13.4l4.1-4.1",
  close: "M4 4l8 8M12 4l-8 8",
  copy: "M5.6 5.6V3.4c0-.5.4-.9.9-.9h6.1c.5 0 .9.4.9.9v6.1c0 .5-.4.9-.9.9h-2.2M3.4 5.6h6.1c.5 0 .9.4.9.9v6.1c0 .5-.4.9-.9.9H3.4a.9.9 0 0 1-.9-.9V6.5c0-.5.4-.9.9-.9z",
  check: "M3.6 8.3 6.6 11.2 12.4 5",
  link: "M6.9 9.1l2.2-2.2M7.6 4.4l.9-.9a2.5 2.5 0 0 1 3.5 3.5l-.9.9M8.4 11.6l-.9.9A2.5 2.5 0 0 1 4 9l.9-.9",
};
function Icon(p: { d: string; size?: number }) {
  const s = p.size || 16;
  return <svg width={s} height={s} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: "none", display: "block" }}><path d={ICON[p.d]} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
// Tab stays inside an open sheet or the enlarged card
function trapTab(root: HTMLElement | null, e: { key: string; shiftKey: boolean; preventDefault: () => void }) {
  if (e.key !== "Tab" || !root) return;
  const f = Array.from(root.querySelectorAll("button:not([disabled])")) as HTMLElement[]; if (!f.length) return;
  const i = f.indexOf(document.activeElement as HTMLElement); e.preventDefault();
  f[e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length].focus();
}
// ---------- 9 · Your year ring: the card's second view, taken apart right before the card is handed over. card-tarot.js
// draws it (the card's own function), part by part: the days clockwise from your first day, the weekdays woven round,
// your hours at the core, and last the shape your type gives it (a lean toward your hours, a lobe per surface or AI tool,
// longer weekend spokes, an even pace), so it starts round and plain and turns into yours. A hairline guide lights the
// part being drawn and fades when the next begins; each part's row comes in with it.
type RingInk = { day: string; end: string; strands: string[]; core: string[]; peak: string; dot: string; rule: string };
type TarotApi = { ring: (o: CanvasRenderingContext2D, d: unknown, p?: Record<string, number>) => void; ringCenter: (d: unknown) => number[]; ringShape: (d: unknown, m: number) => (a: number) => number; RING: Record<string, RingInk>; RING_GEOM: { R0: number; Rb: number; core: number; reach: number } };
const TAROT = (window as unknown as { CardTarot?: TarotApi }).CardTarot;
const RING_ON = !!(TAROT && TAROT.ring && /^tarot-/.test(String((BWD.card.art || [])[0] || "")) && (BWD.card.days || []).length > 0);
// the card's data for its painter: where the year starts, and the lobes (a Shapeshifter's surfaces, a Maestro's AI tools)
const ringData = () => ({ ...BWD.card, from: D.from, lobes: BWD.card.id === "shapeshifter" ? D.surfaces.length : BWD.card.id === "maestro" ? (D.aiTools || []).length : 0 });
// each part's [start, length] in ms from the frame's mount; each row, with its guide, comes in as its part starts
const RING_T: Record<string, number[]> = { line: [300, 500], spokes: [500, 1900], braid: [2700, 2000], core: [5000, 700], hours: [5400, 1100], shape: [6800, 1300] };
const RING_ROWS = [500, 2700, 5000, 6800], RING_DONE = 8500;
const MON3 = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
function ringRows(ink: RingInk): { k: string; text: string; mark: string; hollow?: boolean }[] {
  const r = BWD.card.rhythm, n = ringData().lobes, lobes = n >= 3 ? Math.min(6, n) : 0, maestro = BWD.card.id === "maestro";
  const lean = r === "midnight" ? "Leans toward midnight, like your hours." : r === "sunrise" ? "Leans toward morning, like your hours." : r === "weekend" ? "Weekend spokes run longer." : "Even spokes, even braid: a steady pace.";
  const lobe = !lobes ? "" : n > 6 ? `${lobes} lobes, for your many ${maestro ? "AI tools" : "surfaces"}.` : `${lobes} lobes, one per ${maestro ? "AI tool" : "surface"}.`;
  return [
    { k: "Days", text: "A spoke for every day. Longer, more commits.", mark: ink.day },
    { k: "Weekdays", text: "A strand for each weekday. Thicker, more commits.", mark: ink.strands[0] },
    { k: "Hours", text: LOCAL ? NB(`A bar for each hour. Longest at ${HOUR_FULL(D.peakHour)}, your peak.`) : "A bar for each hour of your commits here. Too few to draw.", mark: ink.peak },
    { k: "Shape", text: lobe ? `${lean.replace(/, like your hours\.$|: a steady pace\.$/, ".")} ${lobe}` : lean, mark: ink.day, hollow: true },
  ];
}
function RingBuild(p: { size: number; reduced: boolean; onStep?: (k: number) => void; focus: number; done: boolean }) {
  const T = TAROT as TarotApi, d = useRef(ringData()).current, G = T.RING_GEOM, [rx, ry] = T.ringCenter(d);
  const cv = useRef<HTMLCanvasElement | null>(null); const [step, setStep] = useState(-1);
  const focus = useRef(p.focus), done = useRef(p.done), paint = useRef<(() => void) | null>(null); focus.current = p.focus; done.current = p.done;
  const S = p.size, C = S / 2, top = 24, s = (C - top / 2) / G.reach, cy = C + top / 2; // the start label sits above the ring's reach
  useEffect(() => {
    const c = cv.current, o = c ? c.getContext("2d") : null; if (!c || !o) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1); c.width = Math.round(S * dpr); c.height = Math.round(S * dpr);
    const gc = document.createElement("canvas"); gc.width = c.width; gc.height = c.height; const g = gc.getContext("2d"); // the rest of the ring, to fade under a picked part
    const t0 = performance.now(); let raf = 0, last = "", st = -2; const q: Record<string, number> = {};
    const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const part = (k: string, t: number) => { const [a, len] = RING_T[k]; return p.reduced ? (t >= a ? 1 : 0) : ease(clampN((t - a) / len, 0, 1)); };
    const at = (x: CanvasRenderingContext2D) => x.setTransform(dpr * s, 0, 0, dpr * s, dpr * (C - rx * s), dpr * (cy - ry * s));
    const draw = () => { const f = focus.current; o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, c.width, c.height);
      if (f < 0 || f > 2 || !g) { at(o); T.ring(o, d, q); return; } // nothing picked, or Shape: the whole ring
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, gc.width, gc.height); at(g); T.ring(g, d, q);
      o.globalAlpha = 0.2; o.drawImage(gc, 0, 0); o.globalAlpha = 1;
      const z = { line: 0, spokes: 0, braid: 0, core: 0, hours: 0, shape: q.shape };
      at(o); T.ring(o, d, f === 0 ? { ...z, line: q.line, spokes: q.spokes } : f === 1 ? { ...z, braid: q.braid } : { ...z, core: q.core, hours: q.hours }); };
    Object.keys(RING_T).forEach((k: string) => { q[k] = part(k, 0); }); paint.current = draw;
    const tick = (now: number) => {
      const t = done.current ? RING_DONE + 100 : now - t0; Object.keys(RING_T).forEach((k: string) => { q[k] = part(k, t); }); // a picked part finishes the build at once
      const key = Object.keys(q).map((k: string) => q[k].toFixed(3)).join() + focus.current;
      if (key !== last) { last = key; draw(); }
      const k = t >= RING_DONE ? 4 : RING_ROWS.filter((a: number) => t >= a).length - 1; if (k !== st) { st = k; setStep(k); if (p.onStep) p.onStep(k); }
      if (t < RING_DONE + 60) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick); return () => { cancelAnimationFrame(raf); paint.current = null; };
  }, [S, p.reduced]);
  useEffect(() => { if (paint.current) paint.current(); }, [p.focus]);
  const gk = p.focus >= 0 ? p.focus : step, guide = (k: number): CSSProperties => ({ opacity: gk === k ? 1 : 0, transition: `opacity 420ms ${EASE}` });
  // a guide on the ring's own shape: a radius bent as the ring bends it (round while it builds, the type's own once shaped)
  const outline = (R: number, m: number) => { const f = T.ringShape(d, m); let z = ""; for (let k = 0; k <= 240; k++) { const a = -Math.PI / 2 + (k / 240) * 2 * Math.PI, r = R * f(a) * s; z += `${k ? "L" : "M"}${(C + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`; } return z; };
  const shaped = p.done || step >= 3 ? 1 : 0;
  const ink = "rgba(26,26,31,0.42)", from = new Date(`${D.from}T12:00:00`), start = isNaN(from.getTime()) ? "" : `START · ${MON3[from.getMonth()]} ${from.getDate()}`;
  const ra = (G.reach - 6) * s, a0 = -Math.PI / 2, a1 = a0 + 0.42, at = (a: number, r: number) => [C + Math.cos(a) * r, cy + Math.sin(a) * r];
  const [x0, y0] = at(a0 + 0.03, ra), [x1, y1] = at(a1, ra), dir = [-Math.sin(a1), Math.cos(a1)], nrm = [Math.cos(a1), Math.sin(a1)]; // the clockwise arrow, near twelve
  const head = `M${(x1 - dir[0] * 6 + nrm[0] * 3.5).toFixed(1)} ${(y1 - dir[1] * 6 + nrm[1] * 3.5).toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}L${(x1 - dir[0] * 6 - nrm[0] * 3.5).toFixed(1)} ${(y1 - dir[1] * 6 - nrm[1] * 3.5).toFixed(1)}`;
  const T9 = { fontFamily: F_MONO, fontWeight: 500, fontSize: 12, letterSpacing: "0.08em" }; // TS.tick, for SVG text
  return <div data-ko="1" role="img" aria-label={`Your year ring: a spoke for each of your ${NUM(D.activeDays)} days, a strand for each weekday, and a bar for each hour, longest at ${HOUR_FULL(D.peakHour)}.`} style={{ position: "relative", width: S, height: S, flex: "none", alignSelf: "center" }}>
    <canvas ref={cv} style={{ position: "absolute", inset: 0, width: S, height: S }} />
    <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      <g style={guide(0)} fill="none" stroke={ink} strokeWidth={1}><path d={`M${C} ${cy - G.core * s}V${cy - ra}`} strokeDasharray="3 4" /><path d={`M${x0.toFixed(1)} ${y0.toFixed(1)}A${ra.toFixed(1)} ${ra.toFixed(1)} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`} /><path d={head} /></g>
      <g style={guide(1)} fill="none" stroke={ink} strokeWidth={1} strokeDasharray="3 4"><path d={outline(G.Rb, shaped) + "Z"} /></g>
      <g style={guide(2)} fill="none" stroke={ink} strokeWidth={1} strokeDasharray="3 4"><circle cx={C} cy={cy} r={G.core * s} /></g>
      <g style={guide(3)} fill="none">{/* the shape, traced clockwise from twelve along the ring's own line */}
        <path d={outline(G.R0 - 3, 1)} stroke="rgba(26,26,31,0.62)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" style={{ strokeDashoffset: gk === 3 ? 0 : 1, transition: p.reduced ? "none" : `stroke-dashoffset 1200ms ${EASE}` }} /></g>
      {start ? <text x={C} y={top - 8} textAnchor="middle" style={{ ...T9, fill: "rgba(26,26,31,0.86)", opacity: step >= 0 ? 1 : 0, transition: `opacity 420ms ${EASE}` }}>{start}</text> : null}
    </svg>
  </div>;
}
function FrameRing(c: FrameCtx) {
  const T = TAROT as TarotApi, ink = T.RING[BWD.card.rhythm] || T.RING.weekend, rows = ringRows(ink);
  const [step, setStep] = useState(-1), [sel, setSel] = useState(-1), [hov, setHov] = useState(-1), on = sel >= 0 ? sel : clampN(step, 0, 3);
  // Square and wide set it in the middle of the stage, under the headline, with the parts to pick at the bottom: the
  // ring takes the height the two leave (the stage is 764 tall in both), with room kept for a caption on two lines.
  // The phone keeps its one column.
  const size = FMT.two ? Math.min(440, FMT.h - 324) : clampN(FMT.h - 476, 260, 360);
  const pick = (i: number) => { setSel(i); c.hold(); };
  useEffect(() => { if (!c.reduced) SND.ring(Object.keys(RING_T).map((k: string) => RING_T[k]), RING_DONE); }, []); // a swell for each part as it draws
  const head = <Fade d={100} ko><Label light>Your card’s second view</Label><div style={{ ...TS.title, color: INK.riso, marginTop: 16 }}>Your year, woven into one ring.</div></Fade>;
  const key = <Fade d={RING_ROWS[0]} y={12} ko>
    <div role="group" aria-label="The ring’s four parts" style={{ display: "flex", columnGap: 18, boxShadow: "inset 0 -1px 0 rgba(26,26,31,0.16)", ...(FMT.two ? { width: "fit-content", margin: "0 auto" } : {}) }}>
      {rows.map((r: { k: string; mark: string; hollow?: boolean }, i: number) => <button key={r.k} data-interactive="1" aria-pressed={i === on} title={`Show the ${r.k.toLowerCase()}`}
        onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); pick(i); }} onPointerEnter={() => setHov(i)} onPointerLeave={() => setHov(-1)}
        style={{ all: "unset", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, padding: "10px 0 9px", boxShadow: `inset 0 -2px 0 ${i === on ? INK.riso : "transparent"}`, transition: `box-shadow 300ms ${EASE}` }}>
        <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, flex: "none", boxSizing: "border-box", border: `1.5px solid ${r.mark}`, background: step >= i && !r.hollow ? r.mark : "transparent", transition: `background 360ms ${EASE}` }} />
        <span style={{ ...TS.tick, color: col(true, i === on || i === hov ? 1 : 0.8) }}>{r.k}</span></button>)}
    </div>
    <div aria-live={sel >= 0 ? "polite" : undefined} style={{ display: "grid", marginTop: 14 }}>{/* one caption at a time, all in one cell so nothing moves */}
      {rows.map((r: { k: string; text: string }, i: number) => <div key={r.k} aria-hidden={i !== on} style={{ gridArea: "1 / 1", ...TS.body, color: col(true, 0.88), opacity: i === on ? 1 : 0, transform: `translateY(${i === on ? 0 : i < on ? -6 : 6}px)`, transition: `opacity 320ms ${EASE}, transform 320ms ${EASE}` }}>{r.text}</div>)}
    </div></Fade>;
  const ring = <RingBuild size={size} reduced={c.reduced} onStep={setStep} focus={sel} done={sel >= 0} />;
  return <Shell center>{head}{ring}{key}</Shell>; // centre only acts in square and wide
}
function FrameCard(c: FrameCtx) {
  const [toast, setToast] = useState(""); const [sheet, setSheet] = useState<null | "share" | "save">(null);
  const set = useShareSet(c.card); const slot = useRef<HTMLDivElement | null>(null); const tid = useRef(0);
  const say = (s: string) => { setToast(s); window.clearTimeout(tid.current); tid.current = window.setTimeout(() => setToast(""), 2600); };
  const expand = () => { const el = slot.current && slot.current.querySelector("[data-card-slot]"); if (el) c.expand(el.getBoundingClientRect()); };
  return <>
    <Shell center>
      <Fade d={100} ko><Label light>{`That’s a wrap · ${D.year}`}</Label><div style={{ ...TS.lead, color: INK.riso, marginTop: 16 }}>{cardViews(c.card) > 1 ? "Tilt for two views. Tap to flip." : "Tap to flip."}</div></Fade>
      <Fade d={300} y={48} style={{ alignSelf: "center" }}><div ref={slot} style={{ opacity: c.focused ? 0 : 1 }}>
        <CardSlot card={c.card} w={FMT.two ? 272 : 256} light flip lenticular side={c.back} onFlip={c.setBack} pose={c.pose} still={c.focused} corner={(turning: boolean) => <CornerBtn label="Expand the card" on={expand} hide={turning} />} />
      </div></Fade>
      <Fade d={800} ko><div style={{ display: "flex", gap: 8, width: FMT.two ? 326 : undefined }}>
        <PressBtn label="Share" icon="share" on={() => setSheet("share")} primary grow={1.5} />
        <PressBtn label="Save" icon="save" on={() => setSheet("save")} />
        <IconBtn icon="replay" label="Replay the story" on={c.replay} /></div>
        <div role="status" style={{ ...TS.label, color: "rgba(26,26,31,0.8)", height: 16, marginTop: 16 }}>{toast}</div></Fade>
    </Shell>
    {sheet ? <ShareSheet mode={sheet} set={set} reduced={c.reduced} say={say} onClose={() => setSheet(null)} /> : null}
  </>;
}
function PressBtn(p: { label: string; on: () => void; primary?: boolean; icon?: string; grow?: number }) {
  const [press, setPress] = useState(false); const [hover, setHover] = useState(false);
  return <button data-interactive="1" onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); p.on(); }} onPointerDown={() => setPress(true)} onPointerUp={() => setPress(false)} onPointerEnter={() => setHover(true)} onPointerLeave={() => { setPress(false); setHover(false); }}
    style={{ ...TS.label, flex: p.grow || 1, minWidth: 0, height: 48, borderRadius: 24, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, border: "none", boxShadow: p.primary ? "inset 0 0 0 1px rgba(26,26,31,0.12), 0 1px 2px rgba(26,26,31,0.08), 0 8px 20px -6px rgba(26,26,31,0.24)" : "inset 0 0 0 1px rgba(26,26,31,0.2)", background: p.primary ? (hover ? "#FFFFFF" : "#FBF8F2") : (hover ? "rgba(26,26,31,0.05)" : "transparent"), color: INK.riso, cursor: "pointer", transform: press ? "scale(0.96)" : "scale(1)", transition: `transform 160ms ${EASE}, background 160ms` }}>{p.icon ? <Icon d={p.icon} /> : null}{p.label}</button>;
}
function IconBtn(p: { icon: string; label: string; on: () => void; size?: number; raised?: boolean; style?: CSSProperties }) {
  const [press, setPress] = useState(false); const [hover, setHover] = useState(false); const s = p.size || 48;
  return <button data-interactive="1" aria-label={p.label} title={p.label} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); p.on(); }} onPointerDown={() => setPress(true)} onPointerUp={() => setPress(false)} onPointerEnter={() => setHover(true)} onPointerLeave={() => { setPress(false); setHover(false); }}
    style={{ all: "unset", boxSizing: "border-box", width: s, height: s, flex: "none", borderRadius: s / 2, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: INK.riso,
      background: p.raised ? (hover ? "#FFFFFF" : "#F7F2EA") : (hover ? "rgba(26,26,31,0.05)" : "transparent"),
      boxShadow: p.raised ? "inset 0 0 0 1px rgba(26,26,31,0.14), 0 6px 16px rgba(26,26,31,0.2)" : "inset 0 0 0 1px rgba(26,26,31,0.2)",
      transform: press ? "scale(0.94)" : "scale(1)", transition: `transform 160ms ${EASE}, background 160ms`, ...p.style }}><Icon d={p.icon} /></button>;
}
function CornerBtn(p: { label: string; on: () => void; hide?: boolean }) {
  const [press, setPress] = useState(false); const [hover, setHover] = useState(false);
  return <button data-interactive="1" aria-label={p.label} title={p.label} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); p.on(); }}
    onPointerDown={(e: { stopPropagation: () => void }) => { e.stopPropagation(); setPress(true); }} onPointerUp={() => setPress(false)} onPointerEnter={() => setHover(true)} onPointerLeave={() => { setPress(false); setHover(false); }}
    style={{ all: "unset", boxSizing: "border-box", width: 28, height: 28, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#F7F2EA",
      background: hover ? "rgba(26,26,31,0.94)" : "rgba(26,26,31,0.74)", boxShadow: "inset 0 0 0 1px rgba(244,237,228,0.2), 0 4px 12px rgba(26,26,31,0.22)",
      opacity: p.hide ? 0 : 1, pointerEvents: p.hide ? "none" : "auto", transform: `scale(${press ? 1.06 : hover ? 1.18 : 1})`, transition: `transform 240ms ${EASE}, background 160ms, opacity 180ms linear` }}><Icon d="expand" size={14} /></button>;
}
// ---- Share images, painted on canvas from the story's data (no page capture, so they look the same in every browser)
type ShareImg = { name: string; url: string; file: File | null };
type ShareSet = { card: ShareImg; back: ShareImg };
type Glow3 = { c: number[]; x: number; y: number; r: number; a: number };
type Painter = { g: CanvasRenderingContext2D; ops: (() => void)[]; ko: number[][] };
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const PSANS = (w: number, px: number) => `${w} ${px}px ${F_SANS}`;
const PMONO = (px: number) => `500 ${px}px ${F_MONO}`;
function painter(W: number, H: number): [HTMLCanvasElement, Painter] {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  return [cv, { g: cv.getContext("2d") as CanvasRenderingContext2D, ops: [], ko: [] }];
}
// The share images' field: fine square dots on a grid, one Bayer threshold per cell, each glow's colour kept at `ink` of
// its strength over the ground. Near the words and the card the field thins and pales, as the story's field does near its
// words (to KO_V of its tone, KO_TONE of its colour, eased over `ramp` px): the words sit inside the field, with no hole
// or panel cut around them and no scrim behind them.
type ShareFx = { pitch: number; dot: number; ink: number; ramp: number };
const SHARE_KO_V = 0.18, SHARE_KO_TONE = 0.4, SHARE_STEPS = 6;
function ditherField(P: Painter, W: number, H: number, base: number[], glows: Glow3[], fx: ShareFx) {
  const { pitch, dot, ink, ramp } = fx, o = (pitch - dot) / 2, paths = glows.map(() => Array.from({ length: SHARE_STEPS + 1 }, () => new Path2D()));
  for (let j = 0, y = 0; y < H; j++, y += pitch) for (let i = 0, x = 0; x < W; i++, x += pitch) {
    const cx = x + pitch / 2, cy = y + pitch / 2; let near = 1;
    for (const k of P.ko) {
      const dx = Math.max(k[0] - cx, 0, cx - k[0] - k[2]), dy = Math.max(k[1] - cy, 0, cy - k[1] - k[3]); if (dx >= ramp || dy >= ramp) continue;
      const t = Math.min(1, Math.hypot(dx, dy) / ramp); near = Math.min(near, t * t * (3 - 2 * t)); if (near <= 0) break;
    }
    let v = 0, c = -1;
    glows.forEach((gl: Glow3, n: number) => { const dx = (cx - gl.x) / gl.r, dy = (cy - gl.y) / gl.r, e = gl.a * Math.exp(-2.4 * (dx * dx + dy * dy)); if (e > v) { v = e; c = n; } });
    if (c >= 0 && v * (SHARE_KO_V + (1 - SHARE_KO_V) * near) > (BAYER4[(j % 4) * 4 + (i % 4)] + 0.5) / 16) paths[c][Math.round(near * SHARE_STEPS)].rect(x + o, y + o, dot, dot);
  }
  glows.forEach((gl: Glow3, n: number) => paths[n].forEach((path: Path2D, q: number) => { const k = ink * (SHARE_KO_TONE + (1 - SHARE_KO_TONE) * (q / SHARE_STEPS));
    P.g.fillStyle = `rgb(${gl.c.map((v: number, m: number) => Math.round(base[m] + (v - base[m]) * k)).join(",")})`; P.g.fill(path); }));
}
// One line at baseline y, with its clearing. Mono labels are spaced by hand: canvas letter-spacing isn't in every browser yet.
function put(P: Painter, s: string, x: number, y: number, font: string, px: number, color: string, o: { ls?: number; right?: boolean; pad?: number } = {}): number {
  const g = P.g; g.font = font; const ls = (o.ls || 0) * px; const chars = Array.from(s);
  const w = ls ? chars.reduce((a: number, ch: string) => a + g.measureText(ch).width, 0) + ls * Math.max(0, chars.length - 1) : g.measureText(s).width;
  const x0 = o.right ? x - w : x; const pad = o.pad == null ? Math.max(14, px * 0.4) : o.pad;
  P.ko.push([x0 - pad, y - px * 0.92 - pad, w + pad * 2, px * 1.18 + pad * 2]);
  P.ops.push(() => { g.font = font; g.fillStyle = color; g.textBaseline = "alphabetic"; g.textAlign = "left";
    if (!ls) { g.fillText(s, x0, y); return; } let xx = x0; for (const ch of chars) { g.fillText(ch, xx, y); xx += g.measureText(ch).width + ls; } });
  return w;
}
function brandGlyph(P: Painter, x: number, y: number, size: number, rgb: string) { // the chrome's 3×3 Bayer mark
  const order = [0, 5, 2, 7, 4, 1, 3, 8, 6]; const q = size / 11;
  P.ko.push([x - 14, y - 14, size + 28, size + 28]);
  P.ops.push(() => order.forEach((o: number, k: number) => { P.g.fillStyle = o === 4 ? INK.ember : `rgba(${rgb},${0.35 + o * 0.08})`; P.g.fillRect(x + (k % 3) * 4 * q, y + Math.floor(k / 3) * 4 * q, 3 * q, 3 * q); }));
}
function drawCard(P: Painter, img: CanvasImageSource, x: number, y: number, w: number, light: boolean, rot = 0) {
  const h = w * 1008 / 720; const pad = 36;
  P.ko.push([x - pad, y - pad, w + pad * 2, h + pad * 2 + 24]);
  P.ops.push(() => { const g = P.g; g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(rot);
    if (light) { g.shadowColor = "rgba(26,26,31,0.5)"; g.shadowBlur = 3; g.drawImage(img, -w / 2, -h / 2, w, h); }
    g.shadowColor = light ? "rgba(26,26,31,0.24)" : "rgba(0,0,0,0.55)"; g.shadowBlur = 72; g.shadowOffsetY = 32; g.drawImage(img, -w / 2, -h / 2, w, h); g.restore(); });
}
function finish(P: Painter, W: number, H: number, base: number[], glows: Glow3[], fx: ShareFx) {
  P.g.fillStyle = `rgb(${base.join(",")})`; P.g.fillRect(0, 0, W, H); ditherField(P, W, H, base, glows, fx); P.ops.forEach((f: () => void) => f());
}
// The fields' grain and strength (a scales every glow): fine and light, so the card and the words lead
const FX_CARD = { pitch: 6, dot: 3, ink: 0.85, ramp: 64, a: 0.75 };
// The card on the last frame's riso paper, 4:5: the line at the top, the card, the link under it. The front and the
// back each get this one frame, the card at one size, so the two pictures are a pair.
function paintShare(card: CanvasImageSource): HTMLCanvasElement {
  const W = 1080, H = 1350, X = 80; const [cv, P] = painter(W, H); const ink = "26,26,31";
  brandGlyph(P, X, 82, 30, ink);
  put(P, "BUILDER WRAPPED", X + 50, 108, PMONO(28), 28, `rgba(${ink},0.92)`, { ls: 0.08 });
  put(P, String(D.year), W - X, 108, PMONO(28), 28, `rgba(${ink},0.92)`, { ls: 0.08, right: true });
  const cw = 620; drawCard(P, card, (W - cw) / 2, 170, cw, true);
  put(P, "Make your own Builder Wrapped", X, 1176, PSANS(300, 52), 52, INK.riso);
  put(P, REPO_SHOW, X, 1240, PMONO(28), 28, `rgba(${ink},0.88)`);
  finish(P, W, H, [244, 239, 230], [{ c: [242, 92, 42], x: W * 0.08, y: H * 0.32, r: 560, a: 0.95 * FX_CARD.a }, { c: [31, 95, 122], x: W * 0.96, y: H * 0.78, r: 540, a: 0.9 * FX_CARD.a }, { c: [243, 199, 77], x: W * 0.9, y: H * 0.06, r: 400, a: 0.85 * FX_CARD.a }], FX_CARD);
  return cv;
}
// The back as the story shows it at rest: its lit copy through the gloss band (GLOSS at its middle position), so the
// plastic keeps its shine in the picture. CSS's 105° gradient on a mask three cards wide is the same line here.
function glossy(back: HTMLImageElement, lit: HTMLImageElement | null): CanvasImageSource {
  const w = back.naturalWidth, h = back.naturalHeight, c = document.createElement("canvas"), t = document.createElement("canvas"); c.width = t.width = w; c.height = t.height = h;
  const x = c.getContext("2d"), y = t.getContext("2d"); if (!lit || !x || !y) return back;
  const a = (105 * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a), L = 3 * w * Math.abs(dx) + h * Math.abs(dy);
  const gr = y.createLinearGradient(w / 2 - (dx * L) / 2, h / 2 - (dy * L) / 2, w / 2 + (dx * L) / 2, h / 2 + (dy * L) / 2);
  ([[0.36, 0], [0.44, 0.4], [0.48, 1], [0.51, 0.36], [0.57, 0], [0.61, 0], [0.625, 0.5], [0.64, 0]] as number[][]).forEach(([s, al]: number[]) => gr.addColorStop(s, `rgba(0,0,0,${al})`));
  y.drawImage(lit, 0, 0, w, h); y.globalCompositeOperation = "destination-in"; y.fillStyle = gr; y.fillRect(0, 0, w, h);
  x.drawImage(back, 0, 0, w, h); x.drawImage(t, 0, 0); return c;
}
// Both images, painted once the card is: ready before Share is tapped, since a share sheet must open within the tap.
function useShareSet(card: CardSlotProps): ShareSet | null {
  const [s, setS] = useState<ShareSet | null>(null);
  useEffect(() => {
    if (!card.front || !card.back) return undefined; let live = true;
    (async () => {
      const fonts = document.fonts as unknown as { load: (f: string) => Promise<unknown> };
      await Promise.all([PSANS(300, 40), PSANS(400, 20), PMONO(14)].map((f: string) => fonts.load(f).catch(() => undefined)));
      const load = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
      const [img, back, lit] = await Promise.all([load(card.front), load(card.back), card.backLit ? load(card.backLit).catch(() => null) : Promise.resolve(null)]);
      const toImg = (cv: HTMLCanvasElement, name: string) => new Promise<ShareImg>((res) => cv.toBlob((b: Blob | null) => res(b ? { name, url: URL.createObjectURL(b), file: new File([b], name, { type: "image/png" }) } : { name, url: cv.toDataURL("image/png"), file: null }), "image/png"));
      const out = { card: await toImg(paintShare(img), `builder-wrapped-${D.year}-card.png`), back: await toImg(paintShare(glossy(back, lit)), `builder-wrapped-${D.year}-back.png`) };
      if (live) setS(out);
    })().catch((e: unknown) => console.error("share images", e));
    return () => { live = false; };
  }, [card.front, card.back, card.backLit]);
  return s;
}
// The choice sheet: the card's front or its back, each previewed as the image that goes out
function ShareSheet(p: { mode: "share" | "save"; set: ShareSet | null; reduced: boolean; say: (s: string) => void; onClose: () => void }) {
  const [on, setOn] = useState(false); const panel = useRef<HTMLDivElement | null>(null); const back = useRef<Element | null>(null);
  const shut = useRef(() => { /* set below */ });
  shut.current = () => { setOn(false); window.setTimeout(() => { p.onClose(); const b = back.current as HTMLElement | null; if (b && b.focus) b.focus({ preventScroll: true }); }, p.reduced ? 60 : 240); };
  useEffect(() => {
    back.current = document.activeElement; MODAL.current = () => shut.current();
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
    const first = panel.current && (panel.current.querySelector("[data-tile]") as HTMLElement | null); if (first) first.focus({ preventScroll: true });
    return () => { cancelAnimationFrame(id); MODAL.current = null; };
  }, []);
  const verb = p.mode === "share" ? "Share" : "Save";
  // Save downloads at once. Share picks an image, then where it goes: the device's own share sheet where it takes images;
  // otherwise the image goes onto the clipboard and the post opens with the caption and link filled in, to paste it into.
  const share = p.mode === "share"; const [pick, setPick] = useState<"card" | "back">("card");
  const sel = (): ShareImg | null => (p.set ? (pick === "card" ? p.set.card : p.set.back) : null);
  const download = (img: ShareImg) => { const a = document.createElement("a"); a.href = img.url; a.download = img.name; document.body.appendChild(a); a.click(); a.remove(); };
  const done = (s: string) => { p.say(s); shut.current(); };
  const save = (img: ShareImg) => { try { download(img); done("Saved"); } catch (e) { done("Save isn't available here"); } };
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files?: File[]; title?: string; text?: string }) => Promise<void> };
  const sys = !!(p.set && p.set.card.file && nav.share && nav.canShare && nav.canShare({ files: [p.set.card.file] }));
  const copyImg = (img: ShareImg): Promise<boolean> => { // started inside the tap, as Safari and Chrome both require; false where a browser can't hold an image
    try { const CI = (window as unknown as { ClipboardItem?: new (d: Record<string, Blob>) => ClipboardItem }).ClipboardItem; if (img.file && CI && navigator.clipboard && navigator.clipboard.write) return navigator.clipboard.write([new CI({ "image/png": img.file })]).then(() => true, () => false); } catch (e) { /* no image clipboard */ }
    return Promise.resolve(false); };
  const to = (url: string) => { const img = sel(); if (!img) return;
    const c = copyImg(img); window.open(url, "_blank", "noopener");
    c.then((ok: boolean) => { if (!ok) { try { download(img); } catch (e) { /* nowhere to save */ } } done(ok ? "Image copied · paste it into your post" : "Image saved · attach it to your post"); }); };
  const q = encodeURIComponent(CAPTION);
  const DEST: { k: string; label: string; name?: string; icon?: string; logo?: string; mono?: string; run: () => void }[] = [
    ...(sys ? [{ k: "sys", label: "Share…", icon: "share", run: () => { const img = sel(); if (img && img.file && nav.share) nav.share({ files: [img.file], text: CAPTION }) /* no title: some apps print it above the text, which already opens with it */.then(() => done("Shared"), (e: { name?: string }) => { if (!e || e.name !== "AbortError") p.say("The share sheet didn't open"); }); } }] : []),
    { k: "copy", label: "Copy", name: "Copy image", icon: "copy", run: () => { const img = sel(); if (!img) return; copyImg(img).then((ok: boolean) => { if (ok) done("Image copied"); else { try { download(img); } catch (e) { /* nowhere */ } done("This browser can't copy images · saved it instead"); } }); } },
    { k: "x", label: "X", logo: "x", run: () => to(`https://x.com/intent/post?text=${q}`) },
    { k: "in", label: "LinkedIn", mono: "in", run: () => to(`https://www.linkedin.com/feed/?shareActive=true&text=${q}`) },
    { k: "threads", label: "Threads", logo: "threads", run: () => to(`https://www.threads.net/intent/post?text=${q}`) },
    { k: "bsky", label: "Bluesky", logo: "bluesky", run: () => to(`https://bsky.app/intent/compose?text=${q}`) },
    ...(sys ? [] : [{ k: "link", label: "Link", name: "Copy the link", icon: "link", run: () => { if (navigator.clipboard) navigator.clipboard.writeText(REPO_URL).then(() => done("Link copied"), () => p.say("The link didn't copy")); } }]),
  ];
  // Mobile: a sheet from the bottom. Square and wide: a dialog in the middle. Spacing: 24 between the title, the choices
  // and what to do; 12 between the choices.
  const two = FMT.two;
  return <div data-interactive="1" role="dialog" aria-modal="true" aria-labelledby="bw-share-title" onKeyDown={(e: { key: string; shiftKey: boolean; preventDefault: () => void }) => trapTab(panel.current, e)} style={{ position: "absolute", inset: 0 }}>
    <div onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); shut.current(); }} style={{ position: "absolute", inset: 0, background: `rgba(244,239,230,${on ? 0.36 : 0})`, backdropFilter: `blur(${on ? 12 : 0}px)`, WebkitBackdropFilter: `blur(${on ? 12 : 0}px)`, transition: `background 280ms ${EASE}, backdrop-filter 280ms ${EASE}, -webkit-backdrop-filter 280ms ${EASE}` }} />
    <div ref={panel} style={{ position: "absolute", ...(two ? { left: "50%", top: "50%", width: 528 } : { left: 12, right: 12, bottom: 12 }), boxSizing: "border-box", padding: two ? 32 : 24, borderRadius: two ? 32 : 28, background: "#F7F2EA", boxShadow: "0 0 0 1px rgba(26,26,31,0.1), 0 24px 56px rgba(26,26,31,0.22)", transform: `${two ? "translate(-50%, -50%) " : ""}translateY(${on || p.reduced ? 0 : 24}px)`, opacity: on ? 1 : 0, transition: `transform 380ms ${EASE}, opacity 240ms ${EASE}` }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 16 }}>
        <div id="bw-share-title" style={{ ...TS.lead, color: INK.riso, flex: 1, minWidth: 0 }}>{`${verb} your Wrapped`}</div>
        <IconBtn icon="close" label="Close" size={40} on={() => shut.current()} style={{ marginTop: -4, marginRight: -8 }} />
      </div>
      <div style={{ ...SHEET_SUB, marginTop: 4 }}>{share ? "Pick one, then where it goes." : "Each carries the link to make your own."}</div>
      <div role={share ? "radiogroup" : undefined} aria-label={share ? "The image to share" : undefined} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 24 }}>
        <Tile img={p.set ? p.set.card : null} icon={p.mode} title="Card front" label={share ? "Card front" : "Save the card front"} on={share ? () => setPick("card") : save} picked={share ? pick === "card" : undefined} />
        <Tile img={p.set ? p.set.back : null} icon={p.mode} title="Card back" label={share ? "Card back" : "Save the card back"} on={share ? () => setPick("back") : save} picked={share ? pick === "back" : undefined} />
      </div>
      {share ? <div style={{ display: "grid", gridTemplateColumns: `repeat(${DEST.length}, minmax(0, 1fr))`, gap: 4, marginTop: 24 }}>{DEST.map((d: { k: string; label: string; name?: string; icon?: string; logo?: string; mono?: string; run: () => void }) => <Dest key={d.k} label={d.label} name={d.name} icon={d.icon} logo={d.logo} mono={d.mono} off={!p.set} run={d.run} />)}</div> : null}
    </div>
  </div>;
}
// The sheet's quiet second line (what to do, under the title): a step under the names
const SHEET_SUB: CSSProperties = { fontFamily: F_SANS, fontWeight: 400, fontSize: 14, lineHeight: "20px", color: "rgba(26,26,31,0.72)" };
// A choice's mark at the right of its name: a radio dot where Share picks one, the save arrow where Save keeps it
function PickMark(p: { radio: boolean; on: boolean; lit: boolean; icon: string }) {
  return <span aria-hidden="true" style={{ flex: "none", display: "flex", color: `rgba(26,26,31,${p.lit ? 1 : 0.68})`, transition: "color 160ms" }}>{p.radio
    ? <span style={{ width: 16, height: 16, borderRadius: 8, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", background: p.on ? INK.riso : "transparent", color: "#F7F2EA", boxShadow: p.on ? "none" : `inset 0 0 0 1.5px rgba(26,26,31,${p.lit ? 0.6 : 0.36})`, transition: "background 160ms, box-shadow 160ms" }}>{p.on ? <Icon d="check" size={12} /> : null}</span>
    : <Icon d={p.icon} size={14} />}</span>;
}
const TILE_NAME: CSSProperties = { fontFamily: F_SANS, fontWeight: 400, fontSize: 16, lineHeight: "24px", color: INK.riso };
const TILE_CANVAS: CSSProperties = { borderRadius: 14, backgroundColor: "#FBF8F3", backgroundImage: "radial-gradient(rgba(26,26,31,0.07) 0.8px, transparent 1.1px)", backgroundSize: "8px 8px", backgroundPosition: "4px 4px" };
const tileStyle = (on: boolean, lit: boolean, press: boolean, cursor: string): CSSProperties => ({ all: "unset", boxSizing: "border-box", minWidth: 0, padding: 8, borderRadius: 20, cursor,
  background: `rgba(26,26,31,${on ? 0.11 : lit ? 0.08 : 0.05})`, boxShadow: `inset 0 0 0 1px rgba(26,26,31,${on ? 0.16 : lit ? 0.14 : 0.07})`, transform: press ? "scale(0.98)" : "none", transition: `background 160ms, box-shadow 160ms, transform 160ms ${EASE}` });
// One image to choose: the picture that goes out (4:5, the front and the back alike) on a faint dotted canvas, its name under it
function Tile(p: { img: ShareImg | null; icon: string; title: string; label: string; on: (img: ShareImg) => void; picked?: boolean }) {
  const [hover, setHover] = useState(false); const [press, setPress] = useState(false); const lit = hover && !!p.img; const radio = p.picked !== undefined, on = !!p.picked;
  return <button data-interactive="1" data-tile="1" disabled={!p.img} aria-label={p.label} aria-busy={!p.img} role={radio ? "radio" : undefined} aria-checked={radio ? on : undefined} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); if (p.img) p.on(p.img); }}
    onPointerEnter={() => setHover(true)} onPointerLeave={() => { setHover(false); setPress(false); }} onPointerDown={() => setPress(true)} onPointerUp={() => setPress(false)}
    style={{ ...tileStyle(on, lit, press, p.img ? "pointer" : "progress"), display: "flex", flexDirection: "column" }}>
    <span style={{ ...TILE_CANVAS, display: "flex", padding: 16 }}>
      {p.img ? <img src={p.img.url} alt="" draggable={false} style={{ display: "block", width: "100%", height: "auto", aspectRatio: "4 / 5", borderRadius: 4, boxShadow: `0 0 0 1px rgba(26,26,31,0.08), 0 ${lit ? 10 : 6}px ${lit ? 24 : 16}px rgba(26,26,31,${lit ? 0.24 : 0.16})`, transform: lit ? "translateY(-3px)" : "none", transition: `box-shadow 220ms ${EASE}, transform 220ms ${EASE}` }} />
        : <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", aspectRatio: "4 / 5", boxSizing: "border-box", borderRadius: 4, border: "1px dashed rgba(26,26,31,0.3)", fontFamily: F_MONO, fontWeight: 500, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", color: "rgba(26,26,31,0.68)" }}>Painting</span>}
    </span>
    <span style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 4px 4px" }}><span style={{ ...TILE_NAME, flex: 1, minWidth: 0 }}>{p.title}</span><PickMark radio={radio} on={on} lit={lit} icon={p.icon} /></span>
  </button>;
}
function Dest(p: { label: string; name?: string; icon?: string; logo?: string; mono?: string; off: boolean; run: () => void }) {
  const [hover, setHover] = useState(false); const lit = hover && !p.off;
  return <button data-interactive="1" disabled={p.off} aria-label={p.name} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); p.run(); }} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}
    style={{ all: "unset", minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, cursor: p.off ? "progress" : "pointer" }}>
    <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 22, display: "flex", alignItems: "center", justifyContent: "center", color: lit ? "#F7F2EA" : INK.riso, background: lit ? INK.riso : "rgba(26,26,31,0.07)", transition: "background 160ms, color 160ms" }}>
      {p.logo ? <Logo k={p.logo} size={18} /> : p.mono ? <span style={{ fontFamily: F_SANS, fontWeight: 400, fontSize: 17, lineHeight: "18px", letterSpacing: "-0.02em" }}>{p.mono}</span> : <Icon d={p.icon || "share"} size={18} />}
    </span>
    <span style={{ fontFamily: F_SANS, fontWeight: 400, fontSize: 12, lineHeight: "16px", color: "rgba(26,26,31,0.72)", textAlign: "center", textWrap: "balance" }}>{p.label}</span>
  </button>;
}
// The card lifted to fill the screen over a blur of the story: it flies up from where it sits, and back on close.
function CardFocus(p: { card: CardSlotProps; from: DOMRect; reduced: boolean; back: boolean; setBack: (b: boolean) => void; pose: CardPose; onLift: () => void; onClose: () => void }) {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [ph, setPh] = useState(0); // 0 measuring, 1 at the story's card, 2 open, 3 going back
  const [from, setFrom] = useState({ t: "none", o: "50% 50%" }); const onBack = p.back; // the back has one view, so it isn't offered a tilt
  const root = useRef<HTMLDivElement | null>(null); const box = useRef<HTMLDivElement | null>(null); const closeBtn = useRef<HTMLButtonElement | null>(null);
  const back = useRef<Element | null>(null); const phRef = useRef(0); phRef.current = ph;
  const shut = () => { if (phRef.current === 3) return; setPh(3); window.setTimeout(() => { p.onClose(); const b = back.current as HTMLElement | null; if (b && b.focus) b.focus({ preventScroll: true }); }, p.reduced ? 160 : 380); };
  const shutRef = useRef(shut); shutRef.current = shut;
  useEffect(() => {
    back.current = document.activeElement; MODAL.current = () => shutRef.current();
    const rs = () => setVp({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener("resize", rs);
    const el = box.current && box.current.querySelector("[data-card-slot]");
    if (el && box.current) { const r = el.getBoundingClientRect(), b = box.current.getBoundingClientRect();
      const fx = p.from.left + p.from.width / 2, fy = p.from.top + p.from.height / 2, rx = r.left + r.width / 2, ry = r.top + r.height / 2;
      setFrom({ t: `translate(${fx - rx}px, ${fy - ry}px) scale(${p.from.width / r.width})`, o: `${rx - b.left}px ${ry - b.top}px` }); }
    setPh(1); p.onLift();
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setPh(2)));
    if (closeBtn.current) closeBtn.current.focus({ preventScroll: true });
    return () => { window.removeEventListener("resize", rs); cancelAnimationFrame(id); MODAL.current = null; };
  }, []);
  const w = Math.round(Math.min(720, vp.w * 0.86, (vp.h - 176) * 720 / 1008));
  const open = ph === 2; const fly = !p.reduced && (ph === 1 || ph === 3);
  return <div ref={root} role="dialog" aria-modal="true" aria-label={`${D.archetype.join(" ")} card, enlarged`} onKeyDown={(e: { key: string; shiftKey: boolean; preventDefault: () => void }) => trapTab(root.current, e)}
    style={{ position: "fixed", inset: 0, zIndex: 20, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 20, fontFamily: F_SANS }}>
    <div onClick={shut} style={{ position: "absolute", inset: 0, background: `rgba(5,5,7,${open ? 0.66 : 0})`, backdropFilter: `blur(${open ? 24 : 0}px)`, WebkitBackdropFilter: `blur(${open ? 24 : 0}px)`, transition: `background 360ms ${EASE}, backdrop-filter 360ms ${EASE}, -webkit-backdrop-filter 360ms ${EASE}` }} />
    <div ref={box} style={{ position: "relative", transformOrigin: from.o, transform: fly ? from.t : "none", opacity: ph === 0 || (p.reduced && !open) ? 0 : 1, transition: ph >= 2 ? `transform ${ph === 3 ? 360 : 520}ms ${EASE}, opacity 200ms linear` : "none" }}>
      <CardSlot card={p.card} w={w} light={false} flip lenticular descId="bw-card-desc-full" side={p.back} onFlip={p.setBack} pose={p.pose} />
    </div>
    <div style={{ position: "relative", pointerEvents: "none", ...TS.label, color: "rgba(244,237,228,0.9)", opacity: open ? 1 : 0, transition: "opacity 300ms linear" }}>{cardViews(p.card) > 1 && !onBack ? "Tilt for two views · tap to flip" : "Tap to flip"}</div>
    <button ref={closeBtn} aria-label="Close" onClick={shut} style={{ all: "unset", position: "absolute", top: 20, right: 20, width: 48, height: 48, borderRadius: 24, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: INK.paper, background: "rgba(244,237,228,0.12)", boxShadow: "inset 0 0 0 1px rgba(244,237,228,0.28)", opacity: open ? 1 : 0, transition: "opacity 300ms linear" }}><Icon d="close" size={18} /></button>
  </div>;
}

// Brand mark in the chrome (replaces the handle): a 3x3 Bayer-dot glyph plus the year.
function BrandMark(p: { light: boolean }) {
  const order = [0, 5, 2, 7, 4, 1, 3, 8, 6]; const c = p.light ? "26,26,31" : "244,237,228";
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 8, ...TS.label, color: col(p.light, 0.92) }}>
    <svg width={11} height={11} viewBox="0 0 11 11" aria-hidden="true">{order.map((o: number, k: number) => <rect key={k} x={(k % 3) * 4} y={Math.floor(k / 3) * 4} width={3} height={3} fill={o === 4 ? INK.ember : `rgba(${c},${0.35 + o * 0.08})`} />)}</svg>{D.year}</span>;
}
// ---------- the story
type FrameDef = { scene: number; name: string; dur: number; wait?: boolean; tap?: boolean; render: (c: FrameCtx) => ReactNode };
const SCENE_NAME: Record<number, string> = { 0: "Compile", 1: "Glow-up", 2: "Shipped", 3: "Own words", 4: "Ship nights", 5: "Hours", 7: "How you built", 10: "Last 30 days", 8: "Archetype", 9: "Card" };
const SCENE_TRANS: Record<number, TransKind> = { 0: "dither", 1: "dither", 2: "wipe", 3: "dissolve", 4: "dither", 5: "wipe", 7: "dissolve", 10: "wipe", 8: "dither", 9: "wipe" };
type FrameOpt = FrameDef & { when?: boolean };
const ALL_FRAMES: FrameOpt[] = [
  { scene: 0, name: "Press and hold to start", dur: 0, wait: true, render: (c: FrameCtx) => <FrameCompile {...c} /> },
  { scene: 0, name: "Build complete", dur: 4500, render: (c: FrameCtx) => <FrameReady {...c} /> },
  { scene: 1, name: `${NUM(D.contributions)} ${D.contributions === 1 ? String(D.unit).replace(/s$/, "") : D.unit}`, dur: 6500, render: (c: FrameCtx) => <FrameGlow {...c} /> },
  { scene: 1, name: `${D.surge.range} surge`, dur: 6500, when: D.months.filter((m: [string, number]) => m[1] > 0).length >= 2, render: (c: FrameCtx) => <FrameSurge {...c} /> },
  { scene: 1, name: "On GitHub", dur: 6000, when: !!D.github, render: (c: FrameCtx) => <FrameGitHub {...c} /> },
  { scene: 2, name: D.surfacesTitle, dur: 6000, when: D.surfaces.length > 0, render: (c: FrameCtx) => <FrameSurfaces {...c} /> },
  { scene: 2, name: `Flagship: ${D.flagship.name}`, dur: 6000, when: LOCAL && D.flagship.commits > 0, render: (c: FrameCtx) => <FrameFlagship {...c} /> },
  { scene: 2, name: "Top repos", dur: 6500, when: D.top5.length > 1, render: (c: FrameCtx) => <FrameTop5 {...c} /> },
  { scene: 2, name: `${NUM(D.newRepos)} new repo${D.newRepos === 1 ? "" : "s"}`, dur: 6000, when: D.newRepos > 0, render: (c: FrameCtx) => <FrameNewRepos {...c} /> },
  { scene: 3, name: "Lyrics", dur: 400 + D.lyrics.length * LYRIC_MS + 600, when: D.lyrics.length >= 3, render: (c: FrameCtx) => <FrameLyrics {...c} /> },
  { scene: 3, name: "Favourite verb", dur: 6000, when: D.verbs.length >= 3, render: (c: FrameCtx) => <FrameVerbs {...c} /> },
  { scene: 3, name: "Word of the year", dur: 5500, when: !!D.topWord, render: (c: FrameCtx) => <FrameWord {...c} /> },
  { scene: 4, name: "Tour dates", dur: 7000, when: D.tour.length >= 3, render: (c: FrameCtx) => <FrameTour {...c} /> },
  { scene: 4, name: "Busiest day", dur: 5500, when: D.busiest.n >= 2, render: () => <FrameBigStat label={`Busiest day · ${D.busiest.date}`} value={D.busiest.n} line={`${PER(D.busiest.n)} in one day.`} sub={D.busiest.first ? NB(`First at ${D.busiest.first}. Last at ${D.busiest.last}.`) : ""} graph={D.busiest.first ? <Clock24 d={1500} span={[TOD(D.busiest.first), TOD(D.busiest.last)]} ends={[D.busiest.first, D.busiest.last]} label={`${D.busiest.date}: the first commit at ${D.busiest.first}, the last at ${D.busiest.last}`} /> : undefined} /> },
  { scene: 4, name: "Longest streak", dur: 5500, when: D.streak.n >= 2, render: () => <FrameBigStat label="Longest streak" value={D.streak.n} line="days in a row." sub={`${D.streak.from} → ${D.streak.to}`} extra={<StreakDots />} graph={<StreakCal d={1500} />} /> },
  { scene: 4, name: "Late nights", dur: 5500, when: LOCAL && D.late.commits > 0, render: () => <FrameBigStat label="Night shift · 10 PM to 4 AM" value={D.late.share} suffix="%" line="of commits after dark." sub={NB(`${D.late.commits} commits between 10 PM and 4 AM.`)} graph={<Clock24 d={1500} bars={D.hours} hot={(h: number) => h >= 22 || h < 4} label={`Commits by hour of the day; ${D.late.share}% between 10 PM and 4 AM`} />} /> },
  { scene: 5, name: "Guess your hour", dur: 6000, wait: true, when: LOCAL, render: (c: FrameCtx) => <FrameHours {...c} /> },
  { scene: 5, name: D.weekTitle, dur: 6000, when: D.weekdays.reduce((t: number, w: [string, number]) => t + w[1], 0) >= 7, render: (c: FrameCtx) => <FrameWeek {...c} /> },
  { scene: 7, name: `${D.langShare}% ${D.langs.length ? D.langs[0][0] : ""}`, dur: 6000, when: LOCAL && D.langs.length > 0, render: (c: FrameCtx) => <FrameLang {...c} /> },
  { scene: 7, name: "Language ridgeline", dur: 6500, when: D.ridgeKeys.length >= 2, render: (c: FrameCtx) => <FrameRidge {...c} /> },
  { scene: 7, name: "You and agents", dur: 6000, when: LOCAL, render: (c: FrameCtx) => <FrameAgents {...c} /> },
  { scene: 7, name: "Your AI tools", dur: 6000, when: D.aiTools.length > 0, render: (c: FrameCtx) => <FrameTools {...c} /> },
  { scene: 7, name: "When each tool joined", dur: 6500, when: !!D.crew, render: (c: FrameCtx) => <FrameCrew {...c} /> },
  { scene: 10, name: "What the agents did", dur: 6500, when: !!(D.recent && D.recent.didOn), render: (c: FrameCtx) => <FrameDid {...c} /> },
  { scene: 10, name: "Models", dur: 6000, when: !!(D.recent && D.recent.modelsOn), render: (c: FrameCtx) => <FrameModels {...c} /> },
  { scene: 10, name: "Tokens read", dur: 6500, when: !!(D.recent && D.recent.tokensOn), render: () => <FrameBigStat label={`${D.recent.label} · Tokens`} value={D.recent.hero} dp={D.recent.heroDp} line={D.recent.tokensLine} sub={D.recent.tokensSub} graph={<TokenRows d={1500} />} extra={<TokenRows d={1600} />} /> },
  { scene: 8, name: "Builder type", dur: 6500, render: (c: FrameCtx) => <FrameArchetype {...c} /> },
  { scene: 9, name: "Your year ring", dur: 10500, when: RING_ON, render: (c: FrameCtx) => <FrameRing {...c} /> },
  { scene: 9, name: "Card", dur: 0, render: (c: FrameCtx) => <FrameCard {...c} /> },
];
const FRAMES: FrameDef[] = ALL_FRAMES.filter((f: FrameOpt) => f.when !== false);
// A new chapter's transition plays before its frame shows: the old words fade out at once, the field turns over
// (1.1 s in engine.ts), and the next frame mounts HOLD_MS in, so its words rise in as the turn finishes. Its clock and
// its progress bar start then too. Frames inside one chapter swap at once, as before. The grain dissolve (into Own words
// and How you built) clears at random rather than as a sweep, so it holds longer before the words come in.
const HOLD_MS: Record<TransKind, number> = { dither: 620, wipe: 620, dissolve: 800 }; const HOLD_REDUCED_MS = 200;
const STORY_SCENES = FRAMES.map((f: FrameDef) => f.scene).filter((x: number, i: number, a: number[]) => a.indexOf(x) === i); // scene 6 (most touched) stays hidden: no audience data

type ProtoProps = { card: CardSlotProps; fit?: "width" | "contain"; startFrame?: number; autoplay?: boolean; onFrame?: (i: number) => void; format?: string };
// The view a story opens in: the link's ?format=, else the view this person picked before, else the device's own: the
// vertical story on a phone (or in a window taller than it is wide), wide on a laptop, a desktop or a tablet held
// sideways. Wide fills the browser window and nothing more: the browser's tabs and address bar stay. Only a view someone picks is remembered, under a new key, so the old default saved on every visit doesn't stick.
function deviceFmt(): Fmt {
  const short = Math.min(screen.width, screen.height), phone = (matchMedia("(pointer: coarse)").matches && short < 600) || /iPhone|iPod|Android.+Mobile/i.test(navigator.userAgent);
  return phone || window.innerHeight > window.innerWidth ? "vertical" : "full";
}
function firstFmt(asked?: string): Fmt { let f = asked || ""; if (!f) { try { f = localStorage.getItem("bw-view") || ""; } catch (e) { f = ""; } } return (FMTS as string[]).includes(f) ? f as Fmt : deviceFmt(); }
function FmtIcon(p: { f: Fmt; c: string }) {
  return <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke={p.c} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
    {p.f === "vertical" ? <rect x={4} y={1.5} width={6} height={11} rx={1.5} /> : p.f === "square" ? <rect x={2} y={2} width={10} height={10} rx={1.5} /> : <path d="M1.5 4.5v-3h3M9.5 1.5h3v3M12.5 9.5v3h-3M4.5 12.5h-3v-3" />}</svg>;
}
// a touch screen keeps the top-right controls at their size when a view shrinks the stage (Square on a phone is half size)
const TOUCH = (() => { try { return window.matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } })();
function BuilderWrappedStory(props: ProtoProps) {
  useFonts(); const reduced = useReduced();
  const [idx, setIdx] = useState(props.startFrame || 0); const [nonce, setNonce] = useState(0);
  const [shown, setShown] = useState({ i: props.startFrame || 0, n: 0 }); const [leaving, setLeaving] = useState(false); const swapT = useRef(0); const holdUntil = useRef(0); // the frame on screen, which waits for a chapter's transition
  const [scale, setScale] = useState(1);
  const [fmt, setFmt] = useState<Fmt>(() => firstFmt(props.format)); const [win, setWin] = useState({ w: window.innerWidth, h: window.innerHeight });
  Object.assign(FMT, layoutFor(fmt, win.w, win.h)); setFxCenter(FMT.w / 2, Math.round(FMT.h * 0.524)); // the start orb: the middle of the screen, in every format
  const outer = useRef<HTMLDivElement | null>(null); const stage = useRef<HTMLDivElement | null>(null); const cv = useRef<HTMLCanvasElement | null>(null);
  const eng = useRef<BgEngine | null>(null); const fxr = useRef<FxApi | null>(null); const fxc = useRef<HTMLCanvasElement | null>(null); const burstAt = useRef(-99); const idxRef = useRef(idx); const elapsed = useRef(0); const unlocked = useRef(false); const paused = useRef(false);
  const [focus, setFocus] = useState<DOMRect | null>(null); const [lifted, setLifted] = useState(false); // the card, enlarged
  const [cardBack, setCardBack] = useState(false); const cardPose = useRef<CardPose>({ ry: -LENS.yaw }); // its side and tilt, kept across the two (a replay starts it fresh)
  const fills = useRef<(HTMLDivElement | null)[]>([]); const [userPaused, setUserPaused] = useState(false); const userPausedRef = useRef(false); const downAt = useRef(0); const holdTimer = useRef(0);
  const go = (n: number) => { const k = Math.max(0, Math.min(FRAMES.length - 1, n)); if (k === idxRef.current) return; const turn = FRAMES[k].scene !== FRAMES[idxRef.current].scene;
    idxRef.current = k; elapsed.current = 0; unlocked.current = false; setIdx(k); setNonce((x: number) => x + 1); if (props.onFrame) props.onFrame(k);
    SND.frame(turn, turn && !reduced ? SCENE_TRANS[FRAMES[k].scene] || null : null, FRAMES[k].scene, reduced ? 0.4 : 1.1, k); // the chapter's sound, and which screen this is (each screen's numbers have their own voice)
    window.clearTimeout(swapT.current);
    if (turn) { const hold = reduced ? HOLD_REDUCED_MS : HOLD_MS[SCENE_TRANS[FRAMES[k].scene]] || 620; holdUntil.current = performance.now() + hold; setLeaving(true); if (eng.current) eng.current.setKo([]);
      swapT.current = window.setTimeout(() => { setShown((o: { i: number; n: number }) => ({ i: idxRef.current, n: o.n + 1 })); setLeaving(false); }, hold); }
    else { holdUntil.current = 0; setShown((o: { i: number; n: number }) => ({ i: k, n: o.n + 1 })); setLeaving(false); } };
  useEffect(() => () => window.clearTimeout(swapT.current), []);
  const toggle = () => { userPausedRef.current = !userPausedRef.current; setUserPaused(userPausedRef.current); duck(); SND.tap(); };
  const duck = () => SND.pause(paused.current || userPausedRef.current); // held or paused, the bed steps back
  const [sound, setSound] = useState(SND.on()); const toggleSound = () => { const v = !SND.on(); SND.set(v); setSound(v); };
  const api = useRef({ go, toggle, toggleSound });
  api.current.go = go; api.current.toggle = toggle; api.current.toggleSound = toggleSound;
  useEffect(() => { const w = window as unknown as { __bw?: { go: (n: number) => void; count: number; pause: (b: boolean) => void; sound: typeof sndEngine } }; w.__bw = { go: (n: number) => api.current.go(n), count: FRAMES.length, pause: (b: boolean) => { paused.current = b; }, sound: sndEngine }; }, []);
  // sound may start only after a press: the first one anywhere unlocks it
  useEffect(() => { const u = () => SND.unlock(idxRef.current > 0 || burstAt.current > 0); window.addEventListener("pointerdown", u, true); window.addEventListener("pointerup", u, true); window.addEventListener("keydown", u, true);
    return () => { window.removeEventListener("pointerdown", u, true); window.removeEventListener("pointerup", u, true); window.removeEventListener("keydown", u, true); }; }, []);
  // scale the stage to its box: contained for Vertical and Square, filling the window for Wide
  useEffect(() => { const el = outer.current; if (!el) return; const fit = () => { const W = window.innerWidth, H = window.innerHeight; setWin((o: { w: number; h: number }) => (o.w === W && o.h === H ? o : { w: W, h: H }));
      const L = layoutFor(fmt, W, H); const w = el.clientWidth || W;
      setScale(L.fill ? (L.two ? H / L.h : W / L.w) : props.fit === "contain" ? Math.min(w / L.w, H / L.h, 1.4) : Math.min(1, w / L.w)); }; fit();
    const ro = new ResizeObserver(fit); ro.observe(el); window.addEventListener("resize", fit); return () => { ro.disconnect(); window.removeEventListener("resize", fit); }; }, [fmt]);
  // background + progress loop
  useEffect(() => { const c = cv.current; if (!c) return; const e = createBgEngine(c, F_MONO, reduced); eng.current = e; e.setScene(FRAMES[idxRef.current].scene, null); if (idxRef.current === 0) e.setOv(0.12, 0.5, true);
    const fx = fxc.current ? createFx(fxc.current, F_MONO, reduced) : null; fxr.current = fx;
    let raf = 0; let last = performance.now(); let lastDraw = 0; let beat = 1 / 60, cost = 0;
    // The field redraws on an even beat: every display frame up to 60 fps while a redraw takes under ~5 ms, every other
    // one (30 fps) once it takes over ~8 ms. The old fixed 1/30 s test against frame times landed on 33 or 50 ms steps
    // at random, which read as judder.
    const loop = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; const t = now / 1000;
      if (!reduced) { if (t - lastDraw >= beat - 0.004) { const c0 = performance.now(); e.frame(t); cost = cost * 0.9 + (performance.now() - c0) * 0.1; beat = cost > 8 ? 1 / 30 : cost < 5 ? 1 / 60 : beat; lastDraw = t; } }
      else if (t - lastDraw > 0.5) { e.frame(t * 0.02); lastDraw = t; }
      if (fx) fx.frame(t);
      const f = FRAMES[idxRef.current]; const can = props.autoplay !== false && !paused.current && !userPausedRef.current && f.dur > 0 && (!f.wait || unlocked.current) && performance.now() >= holdUntil.current;
      if (can) elapsed.current += dt * 1000;
      const fp = f.dur > 0 ? Math.min(1, elapsed.current / f.dur) : (f.wait && !unlocked.current ? 0 : 1);
      fills.current.forEach((el: HTMLDivElement | null, i: number) => { if (!el) return; const v = i < idxRef.current ? 1 : i > idxRef.current ? 0 : fp; el.style.width = `${v * 100}%`; });
      if (can && elapsed.current >= f.dur) api.current.go(idxRef.current + 1);
      raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => { e.size(); if (fx) fx.size(); }); ro.observe(c);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); }; }, [reduced]);
  // scene change: transition + knock-out rects for the overlay
  useEffect(() => { const e = eng.current; if (e) { e.setScene(FRAMES[idx].scene, SCENE_TRANS[FRAMES[idx].scene]); if (idx === 0) { e.setOv(0.12, 0.5, true); if (fxr.current) fxr.current.reset(); } } }, [idx]);
  // the clearings follow the words on screen, so they're measured when a frame mounts (after a chapter's transition)
  useEffect(() => {
    const measure = () => { const s = stage.current; if (!s || !eng.current) return; const sr = s.getBoundingClientRect(); const k = sr.width / FMT.w;
      // The field turns tone-on-tone under each line of words (a chart or the card counts whole), so measure lines, not boxes.
      // A Fade that hasn't risen yet sits lower than it will, so its translateY is taken back out.
      const rects: number[][] = []; const rg = document.createRange();
      const rise = (n: Element | null) => { let dy = 0; for (let a = n as HTMLElement | null; a && a !== s; a = a.parentElement) { const ty = a.style && /translateY\(([-\d.]+)px\)/.exec(a.style.transform); if (ty) dy += Number(ty[1]); } return dy; };
      const add = (r: DOMRect, dy: number, pad: number) => { if (r.width > 1 && r.height > 1) rects.push([(r.left - sr.left) / k - pad, (r.top - sr.top) / k - dy - pad, r.width / k + 2 * pad, r.height / k + 2 * pad]); };
      s.querySelectorAll("[data-ko]").forEach((n: Element) => {
        if (n.parentElement && n.parentElement.closest("[data-ko]")) return;
        if (n instanceof SVGElement || n.getAttribute("role") === "img" || (n as HTMLElement).dataset.interactive) { add(n.getBoundingClientRect(), rise(n), 8); return; }
        const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
        for (let t = w.nextNode(); t; t = w.nextNode()) { if (!t.textContent || !t.textContent.trim()) continue; rg.selectNodeContents(t); const dy = rise(t.parentElement); for (const q of rg.getClientRects()) add(q, dy, 4); }
        n.querySelectorAll("svg, [role=img]").forEach((g: Element) => add(g.getBoundingClientRect(), rise(g), 6));
      });
      eng.current.setKo(rects); };
    const ids = [60, 200, 900, 2000, 3200].map((ms: number) => window.setTimeout(measure, ms)); return () => ids.forEach((i: number) => window.clearTimeout(i)); }, [shown.n, scale, fmt]);
  useEffect(() => { const k = (ev: KeyboardEvent) => { if (MODAL.current) { if (ev.key === "Escape") { ev.preventDefault(); MODAL.current(); } return; } if (ev.key === "ArrowRight") { SND.tap(); api.current.go(idxRef.current + 1); } else if (ev.key === "ArrowLeft") { SND.tap(); api.current.go(idxRef.current - 1); } else if ((ev.key === "m" || ev.key === "M") && !ev.metaKey && !ev.ctrlKey && !ev.altKey) api.current.toggleSound(); else if ((ev.key === " " || ev.key === "Enter") && !(ev.target instanceof HTMLButtonElement)) { ev.preventDefault(); if (START.current) START.current(); else if (ev.key === " ") api.current.toggle(); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
  const f = FRAMES[idx]; const light = f.scene === 9;
  const isInteractive = (t: EventTarget | null) => { let n = t as HTMLElement | null; while (n && n !== stage.current) { if (n.dataset && n.dataset.interactive) return true; n = n.parentElement; } return false; };
  const onDown = (e: { target: EventTarget | null }) => { if (isInteractive(e.target)) return; downAt.current = performance.now(); holdTimer.current = window.setTimeout(() => { paused.current = true; duck(); }, 220); };
  const onUp = (e: { target: EventTarget | null; clientX: number }) => { window.clearTimeout(holdTimer.current); const held = performance.now() - downAt.current; const wasPaused = paused.current; paused.current = false; if (wasPaused) duck();
    if (isInteractive(e.target) || downAt.current === 0) return; downAt.current = 0; if (wasPaused && held > 300) return;
    const s = stage.current; if (!s) return; const r = s.getBoundingClientRect(); const left = (e.clientX - r.left) < r.width / 3; SND.tap(); // a press answers with the quietest sound
    if (left) go(idxRef.current - 1); else { const fr = FRAMES[idxRef.current]; if (fr.wait && !unlocked.current) return; go(idxRef.current + 1); } };
  const fxCtl: FxCtl = {
    hold: (v: number) => { const e = eng.current; if (e && idxRef.current === 0 && performance.now() - burstAt.current > 4000) e.setOv(0.12 + 0.3 * v * v, 3); if (fxr.current) fxr.current.hold(v); SND.hold(v); },
    burst: () => { burstAt.current = performance.now(); const e = eng.current; if (e) { e.setOv(1, 1 / 1.9); e.pulse(FX_CX, FX_CY, 1050); } if (fxr.current) fxr.current.burst(); SND.burst(); },
    pocket: (hw: number, hh: number) => { if (fxr.current) fxr.current.pocket(hw, hh); } };
  const ctx: FrameCtx = { fx: fxCtl, light, reduced, card: props.card, unlock: () => { unlocked.current = true; }, next: () => api.current.go(idxRef.current + 1), replay: () => { setCardBack(false); cardPose.current = { ry: -LENS.yaw }; api.current.go(0); }, /* a new pose: the card still on screen as the frame leaves keeps writing to its old one */ expand: (r: DOMRect) => setFocus(r), focused: lifted, back: cardBack, setBack: setCardBack, pose: cardPose.current, hold: () => { if (!userPausedRef.current) toggle(); } };
  const nextFmt = FMTS[(FMTS.indexOf(fmt) + 1) % FMTS.length], ui = TOUCH && scale < 0.95 ? Math.min(2, 1 / scale) : 1;
  return <div ref={outer} style={FMT.fill ? { position: "fixed", inset: 0, overflow: "hidden" } : { width: "100%", display: "flex", justifyContent: "center" }}>
    <div style={{ width: FMT.w * scale, height: FMT.h * scale, position: "relative" }}>
      <div ref={stage} role="region" aria-hidden={focus ? true : undefined} aria-label={`Builder Wrapped story, ${SCENE_NAME[f.scene]}: ${f.name}`} onPointerDown={onDown} onPointerUp={onUp}
        style={{ position: "absolute", left: 0, top: 0, width: FMT.w, height: FMT.h, transform: `scale(${scale})`, transformOrigin: "0 0", borderRadius: FMT.fill ? 0 : 40, overflow: "hidden", background: INK.base, userSelect: "none", WebkitUserSelect: "none", touchAction: "manipulation", fontFamily: F_SANS }}>
        <canvas ref={cv} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
        <canvas ref={fxc} aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />
        <div aria-hidden="true" style={{ position: "absolute", left: 16, right: 16, top: 16, display: "flex", gap: 10 }}>
          {STORY_SCENES.map((s: number) => { const k = FRAMES.filter((x: FrameDef) => x.scene === s).length;
            return <div key={s} style={{ flex: `${k} 1 ${(k - 1) * 3}px`, minWidth: 0, display: "flex", gap: 3 }}>
              {FRAMES.map((x: FrameDef, i: number) => x.scene !== s ? null : <div key={i} style={{ flex: 1, minWidth: 0, height: 4, borderRadius: 2, background: tint(s, light, light ? 0.22 : 0.3), overflow: "hidden" }}><div ref={(el: HTMLDivElement | null) => { fills.current[i] = el; }} style={{ height: 4, width: "0%", background: tint(s, light, 1) }} /></div>)}
            </div>; })}
        </div>
        <div data-ko="1" style={{ position: "absolute", left: M, right: M, top: 40, height: 16, zIndex: 2, display: "flex", justifyContent: "space-between", alignItems: "center" }}>{/* above the frame layer, which covers the stage */}
          <BrandMark light={light} />
          <span style={{ display: "flex", alignItems: "center", gap: 16, transform: ui !== 1 ? `scale(${ui})` : undefined, transformOrigin: "100% 50%" }}>
            <button data-interactive="1" aria-label={`Switch to ${FMT_NAME[nextFmt]} view`} title={`Switch to ${FMT_NAME[nextFmt]}`} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); SND.tap(); setFmt(nextFmt); try { localStorage.setItem("bw-view", nextFmt); } catch (err) { /* storage off */ } }}
              style={{ all: "unset", cursor: "pointer", width: 32, height: 32, margin: -8, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 16 }}><FmtIcon f={nextFmt} c={col(light, 0.92)} /></button>
            <button data-interactive="1" aria-label="Sound" aria-pressed={sound} title={sound ? "Sound on (M)" : "Sound off (M)"} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); toggleSound(); }}
              style={{ all: "unset", cursor: "pointer", width: 32, height: 32, margin: -8, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 16 }}>
              <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true"><path d="M1 4.25h2.25L6.5 1.5v9L3.25 7.75H1z" fill={col(light, 0.92)} />
                {sound ? <path d="M8.4 4.1a2.7 2.7 0 0 1 0 3.8M9.9 2.6a4.8 4.8 0 0 1 0 6.8" stroke={col(light, 0.92)} strokeWidth={1.2} strokeLinecap="round" fill="none" />
                  : <path d="M8.5 4.5l3 3M11.5 4.5l-3 3" stroke={col(light, 0.92)} strokeWidth={1.2} strokeLinecap="round" />}</svg>
            </button>
            <button data-interactive="1" aria-label={userPaused ? "Play the story" : "Pause the story"} aria-pressed={userPaused} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); toggle(); }}
              style={{ all: "unset", cursor: "pointer", width: 32, height: 32, margin: -8, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 16 }}>
              <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true">{userPaused ? <path d="M3 1.5 L10.5 6 L3 10.5 Z" fill={col(light, 0.92)} /> : <><rect x={2} y={1.5} width={3} height={9} rx={1} fill={col(light, 0.92)} /><rect x={7} y={1.5} width={3} height={9} rx={1} fill={col(light, 0.92)} /></>}</svg>
            </button></span>
        </div>
        <div key={`${shown.n}-${fmt}`} style={{ position: "absolute", inset: 0, opacity: leaving ? 0 : 1, transition: leaving ? `opacity ${reduced ? 120 : 260}ms linear` : "none" }}>{FRAMES[shown.i].render(ctx)}</div>
        <div aria-live="polite" style={SR}>{`${idx + 1} of ${FRAMES.length}. ${SCENE_NAME[f.scene]}: ${f.name}${userPaused ? ". Paused" : ""}`}</div>
      </div>
    </div>
    {focus ? <CardFocus card={props.card} from={focus} reduced={reduced} back={cardBack} setBack={setCardBack} pose={cardPose.current} onLift={() => setLifted(true)} onClose={() => { setFocus(null); setLifted(false); }} /> : null}
  </div>;
}
//@@END
