// GitHub contributions: through the gh CLI if you're signed in, through a one-time sign-in (device flow),
// or from your public contribution calendar with no sign-in. Tokens stay in memory and are never written.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { run, ok, log, local } from "./util.mjs";

const UA = { "User-Agent": "builder-wrapped" };
// The device code waits here between github-login and the scan: in the skill's own out/ folder (ignored by git, and
// writable wherever the agent runs), not the system temp folder, which every account on a Linux machine shares.
const OUT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "out");
export const STATE_FILE = path.join(OUT_DIR, ".github-device.json");

// ---------- public calendar (no sign-in): github.com/users/<login>/contributions
export function parseCalendar(html) {
  const dates = {}, days = {};
  for (const m of html.matchAll(/<td[^>]*?data-date="(\d{4}-\d{2}-\d{2})"[^>]*?id="([^"]+)"/g)) dates[m[2]] = m[1];
  for (const m of html.matchAll(/<td[^>]*?id="([^"]+)"[^>]*?data-date="(\d{4}-\d{2}-\d{2})"/g)) dates[m[1]] = m[2];
  for (const m of html.matchAll(/<tool-tip[^>]*?for="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const d = dates[m[1]]; if (!d) continue;
    const n = m[2].match(/^([\d,]+) contribution/);
    days[d] = n ? Number(n[1].replace(/,/g, "")) : 0;
  }
  return days;
}
async function get(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { ...UA, ...(opts.headers || {}) }, signal: AbortSignal.timeout(20000) });
  if (r.status === 404 && url.includes("/login/device/code")) throw new Error("GitHub doesn't know the client ID in config.json (githubClientId)");
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r;
}
async function publicCalendar(login, win) {
  const now = new Date().getUTCFullYear();
  let created = Number(win.from.slice(0, 4)) - 6;
  let u = null;
  try { u = await (await get(`https://api.github.com/users/${encodeURIComponent(login)}`, { headers: { Accept: "application/vnd.github+json" } })).json(); created = Number(String(u.created_at).slice(0, 4)) || created; } catch { /* keep the guess */ }
  if (u && u.type === "Organization") throw new Error(`${login} is an organization, not a person`);
  const years = [];
  for (let y = Math.max(created, now - 15); y <= now; y++) years.push(y);
  const days = {};
  await Promise.all(years.map(async (y) => {
    const html = await (await get(`https://github.com/users/${encodeURIComponent(login)}/contributions?from=${y}-01-01&to=${y}-12-31`)).text();
    for (const [d, n] of Object.entries(parseCalendar(html))) if (d.startsWith(String(y))) days[d] = n;
  }));
  return { login, days };
}
// Public pull requests, reviews and issues in the window, from GitHub's search: no sign-in, public repos only.
async function publicKinds(login, win) {
  const range = `${win.from}..${win.to}`;
  const count = async (q) => { try { const j = await (await get(`https://api.github.com/search/issues?per_page=1&q=${encodeURIComponent(q)}`, { headers: { Accept: "application/vnd.github+json" } })).json(); return typeof j.total_count === "number" ? j.total_count : null; } catch { return null; } };
  const [pullRequests, merged, reviews, issues] = await Promise.all([
    count(`type:pr author:${login} created:${range}`), count(`type:pr author:${login} is:merged merged:${range}`),
    count(`type:pr reviewed-by:${login} -author:${login} created:${range}`), count(`type:issue author:${login} created:${range}`)]);
  return [pullRequests, merged, reviews, issues].some((n) => n != null) ? { pullRequests, merged, reviews, issues, publicOnly: true } : null;
}

// ---------- GraphQL, through gh or a device-flow token
const Q_WINDOW = `query($from: DateTime!, $to: DateTime!) { viewer { login createdAt
  contributionsCollection(from: $from, to: $to) { contributionYears restrictedContributionsCount
    totalCommitContributions totalPullRequestContributions totalPullRequestReviewContributions totalIssueContributions totalRepositoryContributions
    contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    commitContributionsByRepository(maxRepositories: 100) { contributions { totalCount } repository { name isPrivate createdAt primaryLanguage { name } } } } } }`;
