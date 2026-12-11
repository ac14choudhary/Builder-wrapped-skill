// ---- Sound: a quiet bed under the story, and sounds made from its motion.
// Each sound moves on the curve its picture moves on. A chapter's wipe (smoothstep over 1.1 s) sets the swell, the
// filter and the pan of its sound, with a grain for each row or column the front crosses, so they come fastest where
// the front is fastest, and the bed's chord glides to the next chapter's along it. A number's roll (ease-out quart)
// clicks once for each value it shows, fast and then slowing, climbing the scale, and lands on a note of the chord. A
// bar's growth (the story's ease) is a short glide, higher for a longer bar, loud while it moves fast. The orb's
// charge climbs with its fill, a click for each of its 20 cells, and its burst is a thump and a shock wave that slows
// as the ring does (its speed falls as e^-2.2t), the glyphs thrown out as grains.
// All of it is made here with Web Audio: nothing to load, nothing to license. It starts with the first press (browsers
// allow sound only after one), the speaker button or M turns it off and that is remembered, and it rests while the
// tab is hidden. Three palettes: glass (the default), and ?sound=tape or ?sound=signal to compare. Pieces to compare
// (the first of each is the default): ?trans=swell|bell|reverse, ?tap=felt|tick|drop, ?bars=notes|walk|glide,
// ?flip=strike|interval|felt and ?numbers=vary|keys|mallet|pluck|land|quiet.
type SndPal = "tape" | "signal" | "glass";
type SndKind = "dither" | "wipe" | "dissolve";
const SND_PALS: SndPal[] = ["tape", "signal", "glass"];
// tape: warm and analog (triangle pad with a little wow and hiss, wooden clicks, an electric piano).
// signal: the glyphs' own (a hollow square pad over a sub, crisp clicks, square plucks).
// glass: airy and bright (sine pad with a shimmer above it, glass ticks, bells, more room).
const SND_P: Record<SndPal, { wave: OscillatorType; cut: number; bed: number; det: number; wow: number; hiss: number; shim: number; sub: number; rev: number; tick: "wood" | "click" | "glass"; tickG: number; gap: number; note: "fm" | "square" | "bell"; air: number; noteG: number; glideG: number; holdG: number; stepG: number }> = {
  tape: { wave: "triangle", cut: 820, bed: 0.028, det: 6, wow: 5, hiss: 0.012, shim: 0, sub: 0, rev: 0.16, tick: "wood", tickG: 0.124, gap: 0.034, note: "fm", air: 0.17, noteG: 1.78, glideG: 2.8, holdG: 1, stepG: 3.2 },
  signal: { wave: "square", cut: 420, bed: 0.016, det: 3, wow: 0, hiss: 0, shim: 0, sub: 0.5, rev: 0.1, tick: "click", tickG: 0.21, gap: 0.028, note: "square", air: 0.2, noteG: 3.5, glideG: 2, holdG: 0.56, stepG: 2.8 },
  glass: { wave: "sine", cut: 2400, bed: 0.022, det: 4, wow: 0, hiss: 0, shim: 0.35, sub: 0, rev: 0.32, tick: "glass", tickG: 0.08, gap: 0.05, note: "bell", air: 0.063, noteG: 1.78, glideG: 2.2, holdG: 0.8, stepG: 2.5 },
};
const SND_CH = [[50, 57, 64, 66], [47, 54, 62, 64], [43, 50, 59, 66], [52, 59, 62, 66]]; // D add9, Bm11, Gmaj7, Em9 (MIDI)
const SND_SC = [0, 0, 1, 2, 0, 3, 3, 2, 1, 0, 1]; // each chapter's chord, by scene
const SND_CHOICES = { trans: ["swell", "bell", "reverse"], tap: ["felt", "tick", "drop"], bars: ["notes", "walk", "glide"], flip: ["strike", "interval", "felt"], numbers: ["vary", "keys", "mallet", "pluck", "land", "quiet"] };
type SndOpt = { trans: string; tap: string; bars: string; flip: string; numbers: string };
const SND_OPT: SndOpt = { trans: "swell", tap: "felt", bars: "notes", flip: "strike", numbers: "vary" };
const SND_VNAME = ["keys", "mallet", "pluck"];
const SND_VOICE = [0, 0, 1, 2, 0, 1, 0, 2, 1, 2, 0]; // each chapter's instrument for its numbers and words, by scene: keys, mallet, pluck in turn
const sndMtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const sndPenta = (i: number) => 62 + 12 * Math.floor(i / 5) + [0, 2, 4, 7, 9][((i % 5) + 5) % 5]; // D major pentatonic, up from D4
const sndSm = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const sndCrv = (n: number, f: (x: number) => number) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = f(i / (n - 1)); return a; };
const sndFront = (p: number) => sndSm(p) * 1.3 - 0.2; // where a chapter's front is at progress p: the engine's own curve
const sndInv = (f: (p: number) => number, x: number) => { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (f(m) < x) lo = m; else hi = m; } return hi; };

