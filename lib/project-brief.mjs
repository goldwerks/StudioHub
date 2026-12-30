// Generic Executive Project Brief & Conversation Scanner (Codex + Antigravity + Demo Fallback)

import fs from "node:fs";
import path from "node:path";
import { HOME, UNTRACKED_FILE, CHAT_TITLES_FILE, readJsonSafe } from "./store.mjs";
import { readCodexIndex, readAnnotationsMap } from "./projects-sync.mjs";

const BRAIN_ROOT = path.join(HOME, ".gemini", "antigravity", "brain");
const CODEX_SESSIONS = path.join(HOME, ".codex", "sessions");
const CODEX_ARCHIVED_SESSIONS = path.join(HOME, ".codex", "archived_sessions");

const GENERIC_FOLDER_BASES = new Set([
  "documents", "workspaces", "desktop", "users", "projects", "repos", "games", "tools", "scratch", "demo-media", "studio-hub",
]);

function readHead(filePath, maxBytes = 16384) {
  try {
    const fd = fs.openSync(filePath, "r");
    try {
      const buf = Buffer.alloc(maxBytes);
      const n = fs.readSync(fd, buf, 0, maxBytes, 0);
      return buf.slice(0, n).toString("utf8");
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return "";
  }
}

function readTail(filePath, maxBytes = 262144) {
  try {
    const st = fs.statSync(filePath);
    if (st.size <= 0) return "";
    const len = Math.min(st.size, maxBytes);
    const fd = fs.openSync(filePath, "r");
    try {
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, st.size - len);
      return buf.toString("utf8");
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return "";
  }
}

function cleanUserText(raw) {
  let s = String(raw || "");
  const m = s.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
  if (m) s = m[1];
  s = s.replace(/<ADDITIONAL_METADATA>[\s\S]*$/i, "");
  s = s.replace(/<[^>]+>/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

function cleanMarkdown(raw) {
  return String(raw || "")
    .replace(/<oai-mem-citation>[\s\S]*?<\/oai-mem-citation>/gi, "")
    .replace(/<citation_entries>[\s\S]*?<\/citation_entries>/gi, "")
    .replace(/<rollout_ids>[\s\S]*?<\/rollout_ids>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function makeChatTitle(raw, fallback) {
  const s = cleanUserText(raw).replace(/https?:\/\/\S+/g, "").replace(/[A-Za-z]:\\[^\s]+/g, "").replace(/\s+/g, " ").trim();
  if (s.length < 5) return fallback;
  return s.length > 52 ? `${s.slice(0, 50)}…` : s;
}

function compileProjectKeywordRegex(project) {
  if (!Array.isArray(project?.keywords) || !project.keywords.length) return null;
  const escaped = project.keywords.map((k) => String(k).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).filter(Boolean);
  return escaped.length ? new RegExp(`\\b(${escaped.join("|")})\\b`, "i") : null;
}

function discoverAntigravityChats(project, customTitles) {
  const found = [];
  if (!fs.existsSync(BRAIN_ROOT)) return found;
  const pinned = new Set([project.antigravityId, ...(project.extraAntigravityIds || [])].filter(Boolean));
  const kw = compileProjectKeywordRegex(project);
  const folderBase = path.basename(project.folder || "").toLowerCase();
  const annTitles = readAnnotationsMap();

  let dirs = [];
  try { dirs = fs.readdirSync(BRAIN_ROOT, { withFileTypes: true }); } catch { return found; }

  for (const d of dirs) {
    if (!d.isDirectory() || d.name.length !== 36) continue;
    const isPinned = pinned.has(d.name);
    const tr = path.join(BRAIN_ROOT, d.name, ".system_generated", "logs", "transcript.jsonl");
    if (!fs.existsSync(tr)) continue;
    const st = fs.statSync(tr);
    if (!isPinned && st.size < 18000) continue;

    const head = readHead(tr, 8192);
    if (!isPinned && head.includes('"source":"SYSTEM"') && !head.includes('"source":"USER_EXPLICIT"')) continue;

    const matches =
      isPinned ||
      (kw && kw.test(head)) ||
      (folderBase.length >= 6 && !GENERIC_FOLDER_BASES.has(folderBase) && head.toLowerCase().includes(folderBase));
    if (!matches) continue;

    let firstPrompt = "";
    for (const ln of head.split(/\r?\n/)) {
      if (!ln.includes('"USER_INPUT"')) continue;
      try {
        const o = JSON.parse(ln);
        if (o.type === "USER_INPUT" && o.content) { firstPrompt = o.content; break; }
      } catch {}
    }

    found.push({
      id: d.name,
      engine: "antigravity",
      title: customTitles[d.name] || annTitles.get(d.name) || makeChatTitle(firstPrompt, `${project.name} Chat`),
      mtimeMs: st.mtimeMs,
      updatedIso: new Date(st.mtimeMs).toISOString(),
      sizeKb: Math.round(st.size / 1024),
      pinned: isPinned,
    });
  }
  return found;
}

function discoverCodexChats(project, customTitles) {
  const found = [];
  const roots = [CODEX_SESSIONS, CODEX_ARCHIVED_SESSIONS].filter((d) => fs.existsSync(d));
  if (!roots.length) return found;

  const pinnedId = project.codexId || null;
  const kw = compileProjectKeywordRegex(project);
  const folderBase = path.basename(project.folder || "").toLowerCase();
  const codexIndex = readCodexIndex();

  const files = [];
  const stack = [...roots];
  while (stack.length > 0) {
    const dir = stack.pop();
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (e.isFile() && e.name.endsWith(".jsonl")) {
        try {
          const st = fs.statSync(full);
          files.push({ full, name: e.name, mtimeMs: st.mtimeMs, size: st.size });
        } catch {}
      }
    }
  }
  files.sort((a, b) => b.mtimeMs - a.mtimeMs);

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const idMatch = f.name.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i);
    const sid = idMatch ? idMatch[1] : f.name;
    const isPinned = Boolean(pinnedId && sid === pinnedId);
    if (!isPinned && i >= 60) continue;
    if (!isPinned && f.size < 25000) continue;

    const head = readHead(f.full, 32768);
    const matches =
      isPinned ||
      (kw && kw.test(head)) ||
      (folderBase.length >= 6 && !GENERIC_FOLDER_BASES.has(folderBase) && head.toLowerCase().includes(folderBase));
    if (!matches) continue;

    let firstUser = "";
    for (const ln of head.split(/\r?\n/)) {
      if (!ln.includes('"user_message"') && !ln.includes('"role":"user"')) continue;
      try {
        const o = JSON.parse(ln);
        if (o.type === "event_msg" && o.payload?.type === "user_message" && o.payload?.message) {
          firstUser = o.payload.message;
          break;
        }
        if (o.type === "response_item" && o.payload?.role === "user") {
          const t = (o.payload.content || []).map((c) => c.text || "").join(" ").trim();
          if (t && !t.startsWith("<environment_context>") && !t.startsWith("# AGENTS")) {
            firstUser = t;
            break;
          }
        }
      } catch {}
    }

    found.push({
      id: sid,
      engine: "codex",
      file: f.full,
      title: customTitles[sid] || codexIndex.get(sid)?.title || makeChatTitle(firstUser, `${project.name} Session`),
      mtimeMs: f.mtimeMs,
      updatedIso: new Date(f.mtimeMs).toISOString(),
      sizeKb: Math.round(f.size / 1024),
      pinned: isPinned,
    });
  }
  return found;
}

function readAntigravityTurns(brainId) {
  const dir = path.join(BRAIN_ROOT, brainId, ".system_generated", "logs");
  const target = fs.existsSync(path.join(dir, "transcript_full.jsonl"))
    ? path.join(dir, "transcript_full.jsonl")
    : path.join(dir, "transcript.jsonl");
  if (!fs.existsSync(target)) return [];
  const turns = [];
  for (const ln of readTail(target, 262144).split(/\r?\n/)) {
    if (!ln.trim().startsWith("{")) continue;
    try {
      const o = JSON.parse(ln);
      if (o.type === "PLANNER_RESPONSE" && typeof o.content === "string" && o.content.trim().length > 15) {
        turns.push({ role: "assistant", text: cleanMarkdown(o.content), at: o.created_at || null });
      } else if (o.type === "USER_INPUT" && typeof o.content === "string") {
        const cleaned = cleanUserText(o.content);
        if (cleaned.length > 1) turns.push({ role: "user", text: cleaned, at: o.created_at || null });
      }
    } catch {}
  }
  return turns;
}

function readCodexTurnsByFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return [];
  const turns = [];
  let lastAssistant = "";
  for (const ln of readTail(filePath, 327680).split(/\r?\n/)) {
    if (!ln.trim().startsWith("{")) continue;
    try {
      const o = JSON.parse(ln);
      if (o.type === "event_msg" && o.payload?.type === "task_complete" && o.payload?.last_agent_message) {
        const txt = cleanMarkdown(o.payload.last_agent_message);
        if (txt && txt !== lastAssistant) {
          lastAssistant = txt;
          turns.push({ role: "assistant", text: txt, at: o.timestamp || null });
        }
      } else if (o.type === "response_item" && o.payload?.type === "message" && o.payload?.role === "assistant") {
        const txt = cleanMarkdown((o.payload.content || []).map((c) => c.text || "").filter(Boolean).join("\n"));
        if (txt.length > 20 && txt !== lastAssistant) {
          lastAssistant = txt;
          turns.push({ role: "assistant", text: txt, at: o.timestamp || null });
        }
      } else if (o.type === "event_msg" && o.payload?.type === "user_message" && o.payload?.message) {
        const txt = String(o.payload.message).trim();
        if (txt.length > 1) turns.push({ role: "user", text: txt.slice(0, 600), at: o.timestamp || null });
      } else if (o.type === "response_item" && o.payload?.type === "message" && o.payload?.role === "user") {
        const txt = (o.payload.content || []).map((c) => c.text || "").filter(Boolean).join(" ").trim();
        if (txt.length > 1 && !txt.startsWith("# AGENTS") && !txt.startsWith("<environment_context>") && !txt.startsWith("<permissions")) {
          const prev = turns[turns.length - 1];
          if (!prev || prev.role !== "user" || prev.text !== txt.slice(0, 600)) {
            turns.push({ role: "user", text: txt.slice(0, 600), at: o.timestamp || null });
          }
        }
      }
    } catch {}
  }
  return turns;
}

function scanRecentFiles(folder) {
  if (!folder || !fs.existsSync(folder)) return [];
  const skip = new Set(["node_modules", ".git", ".venv", "dist", "build", "__pycache__", ".next", ".system_generated"]);
  const found = [];
  const walk = (dir, depth) => {
    if (depth > 2 || found.length > 60) return;
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name.startsWith(".") || skip.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (e.isFile()) {
        try {
          const st = fs.statSync(full);
          found.push({ name: e.name, rel: path.relative(folder, full), path: full, mtimeMs: st.mtimeMs });
        } catch {}
      }
    }
  };
  walk(folder, 0);
  found.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return found.slice(0, 6).map((f) => ({ name: f.name, rel: f.rel, path: f.path, mtimeIso: new Date(f.mtimeMs).toISOString() }));
}

