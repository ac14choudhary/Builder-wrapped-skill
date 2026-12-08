import { useState, useEffect, useRef } from "grok/canvas";
import type { ReactNode, CSSProperties } from "grok/canvas";
//@@BODY
// ---- Builder Wrapped: the story player. Its numbers come from wrapped-data.js, which the scanner writes on your computer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const BWD = (window as unknown as { __BW__: { story: any; card: any; art: Record<string, string> } }).__BW__;
const D = BWD.story;
// the hero numerals are sized for three digits; longer numbers shrink to fit the 326 px column
const heroFit = (n: number): CSSProperties | null => { const t = Math.round(n).toLocaleString("en-US"); const w = t.replace(/,/g, "").length + 0.4 * (t.split(",").length - 1); const f = Math.min(160, Math.floor(326 / (w * 0.6))); return f < 160 ? { fontSize: f, lineHeight: `${Math.round(f * 0.9)}px` } : null; };
const HOUR_FULL = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

// ---- type scale (8 px grid, ratio about 1.4-1.6). Inter Light for display, Inter Regular for body, Geist Mono for labels.
const F_SANS = "'BW Inter', Inter, 'Helvetica Neue', Arial, sans-serif";
const F_MONO = "'BW Geist Mono', 'Geist Mono', ui-monospace, Menlo, monospace";
const TS: Record<string, CSSProperties> = {
  label: { fontFamily: F_MONO, fontWeight: 500, fontSize: 14, lineHeight: "16px", letterSpacing: "0.08em", textTransform: "uppercase" },
  body: { fontFamily: F_SANS, fontWeight: 400, fontSize: 20, lineHeight: "28px", letterSpacing: "-0.005em", textWrap: "pretty" } as CSSProperties,
  lead: { fontFamily: F_SANS, fontWeight: 300, fontSize: 28, lineHeight: "36px", letterSpacing: "-0.01em", textWrap: "balance" } as CSSProperties,
  title: { fontFamily: F_SANS, fontWeight: 300, fontSize: 40, lineHeight: "48px", letterSpacing: "-0.02em", textWrap: "balance" } as CSSProperties,
  stat: { fontFamily: F_SANS, fontWeight: 300, fontSize: 64, lineHeight: "64px", letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" },
  display: { fontFamily: F_SANS, fontWeight: 300, fontSize: 96, lineHeight: "96px", letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" },
  hero: { fontFamily: F_SANS, fontWeight: 300, fontSize: 160, lineHeight: "144px", letterSpacing: "-0.05em", fontVariantNumeric: "tabular-nums" },
};
const WB = { textWrap: "balance" } as unknown as CSSProperties; const WP = { textWrap: "pretty" } as unknown as CSSProperties; // headings balance, body avoids orphans
const NB = (s: string) => s.replace(/(\d) (AM|PM)/g, "$1\u00A0$2"); // keep "11:51 PM" together
const INK = { paper: "#F4EDE4", ember: "#FF6B3D", accentLg: "#FFA680" /* ember for text 24 px and up */, accentSm: "#FFDACA" /* and under 24 px: light enough for 4.5:1 on the brightest glow with the grain on it (about 4.6:1 at worst) */, amber: "#FFB547", cool: "#5FE1D9", base: "#0E0D12", riso: "#1A1A1F" };
const EASE = "cubic-bezier(.2,.8,.2,1)";
const SW = 390, SH = 844, M = 32;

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
function Count(p: { to: number; from?: number; d?: number; dur?: number; suffix?: string }) {
  const r = useReduced(); const final = `${p.to.toLocaleString("en-US")}${p.suffix || ""}`;
  return <><span style={SR}>{final}</span><span aria-hidden="true">{r ? final : <CountRaw {...p} />}</span></>;
}
function CountRaw(p: { to: number; from?: number; d?: number; dur?: number; suffix?: string }) {
  const [v, setV] = useState(p.from || 0);
  useEffect(() => {
    let raf = 0; const t0 = performance.now() + (p.d || 0); const dur = p.dur || 1400; const from = p.from || 0;
    const step = (now: number) => { const k = Math.max(0, Math.min(1, (now - t0) / dur)); const e = 1 - Math.pow(1 - k, 4); setV(Math.round(from + (p.to - from) * e)); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [p.to]);
  return <>{v.toLocaleString("en-US")}{p.suffix || ""}</>;
}
const GLYPHS = "01#*+-=/<>";
function Scramble(p: { text: string; d?: number; dur?: number }) {
  const r = useReduced();
  return <><span style={SR}>{p.text}</span><span aria-hidden="true">{r ? p.text : <ScrambleRaw {...p} />}</span></>;
}
function ScrambleRaw(p: { text: string; d?: number; dur?: number }) {
  const [out, setOut] = useState(p.text.replace(/\S/g, " "));
  useEffect(() => {
    let raf = 0; const t0 = performance.now() + (p.d || 0); const dur = p.dur || 900; const n = p.text.length;
    const step = (now: number) => {
      const k = (now - t0) / dur; let s = "";
      for (let i = 0; i < n; i++) { const ch = p.text[i]; const at = i / n; if (ch === " ") s += " "; else if (k > at + 0.25) s += ch; else if (k > at - 0.05) s += GLYPHS[(Math.floor(now / 50) + i) % GLYPHS.length]; else s += " "; }
      setOut(s); if (k < 1.3) raf = requestAnimationFrame(step); else setOut(p.text);
    };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [p.text]);
  return <>{out}</>;
}

type FxCtl = { hold: (p: number) => void; burst: () => void; pocket: (hw: number, hh: number) => void };
type FrameCtx = { fx: FxCtl; light: boolean; unlock: () => void; next: () => void; replay: () => void; card: CardSlotProps; reduced: boolean; expand: (from: DOMRect) => void; focused: boolean };
type CardSlotProps = { front: string; views: string[]; back: string; backLit?: string; renderImg: (src: string, alt: string) => ReactNode };
const SR: CSSProperties = { position: "absolute", width: 1, height: 1, margin: -1, padding: 0, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 };
// Display text is drawn for short words. A long name, repo or role shrinks until it fits the column: on one line
// down to half its size, then wrapping after spaces and hyphens onto up to `wrap` lines; never below 24px.
const FIT_CTX = document.createElement("canvas").getContext("2d");
type Fit = { max?: number; wrap?: number };
function fitPx(text: string, base: CSSProperties, o: Fit = {}): number {
  const size = Number(base.fontSize) || 16; const max = (o.max || 326) * 0.97; const wrap = o.wrap || 3;
  if (!FIT_CTX || !text) return size;
  FIT_CTX.font = `${base.fontWeight || 400} ${size}px ${base.fontFamily}`;
  const ls = String(base.letterSpacing || "").endsWith("em") ? parseFloat(String(base.letterSpacing)) * size : 0;
  const w = (t: string) => FIT_CTX.measureText(t).width + ls * t.length; const space = w(" ");
  const words = text.trim().split(/\s+/).map((x: string) => x.replace(/-/g, "-\u0000").split("\u0000").filter(Boolean).map(w));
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
const col = (light: boolean, a: number) => (light ? `rgba(26,26,31,${a})` : `rgba(244,237,228,${a})`);
const fg = (light: boolean) => (light ? INK.riso : INK.paper);

// Frame shell: one idea per frame, 32 px margins, content under the 64 px chrome.
function Shell(p: { children: ReactNode; justify?: CSSProperties["justifyContent"]; gap?: number }) {
  return <div style={{ position: "absolute", left: M, right: M, top: 88, bottom: 48, display: "flex", flexDirection: "column", justifyContent: p.justify || "space-between", gap: p.gap || 0, overflowWrap: "anywhere" }}>{p.children}</div>;
}
function Label(p: { children: ReactNode; light?: boolean; color?: string; style?: CSSProperties }) {
  return <div style={{ ...TS.label, color: p.color || col(!!p.light, 0.92), ...p.style }}>{p.children}</div>;
}
function Bar(p: { v: number; max: number; color: string; d?: number; track: string }) {
  const on = useLater(p.d || 0);
  return <div style={{ height: 12, borderRadius: 6, background: p.track, overflow: "hidden" }}><div style={{ height: 12, borderRadius: 6, background: p.color, width: on ? `${Math.max(2, (p.v / p.max) * 100)}%` : "0%", transition: `width 900ms ${EASE}` }} /></div>;
}

// ---------- 0 · Compile
// The hold fills the stage with a dither orb (drawn by the fx layer, createFx). It grows and densifies with the hold; on completion it bursts into glyphs and a wave that carries into the first story frame.
const START = { current: null as null | (() => void) }; // the first frame registers how to start the build
function FrameCompile(c: FrameCtx) {
  const [prog, setProg] = useState(0); const holding = useRef(false); const auto = useRef(false);
  useEffect(() => { START.current = () => { auto.current = true; }; return () => { START.current = null; }; }, []); const progRef = useRef(0); const done = useRef(false);
  useEffect(() => {
    let raf = 0; let last = performance.now();
    const step = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!done.current) { progRef.current = Math.max(0, Math.min(1, progRef.current + (holding.current || auto.current ? dt / 1.8 : -dt / 0.6))); setProg(progRef.current); c.fx.hold(progRef.current);
        if (progRef.current >= 1) { done.current = true; c.fx.burst(); window.setTimeout(() => c.next(), c.reduced ? 120 : 520); } }
      raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => { cancelAnimationFrame(raf); if (!done.current) c.fx.hold(-1); };
  }, []);
  const ri = Math.min(D.repoNames.length - 1, Math.floor(prog * D.repoNames.length));
  const cells = 20, filled = Math.round(prog * cells); const burst = done.current;
  const RING = 156, RL = 2 * Math.PI * RING;
  // the orb keeps a clearing the size of the words at its centre (the largest they have been, so it never shrinks under them)
  const mid = useRef<HTMLSpanElement | null>(null); const pk = useRef({ w: 0, h: 0 });
  useEffect(() => { const el = mid.current; if (!el) return;
    const ro = new ResizeObserver(() => { pk.current = { w: Math.max(pk.current.w, el.offsetWidth / 2), h: Math.max(pk.current.h, el.offsetHeight / 2) }; c.fx.pocket(pk.current.w, pk.current.h); });
    ro.observe(el); return () => ro.disconnect(); }, []);
  const down = (e: { stopPropagation: () => void; preventDefault: () => void }) => { e.stopPropagation(); e.preventDefault(); holding.current = true; auto.current = true; };
  const up = (e: { stopPropagation: () => void }) => { e.stopPropagation(); holding.current = false; };
  return <Shell>
    <Fade d={100} ko><Label>Builder Wrapped</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>Your year, as a build.</div></Fade>
    <Fade d={300} style={{ position: "absolute", left: 0, top: FX_CY - 88 - 160, width: 326, height: 320, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <button data-interactive="1" aria-label="Start your Builder Wrapped" onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} onKeyDown={(e: { key: string; preventDefault: () => void; stopPropagation: () => void }) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); holding.current = true; auto.current = true; } }} onKeyUp={() => { holding.current = false; }}
        style={{ all: "unset", position: "relative", width: 320, height: 320, borderRadius: 160, cursor: "pointer", transform: holding.current && !burst ? "scale(0.96)" : "scale(1)", opacity: burst ? 0 : 1, transition: `transform 200ms ${EASE}, opacity 300ms linear`, touchAction: "none", outlineOffset: 4 }}>
        <svg width={320} height={320} viewBox="0 0 320 320" style={{ position: "absolute", inset: 0 }}>
          <circle cx={160} cy={160} r={RING} fill="none" stroke="rgba(244,237,228,0.14)" strokeWidth={1.5} strokeDasharray="1 7" strokeLinecap="round" />
          <circle cx={160} cy={160} r={RING} fill="none" stroke={INK.ember} strokeWidth={3} strokeLinecap="round" strokeDasharray={`${RL * prog} ${RL}`} transform="rotate(-90 160 160)" />
        </svg>
        <span style={{ position: "absolute", left: 0, right: 0, top: 160 - 24, height: 48, display: "flex", alignItems: "center", justifyContent: "center", color: INK.paper }}>
          <span ref={mid} style={{ display: "inline-flex", flexDirection: "column", alignItems: "center" }}>
            {prog > 0.01 ? <span style={{ ...TS.stat, fontSize: 32, lineHeight: "40px", letterSpacing: "-0.02em" }}>{Math.round(prog * 100)}%</span>
              : <><span style={{ ...TS.label, fontSize: 16, lineHeight: "20px" }}>Tap</span><span style={{ ...TS.label, fontSize: 16, lineHeight: "20px" }}>to start</span></>}
          </span>
        </span>
      </button>
    </Fade>
    <Fade d={500} ko>
      <div style={{ ...TS.label, color: col(false, 0.92), textTransform: "none", letterSpacing: "0.02em", height: 16, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{prog > 0.01 ? `compiling ${D.repoNames[ri]}` : `${D.repos} repos · ${D.window}`}</div>
      <div aria-hidden="true" style={{ ...TS.label, color: INK.ember, letterSpacing: "0.1em", marginTop: 8 }}>{"█".repeat(filled)}<span style={{ color: col(false, 0.24) }}>{"░".repeat(cells - filled)}</span></div>
    </Fade>
  </Shell>;
}
function FrameReady(c: FrameCtx) {
  const nf = fitPx(`${D.name},`, TS.display); const tail = nf < 40 ? { fontSize: nf, lineHeight: `${Math.round(nf * 1.2)}px` } : {};
  return <Shell justify="center" gap={24}>
    <Fade d={450} ko><Label>Build complete · 0 errors</Label></Fade>
    <div data-ko="1" style={{ ...TS.display, ...fitStyle(nf, TS.display), color: INK.paper }}><Scramble text={`${D.name},`} d={600} /></div>
    <Fade d={1000} ko><div style={{ ...TS.title, ...tail, color: INK.paper }}>here’s what you made this year.</div></Fade>
    <Fade d={1500} ko><Label style={{ marginTop: 24 }}>Tap to play →</Label></Fade>
  </Shell>;
}
// ---------- 1 · Glow-up
function FrameGlow(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>{D.glow.label}</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.hero, ...heroFit(D.contributions), color: INK.paper }}><Count to={D.contributions} from={D.prev} d={300} dur={1800} /></div>
      <Fade d={1900}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}>Last year: <span style={{ color: INK.accentLg }}>{NUM(D.prev)}</span>.</div></Fade></div>
    <Fade d={2400} ko><div style={{ ...TS.body, color: col(false, 0.92) }}>{D.glow.sub}</div></Fade>
  </Shell>;
}
// Autumn surge: the bar chart is the one hero; the only copy is a label up top and the 825 stat pushed to the bottom.
function FrameSurge(c: FrameCtx) {
  const max = D.surge.max, H = 392, BW = 18; const pitch = (326 - BW) / (D.months.length - 1); const S = D.surge;
  return <Shell>
    <div aria-hidden="true" style={{ position: "absolute", left: -M, right: -M, bottom: -48, height: 400, pointerEvents: "none", background: "linear-gradient(to bottom, rgba(14,13,18,0) 0%, rgba(14,13,18,0.5) 55%, rgba(14,13,18,0.7) 100%)" }} />
    <Fade d={100} ko style={{ position: "relative" }}><Label>{D.unit === "contributions" ? "Contributions" : "Commits"} · by month</Label></Fade>
    <div data-ko="1" role="img" aria-label={`${D.unit === "contributions" ? "Contributions" : "Commits"} each month; the busiest month had ${max}`} style={{ position: "relative", height: H + 8 + 16, marginTop: 24 }}> {/* positioned so it paints above the scrim */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", height: H }}>
        {D.months.map(([m, v]: [string, number], i: number) => <MonthCol key={i} v={v} max={max} h={H} w={BW} d={300 + i * 60} hot={i === S.hot} surge={i >= S.from && i <= S.to} />)}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, height: 16 }}>
        {D.months.map(([m]: [string, number], i: number) => <span key={i} style={{ ...TS.label, fontSize: 14, width: BW, textAlign: "center", color: col(false, i === S.hot ? 1 : i >= S.from && i <= S.to ? 0.92 : 0.82) }}>{m}</span>)}
      </div>
      <Fade d={1400} style={{ position: "absolute", left: pitch * S.hot + BW / 2 - 24, width: 48, top: -2 }}><div style={{ ...TS.label, color: INK.accentSm, textAlign: "center" }}>{NUM(max)}</div></Fade>
    </div>
    <Fade d={1500} ko style={{ position: "relative", display: "flex", alignItems: "flex-end", gap: 16 }}>
      <div style={{ ...TS.stat, color: INK.paper }}>{NUM(S.total)}</div>
      <div style={{ paddingBottom: 6, display: "flex", flexDirection: "column", gap: 4 }}><Label color={INK.accentSm}>{S.range}</Label><Label>{S.vs}</Label></div>
    </Fade>
  </Shell>;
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
    <Fade d={100} ko><Label>{`On GitHub · ${String(D.glow.label).split(" · ").slice(1).join(" · ") || D.year}`}</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{G.title}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 32 }}>
      {G.rows.map(([l, v]: [string, number], i: number) => <Fade key={l} d={400 + i * 140} y={16}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, marginBottom: 12 }}><span style={{ ...TS.body, color: INK.paper, minWidth: 0 }}>{l}</span><span style={{ ...TS.label, color: i === 0 ? INK.accentSm : col(false, 0.92), flex: "none", whiteSpace: "nowrap" }}>{NUM(v)}</span></div>
        <Bar v={v} max={mx} color={i === 0 ? INK.ember : "rgba(244,237,228,0.82)"} d={500 + i * 140} track="rgba(244,237,228,0.12)" /></Fade>)}
    </div>
    <Fade d={1300} ko><div style={{ ...TS.body, color: col(false, 0.92), minHeight: 28 }}>{G.sub}</div></Fade>
  </Shell>;
}
// ---------- 2 · Shipped
function FrameSurfaces(c: FrameCtx) {
  const px = Math.min(64, Math.floor(580 / Math.max(1, D.surfaces.length)) - 40); const base = { ...TS.stat, fontSize: px, lineHeight: `${px}px` };
  const row = { ...base, ...fitAll(D.surfaces, base, { max: 270, wrap: 1 }) };
  return <Shell>
    <Fade d={100} ko><Label>Where it runs</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{D.surfacesTitle}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {D.surfaces.map((s: string, i: number) => <Fade key={s} d={500 + i * 160} y={16}><div style={{ display: "flex", alignItems: "baseline", gap: 24, borderTop: "1px solid rgba(244,237,228,0.16)", paddingTop: 16 }}>
        <span style={{ ...TS.label, color: INK.accentSm }}>{`0${i + 1}`}</span><span style={{ ...row, color: INK.paper }}>{s}</span></div></Fade>)}
    </div>
  </Shell>;
}
function FrameFlagship(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>Flagship</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.display, ...fitSize(D.flagship.name, TS.display), color: INK.paper }}><Scramble text={D.flagship.name} d={200} /></div>
      <Fade d={700}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}><Count to={D.flagship.commits} d={700} /> of {NUM(D.commits)} commits</div></Fade></div>
    <Fade d={1100} ko><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}><Label>Share of your year</Label><Label color={INK.accentSm}>{`${D.flagship.share}%`}</Label></div>
      <Bar v={D.flagship.commits} max={D.commits} color={INK.ember} d={1200} track="rgba(244,237,228,0.16)" /></Fade>
  </Shell>;
}
function FrameTop5(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>Top repos · commits</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{D.top5Title}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 32 }}>
      {D.top5.map(([r, v]: [string, number], i: number) => <Fade key={r} d={400 + i * 140} y={16}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, marginBottom: 12 }}><span style={{ ...TS.body, color: INK.paper, minWidth: 0 }}>{r}</span><span style={{ ...TS.label, color: i === 0 ? INK.accentSm : col(false, 0.92), flex: "none", whiteSpace: "nowrap" }}>{NUM(v)}</span></div>
        <Bar v={v} max={D.top5[0][1]} color={i === 0 ? INK.ember : "rgba(244,237,228,0.82)"} d={500 + i * 140} track="rgba(244,237,228,0.12)" /></Fade>)}
    </div>
  </Shell>;
}
function FrameNewRepos(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>New repos</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.hero, ...heroFit(D.newRepos), color: INK.paper }}><Count to={D.newRepos} d={200} dur={1200} /></div>
      <Fade d={1200}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}>{D.newRepos === 1 ? "new thing started." : "new things started."}</div></Fade></div>
    <Fade d={1600} ko><div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div><Label>First</Label><div style={{ ...TS.body, color: INK.paper, marginTop: 8 }}>{D.firstNew}</div></div>
      <div><Label>Latest</Label><div style={{ ...TS.body, color: INK.paper, marginTop: 8 }}>{D.lastNew}</div></div></div></Fade>
  </Shell>;
}
// ---------- 3 · Own words
const LYRIC_MS = 2600;
function FrameLyrics(c: FrameCtx) {
  const [i, setI] = useState(0); const [k, setK] = useState(0);
  useEffect(() => { let raf = 0; const t0 = performance.now() + 400;
    const step = (now: number) => { const e = Math.max(0, now - t0); const li = Math.min(D.lyrics.length - 1, Math.floor(e / LYRIC_MS)); setI(li); setK(Math.min(1, (e - li * LYRIC_MS) / (LYRIC_MS * 0.7))); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf); }, []);
  const pitch = 168;
  return <Shell>
    <Fade d={100} ko><Label>Your own words · commits</Label></Fade>
    <div data-ko="1" style={{ position: "relative", height: 504, overflow: "hidden", WebkitMaskImage: "linear-gradient(transparent, #000 22%, #000 78%, transparent)", maskImage: "linear-gradient(transparent, #000 22%, #000 78%, transparent)" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${pitch - i * pitch}px)`, transition: `transform 700ms ${EASE}` }}>
        {D.lyrics.map(([text, meta]: [string, string], li: number) => {
          const words = text.split(" "); const cur = li === i; const past = li < i;
          return <div key={li} data-ko={cur ? "1" : undefined} style={{ height: pitch, display: "flex", flexDirection: "column", justifyContent: "center", gap: 12, opacity: cur ? 1 : 0.2, transition: `opacity 500ms ${EASE}` }}>
            <div data-quote="1" style={{ ...TS.lead, ...(text.length > 60 ? { fontSize: 24, lineHeight: "32px" } : null), color: INK.paper, ...WP }}>{words.map((w: string, wi: number) => <span key={wi} style={{ opacity: past || (cur && wi / words.length <= k) ? 1 : 0.32, transition: "opacity 180ms linear" }}>{w}{wi < words.length - 1 ? " " : ""}</span>)}</div>
            <div style={{ ...TS.label, textTransform: "none", letterSpacing: "0.02em", color: cur ? INK.accentSm : col(false, 0.92) }}>{meta}</div>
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
      {D.verbs.map(([w, v]: [string, number], i: number) => <Fade key={w} d={400 + i * 140} y={16}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, marginBottom: 12 }}><span style={{ ...TS.lead, color: INK.paper, minWidth: 0 }}>{w}</span><span style={{ ...TS.label, color: i === 0 ? INK.accentSm : col(false, 0.92), flex: "none", whiteSpace: "nowrap" }}>{NUM(v)}</span></div>
        <Bar v={v} max={D.verbs[0][1]} color={i === 0 ? INK.ember : "rgba(244,237,228,0.82)"} d={500 + i * 140} track="rgba(244,237,228,0.12)" /></Fade>)}
    </div>
  </Shell>;
}
function FrameWord(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>Word of the year</Label></Fade>
    <div data-ko="1" style={{ ...TS.stat, fontSize: 72, lineHeight: "80px", ...fitSize(D.topWord, { ...TS.stat, fontSize: 72, lineHeight: "80px" }), color: INK.paper }}><Scramble text={D.topWord} d={300} dur={1100} /></div>
    <Fade d={1300} ko><div style={{ ...TS.lead, color: INK.paper }}><Count to={D.topWordCount} d={1300} /> commit messages mention it.</div></Fade>
  </Shell>;
}
// ---------- 4 · Ship nights
function FrameTour(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>{D.tourLabel}</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{D.tourTitle}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {D.tour.map(([d, t, title, sub]: [string, string, string, string], i: number) => <Fade key={d} d={400 + i * 180} y={16}>
        <div style={{ display: "flex", gap: 24, borderTop: "1px solid rgba(244,237,228,0.16)", paddingTop: 16 }}>
          <div style={{ width: 80, flex: "none" }}><div style={{ ...TS.label, color: i === D.tourHead ? INK.accentSm : INK.paper }}>{d}</div><div style={{ ...TS.label, fontSize: 14, color: col(false, 0.92), marginTop: 8, whiteSpace: "nowrap" }}>{NB(t)}</div></div>
          <div><div style={{ ...TS.body, color: INK.paper }}>{title}</div><div style={{ ...TS.body, fontSize: 16, lineHeight: "24px", color: col(false, 0.92), marginTop: 4 }}>{sub}</div></div>
        </div></Fade>)}
    </div>
  </Shell>;
}
function FrameBigStat(p: { label: string; value: number; suffix?: string; line: string; sub: string; extra?: ReactNode }) {
  return <Shell>
    <Fade d={100} ko><Label>{p.label}</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.hero, ...heroFit(p.value), color: INK.paper }}><Count to={p.value} d={200} dur={1200} />{p.suffix ? <span style={{ ...TS.stat, color: INK.accentLg, marginLeft: 8 }}>{p.suffix}</span> : null}</div>
      <Fade d={1100}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}>{p.line}</div></Fade></div>
    <Fade d={1500} ko>{p.extra}<div style={{ ...TS.body, ...WB, color: col(false, 0.92), marginTop: p.extra ? 24 : 0 }}>{p.sub}</div></Fade>
  </Shell>;
}
function StreakDots() {
  return <div style={{ display: "flex", flexWrap: "wrap", gap: 6, width: 326 }}>{Array.from({ length: Math.min(D.streak.n, 120) }, (_: unknown, i: number) => <StreakDot key={i} i={i} />)}</div>;
}
function StreakDot(p: { i: number }) { const on = useLater(1500 + p.i * 30); return <div style={{ width: 10, height: 10, borderRadius: 5, background: on ? (p.i === Math.min(D.streak.n, 120) - 1 ? INK.ember : "rgba(244,237,228,0.86)") : "rgba(244,237,228,0.14)", transition: "background 200ms" }} />; }
// ---------- 5 · Hours (vertical stack)
const HOUR_LBL = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "A" : "P"}`;
function FrameHours(c: FrameCtx) {
  const [guess, setGuess] = useState<number | null>(null); const [rev, setRev] = useState(false);
  const pick = (h: number) => { if (rev) return; setGuess(h); window.setTimeout(() => { setRev(true); c.unlock(); }, 450); };
  const max = Math.max(1, ...D.hours), DOTS = 18; const PK = D.peakHour;
  return <div style={{ position: "absolute", left: M, right: M, top: 88, bottom: 48 }}>
    <div data-ko="1" style={{ height: 104 }}>
      <Label style={{ paddingRight: !rev && guess === null ? 56 : 0 }}>{`When you ship · ${D.tz.long}`}</Label>
      <div style={{ ...TS.lead, color: INK.paper, marginTop: 16 }}>{rev ? <><span style={{ color: INK.accentLg, whiteSpace: "nowrap" }}>{HOUR_FULL(PK)}</span>. {D.hours[PK]} commits, your peak{guess === PK ? ". You knew." : "."}</> : "Tap the hour you think you ship most."}</div>
    </div>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", marginTop: 8 }}>
      {D.hours.map((v: number, h: number) => { const n = Math.round((v / max) * DOTS); const peak = h === PK; const g = guess === h;
        return <button key={h} data-interactive="1" onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); pick(h); }} aria-label={rev ? `${HOUR_FULL(h)}: ${v} commits` : `Guess ${HOUR_FULL(h)}`}
          style={{ all: "unset", cursor: rev ? "default" : "pointer", display: "flex", alignItems: "center", height: 24, gap: 16, borderRadius: 6, boxShadow: g ? `inset 0 0 0 1px ${INK.ember}` : "none" }}>
          <span style={{ ...TS.label, width: 40, textAlign: "right", color: peak && rev ? INK.accentSm : col(false, 0.92) }}>{HOUR_LBL(h)}</span>
          <span style={{ display: "flex", gap: 4, flex: 1 }}>{Array.from({ length: DOTS }, (_: unknown, i: number) => { const lit = rev && i < n;
            return <span key={i} style={{ width: 8, height: 8, borderRadius: 4, background: lit ? (peak ? INK.ember : "rgba(244,237,228,0.88)") : "transparent", boxShadow: lit ? "none" : "inset 0 0 0 1px rgba(244,237,228,0.16)", transition: `background 240ms ${EASE} ${h * 30 + i * 12}ms` }} />; })}</span>
          <span style={{ ...TS.label, width: 40, textAlign: "right", color: peak ? INK.accentSm : col(false, 0.92), opacity: rev ? 1 : 0, transition: `opacity 300ms ${h * 30 + 300}ms` }}>{g && !peak ? "you" : NUM(v)}</span>
        </button>; })}
    </div>
    {!rev && guess === null ? <button data-interactive="1" onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); setRev(true); c.unlock(); }} style={{ all: "unset", ...TS.label, color: col(false, 0.92), position: "absolute", right: 0, top: 0, padding: 8, margin: -8, cursor: "pointer" }}>Skip</button> : null}
  </div>;
}
function FrameWeek(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>Commits by weekday</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{D.weekTitle}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {D.weekdays.map(([d, v]: [string, number], i: number) => <Fade key={d} d={400 + i * 100} y={12}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}><span style={{ ...TS.label, width: 40, color: i === D.topDay ? INK.accentSm : col(false, 0.92) }}>{d}</span>
          <div style={{ flex: 1 }}><Bar v={v} max={D.weekdays[D.topDay][1]} color={i === D.topDay ? INK.ember : "rgba(244,237,228,0.82)"} d={500 + i * 100} track="rgba(244,237,228,0.1)" /></div>
          <span style={{ ...TS.label, width: 40, textAlign: "right", color: col(false, 0.92) }}>{NUM(v)}</span></div></Fade>)}
    </div>
    <Fade d={1300} ko><div style={{ ...TS.body, color: col(false, 0.92) }}>{D.weekSub}</div></Fade>
  </Shell>;
}
// ---------- 7 · How you built
function FrameLang(c: FrameCtx) {
  const tot = D.langTotal; const colors = [INK.ember, INK.amber, INK.cool, "rgba(244,237,228,0.82)", "rgba(244,237,228,0.36)"];
  const on = useLater(1300);
  return <Shell>
    <Fade d={100} ko><Label>Languages · by commit</Label></Fade>
    <div data-ko="1"><div style={{ ...TS.hero, color: INK.paper }}><Count to={D.langShare} d={200} dur={1200} /><span style={{ ...TS.stat, color: INK.accentLg, marginLeft: 8 }}>%</span></div>
      <Fade d={1000}><div style={{ ...TS.title, color: INK.paper, marginTop: 24 }}>{D.langLine}</div></Fade></div>
    <Fade d={1300} ko>
      <div style={{ display: "flex", gap: 4, height: 12 }}>{D.langs.map(([l, v]: [string, number], i: number) => <div key={l} style={{ height: 12, borderRadius: 6, background: colors[i], width: on ? `${(v / tot) * 100}%` : "0%", transition: `width 900ms ${EASE} ${i * 80}ms` }} />)}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 24px", marginTop: 24 }}>{D.langs.map(([l, v]: [string, number], i: number) => <span key={l} style={{ ...TS.label, color: col(false, 0.92), display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: colors[i] }} />{l} {NUM(v)}</span>)}</div>
    </Fade>
  </Shell>;
}
const SHORT_LANG: Record<string, string> = { TypeScript: "TS", JavaScript: "JS", "Objective-C": "Obj-C" };
function FrameRidge(c: FrameCtx) {
  const keys: string[] = D.ridgeKeys; const W = 326, rowH = 88, amp = 80; const mlab: string[] = D.ridgeLabels; const NM = mlab.length - 1; const RMAX = Math.max(1, ...keys.flatMap((k: string) => D.langMonths[k]));
  const on = useLater(400);
  const path = (vals: number[], base: number) => { const pts = vals.map((v: number, i: number) => [72 + (i / NM) * (W - 72), base - Math.sqrt(v / RMAX) * amp]);
    let d = `M ${pts[0][0]} ${base} L ${pts[0][0]} ${pts[0][1]}`; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const mx = (x0 + x1) / 2; d += ` C ${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`; } return d + ` L ${pts[pts.length - 1][0]} ${base} Z`; };
  return <Shell>
    <Fade d={100} ko><Label>Languages · by month</Label><div style={{ ...TS.lead, color: INK.paper, marginTop: 16 }}>{D.ridgeLine}</div></Fade>
    <svg data-ko="1" role="img" aria-label={`Commits each month in ${keys.join(", ")}`} width={W} height={keys.length * rowH + 40} viewBox={`0 0 ${W} ${keys.length * rowH + 40}`} style={{ overflow: "visible" }}>
      {keys.map((k: string, ri: number) => { const base = 24 + (ri + 1) * rowH; const hot = k === keys[0];
        return <g key={k} style={{ opacity: on ? 1 : 0, transform: on ? "none" : "translateY(12px)", transition: `opacity 600ms ${EASE} ${ri * 140}ms, transform 700ms ${EASE} ${ri * 140}ms` }}>
          <path d={path(D.langMonths[k], base)} fill={hot ? "rgba(255,107,61,0.88)" : "rgba(244,237,228,0.16)"} stroke={hot ? INK.ember : "rgba(244,237,228,0.82)"} strokeWidth={1.5} />
          <text x={0} y={base - 6} fill={hot ? INK.accentSm : "rgba(244,237,228,0.92)"} style={{ font: `500 13px ${F_MONO}`, letterSpacing: "0.08em" }}>{(SHORT_LANG[k] || k).toUpperCase()}</text>
        </g>; })}
      {mlab.map((m: string, i: number) => i % 3 !== 0 ? null : <text key={i} x={72 + (i / NM) * (W - 72)} y={keys.length * rowH + 40} textAnchor={i === NM ? "end" : "middle"} fill="rgba(244,237,228,0.92)" style={{ font: `500 13px ${F_MONO}` }}>{m}</text>)}
    </svg>
    <Fade d={1100} ko><div style={{ ...TS.body, color: col(false, 0.92) }}>{D.ridgeSub}</div></Fade>
  </Shell>;
}
function FrameAgents(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>Who wrote the commits</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{D.agentsTitle}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 40 }}>
      <div><div style={{ ...TS.display, color: INK.paper }}><Count to={D.commits} d={300} /></div><div style={{ ...TS.lead, color: INK.paper, marginTop: 8 }}>by you</div><div style={{ marginTop: 16 }}><Bar v={D.commits} max={D.commits + D.agents} color="rgba(244,237,228,0.88)" d={500} track="rgba(244,237,228,0.1)" /></div></div>
      <div><div style={{ ...TS.display, color: INK.accentLg }}><Count to={D.withAgents} d={700} /></div><div style={{ ...TS.lead, color: INK.paper, marginTop: 8 }}>with coding agents</div><div style={{ marginTop: 16 }}><Bar v={D.withAgents} max={D.commits + D.agents} color={INK.ember} d={900} track="rgba(244,237,228,0.1)" /></div></div>
    </div>
    <Fade d={1400} ko><div style={{ ...TS.body, color: col(false, 0.92) }}>{D.agentsSub}</div></Fade>
  </Shell>;
}
function FrameTools(c: FrameCtx) {
  const mx = Math.max(1, ...D.aiTools.map((t: { days: number }) => t.days));
  return <Shell>
    <Fade d={100} ko><Label>AI tools · active days</Label><div style={{ ...TS.title, color: INK.paper, marginTop: 16 }}>{D.aiTitle}</div></Fade>
    <div data-ko="1" style={{ display: "flex", flexDirection: "column", gap: 32 }}>
      {D.aiTools.slice(0, 5).map((t: { name: string; days: number }, i: number) => <Fade key={t.name} d={400 + i * 140} y={16}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, marginBottom: 12 }}><span style={{ ...TS.body, color: INK.paper, minWidth: 0 }}>{t.name}</span><span style={{ ...TS.label, color: i === 0 ? INK.accentSm : col(false, 0.92), flex: "none", whiteSpace: "nowrap" }}>{NUM(t.days)}</span></div>
        <Bar v={t.days} max={mx} color={i === 0 ? INK.ember : "rgba(244,237,228,0.82)"} d={500 + i * 140} track="rgba(244,237,228,0.12)" /></Fade>)}
    </div>
    <Fade d={1300} ko><div style={{ ...TS.body, color: col(false, 0.92) }}>{D.aiSub}</div></Fade>
  </Shell>;
}
// ---------- 8 · Archetype
function FrameArchetype(c: FrameCtx) {
  return <Shell>
    <Fade d={100} ko><Label>Your builder type</Label></Fade>
    <div data-ko="1" style={{ ...TS.display, fontSize: 64, lineHeight: "72px", ...fitAll(D.archetype, { ...TS.display, fontSize: 64, lineHeight: "72px" }, { wrap: 1 }), color: INK.paper }}><div><Scramble text={D.archetype[0]} d={300} dur={1000} /></div><div style={{ color: INK.amber }}><Scramble text={D.archetype[1]} d={700} dur={1100} /></div></div>
    <Fade d={1700} ko><div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {D.archetypeStats.map(([v, l]: [string, string]) => <div key={l} style={{ display: "flex", alignItems: "baseline", gap: 16 }}><span style={{ ...TS.stat, color: INK.paper, minWidth: 120, flex: "none" }}>{v}</span><span style={{ ...TS.body, color: col(false, 0.92) }}>{l}</span></div>)}
    </div></Fade>
  </Shell>;
}
// Card slot: the character card, painted from your data when the page opens. Scene 8 shows the front;
// scene 9 is lenticular: tilt (or the idle float) steps through 3 views, tap flips to the back. Swap files there to update the art.
const CARD_ALT = `${BWD.card.xp} XP. ${BWD.card.moves.map((m: { name: string; text: string; value: string }) => `${m.name}: ${m.text}, ${m.value}`).join(". ")}. Weakness: ${BWD.card.weakness.join(", ")}.`;
const CARD_DESC = `${D.archetype.join(" ")} card. ${CARD_ALT}`;
const VIEW_NAMES = (n: number) => (n > 2 ? ["idle", "morph", "stats"] : ["idle", "stats"]);
// The back is glossy plastic: a band of its lit copy shows through this mask, and the band slides a little as the card tilts.
const GLOSS = "linear-gradient(105deg, transparent 36%, rgba(0,0,0,0.4) 44%, #000 48%, rgba(0,0,0,0.36) 51%, transparent 57%, transparent 61%, rgba(0,0,0,0.5) 62.5%, transparent 64%)";
function CardSlot(p: { card: CardSlotProps; w: number; flip?: boolean; lenticular?: boolean; light: boolean; descId?: string }) {
  const desc = p.descId || "bw-card-desc";
  const [tilt, setTilt] = useState<[number, number]>([0, 0]); const [flipped, setFlipped] = useState(false); const [press, setPress] = useState(false);
  const touched = useRef(false); const [float, setFloat] = useState(0);
  useEffect(() => { if (!p.lenticular) return undefined; let raf = 0; const t0 = performance.now();
    const step = (now: number) => { if (!touched.current) setFloat(Math.sin(((now - t0) / 4000) * Math.PI * 2)); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf); }, [p.lenticular]);
  const tx = touched.current || !p.lenticular ? tilt[0] : float * 8; const ty = touched.current || !p.lenticular ? tilt[1] : Math.cos(float * 1.3) * 2;
  const n = p.lenticular ? p.card.views.length : 1; const vi = Math.max(0, Math.min(n - 1, Math.floor(((tx + 8) / 16) * n)));
  const h = Math.round(p.w * 1008 / 720);
  const face: CSSProperties = { position: "absolute", inset: 0, backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" };
  const Tag = (p.flip ? "button" : "div") as "button";
  return <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
    <div data-card-slot="1" style={{ perspective: 900, filter: p.light ? "drop-shadow(0 0 0.75px rgba(26,26,31,0.55)) drop-shadow(0 24px 32px rgba(26,26,31,0.24))" : "drop-shadow(0 24px 32px rgba(0,0,0,0.4))" /* light paper bodies (G3 Fade) need a hairline edge on the riso-paper scene */ }}>
      <Tag data-interactive="1" data-ko="1" {...(p.flip ? { "aria-label": flipped ? "Show card front" : "Flip card to the back", "aria-describedby": desc } : { role: "img", "aria-label": CARD_DESC })}
        onPointerMove={(e: { currentTarget: HTMLButtonElement; clientX: number; clientY: number }) => { touched.current = true; const r = e.currentTarget.getBoundingClientRect(); setTilt([((e.clientX - r.left) / r.width - 0.5) * 16, -((e.clientY - r.top) / r.height - 0.5) * 16]); }}
        onPointerLeave={() => { touched.current = false; setTilt([0, 0]); setPress(false); }} onPointerDown={() => setPress(true)} onPointerUp={() => setPress(false)}
        onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); if (p.flip) setFlipped(!flipped); }}
        style={{ all: "unset", display: "block", cursor: p.flip ? "pointer" : "default", width: p.w, height: h, position: "relative", transformStyle: "preserve-3d", transform: `scale(${press ? 0.96 : 1}) rotateY(${tx + (flipped ? 180 : 0)}deg) rotateX(${ty}deg)`, transition: touched.current || !p.lenticular ? `transform 600ms ${EASE}` : "none" }}>
        <div style={face}>{(p.lenticular ? p.card.views : [p.card.front]).map((src: string, i: number) => <div key={src} style={{ position: "absolute", inset: 0, opacity: i === vi ? 1 : 0, transition: "opacity 160ms linear" }}>{p.card.renderImg(src, `${D.archetype.join(" ")} card, ${p.lenticular ? VIEW_NAMES(n)[i] + " view" : "front"}`)}</div>)}</div>
        <div style={{ ...face, transform: "rotateY(180deg)" }}>{p.card.renderImg(p.card.back, `Card back: ${D.name}'s ${D.year} stats`)}
          {p.card.backLit ? <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", WebkitMaskImage: GLOSS, maskImage: GLOSS, WebkitMaskSize: "300% 100%", maskSize: "300% 100%", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", WebkitMaskPosition: `${50 + tx * 1.25}% 0`, maskPosition: `${50 + tx * 1.25}% 0`, transition: touched.current || !p.lenticular ? `mask-position 600ms ${EASE}, -webkit-mask-position 600ms ${EASE}` : "none" }}>{p.card.renderImg(p.card.backLit, "")}</div> : null}</div>
      </Tag>{p.flip ? <span id={desc} hidden>{CARD_DESC}</span> : null}
    </div>
    {p.lenticular ? <div style={{ display: "flex", gap: 8 }}>{p.card.views.map((_: string, i: number) => <span key={i} style={{ width: 24, height: 4, borderRadius: 2, background: i === vi ? fg(p.light) : col(p.light, 0.24), transition: "background 160ms" }} />)}</div> : null}
  </div>;
}
function FrameCardReveal(c: FrameCtx) {
  return <Shell justify="space-between">
    <Fade d={100} ko><Label>{`Your card · ${D.year} edition`}</Label><div style={{ ...TS.lead, color: INK.paper, marginTop: 16 }}>{D.cardTitle}</div></Fade>
    <Fade d={500} y={48} style={{ alignSelf: "center" }}><CardSlot card={c.card} w={256} light={false} /></Fade>
    <Fade d={1000} ko><Label>Tilt it · tap to keep going</Label></Fade>
  </Shell>;
}
// ---------- 9 · Card (expand / share / save / replay)
// The card is the keepsake, so the frame ends on actions. Share and Save each offer the card alone or the whole Wrapped
// on one page: images painted from the story's data with the link to make your own printed on them, so it travels with
// the picture wherever it's posted. The corner button lifts the card to fill the screen over a blur of everything else.
const REPO_URL = "https://github.com/ac14choudhary/Builder-wrapped-skill";
const REPO_SHOW = "github.com/ac14choudhary/Builder-wrapped-skill";
const CAPTION = `${D.share}\nMake your own: ${REPO_URL}`;
const MODAL = { current: null as null | (() => void) }; // an open sheet or the full-screen card: Escape closes it and the story's keys wait
const ICON: Record<string, string> = {
  share: "M8 9.5V2.2M5.2 5 8 2.2 10.8 5M3.5 8.5V13h9V8.5",
  save: "M8 2.2v7.5M5.2 6.9 8 9.7l2.8-2.8M3.5 13h9",
  replay: "M3.3 8a4.7 4.7 0 1 0 1.4-3.3M3.3 2.6v2.8h2.8",
  expand: "M9.6 2.6h3.8v3.8M13.4 2.6 9.3 6.7M6.4 13.4H2.6V9.6M2.6 13.4l4.1-4.1",
  close: "M4 4l8 8M12 4l-8 8",
  link: "M6.9 9.1l2.2-2.2M7.6 4.4l.9-.9a2.5 2.5 0 0 1 3.5 3.5l-.9.9M8.4 11.6l-.9.9A2.5 2.5 0 0 1 4 9l.9-.9",
};
function Icon(p: { d: string; size?: number }) {
  const s = p.size || 16;
  return <svg width={s} height={s} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: "none", display: "block" }}><path d={ICON[p.d]} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
