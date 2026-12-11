#!/usr/bin/env node
// Builder Wrapped: read what you built this year on this computer, and turn it into a story and a card.
// Everything stays on this machine. Run with --help for the options.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanGit, loginFromEmail, findRepos, checkoutOf, pushedUnder, accountDetails } from "../scan/git.mjs";
import { scanAI } from "../scan/ai.mjs";
import { readGitHub, deviceStart, devicePoll, devicePending, ghReady, ghUser as ghAccount, gcmAccounts, configLogins, isLogin, commitAuthor, profileOf, openUrl, todayLocal } from "../scan/github.mjs";
import { derive, hideNames, ART } from "../scan/derive.mjs";
import { brief, applyWords, review } from "../scan/words.mjs";
import { HOME, addDays, exists, gitBin, longDate, run } from "../scan/util.mjs";
import { cloudMarker, inContainer, aiHere, othersOf, judge, PROMPT, LOCAL_WAYS } from "../scan/where.mjs";

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const AUTHOR = "ac14choudhary"; // the skill's home: github.com/ac14choudhary/Builder-wrapped-skill
const HELP = `Builder Wrapped: your year of building, read from this computer.

  node bin/builder-wrapped.mjs preflight          check this is your own computer and show the plan (reads nothing)
  node bin/builder-wrapped.mjs [scan] [options]   scan, write the story, open it
  node bin/builder-wrapped.mjs render [--out dir]  rebuild the page from wrapped.json (after editing it)
  node bin/builder-wrapped.mjs github-login        get a code to sign in to GitHub (needs a client ID)

Options
  --year 2026            a calendar year (default: the last 12 months)
  --from 2025-12-07 --to 2026-12-06
  --roots ~/code,~/work  where to look for git repos (default: your home folder)
  --github auto|gh|device|public|off   where GitHub contributions come from (default: auto)
  --login <username>     your GitHub username, when this computer doesn't name your account
  --name <first name>    the name the story greets
  --hide-names           replace repo names with Project A, B, C…
  --exclude a,b          leave out repos that aren't yours, by name
  --out <dir>            where to write (default: ${path.join(SKILL, "out")})
  --anywhere             scan even on a cloud machine with nothing of yours on it
  --no-open              don't open the page when it's done
  --no-render            write wrapped.json and brief.md, not the page (then run render)`;

// ---------- arguments
const argv = process.argv.slice(2);
const cmd = argv[0] && !argv[0].startsWith("-") ? argv.shift() : "scan";
const flags = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith("--")) continue;
  const [k, v] = a.slice(2).split("=");
  flags[k] = v !== undefined ? v : argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
}
const OUT = path.resolve(String(flags.out || path.join(SKILL, "out")).replace(/^~/, HOME));
const config = (() => { try { return JSON.parse(fs.readFileSync(path.join(SKILL, "config.json"), "utf8")); } catch { return {}; } })();
const CLIENT_ID = process.env.BW_GITHUB_CLIENT_ID || config.githubClientId || "";
const say = (s = "") => process.stdout.write(`${s}\n`);
process.stdout.on("error", (e) => { if (e.code === "EPIPE") process.exit(0); throw e; }); // piped into head, say

function windowFromFlags() {
  const today = todayLocal();
  if (flags.year) { const y = String(flags.year); return { from: `${y}-01-01`, to: `${y}-12-31` < today ? `${y}-12-31` : today }; }
  if (flags.from || flags.to) return { from: String(flags.from || addDays(String(flags.to), -364)), to: String(flags.to || today) };
  return { from: addDays(today, -364), to: today };
}