export function buildProjectBrief(project, requestedChatId = null) {
  const customTitles = readJsonSafe(CHAT_TITLES_FILE, {}) || {};
  const allChats = project.category === "personal"
    ? discoverAntigravityChats(project, customTitles)
    : discoverCodexChats(project, customTitles);

  const uniq = new Map();
  for (const c of allChats) if (!uniq.has(c.id)) uniq.set(c.id, c);
  const sorted = [...uniq.values()].sort((a, b) => b.mtimeMs - a.mtimeMs);

  const untrackedMap = readJsonSafe(UNTRACKED_FILE, {}) || {};
  const untrackedSet = new Set(Array.isArray(untrackedMap[project.id]) ? untrackedMap[project.id] : []);
  const trackedChats = sorted.filter((c) => !untrackedSet.has(c.id));
  const untrackedChats = sorted.filter((c) => untrackedSet.has(c.id));

  const selected = (requestedChatId ? trackedChats.find((c) => c.id === requestedChatId) : null) || trackedChats[0] || null;
  let turns = [];
  if (selected) {
    turns = selected.engine === "antigravity" ? readAntigravityTurns(selected.id) : readCodexTurnsByFile(selected.file);
  }

  // Demo conversation fallback if this is a starter demo project with no local session yet
  if (!turns.length && project.demoMediaPrefix) {
    const nowIso = new Date().toISOString();
    turns = [
      { role: "user", text: `Generate lookdev callout sheet and check shader frame budget for **${project.name}**.`, at: nowIso },
      { role: "assistant", text: `### Latest Pass Summary\n- Updated **${project.name}** lookdev sheet and verified target frame budget.\n- Check the **Project Visuals** strip above to inspect iterations in full-res Lightbox or **A/B Wipe Compare**.`, at: nowIso },
    ];
  }

  const lastAssistant = [...turns].reverse().find((t) => t.role === "assistant") || null;
  const whereWeLeftOff = lastAssistant?.text?.slice(0, 2000) || project.note || "Ready for your next prompt or visual pass.";

  return {
    projectId: project.id,
    scannedAt: Math.floor(Date.now() / 1000),
    lastUpdatedIso: lastAssistant?.at || selected?.updatedIso || null,
    engine: project.category === "personal" ? "antigravity" : "codex",
    selectedChatId: selected?.id || null,
    chats: trackedChats.slice(0, 14).map(({ file, ...rest }) => rest),
    untrackedChats: untrackedChats.slice(0, 14).map(({ file, ...rest }) => rest),
    whereWeLeftOff,
    actionItems: [],
    openQuestions: [],
    recentChat: turns.slice(-8).map((t) => ({ role: t.role, text: t.text.slice(0, 1200), at: t.at })),
    recentFiles: scanRecentFiles(project.folder),
  };
}
