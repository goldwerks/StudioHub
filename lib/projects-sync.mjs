// Automatic Project Discovery & 2-Way Chat Title Sync (Zero AI Usage Cost).
// Discovers substantial local ChatGPT Codex (~/.codex/session_index.jsonl) and
// Antigravity (~/.gemini/antigravity/annotations/*.pbtxt) sessions and syncs title renames.

import fs from "node:fs";
import path from "node:path";
import { HOME, PROJECTS_FILE, DISCOVER_STATE_FILE, CHAT_TITLES_FILE, readJsonSafe, writeJsonAtomic } from "./store.mjs";

const CODEX_INDEX = path.join(HOME, ".codex", "session_index.jsonl");
const CODEX_SESSIONS = path.join(HOME, ".codex", "sessions");
const BRAIN_ROOT = path.join(HOME, ".gemini", "antigravity", "brain");
const ANNOTATIONS_ROOT = path.join(HOME, ".gemini", "antigravity", "annotations");

const IGNORE_TITLES = /^(macros|untitled|new chat|test)$/i;
const MIN_CODEX_BYTES = 250 * 1024;
const MIN_AGY_BYTES = 150 * 1024;
const PALETTE = ["#0a84ff", "#30d158", "#bf5af2", "#ff9f0a", "#32ade6", "#ff375f", "#5e5ce6", "#10a37f"];

function slugify(s) {
  return String(s || "project").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36) || "project";
}

function normPath(p) {
  return String(p || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

function pickColor(seed) {
  let h = 0;
  for (const ch of String(seed || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

function cleanDisplayTitle(rawTitle) {
  let t = String(rawTitle || "").trim();
  if (t.length > 40) t = t.slice(0, 38).trim() + "…";
  return t;
}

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

export function readCodexIndex() {
  const map = new Map();
  if (!fs.existsSync(CODEX_INDEX)) return map;
  try {
    for (const ln of fs.readFileSync(CODEX_INDEX, "utf8").split(/\r?\n/)) {
      if (!ln.trim().startsWith("{")) continue;
      try {
        const o = JSON.parse(ln);
        if (o.id && o.thread_name) {
          map.set(o.id, { id: o.id, title: String(o.thread_name).trim(), updatedAt: o.updated_at || null });
        }
      } catch {}
    }
  } catch {}
  return map;
}

export function readAnnotationsMap() {
  const map = new Map();
  if (!fs.existsSync(ANNOTATIONS_ROOT)) return map;
  try {
    for (const f of fs.readdirSync(ANNOTATIONS_ROOT)) {
      if (!f.endsWith(".pbtxt")) continue;
      const id = f.slice(0, -6);
      try {
        const txt = fs.readFileSync(path.join(ANNOTATIONS_ROOT, f), "utf8");
        const m = txt.match(/title:"((?:\\.|[^"\\])+)"/);
        if (m && m[1]) map.set(id, m[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\").trim());
      } catch {}
    }
  } catch {}
  return map;
}

function buildCodexFileMap() {
  const map = new Map();
  if (!fs.existsSync(CODEX_SESSIONS)) return map;
  const stack = [CODEX_SESSIONS];
  while (stack.length > 0) {
    const dir = stack.pop();
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (e.isFile() && e.name.endsWith(".jsonl")) {
        const m = e.name.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i);
        if (m) {
          try { map.set(m[1], { file: full, size: fs.statSync(full).size }); } catch {}
        }
      }
    }
  }
  return map;
}

export function writeExternalChatRename({ codexId = null, antigravityId = null, title }) {
  const clean = String(title || "").trim();
  if (!clean) return;
  if (codexId && fs.existsSync(path.dirname(CODEX_INDEX))) {
    try {
      const line = JSON.stringify({ id: codexId, thread_name: clean, updated_at: new Date().toISOString() }) + "\n";
      fs.appendFileSync(CODEX_INDEX, line, "utf8");
    } catch {}
  }
  if (antigravityId) {
    try {
      const pbPath = path.join(ANNOTATIONS_ROOT, `${antigravityId}.pbtxt`);
      const escaped = clean.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      if (fs.existsSync(pbPath)) {
        const cur = fs.readFileSync(pbPath, "utf8");
        const next = /title:"(?:\\.|[^"\\])*"/.test(cur)
          ? cur.replace(/title:"(?:\\.|[^"\\])*"/, `title:"${escaped}"`)
          : `title:"${escaped}" ${cur}`;
        fs.writeFileSync(pbPath, next, "utf8");
      }
    } catch {}
  }
}

