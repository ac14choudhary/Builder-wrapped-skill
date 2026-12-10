// Turn the scan into the story (every frame's numbers and words) and the card. Pure function: no I/O.
import { MONTHS, DAYS, shortDate, longDate, clock, addDays, daysBetween, monthKeys, word, Word, pct, top, tzLabels } from "./util.mjs";

export const ROLES = ["shapeshifter", "sparkplug", "captain", "architect", "perfectionist", "maestro", "headliner", "tagteam"];
export const RHYTHMS = ["weekend", "midnight", "sunrise", "steady"];
const ROLE_NAME = { shapeshifter: "Shapeshifter", sparkplug: "Sparkplug", captain: "Captain", architect: "Architect", perfectionist: "Perfectionist", maestro: "Maestro", headliner: "Headliner", tagteam: "Tag Team" };
// The type is one name in two halves: when you build (the rhythm) modifies what you build (the role), so the rhythm
// is an adjective ("Weekend Shapeshifter"); as nouns ("Weekender Shapeshifter") it read as two types side by side.
const RHYTHM_NAME = { weekend: "Weekend", midnight: "Midnight", sunrise: "Sunrise", steady: "Steady" };
// The card front's art: each archetype's tarot scene (viewer/art). Its second view, the woven ring, is drawn from data.
export const ART = Object.fromEntries(ROLES.map((r) => [r, [`tarot-${r}.webp`]]));
const FLAVOR = {
  shapeshifter: "Same idea, every screen: a site by Saturday, an app by Sunday night.",
  sparkplug: "Lights more fuses than most builders do all year.",
  captain: "One ship, one heading, all year. The crew always knows where to find it.",
  architect: "Builds the parts everyone else builds with.",
  perfectionist: "Ships it, then makes it better while everyone sleeps.",
  maestro: "Doesn't play every note. Raises the baton, and the agents build.",
  headliner: "Saves the biggest show for one night.",
  tagteam: "Two builders, one build. Neither could lift it alone.",
};
const STOP = new Set("the and for with from into that this then than when what your you our are was were has have had not but all any can will just also more most some only very via per out off too use used using make made new add adds added fix fixes fixed update updates updated remove removes removed refactor feat chore docs test tests readme merge merged branch main master commit commits initial file files code changes change version wip pull request bump move moved rename renamed clean cleanup improve improves improved support tweak tweaks minor small first second back page pages setup over under each both after before like still keep keeps them they their its it's let lets get gets now one two three into onto across around".split(" "));
const ROUGH = /\b(fuck|shit|damn|crap|wtf|ass|bitch|piss|hell)\b/i;
const PREFIX = /^(feat|fix|chore|docs|refactor|style|test|perf|build|ci|revert)(\([^)]*\))?!?:\s*/i;
/** A commit subject as a lyric: a feat: prefix dropped, other prefixes kept. */
export const tidy = (s) => s.replace(PREFIX, (m) => (/^feat/i.test(m) ? "" : m));