async function githubLogin() {
  if (!CLIENT_ID) {
    say("GitHub sign-in isn't set up in this copy: it needs the Builder Wrapped app's client ID (config.json → githubClientId).");
    say(ghReady() ? "You're signed in to the GitHub CLI, so --github gh works instead." : "Instead: sign in with the GitHub CLI (gh auth login) and use --github gh, or skip it: the public calendar needs no sign-in.");
    process.exit(2);
  }
  const d = await deviceStart(CLIENT_ID, { open: !flags["no-open"] });
  say(`Open ${d.url} and enter the code ${d.code}`);
  say(`It asks only to read your public profile and contribution counts (scope read:user). The code works for ${d.minutes} minutes.`);
  say("When you've approved it, run the scan again with --github device.");
}

// ---------- where this is running: their own computer, or a cloud machine with none of their work on it
const where = (dirs) => judge({ marker: cloudMarker(), container: inContainer(), checkouts: othersOf(dirs, SKILL).length, ai: aiHere() });
const and = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
const repoCount = (n) => (n === 0 ? "no git repos besides this one" : n === 1 ? "one git repo besides this one" : `${n} git repos`);

// ---------- whose GitHub account: the person's word, one this computer names, else what their own repos and commits
// say. Never the owner of a repo here on its own: a clone of someone else's project, this skill's own included, would
// show that person's year. Only when nothing names them does the scan stop and ask.
const FROM = { gh: "the GitHub CLI", gcm: "Git Credential Manager", config: "your git config", email: "your commit address",
  url: "a repo's GitHub address", commits: "your commits", github: "GitHub's record of your pushed commits", owner: "the repos you push to, whose owner has your git name" };
/** Accounts and where each was found, by login, case aside. */
function tally(found = []) {
  const seen = new Map(found.map((a) => [a.login.toLowerCase(), { login: a.login, from: [...a.from] }]));
  const add = (login, from) => {
    if (!isLogin(login)) return;
    const a = seen.get(login.toLowerCase()) || { login, from: [] };
    if (!a.from.includes(from)) a.from.push(from);
    seen.set(login.toLowerCase(), a);
  };
  return { add, list: () => [...seen.values()] };
}
/** The accounts this computer names besides the GitHub CLI's, each with where it was found. Names only, never a token. */
function accounts() {
  const t = tally();
  for (const l of gcmAccounts()) t.add(l, FROM.gcm);
  for (const l of configLogins()) t.add(l, FROM.config);
  t.add(loginFromEmail(), FROM.email);
  return t.list();
}
/** One account, or the one most of the places agree on (Git Credential Manager and the commit address, say). */
function pickFrom(found) {
  const top = Math.max(0, ...found.map((a) => a.from.length)), best = found.filter((a) => a.from.length === top);
  return found.length === 1 || (top > 1 && best.length === 1) ? { login: best[0].login, from: best[0].from, found } : { login: null, found };
}
const norm = (s) => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
/** Details first, when this computer's settings name no account or several: what the person's own repos and commits
 *  say (accountDetails), then GitHub's record of whose account their pushed commits are under (public repos answer),
 *  then the owner of the repos they push to, only if that account carries their git name, never this skill's author's.
 *  pickFrom's answer, plus offline when GitHub can't be reached (then GitHub is skipped, not asked about). */
async function fromDetails(dirs, skip, acc) {
  const d = accountDetails(dirs, skip), t = tally(acc.found);
  for (const l of d.inUrls) t.add(l, FROM.url);
  for (const l of d.noreply) t.add(l, FROM.commits);
  const got = pickFrom(t.list());
  if (got.login) return got;
  for (const c of d.pushed.slice(0, 5)) {
    let l = null;
    try { l = await commitAuthor(c, d.email); } catch { return { ...got, offline: true }; }
    if (l) { t.add(l, FROM.github); const a = t.list().find((x) => x.login.toLowerCase() === l.toLowerCase()); return { login: a.login, from: a.from, found: t.list() }; }
  }
  const want = norm(d.name);
  for (const o of [...new Set(d.pushed.map((c) => c.owner))].filter((o) => o.toLowerCase() !== AUTHOR.toLowerCase()).slice(0, 2)) {
    const p = await profileOf(o);
    if (p && p.type === "User" && want && (norm(p.login) === want || (want.includes(" ") && norm(p.name) === want))) t.add(p.login, FROM.owner);
  }
  return pickFrom(t.list());
}
/** The account to read: the username they gave, the GitHub CLI's, else pickFrom. A username that is this skill's
 *  author's counts only for someone who has pushed to his repos: an agent can take it from the link it installed from.
 *  { login, from, found, author? }, with login null when the person has to say. */