// The engine plays on any audio context: the page's own, or an offline one that renders a story's sounds to a file.
// Every call takes the time it plays at.
function sndEngine(ac: BaseAudioContext, pal: SndPal, live: boolean, opt?: Partial<SndOpt>) {
  const P = SND_P[pal], sr = ac.sampleRate, O: SndOpt = { ...SND_OPT, ...(opt || {}) };
  // an envelope's gain starts at 0: a gain is 1 until its first scheduled point, so a sound starting with it could
  // slip one sample through at full level
  const g0 = () => { const g = ac.createGain(); g.gain.value = 0; return g; };
  const out = ac.createGain(), lim = ac.createDynamicsCompressor(); // a limiter for peaks only: set this high, it barely lifts the rest
  lim.threshold.value = -3; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.15;
  out.connect(lim); lim.connect(ac.destination);
  const nb = ac.createBuffer(1, sr * 2, sr); { const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const ir = ac.createBuffer(2, Math.round(sr * 2.4), sr); // a room: decaying noise that darkens as it fades
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const k = i / d.length; lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.4 * k); d[i] = lp * Math.pow(1 - k, 3); } }
  const rv = ac.createConvolver(); rv.buffer = ir; const wet = ac.createGain(); wet.gain.value = P.rev; wet.connect(rv); rv.connect(out);
  const fx = ac.createGain(); fx.connect(out); fx.connect(wet); // sounds that outlive their frame: a wipe, the burst, a flip
  let bus = ac.createGain(); bus.connect(fx); // a frame's own sounds, cut when it leaves
  let landAt = -9, fi = 0, vo = 0, cn = 0, dn = 0; // the screen shown (its index), its chapter's instrument, and its numbers and words so far
  // panned by balance, both sides full in the middle: two gains into a merger (Chrome's StereoPannerNode overshoots when a
  // short sound starts through it)
  const sides = (n: AudioNode, to: AudioNode) => { const m = ac.createChannelMerger(2), l = ac.createGain(), r = ac.createGain(); n.connect(l); n.connect(r); l.connect(m, 0, 0); r.connect(m, 0, 1); m.connect(to); return [l.gain, r.gain]; };
  const place = (n: AudioNode, to: AudioNode, x: number) => { if (!x) { n.connect(to); return; } const [l, r] = sides(n, to), k = Math.max(-1, Math.min(1, x)); l.value = Math.min(1, 1 - k); r.value = Math.min(1, 1 + k); };
  const env = (g: AudioParam, at: number, a: number, peak: number, d: number) => { g.setValueAtTime(0, at); g.linearRampToValueAtTime(peak, at + a); g.setTargetAtTime(0, at + a, d / 5); };
  const tone = (at: number, f: number, type: OscillatorType, d: number, g: number, to: AudioNode, x = 0, a = 0.004) => {
    const o = ac.createOscillator(), v = g0(); o.type = type; o.frequency.setValueAtTime(f, at); env(v.gain, at, a, g, d);
    o.connect(v); place(v, to, x); o.start(at); o.stop(at + a + d * 1.2 + 0.02); };
  const noise = (at: number, d: number) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; s.start(at, Math.random() * 1.5); s.stop(at + d); return s; };
  // one small sound for every glyph-sized event: a number's click, a letter landing, a grain of a wipe, a cell of the orb
  const tick = (at: number, m: number, g: number, x = 0, to: AudioNode = bus) => {
    const f = sndMtof(m);
    if (P.tick === "glass") { tone(at, f, "sine", 0.18, g, to, x, 0.002); tone(at, f * 2.76, "sine", 0.05, g * 0.25, to, x, 0.001); return; }
    const click = P.tick === "click", o = ac.createOscillator(), lp = ac.createBiquadFilter(), v = g0();
    o.type = click ? "square" : "sine"; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * (click ? 0.97 : 0.55), at + 0.025);
    lp.type = "lowpass"; lp.frequency.value = 4000; env(v.gain, at, 0.001, g * (click ? 0.3 : 1), click ? 0.014 : 0.045);
    o.connect(lp); lp.connect(v); place(v, to, x); o.start(at); o.stop(at + 0.08);
    const n = noise(at, 0.03), bp = ac.createBiquadFilter(), nv = g0(); bp.type = click ? "highpass" : "bandpass"; bp.frequency.value = click ? 3200 : f * 2; bp.Q.value = 1.2;
    env(nv.gain, at, 0.0005, g * (click ? 0.9 : 0.35), click ? 0.01 : 0.006); n.connect(bp); bp.connect(nv); place(nv, to, x);
  };
  const note = (at: number, m: number, level: number, d: number, to: AudioNode = bus, x = 0) => {
    const f = sndMtof(m), g = level * P.noteG;
    if (P.note === "bell") { [[1, 1, 1], [2, 0.32, 0.55], [3.01, 0.14, 0.35], [4.18, 0.07, 0.22]].forEach(([r, k, q]) => tone(at, f * r, "sine", d * q, g * k, to, x, 0.003)); return; }
    const o = ac.createOscillator(), v = g0(); o.frequency.setValueAtTime(f, at);
    if (P.note === "fm") { // an electric piano: a sine whose brightness (a modulator at the same pitch) fades fast
      const mo = ac.createOscillator(), mg = ac.createGain(); mo.frequency.value = f; mg.gain.setValueAtTime(f * 1.3, at); mg.gain.setTargetAtTime(f * 0.06, at, 0.15);
      mo.connect(mg); mg.connect(o.frequency); mo.start(at); mo.stop(at + d * 1.2 + 0.1); env(v.gain, at, 0.006, g, d); o.connect(v); }
    else { o.type = "square"; const lp = ac.createBiquadFilter(); lp.frequency.setValueAtTime(f * 5, at); lp.frequency.setTargetAtTime(f * 1.5, at, 0.06); env(v.gain, at, 0.003, g * 0.5, d * 0.6); o.connect(lp); lp.connect(v); }
    place(v, to, x); o.start(at); o.stop(at + d * 1.2 + 0.1);
  };
  // the instruments for numbers and words, each in the room. keys: an electric piano, a sine whose brightness fades
  // fast, doubled a few cents apart. mallet: a marimba bar, its bright fourth partial gone at once. pluck: a harp
  // string, two voices a few cents apart through a filter that closes as it rings
  const VBASE = [60, 55, 64], VG = [1.0, 0.85, 0.62];
  const voiceNow = () => { const i = SND_VNAME.indexOf(O.numbers); return i >= 0 ? i : vo; };
  const chordPool = (v: number) => { const pcs = SND_CH[chord].map((m: number) => m % 12), p: number[] = []; for (let m = VBASE[v]; p.length < 12; m++) if (pcs.indexOf(m % 12) >= 0) p.push(m); return p; };
  const inst = (at: number, m: number, level: number, d: number, x = 0, v = vo, to: AudioNode = bus) => {
    const f = sndMtof(m), g = level * VG[v], end = at + d * 1.25 + 0.1;
    if (v === 1) { tone(at, f, "sine", d, g, to, x, 0.003); tone(at, f * 3.93, "sine", 0.08, g * 0.32, to, x, 0.002); tone(at, f * 2, "sine", d * 0.35, g * 0.1, to, x, 0.003); return; }
    const vg = g0(); env(vg.gain, at, v === 2 ? 0.002 : 0.005, g, d); place(vg, to, x);
    if (v === 0) [1, 1.0023].forEach((k: number, i: number) => { const o = ac.createOscillator(), mo = ac.createOscillator(), mg = ac.createGain(), h = ac.createGain();
      o.frequency.value = f * k; mo.frequency.value = f * k; mg.gain.setValueAtTime(f * 1.2, at); mg.gain.setTargetAtTime(f * 0.04, at, 0.14); h.gain.value = i ? 0.45 : 0.65;
      mo.connect(mg); mg.connect(o.frequency); o.connect(h); h.connect(vg); o.start(at); mo.start(at); o.stop(end); mo.stop(end); });
    else { const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.7; lp.frequency.setValueAtTime(f * 7, at); lp.frequency.setTargetAtTime(f * 1.4, at, 0.1); lp.connect(vg);
      [1, 1.0035].forEach((k: number) => { const o = ac.createOscillator(); o.type = "triangle"; o.frequency.value = f * k; o.connect(lp); o.start(at); o.stop(end); }); }
  };

  // the bed: the chapter's chord, two slightly detuned voices a note, each breathing on its own slow swell, under a
  // filter that breathes too
  type Voice = { o: OscillatorNode; i: number; up: number };
  let bed: null | { g: GainNode; f: BiquadFilterNode; v: Voice[] } = null, chord = 0, ducked = false;
  const bedStart = (at: number, scene: number) => {
    if (bed) return; chord = SND_SC[scene] || 0;
    const g = g0(), f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = P.cut; f.Q.value = 0.5;
    g.gain.setValueAtTime(0, at); g.gain.setTargetAtTime(P.bed, at, 1.3); f.connect(g); g.connect(out); g.connect(wet);
    const lfo = (hz: number, depth: number, to: AudioParam) => { const o = ac.createOscillator(), k = ac.createGain(); o.frequency.value = hz; k.gain.value = depth; o.connect(k); k.connect(to); o.start(at); };
    lfo(0.045, P.cut * 0.35, f.frequency);
    const v: Voice[] = [];
    const add = (i: number, up: number, type: OscillatorType, cents: number, lvl: number, hz: number) => {
      const o = ac.createOscillator(), k = ac.createGain(); o.type = type; o.frequency.value = sndMtof(SND_CH[chord][i] + up); o.detune.value = cents;
      k.gain.value = lvl; lfo(hz, lvl * 0.4, k.gain); o.connect(k); k.connect(f); o.start(at); v.push({ o, i, up }); };
    SND_CH[chord].forEach((_m: number, i: number) => [-1, 1].forEach((s: number) => add(i, 0, P.wave, s * P.det, i === 0 ? 0.42 : 0.3, 0.03 + 0.017 * i + (s > 0 ? 0.006 : 0))));
    if (P.sub) add(0, -12, "sine", 0, P.sub, 0.02);
    if (P.shim) [2, 3].forEach((i: number) => add(i, 12, "sine", 0, P.shim * 0.3, 0.09 + 0.04 * i));
    if (P.wow) { const w = ac.createOscillator(), k = ac.createGain(); w.frequency.value = 0.31; k.gain.value = P.wow; w.connect(k); v.forEach((x: Voice) => k.connect(x.o.detune)); w.start(at); }
    if (P.hiss) { const n = ac.createBufferSource(), bp = ac.createBiquadFilter(), k = g0(); n.buffer = nb; n.loop = true; bp.type = "bandpass"; bp.frequency.value = 3000; bp.Q.value = 0.4;
      k.gain.setValueAtTime(0, at); k.gain.setTargetAtTime(P.hiss, at, 1.3); n.connect(bp); bp.connect(k); k.connect(out); n.start(at); }
    bed = { g, f, v };
  };
  // a new chapter: the chord's voices glide to the next chord as the front crosses, and the filter opens and settles
  const bedTo = (at: number, scene: number, D: number) => {
    if (!bed) return; const c = SND_SC[scene] || 0, b = bed;
    if (c !== chord) { chord = c; b.v.forEach((x: Voice) => { x.o.frequency.cancelScheduledValues(at); x.o.frequency.setTargetAtTime(sndMtof(SND_CH[c][x.i] + x.up), at + D * 0.25, D * 0.16); }); }
    b.f.frequency.cancelScheduledValues(at); b.f.frequency.setTargetAtTime(P.cut * 1.8, at + D * 0.25, D * 0.14); b.f.frequency.setTargetAtTime(P.cut, at + D * 0.75, D * 0.45);
  };
  const cut = (at: number) => { const old = bus; old.gain.setTargetAtTime(0, at, 0.025); if (live) window.setTimeout(() => old.disconnect(), 800); bus = ac.createGain(); bus.connect(fx); };

  // a chapter changes. swell: the next chord's notes enter where the front crosses, in its direction (falling with a
  // dither, left to right with a wipe, scattered with a dissolve), each swelling and fading softly. bell: one bell struck
  // as the front moves fastest. reverse: the chord rises with the front and lets go as it leaves the screen.
  const trans = (at: number, kind: SndKind, D: number) => {
    const c = SND_CH[chord], wave: OscillatorType = P.tick === "glass" ? "sine" : "triangle";
    if (O.trans === "bell") { note(at + D * 0.5, c[0] + 24, 0.028, 3.4, fx); note(at + D * 0.5 + 0.05, c[2] + 12, 0.012, 2.8, fx); return; }
    if (O.trans === "reverse") { const end = at + sndInv(sndFront, 1) * D;
      [c[0] + 12, c[1] + 12, c[3] + 12].forEach((m: number) => { const o = ac.createOscillator(), v = g0(); o.type = wave; o.frequency.value = sndMtof(m);
        v.gain.setValueCurveAtTime(sndCrv(32, (x: number) => 0.02 * Math.pow(x, 2.5)), at, end - at); v.gain.setTargetAtTime(0, end + 0.001, 0.14);
        o.connect(v); v.connect(fx); o.start(at); o.stop(end + 1.2); }); return; }
    const order = kind === "dither" ? [3, 2, 1, 0] : kind === "wipe" ? [0, 1, 2, 3] : [2, 0, 3, 1];
    order.forEach((ci: number, j: number) => { const x = (j + 0.5) / 4, t = at + (kind === "dissolve" ? sndInv(sndSm, x) : sndInv(sndFront, x)) * D;
      const o = ac.createOscillator(), v = g0(); o.type = wave; o.frequency.value = sndMtof(c[ci] + 12);
      v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.018, t + 0.2); v.gain.setTargetAtTime(0, t + 0.2, 0.5);
      o.connect(v); place(v, fx, kind === "wipe" ? x * 1.2 - 0.6 : 0); o.start(t); o.stop(t + 3.4); });
  };
  // a press: the quietest feedback, low and short. felt: a soft low knock. tick: a dull click. drop: a small rising blip.
  // k (0 to 1) lifts it a little, so the orb's cells climb as it fills
  const tap = (at: number, g: number, k = 0, kind = O.tap) => {
    const up = Math.pow(2, (7 * k) / 12);
    if (kind === "tick") { const n = noise(at, 0.02), bp = ac.createBiquadFilter(), v = g0(); bp.type = "bandpass"; bp.frequency.value = 1700 * up; bp.Q.value = 2.5;
      env(v.gain, at, 0.0005, 0.2 * g, 0.012); n.connect(bp); bp.connect(v); v.connect(fx); return; }
    const o = ac.createOscillator(), lp = ac.createBiquadFilter(), v = g0(); o.type = "sine"; lp.type = "lowpass"; lp.frequency.value = 1500;
    if (kind === "drop") { o.frequency.setValueAtTime(520 * up, at); o.frequency.exponentialRampToValueAtTime(800 * up, at + 0.03); env(v.gain, at, 0.002, 0.05 * g, 0.06); }
    else { o.frequency.setValueAtTime(240 * up, at); o.frequency.exponentialRampToValueAtTime(150 * up, at + 0.035); env(v.gain, at, 0.002, 0.05 * g, 0.08); }
    o.connect(lp); lp.connect(v); v.connect(fx); o.start(at); o.stop(at + 0.15);
  };
  // a bar grows. notes: a soft note pitched by its length, so a chart plays as a small falling line. walk: one voice for
  // the whole chart, stepping to each bar's pitch as it starts. glide: a short glide up, as far as the bar is long.
  let walk: null | { o: OscillatorNode; v: GainNode; bus: GainNode; end: number } = null;
  const bar = (at: number, frac: number, x = 0) => {
    const k = Math.max(0, Math.min(1, frac)), m = sndPenta(Math.round(k * 7));
    if (O.bars === "notes") { note(at, m, 0.026, 1.2, bus, x); return; }
    if (O.bars === "glide") { glide(at, k, 480, 0.6); return; }
    if (!walk || walk.bus !== bus || at > walk.end) { const o = ac.createOscillator(), v = g0(); o.type = P.tick === "glass" ? "sine" : "triangle"; o.frequency.setValueAtTime(sndMtof(m), at);
      v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(0.02, at + 0.08); o.connect(v); v.connect(bus); o.start(at); walk = { o, v, bus, end: 0 }; }
    else { walk.o.frequency.setTargetAtTime(sndMtof(m), at, 0.05); walk.v.gain.cancelScheduledValues(at); walk.v.gain.setTargetAtTime(0.02, at, 0.05); }
    walk.end = at + 0.9; walk.v.gain.setTargetAtTime(0, at + 0.5, 0.16); walk.o.stop(at + 2);
  };
  const glide = (at: number, frac: number, dur: number, g: number) => {
    const T = dur / 1000, o = ac.createOscillator(), lp = ac.createBiquadFilter(), v = g0(); o.type = P.tick === "click" ? "square" : P.tick === "glass" ? "sine" : "triangle";
    const f0 = sndMtof(SND_CH[chord][1] + 12), f1 = f0 * Math.pow(2, (2 + 10 * Math.max(0, Math.min(1, frac))) / 12);
    o.frequency.setValueCurveAtTime(sndCrv(32, (x: number) => f0 * Math.pow(f1 / f0, EASE_FN(x))), at, T);
    lp.type = "lowpass"; lp.frequency.value = P.tick === "click" ? 1400 : 2600;
    v.gain.setValueCurveAtTime(sndCrv(32, (x: number) => 0.035 * g * P.glideG * Math.min(1, x / 0.04) * Math.pow(1 - EASE_FN(x), 0.7)), at, T);
    o.connect(lp); lp.connect(v); v.connect(bus); o.start(at); o.stop(at + T + 0.02);
  };

  // the orb: a low tone that climbs an octave and opens as the circle fills, and drains back if let go
  let charge: null | { o: OscillatorNode[]; f: BiquadFilterNode; g: GainNode } = null, cells = 0;
  const glass = P.tick === "glass", base = glass ? 62 : 38;
  const release = (at: number, tc: number) => { if (!charge) return; const c = charge; charge = null; c.g.gain.cancelScheduledValues(at); c.g.gain.setTargetAtTime(0, at, tc); c.o.forEach((o: OscillatorNode) => o.stop(at + tc * 8)); };
  const hold = (at: number, p: number) => {
    if (p < 0) { release(at, 0.06); cells = 0; return; }
    if (!charge && p > 0.001) {
      const f = ac.createBiquadFilter(), g = ac.createGain(); f.type = "lowpass"; f.Q.value = 2; g.gain.value = 0; f.connect(g); g.connect(fx);
      const o = [0, 1].map((j: number) => { const x = ac.createOscillator(); x.type = glass ? "sine" : P.tick === "click" ? "square" : "sawtooth";
        x.frequency.value = sndMtof(base + (glass ? 12 * j : 0)); if (!glass) x.detune.value = j ? 7 : -7; x.connect(f); x.start(at); return x; });
      charge = { o, f, g };
    }
    if (!charge) return; const k = sndSm(p), c = charge;
    c.o.forEach((o: OscillatorNode, j: number) => o.frequency.setTargetAtTime(sndMtof(base + 12 * k + (glass ? 12 * j : 0)), at, 0.05));
    c.f.frequency.setTargetAtTime(140 + 2400 * k * k, at, 0.05); c.g.gain.setTargetAtTime(0.1 * P.holdG * Math.pow(p, 1.3), at, 0.05);
    const n = Math.round(p * 20); // a click for each of the 20 cells, climbing as it fills and falling as it drains
    if (n !== cells) { const up = n > cells; cells = n; tap(at, up ? 0.55 : 0.3, n / 20); }
    if (p <= 0.001) release(at, 0.08);
  };
  const burst = (at: number) => {
    release(at, 0.04); cells = 0;
    const k = ac.createOscillator(), kg = g0(); k.frequency.setValueAtTime(120, at); k.frequency.exponentialRampToValueAtTime(38, at + 0.35);
    env(kg.gain, at, 0.004, 0.3, 0.8); k.connect(kg); kg.connect(fx); k.start(at); k.stop(at + 1.1);
    const S = 2, n = noise(at, S), lp = ac.createBiquadFilter(), ng = g0(); lp.type = "lowpass"; lp.Q.value = 0.6;
    lp.frequency.setValueCurveAtTime(sndCrv(64, (x: number) => 160 + 7200 * Math.exp(-2.2 * x * S)), at, S);
    ng.gain.setValueCurveAtTime(sndCrv(64, (x: number) => { const t = x * S; return 0.12 * Math.min(1, t / 0.015) * Math.exp(-2.2 * t) * (1 - sndSm((t - 0.5) / 1.2)); }), at, S);
    n.connect(lp); lp.connect(ng); ng.connect(fx);
    for (let i = 0; i < 20; i++) { const t = (-Math.log(1 - Math.random() * 0.95) / 2.2) * 0.7; tick(at + 0.015 + t, sndPenta(4 + Math.floor(Math.random() * 9)) + 12, P.tickG * 0.5 * Math.exp(-1.6 * t), Math.random() * 1.6 - 0.8, fx); }
    SND_CH[0].forEach((m: number, i: number) => note(at + 0.02 + (P.note === "square" ? i * 0.045 : 0), m + 12, 0.045, 2.6, fx));
    bedStart(at + 0.2, 0);
  };

  return {
    out, cut, trans, note: (at: number, m: number, g: number, d: number) => note(at, m, g, d), tap: (at: number) => tap(at, 1), bar,
    frame: (at: number, turn: boolean, kind: SndKind | null, scene: number, D: number, k = 0) => { fi = k; vo = SND_VOICE[scene] || 0; cn = 0; dn = 0; cut(at); bedStart(at, scene); if (turn) bedTo(at, scene, D); if (kind) trans(at, kind, D); },
    hold, burst, bed: (at: number, scene: number) => bedStart(at, scene),
    mark: (at: number) => inst(at, chordPool(voiceNow())[4], 0.05, 0.9, 0, voiceNow()),
    // a number's roll, in the screen's own voice (each chapter has an instrument, each screen a figure, so screens in a
    // row don't sound alike): a short run over the chord that slows as the digits do, then two notes as the last digit
    // settles. ?numbers= picks one instrument throughout, only the landing, or nothing
    count: (at: number, from: number, to: number, dur: number, dp: number) => {
      if (O.numbers === "quiet") return; const ci = cn++; // a screen's second number answers its first with another figure
      const q = Math.pow(10, dp || 0), T = dur / 1000; let last = Math.round(from * q) / q, end = -1, steps = 0;
      for (let fr = 1; fr <= Math.ceil(T * 60); fr++) { const t = Math.min(T, fr / 60), val = Math.round((from + (to - from) * (1 - Math.pow(1 - t / T, 4))) * q) / q; if (val !== last) { last = val; end = t; steps++; } }
      if (end < 0 || at + end - landAt < 0.35) return; landAt = at + end;
      const v = voiceNow(), pool = chordPool(v), fig = to < from ? 1 : (fi + ci * 2) % 4, N = O.numbers === "land" ? 0 : Math.min(fig === 3 ? 2 : 6, steps, Math.max(1, Math.round(end / 0.19)));
      const idx = (j: number) => fig === 0 ? j : fig === 1 ? N + 1 - j : fig === 2 ? (j < Math.ceil(N / 2) ? j + 1 : N - j) : 2 + j * 2;
      for (let j = 0; j < N; j++) inst(at + end * Math.pow((j + 1) / (N + 1), 1.7), pool[idx(j)], 0.06 * (1 - (0.35 * j) / Math.max(1, N - 1)), 0.9, 0, v);
      const land = [[6, 4], [0, 2], [3, 1], [5, 3]][fig];
      inst(at + end, pool[land[0]], 0.07, 2.2, 0, v); inst(at + end + 0.014, pool[land[1]], 0.045, 2, 0, v);
    },
    // a word decodes: a soft note in the screen's voice as it resolves; a second word on the same screen (the builder
    // type's) answers higher, with a note under it, so the two don't sound the same
    decode: (at: number, n: number, dur: number) => { if (O.numbers === "quiet") return; const v = voiceNow(), pool = chordPool(v), t = at + (dur / 1000) * 0.85;
      if (dn++ === 0) inst(t, pool[3], 0.05, 1.6, 0, v); else { inst(t, pool[6], 0.055, 2.2, 0, v); inst(t + 0.02, pool[4], 0.03, 2, 0, v); } },
    // a chart draws: a soft bell as each part appears, higher and fuller for a bigger part, and the part in ember rings
    // the chord's root with its octave below. x places it: a chart in the right column sounds on the right
    seq: (at: number, items: number[][], x: number) => items.forEach(([dt, k, acc]: number[]) => {
      const t = at + dt / 1000, kk = Math.max(0, Math.min(1, k)), r = SND_CH[chord][0] + 24;
      if (acc) { note(t, r, 0.032, 2.4, bus, x); note(t + 0.02, r - 12, 0.011, 2.2, bus, x); } else note(t, sndPenta(Math.round(kk * 7)), 0.007 + 0.015 * kk, 0.9, bus, x);
    }),
    // an hour is picked: the press, and a soft bell, higher for a later hour
    pick: (at: number, k: number) => { tap(at, 1); note(at + 0.012, sndPenta(2 + Math.round(Math.max(0, Math.min(1, k)) * 6)), 0.03, 1.2); },
    // the guess was right: the chord's fifth, then its root above, ringing on
    knew: (at: number) => { const c = SND_CH[chord]; note(at, c[1] + 12, 0.024, 1.8); note(at + 0.16, c[0] + 24, 0.036, 2.8); },
    // the lyrics: a soft note as each line arrives, a small tune that comes home on the last, which rings on: longer,
    // with its octave below and its fifth above sounding softly with it, and more of the room; it outlives the frame
    lyrics: (at: number, n: number, gap: number) => { const mel = [0, 2, 4, 3, 5, 4, 7, 6];
      for (let i = 0; i < n - 1; i++) note(at + (i * gap) / 1000, sndPenta(mel[i % mel.length]), 0.05, 2.2);
      const t = at + ((n - 1) * gap) / 1000, home = sndPenta(5), res = ac.createGain(), rs = ac.createGain(); rs.gain.value = 0.9; res.connect(fx); res.connect(rs); rs.connect(wet);
      note(t, home, 0.05, 6.5, res); note(t + 0.03, home - 12, 0.016, 6, res); note(t + 0.05, home + 7, 0.01, 5, res); },
    // the year ring: each part draws on an ease in and out, so each gets a swell that peaks halfway, a step higher
    // a ring draws: each part swells as it is drawn, loudest where it moves fastest. lift moves its notes up the scale
    // (the AI tools ring sits a step above the year ring) and g scales it; done < 0 leaves out the closing note
    ring: (at: number, parts: number[][], done: number, lift = 0, g = 1) => {
      parts.forEach(([a, len]: number[], i: number) => { const T = len / 1000, s = at + a / 1000, o = ac.createOscillator(), v = g0(); o.type = P.tick === "click" ? "triangle" : "sine"; o.frequency.value = sndMtof(sndPenta(([0, 2, 4, 5, 7, 10][i] || i) + lift));
        v.gain.setValueCurveAtTime(sndCrv(32, (x: number) => (0.03 * g * (x < 0.5 ? 12 * x * x : 12 * (1 - x) * (1 - x))) / 3), s, T); o.connect(v); v.connect(bus); o.start(s); o.stop(s + T + 0.02); });
      if (done >= 0) note(at + done / 1000, sndPenta(5), 0.05, 2);
    },
    // the card turns, mellow and at once. strike: one soft key, struck as the press turns it (the chord's fifth to the
    // back, its root to the front), ringing through the turn. interval: two soft notes a fifth apart, as it leaves and as it lands (up to the back, down
    // to the front). felt: a soft knock at the press and a breath of low air with the turn's speed
    flip: (at: number, back: boolean) => {
      const T = 0.6, c = SND_CH[chord], x = back ? 0.15 : -0.15;
      if (O.flip === "interval") { const [a, b] = back ? [69, 76] : [76, 69]; note(at, a, 0.026, 1.2, fx); note(at + 0.3, b, 0.03, 1.8, fx); return; }
      if (O.flip === "felt") { tap(at, 1, 0, "felt"); const n = noise(at, T + 0.05), f = ac.createBiquadFilter(), v = g0(); f.type = "lowpass"; f.frequency.value = 700;
        v.gain.setValueCurveAtTime(sndCrv(32, (u: number) => 0.09 * Math.min(1, u / 0.08) * Math.pow(1 - EASE_FN(u), 1.5)), at, T); n.connect(f); f.connect(v); v.connect(fx); return; }
      inst(at, (back ? c[1] : c[0]) + 12, 0.075, 1.8, x, 0, fx);
    },
    // held or paused, the bed steps back
    pause: (at: number, on: boolean) => { if (!bed || on === ducked) return; ducked = on; bed.g.gain.cancelScheduledValues(at); bed.g.gain.setTargetAtTime(on ? P.bed * 0.35 : P.bed, at, 0.2); },
  };
}
type SndEngine = ReturnType<typeof sndEngine>;