export function syncProjectsFromLocalStores() {
  const projDoc = readJsonSafe(PROJECTS_FILE, { version: 1, projects: [] }) || { version: 1, projects: [] };
  if (!Array.isArray(projDoc.projects)) projDoc.projects = [];

  const codexIndex = readCodexIndex();
  const codexFiles = buildCodexFileMap();
  const agyTitles = readAnnotationsMap();
  const customTitles = readJsonSafe(CHAT_TITLES_FILE, {}) || {};

  let state = readJsonSafe(DISCOVER_STATE_FILE, null);
  const existingCodexIds = new Set(projDoc.projects.map((p) => p.codexId).filter(Boolean));
  const existingAgyIds = new Set(projDoc.projects.flatMap((p) => [p.antigravityId, ...(p.extraAntigravityIds || [])]).filter(Boolean));
  const existingIds = new Set(projDoc.projects.map((p) => p.id));
  const existingFolders = new Set(projDoc.projects.map((p) => normPath(p.folder)).filter(Boolean));

  // Initialize discovery baseline with existing historical threads on first run so only new threads auto-add
  if (!state) {
    state = {
      version: 1,
      initializedAt: new Date().toISOString(),
      seenCodexIds: [...new Set([...existingCodexIds, ...codexIndex.keys()])],
      seenAntigravityIds: [...new Set([...existingAgyIds, ...agyTitles.keys()])],
    };
    writeJsonAtomic(DISCOVER_STATE_FILE, state);
    return { added: [], renamed: [] };
  }

  let projectsChanged = false;
  let stateChanged = false;
  const added = [];
  const renamed = [];

  // 1. Sync external renames from ChatGPT Codex & Antigravity into tracked projects
  for (const p of projDoc.projects) {
    let extTitle = "";
    if (p.category === "personal" && p.antigravityId) {
      extTitle = agyTitles.get(p.antigravityId) || customTitles[p.antigravityId] || "";
    } else if (p.codexId) {
      extTitle = codexIndex.get(p.codexId)?.title || customTitles[p.codexId] || "";
    }
    if (!extTitle || IGNORE_TITLES.test(extTitle)) continue;
    const cleanExt = cleanDisplayTitle(extTitle);
    if (cleanExt && p.lastExternalTitle !== extTitle) {
      p.lastExternalTitle = extTitle;
      if (p.name !== cleanExt) {
        renamed.push({ id: p.id, from: p.name, to: cleanExt });
        p.name = cleanExt;
        if (typeof p.note === "string" && /^Auto-discovered /i.test(p.note)) {
          const kind = p.category === "personal" ? "Antigravity" : "Codex";
          p.note = `Auto-discovered ${kind} project · ${cleanExt}`;
        }
      }
      projectsChanged = true;
    }
  }

  const seenCodex = new Set(Array.isArray(state.seenCodexIds) ? state.seenCodexIds : []);
  const seenAgy = new Set(Array.isArray(state.seenAntigravityIds) ? state.seenAntigravityIds : []);
  for (const id of existingCodexIds) seenCodex.add(id);
  for (const id of existingAgyIds) seenAgy.add(id);

  // 2. Auto-discover newly created substantial Codex sessions
  for (const [sid, entry] of codexIndex.entries()) {
    if (seenCodex.has(sid)) continue;
    const fInfo = codexFiles.get(sid);
    if (!fInfo || fInfo.size < MIN_CODEX_BYTES) continue;
    if (!entry.title || IGNORE_TITLES.test(entry.title)) continue;

    seenCodex.add(sid);
    stateChanged = true;

    const head = readHead(fInfo.file, 16384);
    const cwdMatch = head.match(/"cwd":"([^"]+)"/);
    const folder = cwdMatch ? cwdMatch[1].replace(/\\\\/g, "\\") : HOME;
    const normF = normPath(folder);
    if (normF && normF !== normPath(HOME) && existingFolders.has(normF)) continue;

    let slug = slugify(entry.title);
    if (existingIds.has(slug)) slug = `${slug}-${sid.slice(0, 4)}`;
    const displayTitle = cleanDisplayTitle(entry.title);

    projDoc.projects.unshift({
      id: slug,
      name: displayTitle,
      tag: "BUILD",
      category: "work",
      antigravity: false,
      folder,
      note: `Auto-discovered Codex project · ${displayTitle}`,
      status: "Active",
      color: pickColor(slug),
      codexId: sid,
      lastExternalTitle: entry.title,
      autoDiscovered: true,
    });
    existingIds.add(slug);
    added.push({ id: slug, name: displayTitle });
    projectsChanged = true;
  }

  // 3. Auto-discover newly created substantial Antigravity sessions
  for (const [brainId, title] of agyTitles.entries()) {
    if (seenAgy.has(brainId)) continue;
    if (!title || IGNORE_TITLES.test(title)) continue;
    const tr = path.join(BRAIN_ROOT, brainId, ".system_generated", "logs", "transcript.jsonl");
    if (!fs.existsSync(tr)) continue;
    let st;
    try { st = fs.statSync(tr); } catch { continue; }
    if (st.size < MIN_AGY_BYTES) continue;

    const head = readHead(tr, 4096);
    if (head.includes('"source":"SYSTEM"') && !head.includes('"source":"USER_EXPLICIT"')) {
      seenAgy.add(brainId);
      stateChanged = true;
      continue;
    }

    seenAgy.add(brainId);
    stateChanged = true;

    let slug = slugify(title);
    if (existingIds.has(slug)) slug = `${slug}-${brainId.slice(0, 4)}`;
    const displayTitle = cleanDisplayTitle(title);

    projDoc.projects.push({
      id: slug,
      name: displayTitle,
      tag: "STUDIO",
      category: "personal",
      antigravity: true,
      folder: path.join(BRAIN_ROOT, brainId),
      note: `Auto-discovered Antigravity project · ${displayTitle}`,
      status: "Active",
      color: pickColor(slug),
      antigravityId: brainId,
      lastExternalTitle: title,
      autoDiscovered: true,
    });
    existingIds.add(slug);
    added.push({ id: slug, name: displayTitle });
    projectsChanged = true;
  }

  if (projectsChanged) writeJsonAtomic(PROJECTS_FILE, projDoc);
  if (stateChanged) {
    state.seenCodexIds = [...seenCodex];
    state.seenAntigravityIds = [...seenAgy];
    state.updatedAt = new Date().toISOString();
    writeJsonAtomic(DISCOVER_STATE_FILE, state);
  }
  return { added, renamed };
}