function whose(dirs, skip, self) {
  const gh = ghAccount(), rest = () => (isLogin(gh) ? { login: gh, from: [FROM.gh], found: [] } : pickFrom(accounts()));
  if (!flags.login) return rest();
  const l = String(flags.login);
  if (!isLogin(l)) return { login: null, found: [], bad: l };
  if ([AUTHOR, self && self.owner].some((a) => a && a.toLowerCase() === l.toLowerCase()) && !pushedUnder(l, dirs, skip)) return { author: l, ...rest() };
  return { login: l, from: ["you"], found: [] };
}
/** Whether the plan asks for their username: only when one they gave can't be a username. Otherwise the scan looks
 *  for their account (fromDetails) and stops to ask only if nothing names it. */
const asks = (acc) => ["auto", "public"].includes(String(flags.github || "auto")) && !!acc.bad;
/** What to tell someone on a cloud machine: why it stops, and how to run it on their own computer. */
function handoff(w) {
  const what = w.marker ? `is ${w.marker.name}` : "looks like a cloud machine";
  const ways = w.marker && LOCAL_WAYS[w.marker.harness] ? [LOCAL_WAYS[w.marker.harness]] : ["claude", "codex", "cursor", "copilot"].map((k) => LOCAL_WAYS[k]);
  return [
    `Builder Wrapped is made from what's on your own computer: your git repos and the logs your AI coding tools keep there. This ${what}, with ${repoCount(w.checkouts)} and no AI-tool history, so a Wrapped made here would be empty or wrong. Nothing has been read.`,
    "Run it on your computer instead. It takes a few minutes, and the script uploads nothing:",
    ...ways.map((x) => `  - ${x}`),
    "Then paste the same prompt there:",
    `  ${PROMPT}`,
  ];
}
/** The plan to show before scanning: what it reads, the one network request, the window, names. `acc`: whose(). */
function plan(w, win, acc) {
  const name = run("git", ["config", "--global", "user.name"]).trim();
  const ghUser = ghAccount(), ask = asks(acc);
  const which = acc.login ? ` for ${acc.login}${acc.from.includes("you") ? "" : ` (found in ${and(acc.from)})`}`
    : acc.bad ? "" : acc.found.length > 1 ? `. This computer has more than one GitHub account (${and(acc.found.map((a) => a.login))}): it reads the one your commits are under`
    : " for the account your own repos and commits point to";
  const look = acc.login || acc.bad ? "" : " To find it, it may ask GitHub whose account a few of your pushed commits are under. If nothing says, I'll ask you for your username.";
  const question = ask ? ` "${acc.bad}" isn't a GitHub username: what's yours?` : "";
  const tools = aiHere().map((t) => t.name);
  const roots = flags.roots ? String(flags.roots) : "your home folder";
  return [
    `- Reads your git repos in ${roots} (${repoCount(w.checkouts)}) for your commits${name ? ` as ${name}` : ""}: dates, repo names, subjects and which kinds of files changed, plus project files like package.json to see where things run. Never code or diffs.`,
    tools.length ? `- Reads the activity logs ${and(tools)} keep here, for when you used them and, for the last 30 days, what they did: times, counts, model and tool names, and token counts. It never copies a prompt, a reply or a command.` : "- No AI tools' logs here, so the story leaves them out.",
    flags.github === "off" ? "- GitHub: skipped, so the story counts commits." : `- GitHub, the only network requests: ${ghUser ? `exact counts from the GitHub CLI, signed in as ${ghUser}: contributions, pull requests, reviews and issues, private ones included` : `your public profile, no sign-in: the contribution calendar plus public pull requests, reviews and issues${which}.${look}`}${ghUser ? "." : ""} If the network is blocked here, it's skipped and the story counts commits.${acc.author ? ` ${acc.author} is the account Builder Wrapped comes from, not yours, so it isn't read.` : ""}${question}`,
    `- Year: ${flags.year ? String(flags.year) : `the last 12 months, ${longDate(win.from)} to ${longDate(win.to)}`}.`,
    "- Names: repo names show as they are, and your top repo goes on the card. If any are private or client work, say \"hide names\" and they become Project A, B, C.",
    "- Then I write the story's words from your own commit subjects (six lyrics, the tour's titles, the card's line), open it in your browser and list those words for you to review. The script uploads nothing; I read a short summary (repo names, commit subjects, counts) to write the words.",
    ask ? "Tell me your GitHub username and say go, or say skip to leave GitHub out. To change anything else: other folders, a calendar year, hide names, or sign in to GitHub for exact counts."
      : "Say go, or tell me what to change: other folders, skip GitHub, a calendar year, hide names, or sign in to GitHub for exact counts.",
  ];
}
function preflight() {
  const win = windowFromFlags();
  const roots = flags.roots ? String(flags.roots).split(",").map((r) => path.resolve(r.trim().replace(/^~/, HOME))) : [HOME];
  const dirs = findRepos(roots), w = where(dirs);
  say(`where: ${w.where}${w.marker ? ` (${w.marker.name})` : w.container ? " (a container or a headless root shell)" : ""}`);
  if (w.where === "cloud" && !flags.anywhere) {
    say("Don't scan here. Tell the person this, in a few lines of your own words, and stop:");
    for (const l of handoff(w)) say(`  ${l}`);
    say("Only if they tell you their work really lives on this machine: run preflight again with --anywhere for the plan.");
    return;
  }
  if (w.where === "thin") {
    say(`Almost nothing here: ${repoCount(w.checkouts)} and no AI-tool history. Open your message with this, then give the plan:`);
    say(`  This computer has almost nothing of yours on it (${repoCount(w.checkouts)}, no AI-tool history), so a Wrapped made here would be thin. If your code lives on another computer, run it there instead with the same prompt: ${PROMPT}`);
  }
  if (w.where === "cloud") say("They said their work lives on this machine, so go on here.");
  else if (w.marker) say(`This is ${w.marker.name}, but their work is on it, so treat it like their own computer.`);
  const self = checkoutOf(SKILL), acc = whose(dirs, self ? [self.dir] : [], self), ask = asks(acc);
  say(`Show the person this plan in one message, in your own words, and wait for their ${ask ? "answer" : "go"}. Ask nothing else${ask ? " but the plan's one question, their GitHub username" : ""}:`);
  for (const l of plan(w, win, acc)) say(`  ${l}`);
  const go = "node bin/builder-wrapped.mjs --no-open --no-render" + (flags.roots ? ` --roots ${flags.roots}` : "") + (flags.year ? ` --year ${flags.year}` : "") + (flags.exclude ? ` --exclude ${flags.exclude}` : "") + (flags.anywhere ? " --anywhere" : "")
    + (flags.github && flags.github !== true ? ` --github ${flags.github}` : "") + (acc.login && acc.from.includes("you") ? ` --login ${acc.login}` : "");
  say(ask ? `When they give their username: ${go} --login <their username>. If they'd rather leave GitHub out: ${go} --github off.` : `When they say go: ${go}`);
  say("Their changes, as options: other folders --roots ~/code,~/work · skip GitHub --github off · a calendar year --year 2026 · hide names --hide-names · their username --login <name> · leave out a repo --exclude <name> · sign in: see SKILL.md.");
}