// The page's player: it makes the engine on the first press and hands it each event, a moment ahead. Events are
// dropped while it's off, not yet allowed, or the tab is hidden, so nothing piles up to play late.
const SND = (() => {
  const W = window as unknown as { __bwSndLog?: unknown[]; webkitAudioContext?: typeof AudioContext };
  const q = (() => { try { return new URLSearchParams(location.search).get("sound"); } catch (e) { return null; } })();
  const pal: SndPal = SND_PALS.indexOf(q as SndPal) >= 0 ? (q as SndPal) : "glass";
  const opt: Partial<SndOpt> = {}; (Object.keys(SND_CHOICES) as (keyof SndOpt)[]).forEach((k: keyof SndOpt) => { try { const v = new URLSearchParams(location.search).get(k); if (v && SND_CHOICES[k].indexOf(v) >= 0) opt[k] = v; } catch (e) { /* no query */ } });
  let on = (() => { try { return localStorage.getItem("bw-sound") !== "off"; } catch (e) { return true; } })();
  let ac: AudioContext | null = null, eng: SndEngine | null = null, armed = false;
  const make = () => { if (ac || !on) return; try { const C = window.AudioContext || W.webkitAudioContext; if (!C) return; ac = new C({ latencyHint: "interactive" }); eng = sndEngine(ac, pal, true, opt); } catch (e) { ac = null; eng = null; } };
  const wake = () => { if (ac && ac.state !== "running") ac.resume().catch(() => undefined); };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = (name: string, ms: number, ...a: any[]) => {
    if (W.__bwSndLog && armed) W.__bwSndLog.push([performance.now() / 1000 + ms / 1000, name, a]); // for rendering the palettes to files
    if (!eng || !ac || !on || ac.state !== "running" || document.hidden) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    try { (eng as any)[name](ac.currentTime + 0.01 + ms / 1000, ...a); } catch (e) { /* a sound that can't play never stops the story */ }
  };
  document.addEventListener("visibilitychange", () => { if (!ac || !on) return; if (document.hidden) ac.suspend().catch(() => undefined); else { wake(); if (eng) eng.cut(ac.currentTime); } });
  return {
    pal, on: () => on,
    // the first press anywhere. A phone allows sound only once the finger lifts, after the orb has burst, so then the
    // bed starts at once
    unlock: (bed: boolean) => { armed = true; make(); wake(); if (bed && eng && ac && on) eng.bed(ac.currentTime + 0.05, 0); },
    set: (v: boolean) => { on = v; try { localStorage.setItem("bw-sound", v ? "on" : "off"); } catch (e) { /* storage off */ }
      if (v) { make(); wake(); if (eng && ac) { eng.out.gain.cancelScheduledValues(ac.currentTime); eng.out.gain.setTargetAtTime(1, ac.currentTime, 0.08); } }
      else if (eng && ac) { const c = ac; eng.out.gain.setTargetAtTime(0, c.currentTime, 0.06); window.setTimeout(() => { if (!on) c.suspend().catch(() => undefined); }, 400); } },
    frame: (turn: boolean, kind: SndKind | null, scene: number, D: number, k?: number) => call("frame", 0, turn, kind, scene, D, k || 0),
    hold: (p: number) => call("hold", 0, p), burst: () => call("burst", 0),
    count: (from: number, to: number, dur: number, d: number, dp: number) => call("count", d, from, to, dur, dp),
    decode: (n: number, d: number, dur: number) => call("decode", d, n, dur),
    bar: (d: number, frac: number, x?: number) => call("bar", d, frac, x || 0), tap: () => call("tap", 0),
    seq: (d: number, items: number[][], x: number) => call("seq", d, items, x), pick: (k: number) => call("pick", 0, k), knew: (d: number) => call("knew", d),
    lyrics: (d: number, n: number, gap: number) => call("lyrics", d, n, gap),
    ring: (parts: number[][], done: number, lift?: number, g?: number) => call("ring", 0, parts, done, lift || 0, g || 1),
    flip: (back: boolean) => call("flip", 0, back),
    pause: (v: boolean) => call("pause", 0, v), mark: (d: number) => call("mark", d),
  };
})();
