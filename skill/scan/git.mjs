// Local git: find the person's repos and read commit metadata (dates, repo, subject, files touched).
// Never reads file contents, diffs or anyone else's email.
import fs from "node:fs";
import path from "node:path";
import { HOME, run, exists, local, log } from "./util.mjs";

const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };

const SKIP = new Set(["node_modules", "Pods", "DerivedData", "vendor", ".git", "dist", "build", ".next", ".turbo", ".cache", "target", "venv", ".venv", "__pycache__"]);
const SKIP_PATHS = new Set([path.join(HOME, "Library"), path.join(HOME, ".Trash"), path.join(HOME, "AppData")]);

/** Every git checkout under the roots (a .git folder, or a .git file for worktrees). */
export function findRepos(roots, maxDepth = 5) {
  const found = [];
  const walk = (dir, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    if (entries.some((e) => e.name === ".git")) found.push(dir); // keep walking: repos can sit inside other repos
    if (depth >= maxDepth) return;
    for (const e of entries) {
      if (!e.isDirectory() || e.isSymbolicLink()) continue;
      if (e.name.startsWith(".") || SKIP.has(e.name)) continue;
      const p = path.join(dir, e.name);
      if (SKIP_PATHS.has(p)) continue;
      walk(p, depth + 1);
    }
  };
  for (const r of roots) walk(r, 0);
  return found;
}

const AGENTS = [
  ["Claude", /claude|anthropic/i], ["Cursor", /cursor/i], ["Codex", /codex|openai/i], ["Copilot", /copilot/i],
  ["Gemini", /gemini|google-labs-jules|jules/i], ["Devin", /devin/i], ["Aider", /aider/i], ["Amp", /\bamp\b|ampcode/i],
];
const agentOf = (s) => (AGENTS.find(([, re]) => re.test(s)) || [null])[0];

const LANG = {
  ts: "TypeScript", tsx: "TypeScript", mts: "TypeScript", cts: "TypeScript", js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript",
  html: "HTML", css: "CSS", scss: "CSS", sass: "CSS", less: "CSS", swift: "Swift", kt: "Kotlin", java: "Java", py: "Python", rb: "Ruby",
  go: "Go", rs: "Rust", c: "C", h: "C", cpp: "C++", cc: "C++", hpp: "C++", cs: "C#", php: "PHP", dart: "Dart", vue: "Vue", svelte: "Svelte",
  astro: "Astro", sh: "Shell", zsh: "Shell", sql: "SQL", glsl: "Shaders", frag: "Shaders", vert: "Shaders", wgsl: "Shaders", m: "Objective-C",
  mm: "Objective-C", lua: "Lua", zig: "Zig", ex: "Elixir", exs: "Elixir", ipynb: "Python",
};
const GENERATED = /(^|\/)(node_modules|dist|build|vendor|\.next|out|coverage)\/|\.min\.(js|css)$|(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb)$/;
function langOf(files) {
  const by = {};
  for (const f of files) {
    if (GENERATED.test(f)) continue;
    const ext = f.slice(f.lastIndexOf(".") + 1).toLowerCase();
    if (LANG[ext]) by[LANG[ext]] = (by[LANG[ext]] || 0) + 1;
  }
  const best = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : null;
}

function remoteOf(dir) {
  const url = run("git", ["-C", dir, "remote", "get-url", "origin"]).trim();
  const m = url.match(/github\.com[:/]+([^/]+)\/(.+?)(?:\.git)?\/?$/i);
  return m ? { owner: m[1], name: m[2], github: true } : { owner: null, name: path.basename(dir), github: false };
}

