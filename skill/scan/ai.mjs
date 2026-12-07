// AI coding tools: when you used them, read from the logs they already keep on this computer.
// Metadata only: timestamps, session ids, folder names, model names. Prompt and reply text is never kept.
import fs from "node:fs";
import path from "node:path";
import { HOME, appSupport, exists, isDir, local, sqlite, log } from "./util.mjs";

function tool(id, name, unit) {
  return { id, name, unit, events: 0, active: new Set(), hours: Array(24).fill(0), sessions: new Set(), projects: new Set(), models: {}, first: null, last: null };
}
const toMs = (v) => (typeof v === "number" ? (v > 1e12 ? v : v * 1000) : typeof v === "string" ? Date.parse(v) : NaN);
function hit(t, ms, win, session, project) {
  if (!Number.isFinite(ms)) return false;
  const l = local(ms);
  if (l.date < win.from || l.date > win.to) return false;
  t.events++; t.hours[l.hour]++;
  if (session) t.sessions.add(session);
  if (project) t.projects.add(project);
  seen(t, l.date);
  return true;
}
function seen(t, date) {
  t.active.add(date);
  if (!t.first || date < t.first) t.first = date;
  if (!t.last || date > t.last) t.last = date;
}
function eachLine(file, fn) {
  let txt;
  try { if (fs.statSync(file).size > 1 << 30) return; txt = fs.readFileSync(file, "utf8"); } catch { return; }
  let i = 0;
  while (i < txt.length) { let j = txt.indexOf("\n", i); if (j < 0) j = txt.length; if (j > i) fn(txt.slice(i, j)); i = j + 1; }
}
function listFiles(dir, re, depth) {
  const out = [];
  const walk = (d, k) => {
    let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      const p = path.join(d, e.name);
      if (e.isDirectory() && k > 0) walk(p, k - 1);
      else if (e.isFile() && re.test(e.name)) out.push(p);
    }
  };
  walk(dir, depth);
  return out;
}
const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };

// ---------- Claude Code: transcripts (kept 30 days by default) plus the prompt log for older days
function claudeCode(win) {
  const t = tool("claude-code", "Claude Code", "prompts");
  const root = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, ".claude");
  if (!isDir(root)) return null;
  let oldest = Infinity;
  for (const f of listFiles(path.join(root, "projects"), /\.jsonl$/, 1)) {
    eachLine(f, (line) => {
      if (line.includes('"type":"assistant"')) { const m = line.match(/"model":"([a-z][^"]{2,60})"/); if (m) bump(t.models, m[1]); return; }
      if (!line.includes('"type":"user"') || line.includes('"tool_use_id"') || line.includes('"isSidechain":true') || line.includes('"isMeta":true')) return;
      let o; try { o = JSON.parse(line); } catch { return; }
      const c = o.message && o.message.content;
      const typed = typeof c === "string" ? !c.startsWith("<") : Array.isArray(c) && c.some((x) => x && x.type === "text" && !String(x.text || "").startsWith("<"));
      if (!typed) return;
      const ms = Date.parse(o.timestamp);
      if (ms < oldest) oldest = ms;
      hit(t, ms, win, o.sessionId, o.cwd ? path.basename(o.cwd) : null);
    });
  }
  eachLine(path.join(root, "history.jsonl"), (line) => {
    const m = line.match(/"timestamp":\s*(\d{12,})/);
    if (!m || Number(m[1]) >= oldest) return;
    const p = line.match(/"project":\s*"([^"]*)"/), s = line.match(/"sessionId":\s*"([^"]*)"/);
    hit(t, Number(m[1]), win, s ? s[1] : null, p ? path.basename(p[1]) : null);
  });
  let keep = 30;
  try { const s = JSON.parse(fs.readFileSync(path.join(root, "settings.json"), "utf8")); if (s.cleanupPeriodDays) keep = s.cleanupPeriodDays; } catch { /* default */ }
  if (keep <= 60) t.tip = `Claude Code deletes sessions after ${keep} days. To keep a full year next time, add "cleanupPeriodDays": 400 to ${path.join(root, "settings.json")}.`;
  return t;
}

