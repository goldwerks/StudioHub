// Artist Visual Media Indexer (Codex + Antigravity + Project Art Folders + Starter Demo Media)

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { HOME, DEMO_MEDIA_DIR, PINS_FILE, readJsonSafe, writeJsonAtomic } from "./store.mjs";

const BRAIN_ROOT = path.join(HOME, ".gemini", "antigravity", "brain");
const CODEX_GEN_IMAGES = path.join(HOME, ".codex", "generated_images");
const CODEX_VISUALIZATIONS = path.join(HOME, ".codex", "visualizations");
const CODEX_ATTACHMENTS = path.join(HOME, ".codex", "attachments");

const VID_EXT = /\.(mp4|webm|mov)$/i;
const MEDIA_EXT = /\.(png|jpe?g|webp|gif|svg|mp4|webm|mov)$/i;

const SKIP_DIRS = new Set([
  "node_modules", ".git", ".venv", "__pycache__", ".next", "dist", "build",
  "Intermediate", "Saved", "DerivedDataCache", "Binaries", "Content",
  ".system_generated", "browser_evidence", "browser_sandbox", "scratch",
]);

export function loadPins() {
  const parsed = readJsonSafe(PINS_FILE, null);
  return Array.isArray(parsed?.pins) ? new Set(parsed.pins) : new Set();
}

export function togglePin(filePath) {
  const pins = loadPins();
  const key = path.resolve(filePath).toLowerCase();
  const pinned = !pins.has(key);
  if (pinned) pins.add(key);
  else pins.delete(key);
  writeJsonAtomic(PINS_FILE, { version: 1, pins: [...pins] });
  return pinned;
}

function makeToken(filePath) {
  return crypto.createHash("sha1").update(filePath.toLowerCase()).digest("hex").slice(0, 20);
}

function walkMediaDir(rootDir, maxDepth, maxFiles) {
  const results = [];
  if (!rootDir || !fs.existsSync(rootDir)) return results;
  const scanCap = Math.max(maxFiles * 4, 500);

  const walk = (dir, depth) => {
    if (depth > maxDepth || results.length >= scanCap) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (results.length >= scanCap) break;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(full, depth + 1);
      } else if (e.isFile() && MEDIA_EXT.test(e.name)) {
        try {
          const st = fs.statSync(full);
          if (st.size < 512) continue;
          results.push({
            path: full,
            name: e.name,
            rel: path.relative(rootDir, full),
            size: st.size,
            mtimeMs: st.mtimeMs,
            kind: VID_EXT.test(e.name) ? "video" : "image",
          });
        } catch {}
      }
    }
  };
  walk(rootDir, 0);
  results.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return results.slice(0, maxFiles);
}

let indexCache = { ts: 0, items: [], tokenToPath: new Map() };

export function resolveMediaToken(token) {
  return indexCache.tokenToPath.get(token) || null;
}