const yearsQuery = (years) => `query { viewer { ${years.map((y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { contributionCalendar { weeks { contributionDays { date contributionCount } } } }`).join(" ")} } }`;

function ghQuery(query, vars = {}) {
  const args = ["api", "graphql", "-f", `query=${query}`];
  for (const [k, v] of Object.entries(vars)) args.push("-f", `${k}=${v}`);
  const out = run("gh", args);
  if (!out) throw new Error("gh api graphql failed");
  return JSON.parse(out);
}
async function tokenQuery(token, query, vars = {}) {
  const r = await get("https://api.github.com/graphql", { method: "POST", headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ query, variables: vars }) });
  const j = await r.json();
  if (j.errors) throw new Error(j.errors.map((e) => e.message).join("; "));
  return j;
}
async function viaGraphQL(q, win) {
  // contributionsCollection takes at most a year; our window is one year
  const vars = { from: `${win.from}T00:00:00Z`, to: `${win.to}T23:59:59Z` };
  const v = (await q(Q_WINDOW, vars)).data.viewer;
  const c = v.contributionsCollection;
  const days = {};
  const add = (weeks) => { for (const w of weeks) for (const d of w.contributionDays) days[d.date] = d.contributionCount; };
  add(c.contributionCalendar.weeks);
  const years = c.contributionYears.filter((y) => y < Number(win.to.slice(0, 4)) + 1);
  if (years.length) { const yv = (await q(yearsQuery(years))).data.viewer; for (const y of years) for (const w of yv[`y${y}`].contributionCalendar.weeks) for (const d of w.contributionDays) if (!(d.date >= win.from && d.date <= win.to)) days[d.date] = d.contributionCount; }
  return {
    login: v.login, days,
    kinds: { commits: c.totalCommitContributions, pullRequests: c.totalPullRequestContributions, reviews: c.totalPullRequestReviewContributions, issues: c.totalIssueContributions, newRepos: c.totalRepositoryContributions, private: c.restrictedContributionsCount },
    repos: c.commitContributionsByRepository.map((r) => ({ name: r.repository.name, commits: r.contributions.totalCount, private: r.repository.isPrivate, created: r.repository.createdAt.slice(0, 10), language: r.repository.primaryLanguage && r.repository.primaryLanguage.name })),
  };
}

// ---------- device flow: the person approves a code on github.com, in their own browser
export function openUrl(url) {
  // Windows: explorer.exe opens a link, or a file in its default app. cmd /c start read & ^ | in a folder's name as
  // commands.
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer.exe" : "xdg-open";
  try { spawn(cmd, [url], { stdio: "ignore", detached: true }).unref(); } catch { /* print only */ }
}
export async function deviceStart(clientId, { open = true } = {}) {
  const r = await get("https://github.com/login/device/code", { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: clientId, scope: "read:user" }) });
  const j = await r.json();
  if (!j.device_code) throw new Error(j.error_description || j.error || "GitHub did not return a code");
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.rmSync(STATE_FILE, { force: true }); // a leftover file, or a link put there: replaced, never written through
  fs.writeFileSync(STATE_FILE, JSON.stringify({ client_id: clientId, device_code: j.device_code, interval: j.interval || 5, expires: Date.now() + j.expires_in * 1000 }), { mode: 0o600, flag: "wx" });
  if (open && /^https:\/\/github\.com\//.test(String(j.verification_uri))) openUrl(j.verification_uri);
  return { code: j.user_code, url: j.verification_uri, minutes: Math.round(j.expires_in / 60) };
}
/** Waits up to maxWaitMs for the person to approve. Returns a token, or null while still waiting. */
export async function devicePoll(maxWaitMs = 60000) {
  let s; try { s = JSON.parse(fs.readFileSync(STATE_FILE, "utf8")); } catch { return null; }
  const end = Math.min(s.expires, Date.now() + maxWaitMs);
  let wait = s.interval * 1000;
  while (Date.now() < end) {
    const r = await get("https://github.com/login/oauth/access_token", { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: s.client_id, device_code: s.device_code, grant_type: "urn:ietf:params:oauth:grant-type:device_code" }) });
    const j = await r.json();
    if (j.access_token) { fs.rmSync(STATE_FILE, { force: true }); return j.access_token; }
    if (j.error === "slow_down") wait += 5000;
    else if (j.error !== "authorization_pending") { fs.rmSync(STATE_FILE, { force: true }); throw new Error(j.error_description || j.error); }
    await new Promise((res) => setTimeout(res, wait));
  }
  if (Date.now() >= s.expires) { fs.rmSync(STATE_FILE, { force: true }); throw new Error("the code expired; run github-login again"); }
  return null;
}
export const devicePending = () => fs.existsSync(STATE_FILE);
export const ghReady = () => ok("gh", ["auth", "status"]);
/** The account the GitHub CLI is set up for, read from its config (no token, no network). */
export const ghUser = () => run("gh", ["config", "get", "-h", "github.com", "user"]).trim() || null;

// ---------- whose account: only names this computer already holds, never a token
// A GitHub username: letters, digits and single hyphens inside, up to 39 characters. A few names stand in for a token
// rather than a person (the old Git Credential Manager for Windows stored "PersonalAccessToken"), so they never count.
const LOGIN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const STAND_IN = /^(personalaccesstoken|x-access-token|x-oauth-basic|oauth2?|token|git)$/i;
export const isLogin = (s) => LOGIN.test(String(s || "")) && !STAND_IN.test(String(s));
/** The GitHub.com accounts Git Credential Manager remembers. `git credential-manager github list` (GCM 2.2 and later)
 *  prints their names, one a line, and never a token. It runs from the temp folder, so no repo's own config is read,
 *  with GCM's prompts off and five seconds to answer (it takes well under one). Empty when GCM isn't installed. */
export function gcmAccounts() {
  const out = run("git", ["credential-manager", "github", "list"], { cwd: os.tmpdir(), timeout: 5000, env: { ...process.env, GCM_INTERACTIVE: "never", GIT_TERMINAL_PROMPT: "0" } });
  return [...new Set(out.split(/\r?\n/).map((s) => s.trim()).filter(isLogin))];
}
/** The username git is set to use for github.com: credential.https://github.com.username, the setting Git Credential
 *  Manager's docs give for picking an account (or per organization: credential.https://github.com/<org>.username). */
export function configLogins() {
  const out = run("git", ["config", "--global", "--get-regexp", "^credential\\.https://github\\.com(/.*)?\\.username$"], { cwd: os.tmpdir() });
  return [...new Set(out.split(/\r?\n/).map((l) => l.trim().split(/\s+/)[1]).filter(isLogin))];
}

/** The account GitHub ties a pushed commit to, through the commit's email. Public repos answer without a sign-in;
 *  a private one answers 404, so null, as when no account has that email. Only for a commit under `email`, the
 *  person's own address. Throws when GitHub can't be reached. */
export async function commitAuthor({ owner, repo, sha }, email) {
  const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${sha}`, { headers: { ...UA, Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const j = await r.json().catch(() => null), a = j && j.author;
  const by = String((j && j.commit && j.commit.author && j.commit.author.email) || "").toLowerCase();
  return a && a.type === "User" && isLogin(a.login) && !!email && by === email ? a.login : null;
}
/** A public profile's kind and name, to check an account against the person's git name. null when GitHub doesn't say. */
export async function profileOf(login) {
  try {
    const r = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}`, { headers: { ...UA, Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(8000) });
    const j = r.ok ? await r.json() : null;
    return j && isLogin(j.login) ? { login: j.login, type: j.type, name: String(j.name || "") } : null;
  } catch { return null; }
}

/**
 * mode: auto | gh | device | public | off. Returns { source, login, days, kinds?, repos? } or { source: "none", reason }.
 * auto = gh if it's signed in, else a finished device sign-in, else the public calendar if a login is known.
 */
export async function readGitHub({ mode = "auto", login, win, token }) {
  try {
    if (mode === "off") return { source: "none", reason: "turned off" };
    if (token) return { source: "sign-in", ...(await viaGraphQL((q, v) => tokenQuery(token, q, v), win)) };
    if ((mode === "gh" || mode === "auto") && ghReady()) return { source: "gh", ...(await viaGraphQL(async (q, v) => ghQuery(q, v), win)) };
    if (mode === "gh") return { source: "none", reason: "gh is not installed or not signed in (run: gh auth login)" };
    if ((mode === "public" || mode === "auto") && login) { const [cal, kinds] = await Promise.all([publicCalendar(login, win), publicKinds(login, win)]); return { source: "public calendar", ...cal, ...(kinds ? { kinds } : {}) }; }
    return { source: "none", reason: login ? "no GitHub source chosen" : "no GitHub username (pass --login <username>)" };
  } catch (e) {
    log(`  GitHub: ${e.message}`);
    return { source: "none", reason: e.message };
  }
}

/** Sum a day map over a date range, inclusive. */
export function sumDays(days, from, to) { let n = 0; for (const [d, v] of Object.entries(days)) if (d >= from && d <= to) n += v; return n; }
export const todayLocal = () => local(Date.now()).date;