/** Where a repo ships: read from its tracked config files only. */
function surfacesOf(dir) {
  const files = run("git", ["-C", dir, "ls-files"]).split("\n").filter((f) => f && !GENERATED.test(f));
  const s = new Set();
  const read = (f) => { try { return fs.readFileSync(path.join(dir, f), "utf8"); } catch { return ""; } };
  for (const f of files.filter((f) => /(^|\/)package\.json$/.test(f)).slice(0, 12)) {
    const t = read(f);
    if (/"expo"\s*:/.test(t)) s.add("Expo");
    else if (/"react-native"\s*:/.test(t)) s.add("iOS");
    if (/"(next|react-dom|vite|astro|svelte|vue|nuxt|@remix-run\/[a-z-]+|gatsby|solid-js)"\s*:/.test(t)) s.add("Web");
    if (/"electron"\s*:/.test(t)) s.add("Desktop");
    if (/"vscode"\s*:\s*"/.test(t) && /"engines"/.test(t)) s.add("Editor extension");
  }
  for (const f of files.filter((f) => /project\.pbxproj$/.test(f)).slice(0, 6)) {
    const t = read(f);
    if (/SDKROOT = iphoneos/.test(t)) s.add("iOS");
    if (/SDKROOT = macosx/.test(t)) s.add("Mac");
    if (/SDKROOT = watchos/.test(t)) s.add("Watch");
  }
  if (files.some((f) => /Package\.swift$/.test(f))) { const t = read(files.find((f) => /Package\.swift$/.test(f))); if (/\.iOS\(/.test(t)) s.add("iOS"); if (/\.macOS\(/.test(t)) s.add("Mac"); }
  for (const f of files.filter((f) => /(^|\/)manifest\.json$/.test(f)).slice(0, 6)) {
    const t = read(f);
    if (/"manifest_version"/.test(t)) s.add("Browser extension");
    if (/"editorType"/.test(t) && /"api"/.test(t)) s.add("Figma plugin");
  }
  if (files.some((f) => /(^|\/)(build\.gradle(\.kts)?|AndroidManifest\.xml)$/.test(f))) s.add("Android");
  if (!s.size && files.some((f) => /(^|\/)index\.html$/.test(f))) s.add("Web");
  return [...s];
}

/**
 * Read every commit in the window from every repo, keeping only metadata.
 * Returns { repos, mine: [...commits by the person], agentCommits, others, identity }.
 */
export function scanGit({ roots, dirs: found, from, to, login, exclude = [] }) {
  const all = found || findRepos(roots);
  // --exclude: repos the person says aren't theirs, by the name the story shows or by the folder's name
  const ex = new Set(exclude.map((x) => String(x).trim().toLowerCase()).filter(Boolean));
  const remotes = new Map(all.map((d) => [d, remoteOf(d)]));
  const dirs = ex.size ? all.filter((d) => !ex.has(remotes.get(d).name.toLowerCase()) && !ex.has(path.basename(d).toLowerCase())) : all;
  log(`  git: ${all.length} checkouts found${all.length > dirs.length ? `, ${all.length - dirs.length} left out` : ""}`);
  const gName = run("git", ["config", "--global", "user.name"]).trim();
  const gEmail = run("git", ["config", "--global", "user.email"]).trim().toLowerCase();
  const emails = new Set([gEmail].filter(Boolean));
  for (const d of dirs) { const e = run("git", ["-C", d, "config", "user.email"]).trim().toLowerCase(); if (e) emails.add(e); }
  const noreply = login ? new RegExp(`^(\\d+\\+)?${login}@users\\.noreply\\.github\\.com$`, "i") : null;
  // How a commit counts as theirs: "id", their global address or their GitHub noreply one; or the weaker "own", an
  // address set in some repo's own config, and "name", their git name under another address. The weak ones still
  // count, so nobody loses commits, but the scan names the repos that rely on them: a project downloaded with its own
  // .git/config could otherwise pass its commits off as theirs.
  const how = (name, email) => {
    const e = email.toLowerCase();
    if ((gEmail && e === gEmail) || (noreply && noreply.test(e))) return "id";
    if (emails.has(e)) return "own";
    return gName && name === gName ? "name" : null;
  };
  const isMe = (name, email) => !!how(name, email);
  const seen = new Set(); const mine = []; const repos = {};
  let agentCommits = {}, others = 0;
  const until = new Date(Date.parse(`${to}T23:59:59`) + 1000).toISOString();
  const weak = {};
  for (const dir of dirs) {
    const remote = remotes.get(dir);
    const out = run("git", ["-C", dir, "log", "--all", `--since=${from}T00:00:00`, `--until=${until}`,
      "--format=%x1e%H%x1f%an%x1f%ae%x1f%aI%x1f%P%x1f%s%x1f%(trailers:key=Co-authored-by,valueonly,separator=%x1d)%x1f", "--name-only"]);
    if (!out) continue;
    let mineHere = 0, othersHere = 0, agentsHere = 0;
    for (const rec of out.split("\x1e")) {
      const f = rec.split("\x1f");
      if (f.length < 8 || seen.has(f[0])) continue;
      seen.add(f[0]);
      const [sha, an, ae, ai, parents, subject, trailers, rest] = f;
      const ms = Date.parse(ai);
      const day = local(ms).date;
      if (day < from || day > to) continue;
      const k = how(an, ae);
      if (!k) {
        const a = agentOf(`${an} ${ae}`);
        if (a) { agentCommits[a] = (agentCommits[a] || 0) + 1; agentsHere++; } else { others++; othersHere++; }
        continue;
      }
      const files = rest.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 400);
      const coauthors = [...new Set(trailers.split("\x1d").map((t) => agentOf(t)).filter(Boolean))];
      mine.push({ sha, repo: remote.name, ms, ...local(ms), merge: parents.trim().split(/\s+/).length > 1, subject, coauthors, lang: langOf(files) });
      mineHere++;
      if (k !== "id") { const w = weak[remote.name] || (weak[remote.name] = { own: 0, name: 0 }); w[k]++; }
    }
    if (mineHere) {
      const r = repos[remote.name] || (repos[remote.name] = { name: remote.name, owner: remote.owner, github: remote.github, dirs: [], commits: 0, others: 0, agents: 0, pushed: 0 });
      r.dirs.push(dir); r.commits += mineHere; r.others += othersHere; r.agents += agentsHere;
      // how many of them are on the remote's branches: pushed there, so the repo is one they can write to, not a copy
      if (remote.github) { const up = new Set(run("git", ["-C", dir, "log", "--remotes", `--since=${from}T00:00:00`, "--format=%H"]).split("\n")); r.pushed += mine.slice(-mineHere).filter((c) => up.has(c.sha)).length; }
    }
  }
  // every year, lightly: dates only, to say how this year compares with the ones before
  const history = {}; const seenAll = new Set();
  for (const dir of dirs) {
    for (const line of run("git", ["-C", dir, "log", "--all", "--format=%H%x1f%an%x1f%ae%x1f%aI"]).split("\n")) {
      const [sha, an, ae, ai] = line.split("\x1f");
      if (!ai || seenAll.has(sha)) continue;
      seenAll.add(sha);
      if (isMe(an, ae)) { const d = local(Date.parse(ai)).date; history[d] = (history[d] || 0) + 1; }
    }
  }
  // per repo: where it ships, and whether it was started in the window
  for (const r of Object.values(repos)) {
    const dir = r.dirs[0];
    r.surfaces = surfacesOf(dir);
    const roots = run("git", ["-C", dir, "log", "--all", "--max-parents=0", "--format=%aI"]).split("\n").filter(Boolean).map(Date.parse).sort((a, b) => a - b);
    r.started = roots.length ? local(roots[0]).date : null;
    r.isNew = !!r.started && r.started >= from && r.started <= to;
  }
  return { repos, mine: mine.sort((a, b) => a.ms - b.ms), agentCommits, others, history, identity: { name: gName, emails: emails.size }, checkouts: dirs.length, weak: Object.entries(weak).map(([repo, w]) => ({ repo, ...w })) };
}

/** The git checkout a folder sits in, if any, and its GitHub owner. */
export function checkoutOf(dir) {
  const top = run("git", ["-C", dir, "rev-parse", "--show-toplevel"]).trim();
  return top ? { dir: real(top), owner: remoteOf(top).owner } : null;
}
/** Whether the person (their global git address, else name) has pushed a commit to a repo here that `owner` owns. */
export function pushedUnder(owner, dirs, skip = []) {
  const who = run("git", ["config", "--global", "user.email"]).trim() || run("git", ["config", "--global", "user.name"]).trim();
  const o = String(owner).toLowerCase();
  return !!who && dirs.some((d) => !skip.includes(real(d)) && String(remoteOf(d).owner || "").toLowerCase() === o
    && !!run("git", ["-C", d, "log", "--remotes", "-1", "-F", `--author=${who}`, "--format=%H"]).trim());
}
const NOREPLY = /^(?:\d+\+)?([a-z\d](?:[a-z\d-]*[a-z\d])?)@users\.noreply\.github\.com$/i;
/** The login in a GitHub noreply address (12345+name@users.noreply.github.com), if git commits with one. */
export function loginFromEmail() {
  const m = NOREPLY.exec(run("git", ["config", "--global", "user.email"]).trim());
  return m ? m[1] : null;
}
/**
 * What the person's own repos say about their GitHub account, for when this computer's settings don't name it.
 * Names and commit hashes only, from repos with commits of theirs (the skill's own checkout, `skip`, never counts):
 * - inUrls: a username in a repo's GitHub address (https://name@github.com/owner/repo), the account git pushes with;
 * - noreply: a GitHub noreply address on commits under their git name, which GitHub writes when they merge or edit
 *   on github.com with their email kept private;
 * - pushed: per GitHub repo, their newest pushed commit under their main address, newest first, so GitHub can say
 *   whose account it is under.
 */
export function accountDetails(dirs, skip = []) {
  const name = run("git", ["config", "--global", "user.name"]).trim();
  const email = run("git", ["config", "--global", "user.email"]).trim().toLowerCase();
  const inUrls = new Set(), noreply = new Set(), pushed = [], seen = new Set();
  for (const d of dirs) {
    if (skip.includes(real(d))) continue;
    let named = false;
    if (name) for (const line of run("git", ["-C", d, "log", "--all", "-F", `--author=${name} <`, "--format=%an%x1f%ae"]).split("\n")) {
      const [an, ae] = line.split("\x1f");
      if (an !== name) continue;
      named = true;
      const m = NOREPLY.exec(ae || "");
      if (m) noreply.add(m[1]);
    }
    const url = run("git", ["-C", d, "remote", "get-url", "origin"]).trim();
    const gh = url.match(/github\.com[:/]+([^/]+)\/(.+?)(?:\.git)?\/?$/i);
    const [sha, at] = gh && email ? run("git", ["-C", d, "log", "--remotes", "-1", "-i", "-F", `--author=<${email}>`, "--format=%H%x1f%ct"]).trim().split("\x1f") : [];
    const mine = /^[0-9a-f]{40}$/.test(sha || "");
    const user = /^https?:\/\/([^/:@\s]+)(?::[^/@\s]*)?@github\.com[:/]/i.exec(url);
    if (user && (mine || named)) inUrls.add(user[1]);
    const key = gh ? `${gh[1]}/${gh[2]}`.toLowerCase() : "";
    if (mine && !seen.has(key)) { seen.add(key); pushed.push({ owner: gh[1], repo: gh[2], sha, at: Number(at) || 0 }); }
  }
  return { name, email, inUrls: [...inUrls], noreply: [...noreply], pushed: pushed.sort((a, b) => b.at - a.at) };
}

export const gitAvailable = () => exists("/usr/bin/git") || !!run("git", ["--version"]);
