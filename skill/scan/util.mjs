// Shared helpers for the Builder Wrapped scanner. No dependencies beyond Node itself.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const HOME = os.homedir();
export const PLATFORM = process.platform;

// git as it runs here: the one on PATH, else a copy that Homebrew, GitHub Desktop or Xcode installed. A Mac without
// Apple's command line tools has a /usr/bin/git that only offers to install them: every call failed, so the scan found
// the repos but none of their commits.
let GIT;
export function gitBin() {
  if (GIT !== undefined) return GIT;
  const works = (g) => { const r = spawnSync(g, ["--version"], { encoding: "utf8", timeout: 15000 }); return !r.error && r.status === 0 && /^git version/.test(r.stdout || ""); };
  const gd = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "GitHubDesktop") : "";
  const desktop = gd && exists(gd) ? fs.readdirSync(gd).filter((d) => d.startsWith("app-")).sort().reverse().map((d) => path.join(gd, d, "resources", "app", "git", "cmd", "git.exe")) : [];
  const more = PLATFORM === "darwin" ? ["/opt/homebrew/bin/git", "/usr/local/bin/git", "/Applications/GitHub Desktop.app/Contents/Resources/app/git/bin/git", "/Applications/Xcode.app/Contents/Developer/usr/bin/git"]
    : PLATFORM === "win32" ? [...desktop, "C:\\Program Files\\Git\\cmd\\git.exe"] : [];
  GIT = ["git", ...more.filter(exists)].find(works) || null;
  return GIT;
}

// Two settings in a repo's own .git/config run a program when git only reads the repo: core.fsmonitor (on any index
// read, such as ls-files) and log.showSignature (git log runs gpg.program for each signed commit). A project downloaded
// with its .git folder could plant either, so every git call turns both off. Settings given on the command line beat
// the repo's own, and neither changes anything the scan reads.
const GIT_SAFE = ["-c", "core.fsmonitor=false", "-c", "log.showSignature=false"];

/** Run a command; return stdout, or "" when it fails or is missing. */
export function run(cmd, args, opts = {}) {
  if (cmd === "git") { cmd = gitBin(); if (!cmd) return ""; args = [...GIT_SAFE, ...args]; }
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 29, ...opts });
  if (r.error || (r.status !== 0 && !opts.allowFail)) return "";
  return r.stdout || "";
}
export function ok(cmd, args) {
  if (cmd === "git") { cmd = gitBin(); if (!cmd) return false; args = [...GIT_SAFE, ...args]; }
  const r = spawnSync(cmd, args, { encoding: "utf8", stdio: "ignore" });
  return !r.error && r.status === 0;
}
export const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
export const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

/** Where apps keep their settings on this platform (Cursor, VS Code). */
export function appSupport(app) {
  if (PLATFORM === "darwin") return path.join(HOME, "Library/Application Support", app);
  if (PLATFORM === "win32") return path.join(process.env.APPDATA || path.join(HOME, "AppData/Roaming"), app);
  return path.join(process.env.XDG_CONFIG_HOME || path.join(HOME, ".config"), app);
}

// ---------- time: everything is reported in the machine's own timezone
export const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const fmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" });
/** ms → { date: "YYYY-MM-DD", month: "YYYY-MM", hour, minute, weekday (0 = Sunday) } in the local timezone */
export function local(ms) {
  const p = {};
  for (const x of fmt.formatToParts(new Date(ms))) p[x.type] = x.value;
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, month: date.slice(0, 7), hour: Number(p.hour) % 24, minute: Number(p.minute), weekday: WD.indexOf(p.weekday) };
}
export function tzLabels() {
  const name = (style) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: style }).formatToParts(new Date()).find((x) => x.type === "timeZoneName")?.value || TZ;
  let long = TZ, short = TZ;
  try { long = name("longGeneric"); short = name("shortGeneric"); } catch { /* older ICU */ }
  return { long: long.replace(/ Time$/, " time"), short };
}
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** "2026-11-17" → "Nov 17" */
export const shortDate = (d) => `${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)} ${Number(d.slice(8, 10))}`;
export const longDate = (d) => `${shortDate(d)} ${d.slice(0, 4)}`;
/** 23 → "11 PM", 1, 13 → "1:13 AM" */
export function clock(hour, minute) {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return minute == null ? `${h} ${hour < 12 ? "AM" : "PM"}` : `${h}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}
export function addDays(date, n) {
  const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
export function daysBetween(a, b) { return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5); }
/** Every month key from the window's first month to its last, inclusive. */
export function monthKeys(from, to) {
  const out = []; let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7));
  const ey = Number(to.slice(0, 4)), em = Number(to.slice(5, 7));
  while (y < ey || (y === ey && m <= em)) { out.push(`${y}-${String(m).padStart(2, "0")}`); m++; if (m > 12) { m = 1; y++; } }
  return out;
}

// ---------- words
const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const word = (n) => (n >= 0 && n < SMALL.length ? SMALL[n] : String(n));
export const Word = (n) => { const w = word(n); return w[0].toUpperCase() + w.slice(1); };
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const top = (counter, n) => Object.entries(counter).sort((a, b) => b[1] - a[1]).slice(0, n);
export function count(obj, key, by = 1) { obj[key] = (obj[key] || 0) + by; }

// ---------- SQLite, read-only: Node's built-in driver, or the sqlite3 command if Node is older
let Sqlite = null;
try {
  const quiet = process.emitWarning;
  process.emitWarning = (w, ...a) => { if (!String(w).includes("SQLite")) quiet.call(process, w, ...a); };
  ({ DatabaseSync: Sqlite } = await import("node:sqlite"));
  process.emitWarning = quiet;
} catch { Sqlite = null; }
/** Run one read-only query; rows come back as objects. Returns [] when the file can't be read. */
export function sqlite(file, sql) {
  if (!exists(file)) return [];
  if (Sqlite) {
    try { const db = new Sqlite(file, { readOnly: true }); const rows = db.prepare(sql).all(); db.close(); return rows; } catch { /* fall through */ }
  }
  const out = run("sqlite3", ["-readonly", "-json", file, sql]);
  try { return out.trim() ? JSON.parse(out) : []; } catch { return []; }
}

export function log(...a) { if (!process.env.BW_QUIET) console.error(...a); }
