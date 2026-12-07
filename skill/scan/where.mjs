// Where the skill is running: the person's own computer, or a cloud machine with none of their work on it.
// It looks only at what's here: environment variables, which tools' folders exist and how many session files they
// hold, and how many git checkouts there are. It reads no commits, no logs and no file's contents.
import fs from "node:fs";
import path from "node:path";
import { HOME, PLATFORM, appSupport, exists, isDir, sqlite } from "./util.mjs";

// Set by cloud sessions and hosted workspaces. Codex cloud and Cursor's cloud agents document none; they show up as a
// container with nothing of the person's on it.
const MARKERS = [
  ["CLAUDE_CODE_REMOTE", (v) => v === "true", "a Claude Code cloud session", "claude"],
  ["CODESPACES", (v) => v === "true", "a GitHub Codespace", "codespace"],
  ["GITHUB_ACTIONS", (v) => v === "true", "a GitHub Actions runner (where Copilot's coding agent works)", "copilot"],
  ["GITPOD_WORKSPACE_ID", (v) => !!v, "a Gitpod workspace", null],
  ["CODER_WORKSPACE_NAME", (v) => !!v, "a Coder workspace", null],
  ["REPL_ID", (v) => !!v, "a Replit workspace", null],
  ["CLOUD_SHELL", (v) => v === "true", "Google Cloud Shell", null],
  ["AWS_EXECUTION_ENV", (v) => /cloudshell/i.test(v), "AWS CloudShell", null],
];
export function cloudMarker() {
  for (const [env, test, name, harness] of MARKERS) { const v = process.env[env]; if (v && test(v)) return { env, name, harness }; }
  return null;
}
// A container, or a headless root shell: how cloud agents and CI run. It only decides anything on a machine that has
// nothing of the person's on it, so a false hit costs little (and --anywhere overrides it).
export function inContainer() {
  if (PLATFORM !== "linux") return false;
  if (exists("/.dockerenv") || exists("/run/.containerenv") || process.env.KUBERNETES_SERVICE_HOST) return true;
  const read = (f) => { try { return fs.readFileSync(f, "utf8").trim(); } catch { return ""; } };
  if (/docker|kubepods|containerd|lxc/.test(read("/proc/1/cgroup"))) return true;
  const init = read("/proc/1/comm"); // a container's PID 1 is its own process, not an init system
  if (init && !/^(systemd|init|openrc-init|runit|runit-init|s6-svscan|dinit)$/.test(init)) return true;
  return process.getuid?.() === 0 && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
}

const countFiles = (dir, re, depth) => {
  let n = 0;
  const walk = (d, k) => {
    let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) { if (e.isDirectory() && k > 0) walk(path.join(d, e.name), k - 1); else if (e.isFile() && re.test(e.name)) n++; }
  };
  walk(dir, depth);
  return n;
};
/** The AI tools that have kept history here: session files counted by name, desktop apps by their folders. */
export function aiHere() {
  const found = [];
  const claude = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, ".claude");
  const cc = countFiles(path.join(claude, "projects"), /\.jsonl$/, 1);
  if (cc) found.push({ name: "Claude Code", sessions: cc });
  const codex = process.env.CODEX_HOME || path.join(HOME, ".codex");
  let cx = countFiles(path.join(codex, "sessions"), /^rollout-.*\.jsonl$/, 4);
  if (isDir(codex)) for (const f of fs.readdirSync(codex)) if (/^state_\d+\.sqlite$/.test(f)) cx += Number((sqlite(path.join(codex, f), "select count(*) as n from threads")[0] || {}).n) || 0;
  if (cx) found.push({ name: "Codex", sessions: cx });
  if (exists(path.join(appSupport("Cursor"), "User/globalStorage/state.vscdb")) || exists(path.join(HOME, ".cursor/ai-tracking/ai-code-tracking.db"))) found.push({ name: "Cursor", app: true });
  let vs = 0;
  for (const app of ["Code", "Code - Insiders", "VSCodium"]) {
    const user = path.join(appSupport(app), "User");
    if (!isDir(user)) continue;
    vs += countFiles(path.join(user, "globalStorage/emptyWindowChatSessions"), /\.jsonl?$/, 0);
    for (const ws of (() => { try { return fs.readdirSync(path.join(user, "workspaceStorage")); } catch { return []; } })()) vs += countFiles(path.join(user, "workspaceStorage", ws, "chatSessions"), /\.jsonl?$/, 0);
  }
  if (vs) found.push({ name: "GitHub Copilot", sessions: vs, app: true });
  const gem = countFiles(path.join(HOME, ".gemini/tmp"), /^(logs\.json|session-.*\.json)$/, 2);
  if (gem) found.push({ name: "Gemini CLI", sessions: gem });
  return found;
}

/** The git checkouts that could hold the person's own work: all of them but this skill's own clone. */
export function othersOf(dirs, skillDir) {
  const own = path.resolve(skillDir, "..");
  return dirs.filter((d) => path.resolve(d) !== own);
}

/**
 * local: this looks like their computer. thin: almost nothing here (a new or borrowed machine?). cloud: a cloud session
 * or container with none of their work on it, where a scan would make an empty or wrong story.
 * One session file is the current conversation, not history; a desktop app's own folder counts on its own.
 */
export function judge({ marker, container, checkouts, ai }) {
  const history = ai.filter((t) => t.app || t.sessions >= 2).map((t) => t.name);
  const thin = checkouts <= 1 && !history.length;
  return { where: thin && (marker || container) ? "cloud" : thin ? "thin" : "local", thin, marker, container, checkouts, history };
}

// The way to run it on the person's own computer, per harness. The prompt is the same everywhere.
export const PROMPT = "Clone https://github.com/ac14choudhary/Builder-wrapped-skill and follow skill/SKILL.md in it to make my Builder Wrapped.";
export const LOCAL_WAYS = {
  claude: "Claude Code: run `claude` in a terminal on your computer, or in the Claude app pick Local (not a cloud environment) when you start the session.",
  codex: "Codex: the Codex CLI, the IDE extension or the Codex app on your computer, rather than a cloud task.",
  cursor: "Cursor: the agent in the Cursor editor on your computer, rather than a cloud agent.",
  copilot: "GitHub Copilot: agent mode in VS Code on your computer, rather than the coding agent on github.com.",
  codespace: "In VS Code or a terminal on your own computer (not in the Codespace), open your coding agent.",
};