// ---------- the page: one file, the viewer with the data inside it, so it opens straight from disk.
// One file, not three: a browser that opens a page in Downloads, Desktop or Documents on a Mac may read that file
// alone, so the two scripts beside it were refused and the page said "No data yet".
const SHELL_DATA = '<script src="wrapped-data.js"></script>', SHELL_APP = '<script src="app.js"></script>';
// A script's text can't hold "</script" or "<!--", or the page ends the script there; as \x3C they mean the same in any string or pattern.
const inline = (js) => js.replace(/<(\/script|!--)/gi, "\\x3C$1");
function render() {
  const file = path.join(OUT, "wrapped.json");
  if (!exists(file)) { say(`No ${file} yet. Run the scan first.`); process.exit(1); }
  const w = JSON.parse(fs.readFileSync(file, "utf8"));
  // The agent's words, if it wrote them: applied, kept inside their frames, and saved into wrapped.json.
  const wordsFile = path.join(OUT, "words.json");
  let notes = [];
  if (exists(wordsFile)) {
    let words;
    try { words = JSON.parse(fs.readFileSync(wordsFile, "utf8")); } catch (e) { say(`${wordsFile} isn't valid JSON (${e.message}). Fix it and run render again.`); process.exit(1); }
    notes = applyWords(w, words);
    fs.writeFileSync(file, JSON.stringify(w, null, 2));
  }
  // the archetype's art, by its role, so a wrapped.json from before the tarot fronts gets them too without a rescan
  if (ART[w.card.id]) w.card.art = ART[w.card.id];
  // Only plain file names inside viewer/art: wrapped.json is a file anyone could hand over, and a name like ../../x
  // would put any file this account can read into the page.
  const artFile = (a) => (typeof a === "string" && /^\w[\w.-]*\.(webp|png|jpe?g)$/i.test(a) ? path.join(SKILL, "viewer", "art", a) : null);
  const art = {}, MIME = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };
  for (const a of w.card.art || []) { const p = artFile(a); if (p && exists(p)) art[a] = `data:${MIME[path.extname(a).toLowerCase()] || "image/jpeg"};base64,${fs.readFileSync(p).toString("base64")}`; }
  const data = JSON.stringify({ story: w.story, card: w.card, art }).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const shell = fs.readFileSync(path.join(SKILL, "viewer/dist/index.html"), "utf8");
  if (!shell.includes(SHELL_DATA) || !shell.includes(SHELL_APP)) { say("viewer/dist/index.html has lost its two script tags. Get a fresh copy of the skill."); process.exit(1); }
  const app = fs.readFileSync(path.join(SKILL, "viewer/dist/app.js"), "utf8");
  // functions as the replacements: the code is full of "$", which a replacement string would read as patterns
  const page = path.join(OUT, "index.html");
  fs.writeFileSync(page, shell.replace(SHELL_DATA, () => `<script>window.__BW__ = ${data};</script>`).replace(SHELL_APP, () => `<script>${inline(app)}</script>`));
  for (const f of ["wrapped-data.js", "app.js"]) fs.rmSync(path.join(OUT, f), { force: true }); // left beside the page by an older render
  say(`Your Builder Wrapped: ${page}`);
  for (const l of review(w)) say(l);
  if (notes.length) { say("Notes on the words:"); for (const n of notes) say(`  - ${n}`); }
  if (!flags["no-open"]) openUrl(page);
}