// Tab stays inside an open sheet or the full-screen card
function trapTab(root: HTMLElement | null, e: { key: string; shiftKey: boolean; preventDefault: () => void }) {
  if (e.key !== "Tab" || !root) return;
  const f = Array.from(root.querySelectorAll("button:not([disabled])")) as HTMLElement[]; if (!f.length) return;
  const i = f.indexOf(document.activeElement as HTMLElement); e.preventDefault();
  f[e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length].focus();
}
function FrameCard(c: FrameCtx) {
  const [toast, setToast] = useState(""); const [sheet, setSheet] = useState<null | "share" | "save">(null);
  const set = useShareSet(c.card); const slot = useRef<HTMLDivElement | null>(null); const tid = useRef(0);
  const say = (s: string) => { setToast(s); window.clearTimeout(tid.current); tid.current = window.setTimeout(() => setToast(""), 2600); };
  const expand = () => { const el = slot.current && slot.current.querySelector("[data-card-slot]"); if (el) c.expand(el.getBoundingClientRect()); };
  return <>
    <Shell>
      <Fade d={100} ko><Label light>{`That’s a wrap · ${D.year}`}</Label><div style={{ ...TS.lead, color: INK.riso, marginTop: 16 }}>{c.card.views.length > 2 ? "Tilt for three views. Tap to flip." : "Tilt for two views. Tap to flip."}</div></Fade>
      <Fade d={300} y={48} style={{ alignSelf: "center" }}><div ref={slot} style={{ position: "relative", opacity: c.focused ? 0 : 1 }}>
        <CardSlot card={c.card} w={256} light flip lenticular />
        <IconBtn icon="expand" label="Expand the card" on={expand} size={40} raised style={{ position: "absolute", top: -14, right: -14 }} />
      </div></Fade>
      <Fade d={800} ko><div style={{ display: "flex", gap: 8 }}>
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
    style={{ ...TS.label, flex: p.grow || 1, minWidth: 0, height: 48, borderRadius: 24, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, border: p.primary ? "none" : "1px solid rgba(26,26,31,0.32)", background: p.primary ? (hover ? "#2A2A31" : INK.riso) : (hover ? "rgba(26,26,31,0.08)" : "transparent"), color: p.primary ? "#F4EFE6" : INK.riso, cursor: "pointer", transform: press ? "scale(0.96)" : "scale(1)", transition: `transform 160ms ${EASE}, background 160ms` }}>{p.icon ? <Icon d={p.icon} /> : null}{p.label}</button>;
}
function IconBtn(p: { icon: string; label: string; on: () => void; size?: number; raised?: boolean; style?: CSSProperties }) {
  const [press, setPress] = useState(false); const [hover, setHover] = useState(false); const s = p.size || 48;
  return <button data-interactive="1" aria-label={p.label} title={p.label} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); p.on(); }} onPointerDown={() => setPress(true)} onPointerUp={() => setPress(false)} onPointerEnter={() => setHover(true)} onPointerLeave={() => { setPress(false); setHover(false); }}
    style={{ all: "unset", boxSizing: "border-box", width: s, height: s, flex: "none", borderRadius: s / 2, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: INK.riso,
      background: p.raised ? (hover ? "#FFFFFF" : "#F7F2EA") : (hover ? "rgba(26,26,31,0.08)" : "transparent"),
      boxShadow: p.raised ? "inset 0 0 0 1px rgba(26,26,31,0.14), 0 6px 16px rgba(26,26,31,0.2)" : "inset 0 0 0 1px rgba(26,26,31,0.32)",
      transform: press ? "scale(0.94)" : "scale(1)", transition: `transform 160ms ${EASE}, background 160ms`, ...p.style }}><Icon d={p.icon} /></button>;
}
// ---- Share images, painted on canvas from the story's data (no page capture, so they look the same in every browser)
type ShareImg = { name: string; url: string; file: File | null };
type ShareSet = { card: ShareImg; wrapped: ShareImg };
type Glow3 = { c: number[]; x: number; y: number; r: number; a: number };
type Painter = { g: CanvasRenderingContext2D; ops: (() => void)[]; ko: number[][] };
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const PSANS = (w: number, px: number) => `${w} ${px}px ${F_SANS}`;
const PMONO = (px: number) => `500 ${px}px ${F_MONO}`;
function painter(W: number, H: number): [HTMLCanvasElement, Painter] {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  return [cv, { g: cv.getContext("2d") as CanvasRenderingContext2D, ops: [], ko: [] }];
}
// The story's Bayer field at the share size: square dots on a grid, one threshold per cell. Words and the card keep a
// clearing of their own, as the story's knock-outs do: no strip through the field, no scrim behind the text.
function ditherField(P: Painter, W: number, H: number, glows: Glow3[], pitch: number, dot: number) {
  const g = P.g;
  for (let j = 0, y = 0; y < H; j++, y += pitch) for (let i = 0, x = 0; x < W; i++, x += pitch) {
    const cx = x + pitch / 2, cy = y + pitch / 2;
    if (P.ko.some((k: number[]) => cx > k[0] && cx < k[0] + k[2] && cy > k[1] && cy < k[1] + k[3])) continue;
    let v = 0; let c: number[] | null = null;
    for (const gl of glows) { const dx = (cx - gl.x) / gl.r, dy = (cy - gl.y) / gl.r; const e = gl.a * Math.exp(-2.4 * (dx * dx + dy * dy)); if (e > v) { v = e; c = gl.c; } }
    if (c && v > (BAYER4[(j % 4) * 4 + (i % 4)] + 0.5) / 16) { g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect(x + (pitch - dot) / 2, y + (pitch - dot) / 2, dot, dot); }
  }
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
function wrapTo(g: CanvasRenderingContext2D, s: string, font: string, max: number): string[] {
  g.font = font; const out: string[] = []; let cur = "";
  for (const w of s.split(/\s+/)) { const t = cur ? `${cur} ${w}` : w; if (!cur || g.measureText(t).width <= max) cur = t; else { out.push(cur); cur = w; } }
  if (cur) out.push(cur); return out;
}
// the largest size from px down to min that keeps s within `lines` lines of max (cut after that)
function fitText(g: CanvasRenderingContext2D, s: string, weight: number, px: number, max: number, lines: number, min: number): [number, string[]] {
  for (let f = px; f > min; f -= 2) { const l = wrapTo(g, s, PSANS(weight, f), max); if (l.length <= lines) return [f, l]; }
  return [min, wrapTo(g, s, PSANS(weight, min), max).slice(0, lines)];
}
function fitMono(g: CanvasRenderingContext2D, s: string, px: number, max: number): number { // a spaced mono label's size on one line
  for (let f = px; f > 14; f -= 1) { g.font = PMONO(f); if (g.measureText(s).width + s.length * 0.08 * f <= max) return f; }
  return 14;
}
function fitOne(g: CanvasRenderingContext2D, s: string, weight: number, px: number, max: number): number {
  g.font = PSANS(weight, px); return Math.min(px, Math.floor(px * max / Math.max(1, g.measureText(s).width)));
}
function brandGlyph(P: Painter, x: number, y: number, size: number, rgb: string) { // the chrome's 3×3 Bayer mark
  const order = [0, 5, 2, 7, 4, 1, 3, 8, 6]; const q = size / 11;
  P.ko.push([x - 14, y - 14, size + 28, size + 28]);
  P.ops.push(() => order.forEach((o: number, k: number) => { P.g.fillStyle = o === 4 ? INK.ember : `rgba(${rgb},${0.35 + o * 0.08})`; P.g.fillRect(x + (k % 3) * 4 * q, y + Math.floor(k / 3) * 4 * q, 3 * q, 3 * q); }));
}
function drawCard(P: Painter, img: HTMLImageElement, x: number, y: number, w: number, light: boolean, rot = 0) {
  const h = w * 1008 / 720; const pad = 36;
  P.ko.push([x - pad, y - pad, w + pad * 2, h + pad * 2 + 24]);
  P.ops.push(() => { const g = P.g; g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(rot);
    if (light) { g.shadowColor = "rgba(26,26,31,0.5)"; g.shadowBlur = 3; g.drawImage(img, -w / 2, -h / 2, w, h); }
    g.shadowColor = light ? "rgba(26,26,31,0.24)" : "rgba(0,0,0,0.55)"; g.shadowBlur = 72; g.shadowOffsetY = 32; g.drawImage(img, -w / 2, -h / 2, w, h); g.restore(); });
}
function finish(P: Painter, W: number, H: number, base: string, glows: Glow3[], pitch: number, dot: number) {
  P.g.fillStyle = base; P.g.fillRect(0, 0, W, H); ditherField(P, W, H, glows, pitch, dot); P.ops.forEach((f: () => void) => f());
}
// The card on the last frame's riso paper, 4:5
function paintCardShare(img: HTMLImageElement): HTMLCanvasElement {
  const W = 1080, H = 1350, X = 80; const [cv, P] = painter(W, H); const ink = "26,26,31";
  brandGlyph(P, X, 82, 30, ink);
  put(P, "BUILDER WRAPPED", X + 50, 108, PMONO(28), 28, `rgba(${ink},0.92)`, { ls: 0.08 });
  put(P, String(D.year), W - X, 108, PMONO(28), 28, `rgba(${ink},0.92)`, { ls: 0.08, right: true });
  const cw = 620; drawCard(P, img, (W - cw) / 2, 170, cw, true);
  put(P, "Make your own Builder Wrapped", X, 1176, PSANS(300, 52), 52, INK.riso);
  put(P, REPO_SHOW, X, 1240, PMONO(28), 28, `rgba(${ink},0.88)`);
  finish(P, W, H, "rgb(244,239,230)", [{ c: [242, 92, 42], x: W * 0.08, y: H * 0.32, r: 560, a: 0.95 }, { c: [31, 95, 122], x: W * 0.96, y: H * 0.78, r: 540, a: 0.9 }, { c: [243, 199, 77], x: W * 0.9, y: H * 0.06, r: 400, a: 0.85 }], 12, 8);
  return cv;
}
// Six of the story's numbers for the one-page Wrapped, the most telling first
function posterStats(): [string, string][] {
  const s: [string, string][] = [[NUM(D.repos), "REPOS"], [NUM(D.activeDays), "ACTIVE DAYS"], [`${D.flagship.share}%`, `ON ${String(D.flagship.name).toUpperCase()}`]];
  if (D.withAgents > 0) s.push([NUM(D.withAgents), "WITH AGENTS"]);
  if (D.github) s.push([NUM(D.github.rows[0][1]), String(D.github.rows[0][0]).toUpperCase()]);
  if (D.streak.n >= 2) s.push([NUM(D.streak.n), "DAY STREAK"]);
  s.push([HOUR_FULL(D.peakHour), "PEAK HOUR"]);
  if (D.newRepos > 0) s.push([NUM(D.newRepos), "NEW REPOS"]);
  s.push([`${D.late.share}%`, "AFTER DARK"]);
  return s.slice(0, 6);
}
// The whole Wrapped on one page, 9:16, in the story's dark field
function paintPoster(img: HTMLImageElement): HTMLCanvasElement {
  const W = 1080, H = 1920, X = 88, R = W - X, CW = W - 2 * X; const [cv, P] = painter(W, H); const g = P.g;
  const pap = (a: number) => `rgba(244,237,228,${a})`;
  brandGlyph(P, X, 82, 30, "244,237,228");
  put(P, "BUILDER WRAPPED", X + 50, 108, PMONO(26), 26, pap(0.92), { ls: 0.08 });
  const win = String(D.window).toUpperCase(); put(P, win, R, 108, PMONO(fitMono(g, win, 26, 470)), 26, pap(0.92), { ls: 0.08, right: true });
  let y = 250;
  const [hf, hl] = fitText(g, `${D.name}’s year, as a build.`, 300, 72, CW, 2, 48);
  hl.forEach((l: string) => { put(P, l, X, y, PSANS(300, hf), hf, INK.paper); y += Math.round(hf * 1.12); });
  const hero = NUM(D.contributions); const big = fitOne(g, hero, 300, 300, CW);
  y += Math.round(big * 0.74); put(P, hero, X - big * 0.03, y, PSANS(300, big), big, INK.paper, { pad: 20 });
  y += 86; put(P, String(D.glow.label).toUpperCase(), X, y, PMONO(26), 26, INK.accentSm, { ls: 0.08 });
  y += 54; wrapTo(g, D.glow.sub, PSANS(400, 32), CW).slice(0, 2).forEach((l: string) => { put(P, l, X, y, PSANS(400, 32), 32, pap(0.92)); y += 44; });
  y += 60; const cw3 = CW / 3;
  posterStats().forEach(([v, l]: [string, string], i: number) => { const cx = X + (i % 3) * cw3, cy = y + Math.floor(i / 3) * 172;
    const f = fitOne(g, v, 300, 84, cw3 - 28); put(P, v, cx, cy + 76, PSANS(300, f), f, INK.paper);
    put(P, l, cx, cy + 118, PMONO(fitMono(g, l, 22, cw3 - 28)), 22, pap(0.86), { ls: 0.08 }); });
  y += 2 * 172 + 36;
  // a line of the year's song beside the card, then the builder type
  const cardW = 300, colW = CW - cardW - 48;
  drawCard(P, img, R - cardW, y + 8, cardW, false, 0.035);
  const ly = (D.lyrics || []).slice().sort((a: [string, string], b: [string, string]) => Math.abs(a[0].length - 40) - Math.abs(b[0].length - 40))[0];
  if (ly) { put(P, "YOUR OWN WORDS", X, y + 26, PMONO(22), 22, INK.accentSm, { ls: 0.08 });
    const [lf, ll] = fitText(g, `“${ly[0]}”`, 300, 44, colW, 3, 30); let yy = y + 26 + 64;
    ll.forEach((l: string) => { put(P, l, X, yy, PSANS(300, lf), lf, INK.paper); yy += Math.round(lf * 1.25); });
    put(P, ly[1], X, yy + 6, PSANS(400, 24), 24, pap(0.86)); }
  const ty = y + 300; put(P, "YOUR BUILDER TYPE", X, ty, PMONO(22), 22, INK.accentSm, { ls: 0.08 });
  const af = Math.min(...D.archetype.map((a: string) => fitOne(g, a, 300, 76, colW)));
  put(P, D.archetype[0], X, ty + 18 + af, PSANS(300, af), af, INK.paper); put(P, D.archetype[1], X, ty + 18 + Math.round(af * 2.05), PSANS(300, af), af, INK.amber);
  // the link, so the page carries it wherever it goes
  put(P, "MAKE YOUR OWN", X, H - 128, PMONO(24), 24, INK.accentSm, { ls: 0.08 });
  put(P, REPO_SHOW, X, H - 82, PMONO(28), 28, INK.paper);
  finish(P, W, H, "rgb(14,12,16)", [{ c: [255, 107, 61], x: W * 1.02, y: H * 0.34, r: 600, a: 0.8 }, { c: [255, 181, 71], x: W * 0.02, y: H * 0.98, r: 520, a: 0.6 }, { c: [95, 225, 217], x: -W * 0.04, y: H * 0.02, r: 420, a: 0.5 }], 12, 8);
  return cv;
}
// Both images, painted once the card is: ready before Share is tapped, since a share sheet must open within the tap.
function useShareSet(card: CardSlotProps): ShareSet | null {
  const [s, setS] = useState<ShareSet | null>(null);
  useEffect(() => {
    if (!card.front) return undefined; let live = true;
    (async () => {
      const fonts = document.fonts as unknown as { load: (f: string) => Promise<unknown> };
      await Promise.all([PSANS(300, 40), PSANS(400, 20), PMONO(14)].map((f: string) => fonts.load(f).catch(() => undefined)));
      const img = await new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = card.front; });
      const toImg = (cv: HTMLCanvasElement, name: string) => new Promise<ShareImg>((res) => cv.toBlob((b: Blob | null) => res(b ? { name, url: URL.createObjectURL(b), file: new File([b], name, { type: "image/png" }) } : { name, url: cv.toDataURL("image/png"), file: null }), "image/png"));
      const out = { card: await toImg(paintCardShare(img), `builder-wrapped-${D.year}-card.png`), wrapped: await toImg(paintPoster(img), `builder-wrapped-${D.year}.png`) };
      if (live) setS(out);
    })().catch((e: unknown) => console.error("share images", e));
    return () => { live = false; };
  }, [card.front]);
  return s;
}
// The choice sheet: the card or the whole Wrapped, each previewed as the image that goes out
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
  const act = (img: ShareImg) => {
    const download = () => { const a = document.createElement("a"); a.href = img.url; a.download = img.name; document.body.appendChild(a); a.click(); a.remove(); };
    const done = (s: string) => { p.say(s); shut.current(); };
    if (p.mode === "save") { try { download(); done("Saved"); } catch (e) { done("Save isn't available here"); } return; }
    const fallback = () => { try { download(); } catch (e) { /* nowhere to save */ }
      if (navigator.clipboard) navigator.clipboard.writeText(CAPTION).then(() => done("Saved · caption and link copied"), () => done("Saved the image")); else done("Saved the image"); };
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files: File[]; title: string; text: string }) => Promise<void> };
    if (img.file && nav.share && nav.canShare && nav.canShare({ files: [img.file] })) nav.share({ files: [img.file], title: `My ${D.year} Builder Wrapped`, text: CAPTION }).then(() => done("Shared"), (e: { name?: string }) => { if (!e || e.name !== "AbortError") fallback(); });
    else fallback();
  };
  return <div data-interactive="1" role="dialog" aria-modal="true" aria-label={`${verb} your Builder Wrapped`} onKeyDown={(e: { key: string; shiftKey: boolean; preventDefault: () => void }) => trapTab(panel.current, e)} style={{ position: "absolute", inset: 0 }}>
    <div onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); shut.current(); }} style={{ position: "absolute", inset: 0, background: `rgba(244,239,230,${on ? 0.36 : 0})`, backdropFilter: `blur(${on ? 12 : 0}px)`, WebkitBackdropFilter: `blur(${on ? 12 : 0}px)`, transition: `background 280ms ${EASE}, backdrop-filter 280ms ${EASE}, -webkit-backdrop-filter 280ms ${EASE}` }} />
    <div ref={panel} style={{ position: "absolute", left: 12, right: 12, bottom: 12, padding: 24, borderRadius: 32, background: "#F7F2EA", boxShadow: "0 0 0 1px rgba(26,26,31,0.1), 0 24px 56px rgba(26,26,31,0.22)", transform: on || p.reduced ? "none" : "translateY(40px)", opacity: on ? 1 : 0, transition: `transform 380ms ${EASE}, opacity 240ms ${EASE}` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 40 }}><Label light>{verb}</Label><IconBtn icon="close" label="Close" size={40} on={() => shut.current()} style={{ marginRight: -8 }} /></div>
      <div style={{ ...TS.lead, fontSize: 24, lineHeight: "32px", color: INK.riso, marginTop: 4 }}>{`${verb} your card, or your whole year.`}</div>
      <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
        <Tile img={p.set ? p.set.card : null} title="Your card" sub="The card on its own" label={`${verb} your card`} on={act} />
        <Tile img={p.set ? p.set.wrapped : null} title="Whole Wrapped" sub="The year on one page" label={`${verb} your whole Wrapped`} on={act} />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 20, ...TS.body, fontSize: 14, lineHeight: "20px", color: "rgba(26,26,31,0.76)" }}><Icon d="link" />Both carry the link to make your own.</div>
    </div>
  </div>;
}
function Tile(p: { img: ShareImg | null; title: string; sub: string; label: string; on: (img: ShareImg) => void }) {
  const [hover, setHover] = useState(false); const [press, setPress] = useState(false);
  return <button data-interactive="1" data-tile="1" disabled={!p.img} aria-label={p.label} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); if (p.img) p.on(p.img); }}
    onPointerEnter={() => setHover(true)} onPointerLeave={() => { setHover(false); setPress(false); }} onPointerDown={() => setPress(true)} onPointerUp={() => setPress(false)}
    style={{ all: "unset", flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 12, cursor: p.img ? "pointer" : "progress", borderRadius: 18, transform: press ? "scale(0.97)" : "scale(1)", transition: `transform 160ms ${EASE}` }}>
    <span style={{ height: 208, borderRadius: 18, display: "flex", alignItems: "center", justifyContent: "center", background: `rgba(26,26,31,${hover ? 0.1 : 0.06})`, boxShadow: `inset 0 0 0 1px rgba(26,26,31,${hover ? 0.24 : 0.12})`, transition: "background 160ms, box-shadow 160ms" }}>
      {p.img ? <img src={p.img.url} alt="" draggable={false} style={{ maxWidth: "84%", maxHeight: "86%", borderRadius: 6, boxShadow: "0 8px 20px rgba(26,26,31,0.22)", transform: hover ? "translateY(-2px)" : "none", transition: `transform 200ms ${EASE}` }} /> : <span style={{ ...TS.label, fontSize: 12, color: "rgba(26,26,31,0.72)" }}>Painting…</span>}
    </span>
    <span style={{ display: "flex", flexDirection: "column", gap: 2, paddingLeft: 4 }}><span style={{ ...TS.body, fontSize: 18, lineHeight: "24px", color: INK.riso }}>{p.title}</span><span style={{ ...TS.body, fontSize: 14, lineHeight: "20px", color: "rgba(26,26,31,0.76)" }}>{p.sub}</span></span>
  </button>;
}
// The card lifted to fill the screen over a blur of the story: it flies up from where it sits, and back on close.
function CardFocus(p: { card: CardSlotProps; from: DOMRect; reduced: boolean; onLift: () => void; onClose: () => void }) {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [ph, setPh] = useState(0); // 0 measuring, 1 at the story's card, 2 open, 3 going back
  const [from, setFrom] = useState({ t: "none", o: "50% 50%" });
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
  return <div ref={root} role="dialog" aria-modal="true" aria-label={`${D.archetype.join(" ")} card, full screen`} onKeyDown={(e: { key: string; shiftKey: boolean; preventDefault: () => void }) => trapTab(root.current, e)}
    style={{ position: "fixed", inset: 0, zIndex: 20, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 20, fontFamily: F_SANS }}>
    <div onClick={shut} style={{ position: "absolute", inset: 0, background: `rgba(5,5,7,${open ? 0.66 : 0})`, backdropFilter: `blur(${open ? 24 : 0}px)`, WebkitBackdropFilter: `blur(${open ? 24 : 0}px)`, transition: `background 360ms ${EASE}, backdrop-filter 360ms ${EASE}, -webkit-backdrop-filter 360ms ${EASE}` }} />
    <div ref={box} style={{ position: "relative", transformOrigin: from.o, transform: fly ? from.t : "none", opacity: ph === 0 || (p.reduced && !open) ? 0 : 1, transition: ph >= 2 ? `transform ${ph === 3 ? 360 : 520}ms ${EASE}, opacity 200ms linear` : "none" }}>
      <CardSlot card={p.card} w={w} light={false} flip lenticular descId="bw-card-desc-full" />
    </div>
    <div style={{ position: "relative", pointerEvents: "none", ...TS.label, fontSize: 13, color: "rgba(244,237,228,0.9)", opacity: open ? 1 : 0, transition: "opacity 300ms linear" }}>{`${p.card.views.length > 2 ? "Tilt for three views" : "Tilt for two views"} · tap to flip`}</div>
    <button ref={closeBtn} aria-label="Close" onClick={shut} style={{ all: "unset", position: "absolute", top: 20, right: 20, width: 48, height: 48, borderRadius: 24, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: INK.paper, background: "rgba(244,237,228,0.12)", boxShadow: "inset 0 0 0 1px rgba(244,237,228,0.28)", opacity: open ? 1 : 0, transition: "opacity 300ms linear" }}><Icon d="close" size={18} /></button>
  </div>;
}

