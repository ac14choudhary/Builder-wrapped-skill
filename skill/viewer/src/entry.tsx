// ---- entry: paint the card from your data with the lenticular card painter, then play the story.
// Every image is drawn from data already in the page, so Save works straight from disk.
declare const CARD_FONTS: [string, string, string, string][];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const NOUN: Record<string, string> = { shapeshifter: "shapeshifter", sparkplug: "sketchbook", captain: "flagship", architect: "gardener", perfectionist: "refiner", maestro: "conductor", headliner: "crowd", tagteam: "pair" };
const IMG = (src: string, alt: string) => (src ? <img src={src} alt={alt} draggable={false} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} /> : null);
async function paintCard(): Promise<CardSlotProps> {
  const g = window as unknown as { CardV3: { paint: (d: unknown, v: number | string, load: (s: string) => Promise<HTMLImageElement>, variant: string) => Promise<HTMLCanvasElement> }; BuilderCards: { back: (d: unknown, S?: number) => HTMLCanvasElement & { lit?: HTMLCanvasElement } };
    CardTarot?: { paint: (d: unknown, load: (s: string) => Promise<HTMLImageElement>, S?: number) => Promise<{ base: HTMLCanvasElement[]; win: HTMLCanvasElement[] }> } };
  await Promise.all(CARD_FONTS.map(async ([fam, style, weight, b64]) => { try { const f = new FontFace(fam, `url(data:font/woff2;base64,${b64})`, { style, weight }); (document.fonts as unknown as { add: (x: FontFace) => void }).add(await f.load()); } catch { /* falls back to system fonts */ } }));
  const card = BWD.card, art = BWD.art || {};
  const load = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = art[src] || src; });
  // The tarot front: both views at twice the layout (sharp when the card is enlarged), the ring from this year's days and hours.
  // A Shapeshifter's ring has a lobe per surface shipped to, a Maestro's one per AI tool (3 or more).
  let live: LiveCard | undefined; let faces: string[] = [];
  if (g.CardTarot && /^tarot-/.test(card.art[0] || "")) {
    const t = await g.CardTarot.paint(ringData(), load, 2);
    live = { base: t.base, win: t.win };
    faces = [await new Promise<string>((res) => t.base[0].toBlob((b: Blob | null) => res(b ? URL.createObjectURL(b) : t.base[0].toDataURL("image/png")), "image/png"))];
  } else { // an older wrapped.json without the tarot art: the v4 card, as before
    const views: (number | string)[] = card.art.length > 1 ? [0, 1, "stats"] : [0, "stats"];
    for (const v of views) faces.push((await g.CardV3.paint(card, v, load, "fade")).toDataURL("image/png"));
  }
  const tot = D.langs.reduce((s: number, l: [string, number]) => s + l[1], 0);
  const bc = g.BuilderCards.back({
    rhythm: card.rhythm, noun: NOUN[card.id] || "shapeshifter", login: "", name: D.name, year: D.year, unit: D.unit === "contributions" ? "Contributions" : "Commits",
    contributions: D.contributions, prev: D.prev, peakHour: D.peakHour, hours: D.hours, streak: D.streak.n, surfaces: D.surfaces.slice(0, 5),
    flagship: { name: D.flagship.name, share: D.flagship.share / 100 }, languages: tot ? D.langs.slice(0, 5) : [],
    title: `The ${D.archetype.join(" ")}`, footer: `${D.window} · ${D.unit !== "contributions" ? "this computer" : D.localOk === false ? "GitHub" : "GitHub and this computer"}`, serialText: card.serial, // the same number as the front's
    // for the tiles a thin year can't fill (cards.js back): the window's days, and its months by name
    localOk: D.localOk, activeDays: D.activeDays, windowDays: Math.round((Date.parse(D.to) - Date.parse(D.from)) / 864e5) + 1 || 365, weekendShare: D.weekendShare / 100, weekdays: D.weekdays,
    months: D.months.map((m: [string, number], i: number) => [MONTHS[(Number(String(D.from).slice(5, 7)) - 1 + i) % 12] || m[0], m[1]]),
    reasons: [[D.archetype[0], D.archetypeStats[1].join(" ")], [D.archetype[1], D.archetypeStats[0].join(" ")]], // each word of the type and the number behind it, in the name's order: when, then what
  }, 2); // at twice the layout, like the front: sharp when enlarged and in the shared picture of the back
  const url = (c: HTMLCanvasElement) => new Promise<string>((res) => c.toBlob((b: Blob | null) => res(b ? URL.createObjectURL(b) : c.toDataURL("image/png")), "image/png"));
  return { front: faces[0], views: live ? [] : faces, back: await url(bc), backLit: bc.lit ? await url(bc.lit) : "", renderImg: IMG, live };
}
function App() {
  const [card, setCard] = useState<CardSlotProps>({ front: "", views: [], back: "", renderImg: IMG });
  useEffect(() => { paintCard().then(setCard).catch((e: unknown) => console.error("card", e)); }, []);
  const q = new URLSearchParams(location.search);
  return <BuilderWrappedStory fit="contain" startFrame={Number(q.get("f") || 0)} autoplay={q.get("auto") !== "0"} format={q.get("format") || undefined} card={card} />;
}
createRoot(document.getElementById("root") as HTMLElement).render(<App />);
