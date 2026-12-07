#!/usr/bin/env node
// Builder Wrapped: read what you built this year on this computer, and turn it into a story and a card.
// Everything stays on this machine. Run with --help for the options.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanGit, guessLogin } from "../scan/git.mjs";
import { scanAI } from "../scan/ai.mjs";
import { readGitHub, deviceStart, devicePoll, devicePending, ghReady, openUrl, todayLocal } from "../scan/github.mjs";
import { derive, hideNames } from "../scan/derive.mjs";
import { HOME, addDays, exists } from "../scan/util.mjs";

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HELP = `Builder Wrapped: your year of building, read from this computer.

  node bin/builder-wrapped.mjs [scan] [options]   scan, write the story, open it
  node bin/builder-wrapped.mjs render [--out dir]  rebuild the page from wrapped.json (after editing it)
  node bin/builder-wrapped.mjs github-login        get a code to sign in to GitHub (needs a client ID)

Options
  --year 2026            a calendar year (default: the last 12 months)
  --from 2025-12-07 --to 2026-12-06
  --roots ~/code,~/work  where to look for git repos (default: your home folder)
  --github auto|gh|device|public|off   where GitHub contributions come from (default: auto)
  --login <username>     your GitHub username, if your repos don't show it
  --name <first name>    the name the story greets
  --hide-names           replace repo names with Project A, B, C…
  --out <dir>            where to write (default: ${path.join(SKILL, "out")})
  --no-open              don't open the page when it's done`;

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

// ---------- the page: the viewer plus one data file, so it opens straight from disk
function render() {
  const file = path.join(OUT, "wrapped.json");
  if (!exists(file)) { say(`No ${file} yet. Run the scan first.`); process.exit(1); }
  const w = JSON.parse(fs.readFileSync(file, "utf8"));
  const art = {};
  for (const a of w.card.art) { const p = path.join(SKILL, "viewer/art", a); if (exists(p)) art[a] = `data:image/jpeg;base64,${fs.readFileSync(p).toString("base64")}`; }
  fs.writeFileSync(path.join(OUT, "wrapped-data.js"), `window.__BW__ = ${JSON.stringify({ story: w.story, card: w.card, art })};\n`);
  for (const f of ["index.html", "app.js"]) fs.copyFileSync(path.join(SKILL, "viewer/dist", f), path.join(OUT, f));
  const page = path.join(OUT, "index.html");
  say(`Your Builder Wrapped: ${page}`);
  if (!flags["no-open"]) openUrl(page);
}

async function scan() {
  const win = windowFromFlags();
  const mode = String(flags.github || "auto");
  let token = null;
  if (mode === "device") {
    if (!devicePending()) { await githubLogin(); process.exit(3); }
    say("Waiting for your GitHub approval (up to a minute)…");
    token = await devicePoll(60000).catch((e) => { say(`GitHub sign-in stopped: ${e.message}`); return null; });
    if (!token && devicePending()) { say("Not approved yet. Approve the code on github.com, then run this again."); process.exit(3); }
  }
  say(`Reading ${win.from} → ${win.to} on this computer…`);
  const roots = flags.roots ? String(flags.roots).split(",").map((r) => path.resolve(r.trim().replace(/^~/, HOME))) : [HOME];
  const git = scanGit({ roots, ...win, login: flags.login });
  const login = flags.login ? String(flags.login) : guessLogin(git.repos);
  const ai = scanAI(win);
  if (!token && mode !== "off" && !(mode === "gh" || (mode === "auto" && ghReady()))) say(login ? `GitHub: reading the public contribution calendar of ${login} (--github off to skip).` : "GitHub: no username found in your repos; pass --login <username> to add your contribution calendar.");
  const gh = await readGitHub({ mode: token ? "device" : mode, login, win, token });
  token = null;
  if (!git.mine.length && !(gh.days && Object.keys(gh.days).length)) { say("No commits of yours found in that window. Try --roots with the folders you keep code in, or --year."); process.exit(1); }
  const name = String(flags.name || (git.identity.name || os.userInfo().username).split(/\s+/)[0]);
  let out = derive({ win, name, git, ai, gh, opts: { role: flags.role, rhythm: flags.rhythm } });
  if (flags["hide-names"]) out = hideNames(out);
  const local = new Set(Object.keys(git.repos).map((r) => r.toLowerCase()));
  const sources = {
    git: { checkouts: git.checkouts, repos: Object.keys(git.repos).length, commits: git.mine.length, roots },
    github: gh.source === "none" ? { source: "none", reason: gh.reason } : { source: gh.source, login: gh.login || login, ...(gh.kinds ? { kinds: gh.kinds } : {}), notOnThisComputer: (gh.repos || []).filter((r) => !local.has(r.name.toLowerCase())).map((r) => r.name) },
    ai: ai.tools.map((t) => ({ name: t.name, events: t.events, unit: t.unit, activeDays: t.activeDays, first: t.first, last: t.last, ...(t.subagents ? { subagents: t.subagents } : {}), ...(t.edits ? { aiEdits: t.edits } : {}) })),
    notRead: ai.notRead, tips: ai.tools.filter((t) => t.tip).map((t) => t.tip),
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "wrapped.json"), JSON.stringify({ version: 1, generated: todayLocal(), window: win, ...out, sources }, null, 2));
  const s = out.story;
  say("");
  say(`${s.name}: ${s.unit === "contributions" ? `${s.contributions} contributions, ` : ""}${s.commits} commits in ${s.repos} repos, ${s.activeDays} active days.`);
  say(`Type: ${s.archetype.join(" ")}. Peak hour ${s.peakHour}:00, busiest day ${s.busiest.date} (${s.busiest.n}), longest streak ${s.streak.n} days.`);
  say(`GitHub: ${gh.source === "none" ? `not used (${gh.reason})` : gh.source}. AI tools: ${ai.tools.map((t) => `${t.name} (${t.activeDays} days)`).join(", ") || "none found"}.`);
  for (const t of sources.tips) say(`Tip: ${t}`);
  if (sources.github.notOnThisComputer && sources.github.notOnThisComputer.length) say(`On GitHub but not on this computer: ${sources.github.notOnThisComputer.join(", ")}.`);
  say(`Data: ${path.join(OUT, "wrapped.json")}`);
  if (!flags["no-render"]) render();
}

const main = { scan, render: async () => render(), "github-login": githubLogin, help: async () => say(HELP) }[cmd];
if (!main || flags.help) { say(HELP); process.exit(main ? 0 : 1); }
await main().catch((e) => { say(`Stopped: ${e.message}`); process.exit(1); });
