// AI coding tools: when you used them, read from the logs they already keep on this computer. For the last 30 days,
// also what they did, the models they ran and the tokens they read.
// Metadata only: timestamps, session ids, folder names, model names, tool names and token counts. Prompt, reply,
// command and file text is never kept.
import fs from "node:fs";
import path from "node:path";
import { HOME, addDays, appSupport, exists, isDir, local, sqlite, log } from "./util.mjs";

// The details only an agent's own detailed logs hold (what it did, its models, its tokens) cover the last 30 days, for
// every agent alike: Claude Code deletes those logs after 30 days unless told to keep them, and one agent's year set
// beside another's month would read as a jump. A window that ends in the past (a calendar year) gets none.
export const NEAR_DAYS = 30;

function tool(id, name, unit) {
  return { id, name, unit, events: 0, active: new Set(), hours: Array(24).fill(0), sessions: new Set(), projects: new Set(), first: null, last: null, before: false,
    near: { actions: {}, models: {}, read: 0, wrote: 0 } };
}
const toMs = (v) => (typeof v === "number" ? (v > 1e12 ? v : v * 1000) : typeof v === "string" ? Date.parse(v) : NaN);
function hit(t, ms, win, session, project) {
  if (!Number.isFinite(ms)) return false;
  const l = local(ms);
  if (l.date < win.from) { t.before = true; return false; }
  if (l.date > win.to) return false;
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
/** A day of use that isn't an event of the tool's unit: counted as a day (or as use before the window), nothing else. */
function day(t, ms, win) {
  if (!Number.isFinite(ms)) return;
  const d = local(ms).date;
  if (d < win.from) t.before = true; else if (d <= win.to) seen(t, d);
}
const inNear = (near, ms) => { if (!near || !Number.isFinite(ms)) return false; const d = local(ms).date; return d >= near.from && d <= near.to; };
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
const bump = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// ---------- what a tool call did, from the tool's name alone, in the same few kinds for every agent
// The browser check reads the whole name, so an MCP server's own name counts (Claude_Browser, claude-in-chrome); the
// rest read the tool's own name. Calls that fit none (planning lists, waiting, settings) aren't counted.
const BROWSER = /browser|chrome|playwright|puppeteer|computer[-_ ]?use|simulator|devtools|webdriver|selenium/i;
const KINDS = [
  ["subagents", /^(agent|task|task_v2|spawn_agent|run_?subagent|launch_?agent)$/i],
  ["web", /web_?search|web_?fetch|fetch_?web|search_?web|^fetch$/i],
  ["commands", /^(bash|shell|exec|exec_command|local_shell(_call)?|powershell|container\.exec)$|run_?in_?terminal|run_?terminal_?(cmd|command)|run_?shell_?command|run_?command/i],
  ["edits", /^(edit|multiedit|write|notebookedit|replace|search_replace|delete_file|str_replace_editor|str_replace_based_edit_tool)$|edit_?file|insert_?edit|replace_?string|create_?file|write_?file|apply_?patch/i],
  ["reads", /^(read|grep|glob|ls|notebookread|view_image|read_lints)$|read_?file|read_many_files|find_?files|find_?text|list_?dir|codebase|grep|glob|file_?search|search_?file/i],
];
export function kindOf(name) {
  const n = String(name || "");
  if (!n) return null;
  if (BROWSER.test(n)) return "browser";
  const own = n.replace(/^mcp__/, "").split("__").pop();
  for (const [k, re] of KINDS) if (re.test(own)) return k;
  return null;
}
const act = (t, name) => { const k = kindOf(name); if (k) bump(t.near.actions, k); };

// ---------- Claude Code: transcripts (kept 30 days by default) plus the prompt log for older days
function claudeCode(win, near) {
  const t = tool("claude-code", "Claude Code", "prompts");
  const root = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, ".claude");
  if (!isDir(root)) return null;
  let oldest = Infinity;
  const replies = new Set(), calls = new Set();
  // the session transcripts, and its subagents' in a folder per session
  for (const f of listFiles(path.join(root, "projects"), /\.jsonl$/, 3)) {
    eachLine(f, (line) => {
      if (line.includes('"type":"assistant"')) {
        if (!near) return;
        // the line's own time is its last "timestamp" (the reply's text comes before it); parsed only inside the 30 days
        const at = line.lastIndexOf('"timestamp":"'); if (at < 0 || !inNear(near, Date.parse(line.slice(at + 13, at + 43).split('"')[0]))) return;
        let o; try { o = JSON.parse(line); } catch { return; }
        const m = o.message || {};
        // one reply is written as a line per block, each with the reply's id and usage: count each reply once
        const id = m.id || o.requestId || o.uuid;
        if (id && !replies.has(id)) {
          replies.add(id);
          if (m.model && !m.model.startsWith("<")) bump(t.near.models, m.model);
          const u = m.usage || {};
          t.near.read += num(u.input_tokens) + num(u.cache_creation_input_tokens) + num(u.cache_read_input_tokens);
          t.near.wrote += num(u.output_tokens);
        }
        for (const c of Array.isArray(m.content) ? m.content : []) if (c && c.type === "tool_use" && c.id && !calls.has(c.id)) { calls.add(c.id); act(t, c.name); }
        return;
      }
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
  // The day it first ran here, for when it joined: the prompt log above leaves out prompts typed in the desktop app.
  // Only that one field is taken from its state file.
  try {
    const state = process.env.CLAUDE_CONFIG_DIR ? path.join(root, ".claude.json") : path.join(HOME, ".claude.json");
    const m = fs.readFileSync(state, "utf8").match(/"firstStartTime":\s*"([^"]{10,40})"/);
    const ms = m ? Date.parse(m[1]) : NaN;
    if (Number.isFinite(ms)) { const d = local(ms).date; if (d < win.from) t.before = true; else if (d <= win.to && t.first && d < t.first) t.first = d; }
  } catch { /* not there */ }
  let keep = 30;
  try { const s = JSON.parse(fs.readFileSync(path.join(root, "settings.json"), "utf8")); if (s.cleanupPeriodDays) keep = s.cleanupPeriodDays; } catch { /* default */ }
  if (keep <= 60) t.tip = `Claude Code deletes sessions after ${keep} days. To keep a full year next time, add "cleanupPeriodDays": 400 to ${path.join(root, "settings.json")}.`;
  return t;
}

// ---------- Codex: the threads table it keeps, or one rollout file per session in older versions
function codex(win, near) {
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
  const rollouts = [...listFiles(path.join(root, "sessions"), /^rollout-.*\.jsonl$/, 4), ...listFiles(path.join(root, "archived_sessions"), /^rollout-.*\.jsonl$/, 4)];
  if (!rows) {
    for (const f of rollouts) {
      const m = path.basename(f).match(/rollout-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})/);
      if (m) hit(t, Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}`), win, f, null);
    }
  }
  // The last 30 days from the session files: each turn's model, each tool call, and each thread's token total as it
  // grows. A resumed thread starts a new file that carries on its total, and a helper forked from a thread starts
  // with a copy of that thread's steps and reports, so a step or a report seen before isn't counted again, and a
  // file's first report counts only when it's the thread's first request (else it holds usage from before these
  // files). Only the lines that carry those are parsed; older files first, so a copy comes after what it copies.
  if (near) {
    const since = Date.parse(`${near.from}T00:00:00`) - 864e5, reports = new Set(), calls = new Set(), lastOf = new Map();
    const recent = rollouts.filter((f) => { try { return fs.statSync(f).mtimeMs >= since; } catch { return false; } }).sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
    for (const f of recent) {
      let prev = null, thread = null, copied = 0;
      eachLine(f, (line) => {
        const meta = line.includes('"type":"session_meta"'), turn = line.includes('"type":"turn_context"'), tok = line.includes('"type":"token_count"');
        if (!meta && !turn && !tok && !/"type":"(function_call|custom_tool_call|local_shell_call|web_search_call)"/.test(line)) return;
        let o; try { o = JSON.parse(line); } catch { return; }
        const p = o.payload || {}, ms = Date.parse(o.timestamp), here = inNear(near, ms);
        if (meta) { if (!thread && p.id) { thread = p.id; prev = lastOf.get(thread) || null; if (p.forked_from_id) copied = ms + 2000; } return; }
        if (tok) {
          const u = p.info && p.info.total_token_usage, l = p.info && p.info.last_token_usage; if (!u) return;
          const key = `${u.total_tokens}|${u.input_tokens}|${u.output_tokens}`, was = prev;
          prev = u; if (thread) lastOf.set(thread, u);
          if (reports.has(key)) return;
          reports.add(key);
          const d = was ? [num(u.input_tokens) - num(was.input_tokens), num(u.output_tokens) - num(was.output_tokens)] : l && num(l.total_tokens) === num(u.total_tokens) ? [num(u.input_tokens), num(u.output_tokens)] : null;
          if (d && here && d[0] >= 0 && d[1] >= 0) { t.near.read += d[0]; t.near.wrote += d[1]; }
          return;
        }
        if (!here || ms <= copied) return;
        // Codex's own reviewer (it checks the agent's riskier steps) isn't a model the work ran on
        if (turn) { if (p.model && !/auto-review|guardian/i.test(p.model)) bump(t.near.models, p.model); return; }
        if (o.type !== "response_item") return;
        const id = p.call_id || p.id; if (id) { if (calls.has(id)) return; calls.add(id); }
        act(t, p.type === "web_search_call" ? "web_search" : p.type === "local_shell_call" ? "shell" : p.name);
      });
    }
  }
  return t;
}

// ---------- Cursor: conversations (state.vscdb) and the AI code it tracks
// A conversation counts once it has messages here or wrote code: an empty chat tab leaves a record too, and a cloud
// agent may keep its messages on Cursor's servers and leave only the code it wrote. The tasks an agent hands to
// helpers are conversations of their own: they count as subagents. Messages without a date take their conversation's.
function cursor(win, near) {
  const t = tool("cursor", "Cursor", "conversations");
  const db = path.join(appSupport("Cursor"), "User/globalStorage/state.vscdb");
  const tracking = path.join(HOME, ".cursor/ai-tracking/ai-code-tracking.db");
  if (!exists(db) && !exists(tracking)) return null;
  const conv = new Map(), started = new Map(), nearConv = new Set(), helpers = new Set();
  for (const r of sqlite(db, "select substr(key, 14) id, json_extract(value,'$.createdAt') c, json_extract(value,'$.lastUpdatedAt') u, json_extract(value,'$.modelConfig.modelName') m, json_extract(value,'$.subagentComposerIds') s1, json_extract(value,'$.subComposerIds') s2 from cursorDiskKV where key >= 'composerData:' and key < 'composerData;' and json_valid(value)")) {
    conv.set(r.id, { c: toMs(r.c), u: toMs(r.u), m: r.m });
    for (const s of [r.s1, r.s2]) { try { for (const id of JSON.parse(s || "[]")) helpers.add(String(id)); } catch { /* not a list */ } }
  }
  const helper = (id) => /^task-/.test(id) || helpers.has(id);
  const note = (id, ms) => { if (id && Number.isFinite(ms) && !(started.get(id) <= ms)) started.set(id, ms); };
  for (const r of sqlite(db, "select substr(key, 10, instr(substr(key, 10), ':') - 1) id, json_extract(value,'$.type') type, json_extract(value,'$.createdAt') c, json_extract(value,'$.toolFormerData.name') tool, json_extract(value,'$.tokenCount.inputTokens') i, json_extract(value,'$.tokenCount.outputTokens') o from cursorDiskKV where key >= 'bubbleId:' and key < 'bubbleId;' and json_valid(value)")) {
    const k = conv.get(r.id), own = toMs(r.c), ms = Number.isFinite(own) ? own : k ? k.c : NaN;
    note(r.id, k && Number.isFinite(k.c) ? k.c : ms);
    if (Number(r.type) === 1) day(t, ms, win);
    if (!inNear(near, ms)) continue;
    nearConv.add(r.id);
    if (r.tool) act(t, r.tool);
    t.near.read += num(r.i); t.near.wrote += num(r.o);
  }
  t.lines = 0;
  let codeModels = 0;
  for (const r of sqlite(tracking, "select timestamp, model, conversationId from ai_code_hashes")) {
    const ms = toMs(Number(r.timestamp) || r.timestamp);
    if (!Number.isFinite(ms)) continue;
    note(r.conversationId, ms); day(t, ms, win);
    const d = local(ms).date;
    if (d >= win.from && d <= win.to) t.lines++;
    if (inNear(near, ms) && r.model) { bump(t.near.models, r.model); codeModels++; }
  }
  t.subagents = 0;
  for (const [id, ms] of started) {
    if (helper(id)) { const d = local(ms).date; if (d >= win.from && d <= win.to) { t.subagents++; seen(t, d); } continue; }
    hit(t, ms, win, id, null);
    const k = conv.get(id); if (k && Number.isFinite(k.u) && k.u > ms) day(t, k.u, win);
  }
  // the model picked in each conversation of the last 30 days, when none of them wrote code to weigh the models by
  if (!codeModels) for (const id of nearConv) { const k = conv.get(id); if (k && k.m) bump(t.near.models, k.m); }
  return t;
}

// ---------- GitHub Copilot in VS Code: chat sessions per workspace
function copilot(win, near) {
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
      for (const r of (o && o.requests) || []) {
        const ms = toMs(r.timestamp);
        hit(t, ms, win, f, null);
        if (!inNear(near, ms)) continue;
        if (r.modelId) bump(t.near.models, r.modelId);
        for (const part of Array.isArray(r.response) ? r.response : []) if (part && part.kind === "toolInvocationSerialized") act(t, part.toolId);
      }
    }
  }
  return found ? t : null;
}

// ---------- Gemini CLI: logs.json and saved chats under ~/.gemini/tmp
function geminiCli(win, near) {
  const t = tool("gemini-cli", "Gemini CLI", "prompts");
  const tmp = path.join(HOME, ".gemini/tmp");
  if (!isDir(tmp)) return null;
  const counted = new Set();
  for (const f of listFiles(tmp, /^(logs\.json|session-.*\.json)$/, 2)) {
    let o; try { o = JSON.parse(fs.readFileSync(f, "utf8")); } catch { continue; }
    const msgs = Array.isArray(o) ? o : (o && o.messages) || [];
    for (const m of msgs) {
      if (!m) continue;
      const ms = toMs(m.timestamp);
      // a prompt is in logs.json and in its saved chat as well: counted once
      if (m.type === "user") { const k = `${m.sessionId || o.sessionId || ""}|${m.timestamp}`; if (!counted.has(k)) { counted.add(k); hit(t, ms, win, m.sessionId || o.sessionId || f, null); } continue; }
      if (m.type !== "gemini" || !inNear(near, ms)) continue;
      if (m.model) bump(t.near.models, m.model);
      const u = m.tokens || {};
      t.near.read += num(u.input); t.near.wrote += num(u.output) + num(u.thoughts);
      for (const c of Array.isArray(m.toolCalls) ? m.toolCalls : []) if (c) act(t, c.name);
    }
  }
  return t;
}

/** Every AI tool with activity in the window, plus the ones found but not read, and the window of the details. */
export function scanAI(win) {
  const today = local(Date.now()).date;
  const near = win.to >= addDays(today, -1) ? { from: [win.from, addDays(win.to, 1 - NEAR_DAYS)].sort()[1], to: win.to } : null;
  const tools = [];
  for (const fn of [claudeCode, codex, cursor, copilot, geminiCli]) {
    let t = null;
    try { t = fn(win, near); } catch (e) { log(`  ${fn.name}: skipped (${e.message})`); }
    if (!t) continue;
    const active = t.active.size;
    if (!active) continue;
    const n = t.near, acts = Object.values(n.actions).reduce((a, b) => a + b, 0);
    const recent = acts || n.read || Object.keys(n.models).length ? { actions: n.actions, models: Object.entries(n.models).sort((a, b) => b[1] - a[1]), read: n.read, wrote: n.wrote } : null;
    tools.push({
      id: t.id, name: t.name, unit: t.unit, events: t.events, activeDays: active, dates: [...t.active].sort(), hours: t.hours,
      sessions: t.sessions.size, projects: t.projects.size, first: t.first, last: t.last, before: t.before,
      ...(t.subagents ? { subagents: t.subagents } : {}), ...(t.lines ? { aiLines: t.lines } : {}), ...(t.tip ? { tip: t.tip } : {}), ...(recent ? { recent } : {}),
    });
    log(`  ${t.name}: ${t.events} ${t.unit} on ${active} days${recent ? `; last ${NEAR_DAYS} days: ${acts} actions, ${Math.round(n.read / 1e6)}M tokens read` : ""}`);
  }
  const notRead = [];
  if (isDir(path.join(HOME, ".gemini/antigravity"))) notRead.push("Antigravity");
  if (isDir(path.join(HOME, ".codeium/windsurf")) || isDir(appSupport("Windsurf"))) notRead.push("Windsurf");
  if (isDir(path.join(HOME, ".config/zed")) || isDir(appSupport("Zed"))) notRead.push("Zed");
  return { tools: tools.sort((a, b) => b.activeDays - a.activeDays), notRead, near };
}