export function buildMediaIndex(projects, force = false) {
  const now = Date.now();
  if (!force && indexCache.items.length > 0 && now - indexCache.ts < 30000) return indexCache.items;

  const pins = loadPins();
  const tokenToPath = new Map();
  const seenPaths = new Set();
  const all = [];

  const codexToProj = new Map();
  const agyToProj = new Map();
  for (const p of projects || []) {
    if (p.codexId) codexToProj.set(p.codexId, p);
    if (p.antigravityId) agyToProj.set(p.antigravityId, p);
    for (const extra of p.extraAntigravityIds || []) agyToProj.set(extra, p);
  }

  const pushItem = (raw, meta) => {
    const abs = path.resolve(raw.path);
    const norm = abs.toLowerCase();
    if (seenPaths.has(norm)) return;
    seenPaths.add(norm);
    const token = makeToken(abs);
    tokenToPath.set(token, abs);
    all.push({
      id: token,
      url: `/api/media/file/${token}`,
      name: raw.name,
      rel: raw.rel || raw.name,
      path: abs,
      sizeKb: Math.max(1, Math.round(raw.size / 1024)),
      mtimeMs: raw.mtimeMs,
      mtimeIso: new Date(raw.mtimeMs).toISOString(),
      kind: raw.kind,
      pinned: pins.has(norm),
      projectId: meta.projectId || null,
      projectName: meta.projectName || "Studio",
      projectColor: meta.projectColor || "#0a84ff",
      engine: meta.engine,
      sourceTag: meta.sourceTag,
      sessionId: meta.sessionId || null,
    });
  };

  // 1. Codex generated_images/<sessionId>/*
  if (fs.existsSync(CODEX_GEN_IMAGES)) {
    let dirs = [];
    try { dirs = fs.readdirSync(CODEX_GEN_IMAGES, { withFileTypes: true }); } catch {}
    for (const d of dirs) {
      if (!d.isDirectory()) continue;
      const proj = codexToProj.get(d.name);
      for (const f of walkMediaDir(path.join(CODEX_GEN_IMAGES, d.name), 2, 240)) {
        pushItem(f, {
          projectId: proj?.id || null,
          projectName: proj?.name || `Codex ${d.name.slice(0, 6)}`,
          projectColor: proj?.color || "#10a37f",
          engine: "codex",
          sourceTag: "Codex Visual",
          sessionId: d.name,
        });
      }
    }
  }

  // 2. Codex visualizations/*
  if (fs.existsSync(CODEX_VISUALIZATIONS)) {
    for (const f of walkMediaDir(CODEX_VISUALIZATIONS, 5, 200)) {
      const m = f.rel.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
      const sid = m ? m[1] : null;
      const proj = sid ? codexToProj.get(sid) : null;
      pushItem(f, {
        projectId: proj?.id || null,
        projectName: proj?.name || "Codex Render",
        projectColor: proj?.color || "#10a37f",
        engine: "codex",
        sourceTag: "Codex Render",
        sessionId: sid,
      });
    }
  }

  // 3. Codex attachments
  if (fs.existsSync(CODEX_ATTACHMENTS)) {
    for (const f of walkMediaDir(CODEX_ATTACHMENTS, 2, 100)) {
      pushItem(f, { projectId: null, projectName: "Codex Attachment", projectColor: "#10a37f", engine: "codex", sourceTag: "Codex Upload" });
    }
  }

  // 4. Antigravity project brain folders
  if (fs.existsSync(BRAIN_ROOT)) {
    for (const [bid, proj] of agyToProj.entries()) {
      const bdir = path.join(BRAIN_ROOT, bid);
      if (!fs.existsSync(bdir)) continue;
      for (const f of walkMediaDir(bdir, 4, 180)) {
        const isUpload = f.rel.includes(".user_uploaded");
        pushItem(f, {
          projectId: proj.id,
          projectName: proj.name,
          projectColor: proj.color || "#7d5fff",
          engine: "antigravity",
          sourceTag: isUpload ? "Prompt Ref" : "Antigravity",
          sessionId: bid,
        });
      }
    }
  }

  // 5. Project art/renders/marketing subfolders
  const ART_SUBFOLDERS = ["marketing", "renders", "concepts", "screenshots", "Press_Kit", "References", "SourceArt", "exports"];
  for (const p of projects || []) {
    if (!p.folder || !fs.existsSync(p.folder) || p.folder === DEMO_MEDIA_DIR) continue;
    for (const sub of ART_SUBFOLDERS) {
      const subDir = path.join(p.folder, sub);
      if (!fs.existsSync(subDir)) continue;
      for (const f of walkMediaDir(subDir, 2, 60)) {
        pushItem(f, {
          projectId: p.id,
          projectName: p.name,
          projectColor: p.color || "#0a84ff",
          engine: p.category === "personal" ? "antigravity" : "codex",
          sourceTag: sub,
        });
      }
    }
  }

  // 6. Starter demo media (matched to demo projects by prefix)
  const demoProjects = (projects || []).filter((p) => p.demoMediaPrefix);
  if (demoProjects.length && fs.existsSync(DEMO_MEDIA_DIR)) {
    for (const f of walkMediaDir(DEMO_MEDIA_DIR, 1, 30)) {
      const proj = demoProjects.find((p) => f.name.startsWith(p.demoMediaPrefix));
      if (!proj) continue;
      pushItem(f, {
        projectId: proj.id,
        projectName: proj.name,
        projectColor: proj.color || "#0a84ff",
        engine: proj.category === "personal" ? "antigravity" : "codex",
        sourceTag: "Demo Sheet",
      });
    }
  }

  all.sort((a, b) => b.mtimeMs - a.mtimeMs);
  indexCache = { ts: now, items: all, tokenToPath };
  return all;
}

export function queryMedia(projects, { projectId = null, engine = null, kind = null, pinnedOnly = false, limit = 72, offset = 0, force = false } = {}) {
  const all = buildMediaIndex(projects, force);
  const pins = loadPins();
  let list = all.map((it) => ({ ...it, pinned: pins.has(it.path.toLowerCase()) }));
  if (projectId && projectId !== "all") list = list.filter((it) => it.projectId === projectId);
  if (engine && engine !== "all") list = list.filter((it) => it.engine === engine);
  if (kind && kind !== "all") list = list.filter((it) => it.kind === kind);
  if (pinnedOnly) list = list.filter((it) => it.pinned);
  return { total: list.length, items: list.slice(offset, offset + limit) };
}

export function attachMediaToTurns(turns, projectMedia) {
  if (!Array.isArray(turns) || !turns.length || !Array.isArray(projectMedia) || !projectMedia.length) return turns || [];
  const parsed = turns.map((t) => ({ ...t, _ms: t.at ? Date.parse(t.at) : NaN, media: [] }));
  for (const m of projectMedia) {
    let bestIdx = -1;
    let bestDist = 45 * 60 * 1000;
    for (let i = 0; i < parsed.length; i++) {
      if (!Number.isFinite(parsed[i]._ms)) continue;
      const dist = Math.abs(m.mtimeMs - parsed[i]._ms);
      if (dist < bestDist) { bestDist = dist; bestIdx = i; }
    }
    if (bestIdx >= 0 && parsed[bestIdx].media.length < 6) {
      parsed[bestIdx].media.push({ id: m.id, url: m.url, name: m.name, kind: m.kind, sourceTag: m.sourceTag, mtimeIso: m.mtimeIso, pinned: m.pinned });
    }
  }
  return parsed.map(({ _ms, ...rest }) => rest);
}