// ---------- Codex: the threads table it keeps, or one rollout file per session in older versions
function codex(win) {
  const t = tool("codex", "Codex", "sessions");
  const root = process.env.CODEX_HOME || path.join(HOME, ".codex");
  if (!isDir(root)) return null;
  t.subagents = 0;
  const dbs = fs.readdirSync(root).filter((f) => /^state_\d+\.sqlite$/.test(f)).map((f) => path.join(root, f));
  let rows = 0;
  for (const db of dbs) {
    for (const r of sqlite(db, "select id, created_at, source, cwd from threads")) {
      rows++;
      const ms = toMs(Number(r.created_at) || r.created_at);
      if (/subagent/i.test(String(r.source || ""))) { const l = Number.isFinite(ms) && local(ms); if (l && l.date >= win.from && l.date <= win.to) t.subagents++; continue; }
      hit(t, ms, win, r.id, r.cwd ? path.basename(r.cwd) : null);
    }
  }
  if (!rows) {
    for (const f of listFiles(path.join(root, "sessions"), /^rollout-.*\.jsonl$/, 4)) {
      const m = path.basename(f).match(/rollout-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})/);
      if (m) hit(t, Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}`), win, f, null);
    }
  }
  return t;
}

// ---------- Cursor: conversations and your messages (state.vscdb), and the AI edits it tracks
function cursor(win) {
  const t = tool("cursor", "Cursor", "messages");
  const db = path.join(appSupport("Cursor"), "User/globalStorage/state.vscdb");
  const tracking = path.join(HOME, ".cursor/ai-tracking/ai-code-tracking.db");
  if (!exists(db) && !exists(tracking)) return null;
  for (const r of sqlite(db, "select key, json_extract(value,'$.createdAt') as c from cursorDiskKV where key >= 'bubbleId:' and key < 'bubbleId;' and json_extract(value,'$.type') = 1")) {
    hit(t, toMs(r.c), win, String(r.key).split(":")[1], null);
  }
  t.edits = 0;
  for (const r of sqlite(tracking, "select timestamp, model from ai_code_hashes")) {
    const ms = toMs(Number(r.timestamp) || r.timestamp);
    if (!Number.isFinite(ms)) continue;
    const l = local(ms);
    if (l.date < win.from || l.date > win.to) continue;
    t.edits++; seen(t, l.date);
    if (r.model) bump(t.models, r.model);
  }
  return t;
}

// ---------- GitHub Copilot in VS Code: chat sessions per workspace
function copilot(win) {
  const t = tool("copilot", "GitHub Copilot", "requests");
  let found = false;
  for (const app of ["Code", "Code - Insiders", "VSCodium"]) {
    const user = path.join(appSupport(app), "User");
    if (!isDir(user)) continue;
    const files = [...listFiles(path.join(user, "globalStorage/emptyWindowChatSessions"), /\.jsonl?$/, 0)];
    for (const ws of (() => { try { return fs.readdirSync(path.join(user, "workspaceStorage")); } catch { return []; } })())
      files.push(...listFiles(path.join(user, "workspaceStorage", ws, "chatSessions"), /\.jsonl?$/, 0));
    for (const f of files) {
      found = true;
      let o; try { o = JSON.parse(fs.readFileSync(f, "utf8")); } catch { continue; }
      for (const r of (o && o.requests) || []) hit(t, toMs(r.timestamp), win, f, null);
    }
  }
  return found ? t : null;
}

// ---------- Gemini CLI: logs.json and saved chats under ~/.gemini/tmp
function geminiCli(win) {
  const t = tool("gemini-cli", "Gemini CLI", "prompts");
  const tmp = path.join(HOME, ".gemini/tmp");
  if (!isDir(tmp)) return null;
  for (const f of listFiles(tmp, /^(logs\.json|session-.*\.json)$/, 2)) {
    let o; try { o = JSON.parse(fs.readFileSync(f, "utf8")); } catch { continue; }
    const msgs = Array.isArray(o) ? o : (o && o.messages) || [];
    for (const m of msgs) if (m && m.type === "user") hit(t, toMs(m.timestamp), win, m.sessionId || o.sessionId || f, null);
  }
  return t;
}

/** Every AI tool with activity in the window, plus the ones found but not read. */
export function scanAI(win) {
  const tools = [];
  for (const fn of [claudeCode, codex, cursor, copilot, geminiCli]) {
    let t = null;
    try { t = fn(win); } catch (e) { log(`  ${fn.name}: skipped (${e.message})`); }
    if (!t) continue;
    const active = t.active.size;
    if (!active) continue;
    tools.push({
      id: t.id, name: t.name, unit: t.unit, events: t.events, activeDays: active, dates: [...t.active].sort(), hours: t.hours,
      sessions: t.sessions.size, projects: t.projects.size, first: t.first, last: t.last,
      models: Object.entries(t.models).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => m),
      ...(t.subagents ? { subagents: t.subagents } : {}), ...(t.edits ? { edits: t.edits } : {}), ...(t.tip ? { tip: t.tip } : {}),
    });
    log(`  ${t.name}: ${t.events} ${t.unit} on ${active} days`);
  }
  const notRead = [];
  if (isDir(path.join(HOME, ".gemini/antigravity"))) notRead.push("Antigravity");
  if (isDir(path.join(HOME, ".codeium/windsurf")) || isDir(appSupport("Windsurf"))) notRead.push("Windsurf");
  if (isDir(path.join(HOME, ".config/zed")) || isDir(appSupport("Zed"))) notRead.push("Zed");
  return { tools: tools.sort((a, b) => b.activeDays - a.activeDays), notRead };
}