const sum = (a) => a.reduce((x, y) => x + y, 0);
// Commits on this computer needed before the frames only they can fill (hours, repos, languages, agents) show: below
// this, those frames would be empty or rest on a handful of commits.
const LOCAL_MIN = 8;
const argmax = (a) => a.reduce((b, v, i) => (v > a[b] ? i : b), 0);
const MON = (d) => MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3);
const tourDate = (d) => `${MON(d).toUpperCase()} ${d.slice(8, 10)}`;
const listJoin = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
const fmt = (n) => n.toLocaleString("en-US");
const short = (s, n = 18) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
/** Whole percents of each value that add up to 100 (largest remainders get the leftover points). */
function shares(v) {
  const t = sum(v) || 1, raw = v.map((x) => (x / t) * 100), fl = raw.map(Math.floor);
  let left = 100 - sum(fl);
  raw.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } });
  return fl;
}
/** A model's id as people say it: claude-opus-5-5 is Opus 5.5, gpt-6.2-sol GPT-6.2 Sol, grok-4.7 Grok 4.7, default Auto. */
export function modelName(id) {
  const s = String(id || "").trim().replace(/^[a-z_-]+\//i, "").replace(/[@-](\d{8}|\d{4}-\d{2}-\d{2})$/, "").replace(/-(latest|preview|exp)(-[\d-]+)?$/i, "");
  if (!s || /^(default|auto)$/i.test(s)) return "Auto";
  let m = /^claude-(\d+)(?:[-.](\d+))?-([a-z]+)/i.exec(s);
  if (m) return `${cap(m[3])} ${m[1]}${m[2] ? `.${m[2]}` : ""}`;
  m = /^claude-([a-z]+)-(\d+)(?:[-.](\d+))?/i.exec(s);
  if (m) return `${cap(m[1])} ${m[2]}${m[3] ? `.${m[3]}` : ""}`;
  const w = s.split(/[-_\s]+/).filter(Boolean);
  if (/^gpt$/i.test(w[0]) && w[1]) return [`GPT-${w[1]}`, ...w.slice(2).map(cap)].join(" ");
  if (/^o\d/i.test(w[0])) return s;
  return w.map((x) => (/^\d/.test(x) ? x : cap(x))).join(" ");
}
// The few kinds every agent's tool calls are sorted into (scan/ai.mjs), as rows and in a sentence
const KIND = { commands: ["Commands run", "commands"], browser: ["Browser and app actions", "in a browser or an app"], edits: ["File edits", "file edits"], reads: ["Files read", "reads and searches"], web: ["Web searches", "web searches"], subagents: ["Subagents started", "subagents started"] };
const big = (n) => (n >= 1e9 ? [Math.round(n / 1e8) / 10, "billion"] : n >= 1e6 ? [n >= 1e7 ? Math.round(n / 1e6) : Math.round(n / 1e5) / 10, "million"] : [Math.round(n / 1e3), "thousand"]);
const bigWords = (n) => big(n).join(" ");
const bigShort = (n) => { const [v, u] = big(n); return `${v}${u[0].toUpperCase()}`; };

/** When each AI tool joined the year, from each one's own first day in it (or use from before it began). Shown when
 * two or more tools were used and one of them arrived during the year. */
export function agentCrew(win, tools) {
  const span = daysBetween(win.from, win.to) + 1;
  const rows = tools.map((t, i) => ({ name: t.name, i, before: !!t.before, first: t.first, last: t.last, days: (t.dates || []).map((d) => daysBetween(win.from, d)).filter((k) => k >= 0 && k < span) }))
    .sort((a, b) => Number(b.before) - Number(a.before) || String(a.first).localeCompare(String(b.first)));
  const was = rows.filter((c) => c.before), came = rows.filter((c) => !c.before);
  if (rows.length < 2 || !came.length) return null;
  const title = was.length ? `${listJoin(was.map((c) => c.name))} ${was.length === 1 ? "was" : "were"} there before the year began.` : `${came[0].name} came first, on ${shortDate(came[0].first)}.`;
  const joins = (was.length ? came : came.slice(1)).map((c, k) => `${c.name}${k ? "" : " joined"} on ${shortDate(c.first)}`);
  const gone = rows.filter((c) => c.last && c.last < addDays(win.to, -60)).map((c) => `${c.name}'s last day was ${shortDate(c.last)}.`);
  const ticks = monthKeys(win.from, win.to).map((k, i) => [MONTHS[Number(k.slice(5)) - 1].slice(0, 3).toUpperCase(), Math.max(0, daysBetween(win.from, `${k}-01`)), i]).filter((x) => x[2] % 3 === 0).map(([l, d]) => [l, d]);
  return {
    span, ticks, title, sub: [joins.length ? `${joins.join(", ")}.` : "", ...gone].filter(Boolean).join(" "),
    rows: rows.map((c) => ({ name: c.name, i: c.i, note: c.before ? "Already there" : `Joined ${shortDate(c.first)}`, days: c.days })),
  };
}

/** The last 30 days up close, every agent over the same days (scan/ai.mjs): what they did, the models, the tokens. */
export function agentRecent(near, tools) {
  if (!near) return null;
  const rows = tools.map((t, i) => ({ t, i })).filter((x) => x.t.recent).map(({ t, i }) => {
    const r = t.recent, actions = r.actions || {}, byName = {};
    for (const [id, n] of r.models || []) { const k = modelName(id); byName[k] = (byName[k] || 0) + n; }
    const ms = Object.entries(byName).sort((a, b) => b[1] - a[1]), sh = shares(ms.map((x) => x[1]));
    return { name: t.name, i, acts: sum(Object.values(actions)), actions, uses: sum(ms.map((x) => x[1])), models: ms.map(([m], k) => [m, sh[k]]).filter((x) => x[1] >= 1).slice(0, 3), read: r.read || 0, wrote: r.wrote || 0 };
  });
  if (!rows.length) return null;
  const kinds = Object.keys(KIND).map((k) => [KIND[k][0], rows.map((x) => x.actions[k] || 0), KIND[k][1]]).map(([l, per, say]) => [l, sum(per), per, say]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const acts = sum(rows.map((x) => x.acts)), doers = rows.filter((x) => x.acts > 0).sort((a, b) => b.acts - a.acts);
  const users = rows.filter((x) => x.models.length && x.uses >= 5);
  const names = [...new Set(users.flatMap((x) => x.models.map(([m]) => m)))].filter((m) => m !== "Auto");
  const readers = rows.filter((x) => x.read > 0).sort((a, b) => b.read - a.read), read = sum(readers.map((x) => x.read)), wrote = sum(readers.map((x) => x.wrote));
  const [hero, unit] = big(read);
  return {
    label: "Last 30 days", from: near.from, to: near.to,
    tools: rows.map(({ actions, uses, ...x }) => ({ ...x, readShort: x.read ? bigShort(x.read) : "", wroteShort: x.wrote ? bigShort(x.wrote) : "" })),
    kinds: kinds.map(([l, n, per]) => [l, n, per]), acts,
    didOn: acts >= 20, didTitle: doers.length > 1 ? `Your agents took ${fmt(acts)} actions.` : doers[0] ? `${doers[0].name} took ${fmt(acts)} actions.` : "",
    didSub: doers.length > 1 ? `${doers[0].name} took ${pct(doers[0].acts, acts)}% of them.` : kinds[0] ? `${fmt(kinds[0][1])} were ${kinds[0][3]}.` : "",
    modelsOn: users.length > 0, models: users.map((x) => x.name),
    modelsTitle: names.length === 1 ? `${names[0]} did the work.` : names.length ? `${Word(names.length)} models did the work.` : "Your agents picked their own models.",
    modelsSub: users[0] ? `${users[0].name} ran on ${users[0].models[0][0]} ${users[0].models[0][1]}% of the time.` : "",
    tokensOn: read >= 1e5, hero, heroDp: Number.isInteger(hero) ? 0 : 1, tokensLine: `${unit} tokens read by ${readers.length > 1 ? "your agents" : readers[0] ? readers[0].name : "your agents"}.`,
    tokensSub: readers.length > 1 ? `${readers.map((x, k) => `${x.name}${k ? "" : " read"} ${bigWords(x.read)}`).join(", ")}. They wrote ${bigWords(wrote)}.` : readers[0] ? `It wrote ${bigWords(wrote)}.` : "",
  };
}

export function derive({ win, name, git, ai, gh, opts = {} }) {
  const year = Number(win.to.slice(0, 4));
  const tz = tzLabels();
  const C = git.mine;
  const n = C.length;
  const inWin = (d) => d >= win.from && d <= win.to;
  const keys = monthKeys(win.from, win.to);

  // ---- series
  const byDay = {}, hours = Array(24).fill(0), wk = Array(7).fill(0), byRepo = {}, byMonth = {};
  for (const c of C) { byDay[c.date] = (byDay[c.date] || 0) + 1; hours[c.hour]++; wk[c.weekday]++; byRepo[c.repo] = (byRepo[c.repo] || 0) + 1; byMonth[c.month] = (byMonth[c.month] || 0) + 1; }
  const useGH = gh && gh.days && Object.keys(gh.days).length > 0;
  // Day-level stats (busiest day, streak, weekdays) follow the headline: GitHub's calendar when it's the source, else
  // these commits. So someone whose year is mostly on GitHub still gets them from what GitHub counted.
  const dayMap = useGH ? Object.fromEntries(Object.entries(gh.days).filter(([d, v]) => v > 0 && inWin(d))) : byDay;
  if (useGH) { wk.fill(0); for (const [d, v] of Object.entries(dayMap)) wk[new Date(`${d}T12:00:00`).getDay()] += v; }
  const localOk = n >= LOCAL_MIN;
  // GitHub beyond the calendar: pull requests, reviews and issues (exact with a sign-in; public ones without)
  const kinds = gh && gh.kinds;
  const ghRows = kinds ? [["Pull requests", kinds.pullRequests], ["Merged", kinds.merged], ["Reviews", kinds.reviews], ["Issues", kinds.issues]].filter(([, v]) => typeof v === "number" && v > 0) : [];
  // a frame of its own only when it's a real part of their year: a handful of pull requests, reviews or issues
  const ghTotal = kinds ? (kinds.pullRequests || 0) + (kinds.reviews || 0) + (kinds.issues || 0) : 0;
  const ghBig = ghRows.filter(([l]) => l !== "Merged").sort((a, b) => b[1] - a[1])[0];
  const ghStory = ghRows.length >= 2 && ghTotal >= 5 && ghBig ? {
    title: kinds.pullRequests >= 3 && kinds.merged ? `${fmt(kinds.merged)} of ${fmt(kinds.pullRequests)} pull requests merged.` : `${fmt(ghBig[1])} ${ghBig[0].toLowerCase().replace(/s$/, ghBig[1] === 1 ? "" : "s")}.`,
    rows: ghRows, sub: kinds.private > 0 ? `Plus ${fmt(kinds.private)} private contributions.` : kinds.publicOnly ? "Counted from public repos." : "",
  } : null;
  const unit = useGH ? "contributions" : "commits";
  const series = useGH ? gh.days : { ...git.history, ...byDay };
  const total = (from, to) => { let s = 0; for (const [d, v] of Object.entries(series)) if (d >= from && d <= to) s += v; return s; };
  const headline = total(win.from, win.to);
  const prev = total(addDays(win.from, -365), addDays(win.from, -1));
  const before = total("0000", addDays(win.from, -1));
  const firstYear = Object.entries(series).filter(([d, v]) => v > 0 && d < win.from).map(([d]) => Number(d.slice(0, 4))).sort()[0];
  const lastYearBefore = Number(addDays(win.from, -1).slice(0, 4));
  const range = firstYear === lastYearBefore ? `${firstYear}` : `${firstYear} to ${lastYearBefore}`;
  const glowSub = !before ? "Your first year on the board." : headline > before ? `More than ${range}${firstYear === lastYearBefore ? "" : " combined"} (${fmt(before)}).` : `${fmt(before)} from ${range}.`;

  // ---- months and the surge
  const monthly = keys.map((k) => { let s = 0; for (const [d, v] of Object.entries(series)) if (d.startsWith(k) && inWin(d)) s += v; return s; });
  const months = keys.map((k, i) => [MONTHS[Number(k.slice(5)) - 1][0], monthly[i]]);
  let best = 0, bestSum = -1;
  for (let s = 0; s + 6 <= keys.length; s++) { const v = sum(monthly.slice(s, s + 6)); if (v >= bestSum) { bestSum = v; best = s; } }
  const surgeBefore = sum(monthly.slice(0, best));
  const surge = { from: best, to: best + 5, hot: argmax(monthly), total: bestSum, max: Math.max(1, ...monthly),
    range: `${MONTHS[Number(keys[best].slice(5)) - 1].slice(0, 3)} to ${MONTHS[Number(keys[best + 5].slice(5)) - 1].slice(0, 3)}`,
    vs: best > 0 && surgeBefore > 0 ? `vs ${fmt(surgeBefore)} before` : `of ${fmt(headline)} all year` };

  // ---- repos, surfaces, new things
  const repoList = Object.values(git.repos).sort((a, b) => b.commits - a.commits);
  const surfaces = [];
  for (const r of repoList) for (const s of r.surfaces) if (!surfaces.includes(s)) surfaces.push(s);
  const top5 = top(byRepo, 5);
  const flagship = top5[0] ? { name: top5[0][0], commits: top5[0][1], share: pct(top5[0][1], n) } : { name: "—", commits: 0, share: 0 };
  const fresh = repoList.filter((r) => r.isNew).sort((a, b) => (a.started < b.started ? -1 : 1));
  const firstOf = (repo) => C.find((c) => c.repo === repo);

  // ---- words
  const plain = C.filter((c) => !c.merge && !/^(merge|revert)\b/i.test(c.subject));
  const verbCount = {};
  for (const c of plain) { const m = c.subject.toLowerCase().match(/^([a-z]+)/); if (m) verbCount[m[1]] = (verbCount[m[1]] || 0) + 1; }
  const verbs = top(verbCount, 5);
  const wordCount = {};
  const repoWords = new Set(repoList.map((r) => r.name.toLowerCase()));
  for (const c of plain) {
    const seen = new Set();
    for (const w of c.subject.replace(PREFIX, "").toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) || []) if (!STOP.has(w) && !verbCount[w] && !ROUGH.test(w) && !seen.has(w)) { seen.add(w); wordCount[w] = (wordCount[w] || 0) + 1; }
  }
  const [topWord, topWordCount] = top(wordCount, 1)[0] || ["", 0];
  const lyricOk = (s) => s.length >= 24 && s.length <= 90 && !ROUGH.test(s) && !/https?:|@|[0-9a-f]{12,}|\bwip\b|^bump\b|^chore|^docs/i.test(s);
  const lyricScore = (s) => { const w = s.replace(PREFIX, "").split(/\s+/).length; return (w >= 4 && w <= 12 ? 10 : 0) + (PREFIX.test(s) ? -4 : 0) + (/^[A-Z]/.test(s) ? 2 : 0) + (s.length >= 30 && s.length <= 70 ? 3 : 0); };
  const meta = (c) => `${c.repo} · ${shortDate(c.date)}, ${clock(c.hour, c.minute)}`;
  const candidates = plain.filter((c) => lyricOk(c.subject));
  const lyrics = [], used = new Set(), picked = [];
  // Six picks from six stretches of the year (by month when there are six months to spread over, else by count), so
  // a busy autumn doesn't take every line.
  const lyricMonths = [...new Set(candidates.map((c) => c.date.slice(0, 7)))].sort();
  const stretch = (c, i) => (lyricMonths.length >= 6 ? Math.floor((lyricMonths.indexOf(c.date.slice(0, 7)) * 6) / lyricMonths.length) : Math.floor((i * 6) / candidates.length));
  for (let k = 0; k < 6; k++) {
    const slice = candidates.filter((c, i) => stretch(c, i) === k && !used.has(c.subject.toLowerCase()));
    const pick = slice.sort((a, b) => lyricScore(b.subject) - lyricScore(a.subject) || (a.sha < b.sha ? -1 : 1))[0];
    if (pick) { used.add(pick.subject.toLowerCase()); picked.push(pick); lyrics.push([tidy(pick.subject), meta(pick)]); }
  }

  // ---- days: busiest, streak, late nights, weekday
  const days = Object.keys(dayMap).sort();
  const busyDate = days.reduce((b, d) => (dayMap[d] > (dayMap[b] || 0) ? d : b), days[0] || win.to);
  const onBusy = C.filter((c) => c.date === busyDate);
  const busiest = { n: dayMap[busyDate] || 0, date: shortDate(busyDate), iso: busyDate, first: onBusy[0] ? clock(onBusy[0].hour, onBusy[0].minute) : "", last: onBusy.length ? clock(onBusy[onBusy.length - 1].hour, onBusy[onBusy.length - 1].minute) : "" };
  let run = 0, streak = { n: 0, from: "", to: "", fromIso: "" };
  for (let i = 0; i < days.length; i++) {
    run = i && addDays(days[i - 1], 1) === days[i] ? run + 1 : 1;
    if (run > streak.n) streak = { n: run, from: shortDate(days[i - run + 1]), to: shortDate(days[i]), fromIso: days[i - run + 1] };
  }
  const lateN = [22, 23, 0, 1, 2, 3].reduce((s, h) => s + hours[h], 0);
  const earlyN = [5, 6, 7, 8].reduce((s, h) => s + hours[h], 0);
  const late = { share: pct(lateN, n), commits: lateN };
  const peakHour = argmax(hours);
  const weekdays = DAYS.map((d, i) => [d.slice(0, 3), wk[i]]);
  const topDay = argmax(wk);
  const second = Math.max(...wk.filter((_, i) => i !== topDay), 0);
  const weekSub = second && wk[topDay] >= 2 * second ? `${fmt(wk[topDay])} on ${DAYS[topDay]}s, more than twice any other day.` : `${fmt(wk[topDay])} ${unit} on ${DAYS[topDay]}s, your busiest day of the week.`;
  const weekendShare = pct(wk[0] + wk[6], sum(wk));

  // ---- languages
  const langCount = {};
  for (const c of C) if (c.lang) langCount[c.lang] = (langCount[c.lang] || 0) + 1;
  const langTop = top(langCount, 4);
  const langTotal = sum(Object.values(langCount));
  const other = langTotal - sum(langTop.map(([, v]) => v));
  const langs = other > 0 ? [...langTop, ["Other", other]] : langTop;
  const langMonths = {};
  for (const [l] of langTop) langMonths[l] = keys.map((k) => C.filter((c) => c.lang === l && c.month === k).length);
  const MONTH = (i) => MONTHS[Number(keys[i].slice(5)) - 1];
  let ridgeLine = "", ridgeSub = "";
  if (langTop.length >= 2) {
    const [l1] = langTop[0], [l2] = langTop[1];
    const p1 = argmax(langMonths[l1]), p2 = argmax(langMonths[l2]);
    const monthAll = (i) => C.filter((c) => c.month === keys[i] && c.lang).length;
    ridgeLine = p1 === p2 ? `${l1} and ${l2} both peaked in ${MONTH(p1)}.` : p2 < p1 ? `${l2} in ${MONTH(p2)}. ${l1} by ${MONTH(p1)}.` : `${l1} in ${MONTH(p1)}. ${l2} by ${MONTH(p2)}.`;
    ridgeSub = p1 === p2 ? `${MONTH(p1)}: ${fmt(langMonths[l1][p1])} commits in ${l1}, ${fmt(langMonths[l2][p2])} in ${l2}.` : `${MONTH(p2)}: ${fmt(langMonths[l2][p2])} of ${fmt(monthAll(p2))} commits in ${l2}. ${MONTH(p1)}: ${fmt(langMonths[l1][p1])} in ${l1}.`;
  }
  const langShare = langTop[0] ? pct(langTop[0][1], langTotal) : 0;
  const ridgeLabels = keys.map((k, i) => { const m = MONTHS[Number(k.slice(5)) - 1]; return i % 3 === 0 ? m.slice(0, 3).toUpperCase() : m[0]; });

  // ---- agents
  const agentAuthored = sum(Object.values(git.agentCommits));
  const coAuthored = C.filter((c) => c.coauthors.length).length;
  const withAgents = agentAuthored + coAuthored;
  const aiShare = pct(withAgents, n + agentAuthored);
  const coBy = {};
  for (const c of C) for (const a of c.coauthors) coBy[a] = (coBy[a] || 0) + 1;
  for (const [a, v] of Object.entries(git.agentCommits)) coBy[a] = (coBy[a] || 0) + v;
  const aiTools = (ai.tools || []).map((t) => ({ name: t.name, days: t.activeDays, events: t.events, unit: t.unit }));
  const agentNames = new Set([...Object.keys(coBy), ...aiTools.map((t) => t.name.split(" ")[0])]);
  const crew = agentCrew(win, ai.tools || []), recent = agentRecent(ai.near, ai.tools || []);

  // ---- the archetype
  const activeDays = useGH ? Object.entries(gh.days).filter(([d, v]) => v > 0 && inWin(d)).length : days.length;
  const shareOf = (re) => pct(plain.filter((c) => re.test(c.subject)).length, plain.length || 1);
  const archShare = shareOf(/^(refactor|restructure|reorganize|extract|document|docs|rename|move|split)/i);
  const perfShare = shareOf(/^(fix|refine|polish|tweak|adjust|improve|tidy|clean)/i);
  const othersShare = pct(git.others, n + git.others);
  const avgDay = sum(Object.values(dayMap)) / Math.max(1, days.length);
  const score = {
    shapeshifter: surfaces.length >= 4 ? 1 : surfaces.length === 3 ? 0.75 : 0,
    sparkplug: fresh.length >= 10 ? Math.min(1, fresh.length / 40) : 0,
    captain: flagship.share >= 60 ? flagship.share / 100 : flagship.share / 250,
    architect: Math.min(1, (archShare / 100) * 4) * (archShare >= 15 ? 1 : 0),
    perfectionist: perfShare >= 30 ? Math.min(1, (perfShare / 100) * 2) : 0,
    maestro: aiShare >= 50 || agentNames.size >= 3 ? 0.5 + aiShare / 200 : 0,
    headliner: busiest.n >= 30 && busiest.n >= 6 * avgDay ? 0.7 : 0,
    tagteam: othersShare >= 25 ? Math.min(1, (othersShare / 100) * 2) : 0,
  };
  const role = opts.role || ROLES.reduce((b, r) => (score[r] > score[b] ? r : b), "captain");
  const rhythm = opts.rhythm || (weekendShare / (200 / 7) >= 1.4 ? "weekend" : localOk && late.share >= 30 ? "midnight" : localOk && pct(earlyN, n) >= 20 ? "sunrise" : "steady");
  const roleStat = {
    shapeshifter: [String(surfaces.length), "kinds of screens"], sparkplug: [String(fresh.length), "new repos"], captain: [`${flagship.share}%`, `on ${flagship.name}`],
    architect: [`${archShare}%`, "refactors and docs"], perfectionist: [`${perfShare}%`, "fixes and polish"], maestro: [`${aiShare}%`, "with coding agents"],
    headliner: [String(busiest.n), `${unit} on ${busiest.date}`], tagteam: [`${othersShare}%`, "by your collaborators"],
  }[role];
  const rhythmStat = { weekend: [`${weekendShare}%`, "on weekends"], midnight: [`${late.share}%`, "after 10 PM"], sunrise: [`${pct(earlyN, n)}%`, "before 9 AM"], steady: [String(activeDays), "active days"] }[rhythm];
  const roleMove = {
    shapeshifter: { name: "Morph", text: `Shipped to ${listJoin(surfaces.map((s) => (s === "Web" ? "web" : s)))}`, value: String(surfaces.length) },
    sparkplug: { name: "Fresh Start", text: "New repos started this year", value: String(fresh.length) },
    captain: { name: "Hold Course", text: `The year's commits on ${short(flagship.name, 24)}`, value: `${flagship.share}%` },
    architect: { name: "Clean Lines", text: "Commits that refactor or document", value: `${archShare}%` },
    perfectionist: { name: "Polish", text: "Commits that refine, fix or polish", value: `${perfShare}%` },
    maestro: { name: "Orchestrate", text: "Commits made with coding agents", value: `${aiShare}%` },
    headliner: { name: "Main Stage", text: `${(unit === "contributions" ? "Contributions" : "Commits")} on ${busiest.date}, your busiest day`, value: String(busiest.n) },
    tagteam: { name: "Better Together", text: "Commits by other people in your repos", value: `${othersShare}%` },
  }[role];
  const night = { name: "Night Compile", text: `${late.share}% of commits after 10 PM`, value: clock(peakHour) };
  const rhythmMove = {
    weekend: { name: "Weekend Surge", text: `${weekendShare}% of commits on Sat + Sun`, value: `${(weekendShare / (200 / 7)).toFixed(2)}×` },
    midnight: night, sunrise: { name: "First Light", text: "Commits between 5 and 9 AM", value: `${pct(earlyN, n)}%` },
    steady: { name: "Steady Hand", text: `Days with ${unit === "contributions" ? "a contribution" : "a commit"}`, value: String(activeDays) },
  }[rhythm];
  const third = rhythm !== "midnight" && late.share >= 20 ? night : role !== "maestro" && aiShare >= 20 ? { name: "Ensemble", text: "Commits made with coding agents", value: `${aiShare}%` } : { name: "Long Run", text: "Longest streak, in days", value: String(streak.n) };
  const low = argmax(wk.map((v) => -v));
  const serialNo = ROLES.indexOf(role) * 4 + RHYTHMS.indexOf(rhythm) + 1;
  const archetype = [RHYTHM_NAME[rhythm], ROLE_NAME[role]];
  const dayArr = []; for (let d = win.from; d <= win.to; d = addDays(d, 1)) dayArr.push(series[d] || 0);

  // ---- the tour: five dated moments, the busiest day as the headliner
  const moments = [];
  const add = (date, c, title, sub, head) => { if (date && c && !moments.some((m) => m.date === date)) moments.push({ date, time: clock(c.hour, c.minute), title, sub, head }); };
  const HOLI = { "12-25": "Christmas", "01-01": "New Year's Day", "12-31": "New Year's Eve", "10-31": "Halloween", "02-14": "Valentine's Day" };
  const sparkRepo = fresh.find((r) => firstOf(r.name)) || null;
  if (sparkRepo) { const c = firstOf(sparkRepo.name); const h = HOLI[c.date.slice(5)]; add(c.date, c, h ? (h === "Christmas" ? (c.hour < 12 ? "Christmas morning" : "Christmas night") : h) : "The spark", `First commit of ${sparkRepo.name}`); }
  if (streak.n >= 7) add(streak.fromIso, C.find((c) => c.date === streak.fromIso), `Day 1 of ${streak.n}`, "The streak starts");
  const dayRepo = (filter) => { const m = {}; for (const c of C) if (filter(c)) { const k = `${c.date}|${c.repo}`; m[k] = (m[k] || 0) + 1; } return top(m, 1)[0]; };
  const wkend = dayRepo((c) => c.weekday === 0 || c.weekday === 6);
  if (wkend && wkend[1] >= 8) { const [d, r] = wkend[0].split("|"); add(d, C.find((c) => c.date === d && c.repo === r), `${DAYS[C.find((c) => c.date === d).weekday]} session`, `${wkend[1]} ${r} commits in one day`); }
  const morning = dayRepo((c) => c.hour >= 5 && c.hour < 12);
  if (morning && morning[1] >= 6) { const [d, r] = morning[0].split("|"); add(d, C.find((c) => c.date === d && c.repo === r), "Sprint morning", `${morning[1]} ${r} commits before lunch`); }
  add(busyDate, onBusy[0], "Busiest day", `${busiest.n} commits that day`, true);
  const lastFresh = fresh[fresh.length - 1];
  if (moments.length < 5 && lastFresh && lastFresh !== sparkRepo) { const c = firstOf(lastFresh.name); if (c) add(c.date, c, "The new single", `First commit of ${lastFresh.name}`); }
  const latest = C.filter((c) => c.hour < 5).sort((a, b) => b.hour * 60 + b.minute - (a.hour * 60 + a.minute))[0];
  if (moments.length < 5 && latest) add(latest.date, latest, "Latest night", `${latest.repo}, still going`);
  const tourList = moments.filter((m) => m.head).concat(moments.filter((m) => !m.head).slice(0, 4)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const tour = tourList.map((m) => [tourDate(m.date), m.time, m.title, m.sub]);
  const tourHead = tourList.findIndex((m) => m.head);

  const story = {
    name, year, window: `${longDate(win.from)} → ${longDate(win.to)}`, from: win.from, to: win.to, tz, unit,
    contributions: headline, prev, before, glow: { label: `${unit === "contributions" ? "Contributions" : "Commits"} · 12 months`, sub: glowSub },
    repos: repoList.length, newRepos: fresh.length, activeDays, months, surge,
    surfaces, surfacesTitle: surfaces.length === 1 ? `You shipped to ${surfaces[0] === "Web" ? "the web" : surfaces[0]}.` : `You shipped to ${word(surfaces.length)} kinds of screens.`,
    commits: n, localOk, merges: C.filter((c) => c.merge).length, agents: agentAuthored, coAuthored, withAgents, aiShare,
    agentsTitle: !withAgents ? "Every commit, by hand." : aiShare >= 50 ? "You and the agents, side by side." : "You led. Agents pitched in.",
    agentsSub: !withAgents ? `${fmt(C.filter((c) => c.merge).length)} of yours were merges.` : `${fmt(coAuthored)} co-written with you${agentAuthored ? `, ${fmt(agentAuthored)} by agents on their own` : ""}.`,
    agentsBy: top(coBy, 4),
    flagship, top5, top5Title: `${Word(Math.min(5, top5.length))} repos carried the year.`,
    firstNew: fresh[0] ? `${fresh[0].name}, ${longDate(fresh[0].started)}` : "", lastNew: lastFresh ? `${lastFresh.name}, ${longDate(lastFresh.started)}` : "",
    repoNames: repoList.slice(0, 24).map((r) => r.name),
    lyrics, verbs, topWord, topWordCount,
    tour, tourHead, tourLabel: `The ship nights tour · ${year}`, tourTitle: `${Word(tour.length)} dates. One headliner.`,
    busiest, streak, late, hours, peakHour, weekdays, topDay, weekTitle: `${DAYS[topDay]} is your studio.`, weekSub,
    langs, langTotal, langShare, langLine: langTop[0] ? `${langTop[0][0]}. ${fmt(langTop[0][1])} of ${fmt(langTotal)} commits.` : "",
    langMonths, ridgeKeys: langTop.map(([l]) => l), ridgeLabels, ridgeLine, ridgeSub,
    aiTools, aiTitle: aiTools.length === 1 ? `${aiTools[0].name} was in the room.` : `${Word(aiTools.length)} AI tools in the room.`,
    aiSub: aiTools[0] ? `${aiTools[0].name}: ${fmt(aiTools[0].events)} ${aiTools[0].unit} on ${aiTools[0].days} days.` : "",
    crew, recent,
    github: ghStory,
    archetype, archetypeStats: [localOk ? roleStat : [fmt(headline), unit], rhythmStat], weekendShare,
    cardTitle: `${archetype.join(" ")}, No. ${String(serialNo).padStart(4, "0")}`,
    share: `My ${year} Builder Wrapped: ${archetype.join(" ")}. ${fmt(headline)} ${unit}, ${roleStat[0]} ${roleStat[1]}.`,
  };
  const card = {
    id: role, example: false, rhythm, name: ROLE_NAME[role], xp: headline, serial: `${String(serialNo).padStart(3, "0")}/032`,
    stage: prev > 0 ? `EVOLVED FROM ${fmt(prev)} IN ${year - 1}` : "FIRST EDITION", art: ART[role],
    moves: localOk ? [roleMove, rhythmMove, third] : [rhythmMove, { name: "Long Run", text: "Longest streak, in days", value: String(streak.n) }, { name: "Big Day", text: `${(unit === "contributions" ? "Contributions" : "Commits")} on ${busiest.date}`, value: String(busiest.n) }], weakness: [`${DAYS[low]}s`, `${(wk[low] / Math.max(1, wk[topDay])).toFixed(2)}× a ${DAYS[topDay]}`],
    flavor: FLAVOR[role],
    stats: !localOk ? [`${streak.n}-DAY STREAK`, `${fmt(headline)} ${unit.toUpperCase()}`, `${activeDays} ACTIVE DAYS`, `${busiest.n} ON ${String(busiest.date).toUpperCase()}`] : [`${streak.n}-DAY STREAK`, langTop[0] ? `${langTop[0][0].toUpperCase()} ${langShare}%` : `${fmt(n)} COMMITS`, `${activeDays} ACTIVE DAYS`, `${short(flagship.name).toUpperCase()} ${flagship.share}% OF COMMITS`],
    days: dayArr, hours, peakHour, brand: `BUILDER WRAPPED ${year}`, dayLabel: `${year}, DAY BY DAY`, peakLabel: `HOURS · ${clock(peakHour)} PEAK`,
  };
  // ---- what the agent writes from (out/brief.md): lyric candidates from every month, up to 8 a month and 3 from one
  // repo, plus the scanner's own picks; what happened on each tour date; every repo name (for hiding names)
  const order = new Map(C.map((c, i) => [c, i]));
  const inPool = new Set(picked), seenSub = new Set(picked.map((c) => c.subject.toLowerCase())), candMonths = {};
  for (const c of candidates) (candMonths[c.date.slice(0, 7)] = candMonths[c.date.slice(0, 7)] || []).push(c);
  for (const list of Object.values(candMonths)) {
    const perRepo = {}; let k = list.filter((c) => inPool.has(c)).length;
    for (const c of list.slice().sort((a, b) => lyricScore(b.subject) - lyricScore(a.subject) || order.get(a) - order.get(b))) {
      if (k >= 8) break;
      if (inPool.has(c) || seenSub.has(c.subject.toLowerCase()) || (perRepo[c.repo] || 0) >= 3) continue;
      inPool.add(c); seenSub.add(c.subject.toLowerCase()); perRepo[c.repo] = (perRepo[c.repo] || 0) + 1; k++;
    }
  }
  const poolC = [...inPool].sort((a, b) => order.get(a) - order.get(b));
  const tourDays = tourList.map((m) => {
    const day = C.filter((c) => c.date === m.date), per = {};
    for (const c of day) per[c.repo] = (per[c.repo] || 0) + 1;
    const seenDay = new Set();
    const said = plain.filter((c) => c.date === m.date && !seenDay.has(c.subject.toLowerCase()) && seenDay.add(c.subject.toLowerCase())).sort((a, b) => lyricScore(b.subject) - lyricScore(a.subject) || order.get(a) - order.get(b)).slice(0, 6).sort((a, b) => order.get(a) - order.get(b));
    return { date: m.date, n: day.length, repos: top(per, 3), subjects: said.map((c) => [c.subject, c.repo]) };
  });
  const pool = { lyrics: poolC.map((c) => [c.subject, meta(c), c.date]), picked: picked.map((c) => poolC.indexOf(c) + 1), tour: tourDays, repos: repoList.map((r) => r.name), scores: score };
  return { story, card, pool };
}

/** Swap repo names for neutral labels everywhere they appear (for sharing a story without private names). */
export function hideNames(out) {
  const names = [...new Set([...out.story.repoNames, ...out.story.top5.map(([r]) => r), out.story.flagship.name, ...((out.pool && out.pool.repos) || [])])].filter((r) => r && r !== "—");
  const map = Object.fromEntries(names.map((r, i) => [r, `Project ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ""}`]));
  // Longest first, as whole words in any case, so "site" can't eat "site-v2" and "app" can't eat "happy".
  const esc = (r) => r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rules = [...names].sort((a, b) => b.length - a.length).map((r) => [new RegExp(`(?<![\\w-])${esc(r)}(?![\\w-])`, "gi"), map[r]]);
  const swap = (s) => (typeof s !== "string" ? s : rules.reduce((t, [re, to]) => t.replace(re, to), s));
  const walk = (v) => (Array.isArray(v) ? v.map(walk) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : swap(v));
  return { ...out, story: walk(out.story), card: { ...walk(out.card), stats: walk(out.card.stats).map((s) => s.toUpperCase()) }, pool: walk(out.pool) };
}