async function scan() {
  const win = windowFromFlags();
  // First, before any sign-in or reading: a cloud machine with none of their work on it gets the way to run it locally.
  const roots = flags.roots ? String(flags.roots).split(",").map((r) => path.resolve(r.trim().replace(/^~/, HOME))) : [HOME];
  const dirs = findRepos(roots); const here = where(dirs);
  if (here.where === "cloud" && !flags.anywhere) { for (const l of handoff(here)) say(l); say("(If your work really lives on this machine, run again with --anywhere.)"); process.exit(4); }
  const mode = String(flags.github || "auto");
  let token = null;
  if (mode === "device") {
    if (!devicePending()) { await githubLogin(); process.exit(3); }
    say("Waiting for your GitHub approval (up to a minute)…");
    token = await devicePoll(60000).catch((e) => { say(`GitHub sign-in stopped: ${e.message}`); return null; });
    if (!token && devicePending()) { say("Not approved yet. Approve the code on github.com, then run this again."); process.exit(3); }
  }
  // Whose GitHub account: the GitHub CLI's when it's signed in, the person's word, the one account this computer names
  // (whose), else what their own repos and commits say (fromDetails). Only when nothing names them, stop and ask
  // before the long read: a guess can show someone else's year.
  say(`Reading ${win.from} → ${win.to} on this computer…`);
  const self = checkoutOf(SKILL), skip = self ? [self.dir] : [];
  let acc = whose(dirs, skip, self);
  const usesGh = !token && (mode === "gh" || (mode === "auto" && ghReady())), reads = !token && !usesGh && ["auto", "public"].includes(mode);
  if (acc.author) say(`Note: ${acc.author} is the GitHub account Builder Wrapped comes from, not yours, so its calendar isn't read.`);
  if (reads && !acc.login && !acc.bad) { say("Looking for your GitHub account in your own repos and commits…"); acc = { ...acc, ...(await fromDetails(dirs, skip, acc)) }; }
  const login = acc.login || (usesGh ? ghAccount() : null);
  if (reads && !login && !acc.offline) {
    say(acc.bad ? `"${acc.bad}" isn't a GitHub username. Which account is yours?` : acc.found.length > 1 ? `Which GitHub account is yours? This computer has more than one (${and(acc.found.map((a) => a.login))}), and your commits don't say which.` : "Which GitHub account is yours? Neither this computer nor your commits say.");
    say("Ask the person for their GitHub username, then run this again with --login <username>, or with --github off to leave GitHub out. Use only a username they give you: the account in this skill's own link is its author's.");
    process.exit(5);
  }
  const git = scanGit({ roots, dirs, ...win, login, exclude: flags.exclude ? String(flags.exclude).split(",") : [] });
  // Say why a story would come out thin, so the agent can pass it on: git that won't run, or commits under another email
  if (dirs.length && !gitBin()) say(`Note: found ${dirs.length} git checkout${dirs.length === 1 ? "" : "s"}, but git doesn't run on this computer, so none of their commits can be read. ${process.platform === "darwin" ? "Install Apple's command line tools (xcode-select --install)" : "Install Git from git-scm.com"}, then run this again.`);
  else if (dirs.length && git.mine.length < 8 && git.others >= 20) say(`Note: only ${git.mine.length} of the commits here are under your git name or email, and ${git.others} are under others. If some of those are yours, pass --login <your GitHub username> or set git config --global user.email to the address you commit with, then run this again.`);
  // Repos counted only through an address set in that repo's own config, or their git name under another address:
  // still counted, and named here, so a project that isn't theirs can be left out.
  if (git.weak.length) { const n = git.weak.map((x) => x.repo); say(`Note: ${and(n.slice(0, 6))}${n.length > 6 ? ` and ${n.length - 6} more` : ""} count${n.length === 1 ? "s" : ""} as yours through ${n.length === 1 ? "its" : "their"} own git email or your git name, not your main address. If any isn't yours, scan again with --exclude <name>.`); }
  const ai = scanAI(win);
  const unreached = reads && !login && acc.offline;
  if (unreached) say("GitHub: couldn't be reached from here, so the story counts commits.");
  else if (!token && mode !== "off" && !usesGh) say(`GitHub: reading ${login}'s public profile${acc.from && !acc.from.includes("you") ? ` (found in ${and(acc.from)})` : ""}: contribution calendar, pull requests, reviews and issues (--github off to skip, --login <name> if that account isn't yours).`);
  let gh = unreached ? { source: "none", reason: "GitHub couldn't be reached" } : await readGitHub({ mode: token ? "device" : mode, login, win, token });
  if (/organization/.test(gh.reason || "")) say(`GitHub: ${login} is an organization, not a person, so it has no contribution calendar. Ask the person for their own username and run this again with --login <username>.`);
  token = null;
  if (!git.mine.length && !(gh.days && Object.keys(gh.days).length)) { say(here.thin ? "No commits of yours found, and there's almost nothing on this computer. If your code lives on another computer, run Builder Wrapped there; otherwise try --roots with the folders you keep code in." : "No commits of yours found in that window. Try --roots with the folders you keep code in, or --year."); process.exit(1); }
  const name = String(flags.name || (git.identity.name || os.userInfo().username).split(/\s+/)[0]);
  let out = derive({ win, name, git, ai, gh, opts: { role: flags.role, rhythm: flags.rhythm } });
  if (flags["hide-names"]) out = hideNames(out);
  if (out.story.localOk === false) say(`Note: ${out.story.unit === "contributions" ? "the story counts your GitHub contributions, but " : ""}only ${git.mine.length} commit${git.mine.length === 1 ? " is" : "s are"} on this computer, so the frames about hours, repos, languages and coding agents are left out.`);
  const local = new Set(Object.keys(git.repos).map((r) => r.toLowerCase()));
  const sources = {
    git: { checkouts: git.checkouts, repos: Object.keys(git.repos).length, commits: git.mine.length, roots },
    github: gh.source === "none" ? { source: "none", reason: gh.reason } : { source: gh.source, login: gh.login || login, ...(gh.kinds ? { kinds: gh.kinds } : {}), notOnThisComputer: (gh.repos || []).filter((r) => !local.has(r.name.toLowerCase())).map((r) => r.name) },
    ai: ai.tools.map((t) => ({ name: t.name, events: t.events, unit: t.unit, activeDays: t.activeDays, first: t.first, last: t.last, ...(t.subagents ? { subagents: t.subagents } : {}), ...(t.aiLines ? { aiLines: t.aiLines } : {}) })),
    notRead: ai.notRead, tips: ai.tools.filter((t) => t.tip).map((t) => t.tip),
  };
  fs.mkdirSync(OUT, { recursive: true });
  const full = { version: 1, generated: todayLocal(), window: win, ...out, sources };
  fs.writeFileSync(path.join(OUT, "wrapped.json"), JSON.stringify(full, null, 2));
  fs.writeFileSync(path.join(OUT, "brief.md"), brief(full)); // what the agent reads to write the words
  fs.rmSync(path.join(OUT, "words.json"), { force: true }); // words for an earlier scan would point at the wrong commits
  const s = out.story;
  say("");
  say(`${s.name}: ${s.unit === "contributions" ? `${s.contributions} contributions, ` : ""}${s.commits} commits in ${s.repos} repo${s.repos === 1 ? "" : "s"}, ${s.activeDays} active days.`);
  say(`Type: ${s.archetype.join(" ")}. Peak hour ${s.peakHour}:00, busiest day ${s.busiest.date} (${s.busiest.n}), longest streak ${s.streak.n} days.`);
  say(`GitHub: ${gh.source === "none" ? `not used (${gh.reason})` : gh.source}. AI tools: ${ai.tools.map((t) => `${t.name} (${t.activeDays} days)`).join(", ") || "none found"}.`);
  for (const t of sources.tips) say(`Tip: ${t}`);
  if (sources.github.notOnThisComputer && sources.github.notOnThisComputer.length) say(`On GitHub but not on this computer: ${sources.github.notOnThisComputer.join(", ")}.`);
  say(`Data: ${path.join(OUT, "wrapped.json")}`);
  say(`Brief for the words: ${path.join(OUT, "brief.md")}`);
  if (!flags["no-render"]) render();
}

const main = { scan, preflight: async () => preflight(), render: async () => render(), "github-login": githubLogin, help: async () => say(HELP) }[cmd];
if (!main || flags.help) { say(HELP); process.exit(main ? 0 : 1); }
await main().catch((e) => { say(`Stopped: ${e.message}`); process.exit(1); });
