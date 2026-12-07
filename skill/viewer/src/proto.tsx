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
type FrameCtx = { fx: FxCtl; light: boolean; unlock: () => void; next: () => void; replay: () => void; card: CardSlotProps; reduced: boolean };
type CardSlotProps = { front: string; views: string[]; back: string; renderImg: (src: string, alt: string) => ReactNode };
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
function CardSlot(p: { card: CardSlotProps; w: number; flip?: boolean; lenticular?: boolean; light: boolean }) {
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
      <Tag data-interactive="1" data-ko="1" {...(p.flip ? { "aria-label": flipped ? "Show card front" : "Flip card to the back", "aria-describedby": "bw-card-desc" } : { role: "img", "aria-label": CARD_DESC })}
        onPointerMove={(e: { currentTarget: HTMLButtonElement; clientX: number; clientY: number }) => { touched.current = true; const r = e.currentTarget.getBoundingClientRect(); setTilt([((e.clientX - r.left) / r.width - 0.5) * 16, -((e.clientY - r.top) / r.height - 0.5) * 16]); }}
        onPointerLeave={() => { touched.current = false; setTilt([0, 0]); setPress(false); }} onPointerDown={() => setPress(true)} onPointerUp={() => setPress(false)}
        onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); if (p.flip) setFlipped(!flipped); }}
        style={{ all: "unset", display: "block", cursor: p.flip ? "pointer" : "default", width: p.w, height: h, position: "relative", transformStyle: "preserve-3d", transform: `scale(${press ? 0.96 : 1}) rotateY(${tx + (flipped ? 180 : 0)}deg) rotateX(${ty}deg)`, transition: touched.current || !p.lenticular ? `transform 600ms ${EASE}` : "none" }}>
        <div style={face}>{(p.lenticular ? p.card.views : [p.card.front]).map((src: string, i: number) => <div key={src} style={{ position: "absolute", inset: 0, opacity: i === vi ? 1 : 0, transition: "opacity 160ms linear" }}>{p.card.renderImg(src, `${D.archetype.join(" ")} card, ${p.lenticular ? VIEW_NAMES(n)[i] + " view" : "front"}`)}</div>)}</div>
        <div style={{ ...face, transform: "rotateY(180deg)" }}>{p.card.renderImg(p.card.back, `Card back: ${D.name}'s ${D.year} stats`)}</div>
      </Tag>{p.flip ? <span id="bw-card-desc" hidden>{CARD_DESC}</span> : null}
    </div>
    {p.lenticular ? <div style={{ display: "flex", gap: 8 }}>{p.card.views.map((_: string, i: number) => <span key={i} style={{ width: 24, height: 4, borderRadius: 2, background: i === vi ? INK.riso : "rgba(26,26,31,0.2)", transition: "background 160ms" }} />)}</div> : null}
  </div>;
}
function FrameCardReveal(c: FrameCtx) {
  return <Shell justify="space-between">
    <Fade d={100} ko><Label>{`Your card · ${D.year} edition`}</Label><div style={{ ...TS.lead, color: INK.paper, marginTop: 16 }}>{D.cardTitle}</div></Fade>
    <Fade d={500} y={48} style={{ alignSelf: "center" }}><CardSlot card={c.card} w={256} light={false} /></Fade>
    <Fade d={1000} ko><Label>Tilt it · tap to keep going</Label></Fade>
  </Shell>;
}
// ---------- 9 · Card (save / share / replay)
function FrameCard(c: FrameCtx) {
  const [toast, setToast] = useState("");
  const say = (s: string) => { setToast(s); window.setTimeout(() => setToast(""), 1800); };
  const save = () => { try { const a = document.createElement("a"); a.href = c.card.front; a.download = `builder-wrapped-${D.year}-card.png`; document.body.appendChild(a); a.click(); a.remove(); say("Saved card"); } catch (e) { say("Save is not available here"); } };
  const share = () => { const text: string = D.share;
    const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
    if (nav.share) nav.share({ text }).catch(() => undefined); else if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => say("Copied to clipboard"), () => say("Share is not available here")); else say("Share is not available here"); };
  const btn = (label: string, on: () => void, primary?: boolean) => <PressBtn label={label} on={on} primary={primary} />;
  return <Shell>
    <Fade d={100} ko><Label light>{`That’s a wrap · ${D.year}`}</Label><div style={{ ...TS.lead, color: INK.riso, marginTop: 16 }}>{c.card.views.length > 2 ? "Tilt for three views. Tap to flip." : "Tilt for two views. Tap to flip."}</div></Fade>
    <Fade d={300} y={48} style={{ alignSelf: "center" }}><CardSlot card={c.card} w={256} light flip lenticular /></Fade>
    <Fade d={800} ko><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{btn("Save", save, true)}{btn("Share", share)}{btn("Replay", c.replay)}</div>
      <div role="status" style={{ ...TS.label, color: "rgba(26,26,31,0.8)", height: 16, marginTop: 16 }}>{toast}</div></Fade>
  </Shell>;
}
function PressBtn(p: { label: string; on: () => void; primary?: boolean }) {
  const [press, setPress] = useState(false); const [hover, setHover] = useState(false);
  return <button data-interactive="1" onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); p.on(); }} onPointerDown={() => setPress(true)} onPointerUp={() => setPress(false)} onPointerEnter={() => setHover(true)} onPointerLeave={() => { setPress(false); setHover(false); }}
    style={{ ...TS.label, flex: 1, height: 48, borderRadius: 24, border: p.primary ? "none" : "1px solid rgba(26,26,31,0.32)", background: p.primary ? (hover ? "#2A2A31" : INK.riso) : (hover ? "rgba(26,26,31,0.08)" : "transparent"), color: p.primary ? "#F4EFE6" : INK.riso, cursor: "pointer", transform: press ? "scale(0.96)" : "scale(1)", transition: `transform 160ms ${EASE}, background 160ms` }}>{p.label}</button>;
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
  useEffect(() => { const k = (ev: KeyboardEvent) => { if (ev.key === "ArrowRight") api.current.go(idxRef.current + 1); else if (ev.key === "ArrowLeft") api.current.go(idxRef.current - 1); else if ((ev.key === " " || ev.key === "Enter") && !(ev.target instanceof HTMLButtonElement)) { ev.preventDefault(); if (START.current) START.current(); else if (ev.key === " ") api.current.toggle(); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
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
  const ctx: FrameCtx = { fx: fxCtl, light, reduced, card: props.card, unlock: () => { unlocked.current = true; }, next: () => api.current.go(idxRef.current + 1), replay: () => { api.current.go(0); } };
  return <div ref={outer} style={{ width: "100%", display: "flex", justifyContent: "center" }}>
    <div style={{ width: SW * scale, height: SH * scale, position: "relative" }}>
      <div ref={stage} role="region" aria-label={`Builder Wrapped story, ${SCENE_NAME[f.scene]}: ${f.name}`} onPointerDown={onDown} onPointerUp={onUp}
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
  </div>;
}
//@@END