// Brand mark in the chrome (replaces the handle): a 3x3 Bayer-dot glyph plus the year.
function BrandMark(p: { light: boolean }) {
  const order = [0, 5, 2, 7, 4, 1, 3, 8, 6]; const c = p.light ? "26,26,31" : "244,237,228";
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 8, ...TS.label, fontSize: 14, color: col(p.light, 0.92) }}>
    <svg width={11} height={11} viewBox="0 0 11 11" aria-hidden="true">{order.map((o: number, k: number) => <rect key={k} x={(k % 3) * 4} y={Math.floor(k / 3) * 4} width={3} height={3} fill={o === 4 ? INK.ember : `rgba(${c},${0.35 + o * 0.08})`} />)}</svg>{D.year}</span>;
}
// ---------- the story
type FrameDef = { scene: number; name: string; dur: number; wait?: boolean; tap?: boolean; render: (c: FrameCtx) => ReactNode };
const SCENE_NAME: Record<number, string> = { 0: "Compile", 1: "Glow-up", 2: "Shipped", 3: "Own words", 4: "Ship nights", 5: "Hours", 7: "How you built", 8: "Archetype", 9: "Card" };
const SCENE_TRANS: Record<number, TransKind> = { 0: "dither", 1: "dither", 2: "wipe", 3: "dissolve", 4: "dither", 5: "wipe", 7: "dissolve", 8: "dither", 9: "wipe" };
type FrameOpt = FrameDef & { when?: boolean };
const ALL_FRAMES: FrameOpt[] = [
  { scene: 0, name: "Tap to start", dur: 0, wait: true, render: (c: FrameCtx) => <FrameCompile {...c} /> },
  { scene: 0, name: "Build complete", dur: 4500, render: (c: FrameCtx) => <FrameReady {...c} /> },
  { scene: 1, name: `${NUM(D.contributions)} ${D.contributions === 1 ? String(D.unit).replace(/s$/, "") : D.unit}`, dur: 6500, render: (c: FrameCtx) => <FrameGlow {...c} /> },
  { scene: 1, name: `${D.surge.range} surge`, dur: 6500, render: (c: FrameCtx) => <FrameSurge {...c} /> },
  { scene: 1, name: "On GitHub", dur: 6000, when: !!D.github, render: (c: FrameCtx) => <FrameGitHub {...c} /> },
  { scene: 2, name: D.surfacesTitle, dur: 6000, when: D.surfaces.length > 0, render: (c: FrameCtx) => <FrameSurfaces {...c} /> },
  { scene: 2, name: `Flagship: ${D.flagship.name}`, dur: 6000, render: (c: FrameCtx) => <FrameFlagship {...c} /> },
  { scene: 2, name: "Top repos", dur: 6500, when: D.top5.length > 1, render: (c: FrameCtx) => <FrameTop5 {...c} /> },
  { scene: 2, name: `${NUM(D.newRepos)} new repo${D.newRepos === 1 ? "" : "s"}`, dur: 6000, when: D.newRepos > 0, render: (c: FrameCtx) => <FrameNewRepos {...c} /> },
  { scene: 3, name: "Lyrics", dur: 400 + D.lyrics.length * LYRIC_MS + 600, when: D.lyrics.length >= 3, render: (c: FrameCtx) => <FrameLyrics {...c} /> },
  { scene: 3, name: "Favourite verb", dur: 6000, when: D.verbs.length >= 3, render: (c: FrameCtx) => <FrameVerbs {...c} /> },
  { scene: 3, name: "Word of the year", dur: 5500, when: !!D.topWord, render: (c: FrameCtx) => <FrameWord {...c} /> },
  { scene: 4, name: "Tour dates", dur: 7000, when: D.tour.length >= 3, render: (c: FrameCtx) => <FrameTour {...c} /> },
  { scene: 4, name: "Busiest day", dur: 5500, render: () => <FrameBigStat label={`Busiest day · ${D.busiest.date}`} value={D.busiest.n} line="commits in one day." sub={NB(`First at ${D.busiest.first}. Last at ${D.busiest.last}.`)} /> },
  { scene: 4, name: "Longest streak", dur: 5500, when: D.streak.n >= 2, render: () => <FrameBigStat label="Longest streak" value={D.streak.n} line="days in a row." sub={`${D.streak.from} → ${D.streak.to}`} extra={<StreakDots />} /> },
  { scene: 4, name: "Late nights", dur: 5500, render: () => <FrameBigStat label="Night shift · 10 PM to 4 AM" value={D.late.share} suffix="%" line="of commits after dark." sub={NB(`${D.late.commits} commits between 10 PM and 4 AM.`)} /> },
  { scene: 5, name: "Guess your hour", dur: 6000, wait: true, render: (c: FrameCtx) => <FrameHours {...c} /> },
  { scene: 5, name: D.weekTitle, dur: 6000, render: (c: FrameCtx) => <FrameWeek {...c} /> },
  { scene: 7, name: `${D.langShare}% ${D.langs.length ? D.langs[0][0] : ""}`, dur: 6000, when: D.langs.length > 0, render: (c: FrameCtx) => <FrameLang {...c} /> },
  { scene: 7, name: "Language ridgeline", dur: 6500, when: D.ridgeKeys.length >= 2, render: (c: FrameCtx) => <FrameRidge {...c} /> },
  { scene: 7, name: "You and agents", dur: 6000, render: (c: FrameCtx) => <FrameAgents {...c} /> },
  { scene: 7, name: "Your AI tools", dur: 6000, when: D.aiTools.length > 0, render: (c: FrameCtx) => <FrameTools {...c} /> },
  { scene: 8, name: "Builder type", dur: 6500, render: (c: FrameCtx) => <FrameArchetype {...c} /> },
  { scene: 8, name: "Card reveal", dur: 7000, render: (c: FrameCtx) => <FrameCardReveal {...c} /> },
  { scene: 9, name: "Card", dur: 0, render: (c: FrameCtx) => <FrameCard {...c} /> },
];
const FRAMES: FrameDef[] = ALL_FRAMES.filter((f: FrameOpt) => f.when !== false);
const STORY_SCENES = FRAMES.map((f: FrameDef) => f.scene).filter((x: number, i: number, a: number[]) => a.indexOf(x) === i); // scene 6 (most touched) stays hidden: no audience data

type ProtoProps = { card: CardSlotProps; fit?: "width" | "contain"; startFrame?: number; autoplay?: boolean; onFrame?: (i: number) => void };
function BuilderWrappedStory(props: ProtoProps) {
  useFonts(); const reduced = useReduced();
  const [idx, setIdx] = useState(props.startFrame || 0); const [nonce, setNonce] = useState(0);
  const [scale, setScale] = useState(1);
  const outer = useRef<HTMLDivElement | null>(null); const stage = useRef<HTMLDivElement | null>(null); const cv = useRef<HTMLCanvasElement | null>(null);
  const eng = useRef<BgEngine | null>(null); const fxr = useRef<FxApi | null>(null); const fxc = useRef<HTMLCanvasElement | null>(null); const burstAt = useRef(-99); const idxRef = useRef(idx); const elapsed = useRef(0); const unlocked = useRef(false); const paused = useRef(false);
  const [focus, setFocus] = useState<DOMRect | null>(null); const [lifted, setLifted] = useState(false); // the card, full screen
  const fills = useRef<(HTMLDivElement | null)[]>([]); const [userPaused, setUserPaused] = useState(false); const userPausedRef = useRef(false); const downAt = useRef(0); const holdTimer = useRef(0);
  const go = (n: number) => { const k = Math.max(0, Math.min(FRAMES.length - 1, n)); if (k === idxRef.current) return; idxRef.current = k; elapsed.current = 0; unlocked.current = false; setIdx(k); setNonce((x: number) => x + 1); if (props.onFrame) props.onFrame(k); };
  const toggle = () => { userPausedRef.current = !userPausedRef.current; setUserPaused(userPausedRef.current); };
  const api = useRef({ go, toggle });
  api.current.go = go; api.current.toggle = toggle;
  useEffect(() => { const w = window as unknown as { __bw?: { go: (n: number) => void; count: number; pause: (b: boolean) => void } }; w.__bw = { go: (n: number) => api.current.go(n), count: FRAMES.length, pause: (b: boolean) => { paused.current = b; } }; }, []);
  // scale the 390x844 stage to its box
  useEffect(() => { const el = outer.current; if (!el) return; const fit = () => { const w = el.clientWidth; const h = window.innerHeight; setScale(props.fit === "contain" ? Math.min(w / SW, h / SH, 1.4) : Math.min(1, w / SW)); }; fit();
    const ro = new ResizeObserver(fit); ro.observe(el); window.addEventListener("resize", fit); return () => { ro.disconnect(); window.removeEventListener("resize", fit); }; }, []);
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
      const f = FRAMES[idxRef.current]; const can = props.autoplay !== false && !paused.current && !userPausedRef.current && f.dur > 0 && (!f.wait || unlocked.current);
      if (can) elapsed.current += dt * 1000;
      const sceneI = STORY_SCENES.indexOf(f.scene); const inScene = FRAMES.filter((x: FrameDef) => x.scene === f.scene); const bi = inScene.indexOf(f);
      const fp = f.dur > 0 ? Math.min(1, elapsed.current / f.dur) : (f.wait && !unlocked.current ? 0 : 1);
      fills.current.forEach((el: HTMLDivElement | null, i: number) => { if (!el) return; const v = i < sceneI ? 1 : i > sceneI ? 0 : (bi + fp) / inScene.length; el.style.width = `${v * 100}%`; });
      if (can && elapsed.current >= f.dur) api.current.go(idxRef.current + 1);
      raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => { e.size(); if (fx) fx.size(); }); ro.observe(c);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); }; }, [reduced]);
  // scene change: transition + knock-out rects for the overlay
  useEffect(() => { const e = eng.current; if (e) { e.setScene(FRAMES[idx].scene, SCENE_TRANS[FRAMES[idx].scene]); if (idx === 0) { e.setOv(0.12, 0.5, true); if (fxr.current) fxr.current.reset(); } }
    const measure = () => { const s = stage.current; if (!s || !eng.current) return; const sr = s.getBoundingClientRect(); const k = sr.width / SW;
      const rects: number[][] = []; s.querySelectorAll("[data-ko]").forEach((n: Element) => { const r = n.getBoundingClientRect(); const ty = /translateY\(([-\d.]+)px\)/.exec((n as HTMLElement).style.transform); const dy = ty ? Number(ty[1]) : 0; // a Fade that hasn't risen yet sits lower than it will
        if (r.width > 0) rects.push([(r.left - sr.left) / k - 8, (r.top - sr.top) / k - dy - 8, r.width / k + 16, r.height / k + 16]); }); eng.current.setKo(rects); };
    const ids = [200, 900, 2000, 3200].map((ms: number) => window.setTimeout(measure, ms)); return () => ids.forEach((i: number) => window.clearTimeout(i)); }, [idx, scale]);
  useEffect(() => { const k = (ev: KeyboardEvent) => { if (MODAL.current) { if (ev.key === "Escape") { ev.preventDefault(); MODAL.current(); } return; } if (ev.key === "ArrowRight") api.current.go(idxRef.current + 1); else if (ev.key === "ArrowLeft") api.current.go(idxRef.current - 1); else if ((ev.key === " " || ev.key === "Enter") && !(ev.target instanceof HTMLButtonElement)) { ev.preventDefault(); if (START.current) START.current(); else if (ev.key === " ") api.current.toggle(); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
  const f = FRAMES[idx]; const light = f.scene === 9;
  const isInteractive = (t: EventTarget | null) => { let n = t as HTMLElement | null; while (n && n !== stage.current) { if (n.dataset && n.dataset.interactive) return true; n = n.parentElement; } return false; };
  const onDown = (e: { target: EventTarget | null }) => { if (isInteractive(e.target)) return; downAt.current = performance.now(); holdTimer.current = window.setTimeout(() => { paused.current = true; }, 220); };
  const onUp = (e: { target: EventTarget | null; clientX: number }) => { window.clearTimeout(holdTimer.current); const held = performance.now() - downAt.current; const wasPaused = paused.current; paused.current = false;
    if (isInteractive(e.target) || downAt.current === 0) return; downAt.current = 0; if (wasPaused && held > 300) return;
    const s = stage.current; if (!s) return; const r = s.getBoundingClientRect(); const left = (e.clientX - r.left) < r.width / 3;
    if (left) go(idxRef.current - 1); else { const fr = FRAMES[idxRef.current]; if (fr.wait && !unlocked.current) return; go(idxRef.current + 1); } };
  const fxCtl: FxCtl = {
    hold: (v: number) => { const e = eng.current; if (e && idxRef.current === 0 && performance.now() - burstAt.current > 4000) e.setOv(0.12 + 0.3 * v * v, 3); if (fxr.current) fxr.current.hold(v); },
    burst: () => { burstAt.current = performance.now(); const e = eng.current; if (e) { e.setOv(1, 1 / 1.9); e.pulse(FX_CX, FX_CY, 1050); } if (fxr.current) fxr.current.burst(); },
    pocket: (hw: number, hh: number) => { if (fxr.current) fxr.current.pocket(hw, hh); } };
  const ctx: FrameCtx = { fx: fxCtl, light, reduced, card: props.card, unlock: () => { unlocked.current = true; }, next: () => api.current.go(idxRef.current + 1), replay: () => { api.current.go(0); }, expand: (r: DOMRect) => setFocus(r), focused: lifted };
  return <div ref={outer} style={{ width: "100%", display: "flex", justifyContent: "center" }}>
    <div style={{ width: SW * scale, height: SH * scale, position: "relative" }}>
      <div ref={stage} role="region" aria-hidden={focus ? true : undefined} aria-label={`Builder Wrapped story, ${SCENE_NAME[f.scene]}: ${f.name}`} onPointerDown={onDown} onPointerUp={onUp}
        style={{ position: "absolute", left: 0, top: 0, width: SW, height: SH, transform: `scale(${scale})`, transformOrigin: "0 0", borderRadius: 40, overflow: "hidden", background: INK.base, userSelect: "none", WebkitUserSelect: "none", touchAction: "manipulation", fontFamily: F_SANS }}>
        <canvas ref={cv} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
        <canvas ref={fxc} aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />
        <div style={{ position: "absolute", left: 16, right: 16, top: 16, display: "flex", gap: 4 }}>
          {STORY_SCENES.map((s: number, i: number) => <div key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: light ? "rgba(26,26,31,0.16)" : "rgba(244,237,228,0.24)", overflow: "hidden" }}><div ref={(el: HTMLDivElement | null) => { fills.current[i] = el; }} style={{ height: 4, width: "0%", background: light ? INK.riso : INK.paper }} /></div>)}
        </div>
        <div data-ko="1" style={{ position: "absolute", left: M, right: M, top: 40, display: "flex", justifyContent: "space-between" }}>
          <span style={{ ...TS.label, fontSize: 14, color: col(light, 0.92) }}>{SCENE_NAME[f.scene]}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <button data-interactive="1" aria-label={userPaused ? "Play the story" : "Pause the story"} aria-pressed={userPaused} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); toggle(); }}
              style={{ all: "unset", cursor: "pointer", width: 32, height: 32, margin: -8, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 16 }}>
              <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true">{userPaused ? <path d="M3 1.5 L10.5 6 L3 10.5 Z" fill={col(light, 0.92)} /> : <><rect x={2} y={1.5} width={3} height={9} rx={1} fill={col(light, 0.92)} /><rect x={7} y={1.5} width={3} height={9} rx={1} fill={col(light, 0.92)} /></>}</svg>
            </button><BrandMark light={light} /></span>
        </div>
        <div key={nonce} style={{ position: "absolute", inset: 0 }}>{f.render(ctx)}</div>
        <div aria-live="polite" style={SR}>{`${idx + 1} of ${FRAMES.length}. ${SCENE_NAME[f.scene]}: ${f.name}${userPaused ? ". Paused" : ""}`}</div>
      </div>
    </div>
    {focus ? <CardFocus card={props.card} from={focus} reduced={reduced} onLift={() => setLifted(true)} onClose={() => { setFocus(null); setLifted(false); }} /> : null}
  </div>;
}
//@@END
