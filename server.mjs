#!/usr/bin/env node
// Studio Hub — Artist-First Unified Desktop & Mobile Command Center
// Zero external npm dependencies · Local-first · Zero background AI token cost

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  HOME,
  COVERS_DIR,
  PROJECTS_FILE,
  ROADMAP_FILE,
  NOTES_FILE,
  TODOS_FILE,
  UNTRACKED_FILE,
  CHAT_TITLES_FILE,
  HEALTH_SETTINGS_FILE,
  MACRO_LOG_FILE,
  ensureDataSeeded,
  readJsonSafe,
  writeJsonAtomic,
  localDateIso,
} from "./lib/store.mjs";
import { syncProjectsFromLocalStores, writeExternalChatRename } from "./lib/projects-sync.mjs";
import { buildProjectBrief } from "./lib/project-brief.mjs";
import { buildMediaIndex, queryMedia, resolveMediaToken, togglePin, attachMediaToTurns } from "./lib/media-index.mjs";
import { findCodexExe, saveBase64Upload, runCodexFollowUp, getJob, getActiveProjectJob } from "./lib/codex-runner.mjs";
import { fetchHealthSnapshot, fetchMacrosSnapshot, fetchUsageSnapshot } from "./lib/telemetry.mjs";
import { getQuickRam, getFullRam, killNodePids, killAllStaleDevNodes, startRamWatcher } from "./lib/ram-monitor.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");

const PORT = Number(process.env.STUDIO_HUB_PORT || 8820);
const HOST = process.env.STUDIO_HUB_HOST || "0.0.0.0";

const ANTIGRAVITY_EXE = path.join(HOME, "AppData", "Local", "Programs", "antigravity", "Antigravity.exe");
const CHATGPT_EXE = path.join(HOME, "AppData", "Local", "Microsoft", "WindowsApps", "chatgpt-desktop.exe");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".ico": "image/x-icon",
};

ensureDataSeeded();

const cache = {
  health: { ts: 0, data: null },
  projectsSyncTs: 0,
  briefs: new Map(),
};

function getLanIp() {
  const nets = os.networkInterfaces();
  let fallback = "127.0.0.1";
  for (const [name, addrs] of Object.entries(nets)) {
    for (const a of addrs || []) {
      if (a.family !== "IPv4" || a.internal) continue;
      if (/ethernet|wi-fi|wifi/i.test(name) && !a.address.startsWith("169.254.")) return a.address;
      if (fallback === "127.0.0.1") fallback = a.address;
    }
  }
  return fallback;
}

let healthInFlight = null;
async function refreshHealth(force = false) {
  if (!force && healthInFlight) return healthInFlight;
  const p = fetchHealthSnapshot(force)
    .then((d) => {
      cache.health = { ts: Date.now(), data: d };
      return d;
    })
    .finally(() => {
      if (healthInFlight === p) healthInFlight = null;
    });
  if (!force) healthInFlight = p;
  return p;
}

async function getLiveHealth(force = false) {
  const now = Date.now();
  if (!force && cache.health.data && now - cache.health.ts < 180000) return cache.health.data;
  if (!force && cache.health.data) {
    refreshHealth(false).catch(() => {});
    return cache.health.data;
  }
  return refreshHealth(force);
}

function readTodos() {
  const doc = readJsonSafe(TODOS_FILE, { version: 1, items: [] });
  return { version: 1, items: Array.isArray(doc?.items) ? doc.items : [] };
}

function coverUrl(project) {
  if (!project?.cover) return null;
  const base = path.basename(project.cover);
  const full = path.join(COVERS_DIR, base);
  try {
    const st = fs.statSync(full);
    if (!st.isFile() || st.size < 512) return null;
  } catch {
    return null;
  }
  return `/covers/${encodeURIComponent(base)}`;
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(data));
}

function readBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve) => {
    const chunks = [];
    let len = 0;
    req.on("data", (c) => {
      len += c.length;
      if (len > maxBytes) { req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        const s = Buffer.concat(chunks).toString("utf8");
        resolve(s ? JSON.parse(s) : {});
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

function serveFileWithRange(req, res, filePath, cacheControl = "public, max-age=3600") {
  if (!filePath || !fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  let st;
  try { st = fs.statSync(filePath); } catch { res.writeHead(404); res.end("Not found"); return; }
  if (!st.isFile()) { res.writeHead(404); res.end("Not found"); return; }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || "application/octet-stream";
  const etag = `W/"${st.size}-${Math.floor(st.mtimeMs)}"`;

  if (req.headers["if-none-match"] === etag && !req.headers.range) {
    res.writeHead(304, { ETag: etag, "Cache-Control": cacheControl });
    res.end();
    return;
  }

  if (req.headers.range) {
    const m = req.headers.range.match(/bytes=(\d*)-(\d*)/);
    if (m) {
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(st.size - 1, parseInt(m[2], 10)) : st.size - 1;
      res.writeHead(206, {
        "Content-Type": mime,
        "Content-Range": `bytes ${start}-${end}/${st.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Cache-Control": cacheControl,
      });
      if (req.method === "HEAD") { res.end(); return; }
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
  }

  res.writeHead(200, {
    "Content-Type": mime,
    "Content-Length": st.size,
    "Accept-Ranges": "bytes",
    ETag: etag,
    "Cache-Control": cacheControl,
  });
  if (req.method === "HEAD") { res.end(); return; }
  fs.createReadStream(filePath).pipe(res);
}

function serveStaticDir(req, res, rootDir, relPath, cacheControl) {
  const safe = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, "");
  const full = path.join(rootDir, safe);
  if (!full.startsWith(rootDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  serveFileWithRange(req, res, full, cacheControl);
}

function isLocalClient(req) {
  const ra = String(req.socket?.remoteAddress || "");
  return ra === "127.0.0.1" || ra === "::1" || ra === "::ffff:127.0.0.1";
}

function spawnDetached(exe, args) {
  try {
    const child = spawn(exe, args, { detached: true, stdio: "ignore", windowsHide: false });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

async function handleApi(req, res, url) {
  const p = url.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  if (req.method === "GET" && p === "/api/ping") {
    return sendJson(res, 200, {
      ok: true,
      app: "Studio Hub",
      host: os.hostname(),
      ip: getLanIp(),
      port: PORT,
      codexReady: Boolean(findCodexExe()),
      now: Date.now(),
    });
  }

  if (req.method === "GET" && p === "/api/overview") {
    const force = url.searchParams.get("refresh") === "1";
    if (force || Date.now() - cache.projectsSyncTs > 30000) {
      cache.projectsSyncTs = Date.now();
      try { syncProjectsFromLocalStores(); } catch {}
    }

    const projDoc = readJsonSafe(PROJECTS_FILE, { projects: [] }) || { projects: [] };
    const rawProjects = Array.isArray(projDoc.projects) ? projDoc.projects : [];
    const strategy = readJsonSafe(ROADMAP_FILE, null);
    const notes = readJsonSafe(NOTES_FILE, {}) || {};

    const allMedia = buildMediaIndex(rawProjects, force);
    const mediaCountByProj = new Map();
    const latestMediaByProj = new Map();
    for (const m of allMedia) {
      if (!m.projectId) continue;
      mediaCountByProj.set(m.projectId, (mediaCountByProj.get(m.projectId) || 0) + 1);
      if (!latestMediaByProj.has(m.projectId) && m.kind === "image") latestMediaByProj.set(m.projectId, m.url);
    }

    const health = await getLiveHealth(force);
    const macros = fetchMacrosSnapshot();
    const usage = fetchUsageSnapshot();

    const projects = rawProjects.map((pr) => {
      const customItems = Array.isArray(notes[pr.id]?.items) ? notes[pr.id].items : [];
      return {
        ...pr,
        coverUrl: coverUrl(pr) || latestMediaByProj.get(pr.id) || null,
        latestSnippet: pr.note || "",
        openTodos: customItems.filter((it) => !it.done).length,
        mediaCount: mediaCountByProj.get(pr.id) || 0,
      };
    });

    return sendJson(res, 200, {
      ok: true,
      generatedAt: Date.now(),
      isLocalDesktop: isLocalClient(req),
      serverUrl: `http://${getLanIp()}:${PORT}`,
      codexReady: Boolean(findCodexExe()),
      projects,
      totalVisuals: allMedia.length,
      todos: readTodos().items,
      strategy,
      health,
      macros,
      usage,
      ram: getQuickRam(),
    });
  }

  if (req.method === "GET" && p === "/api/media/list") {
    const projDoc = readJsonSafe(PROJECTS_FILE, { projects: [] }) || { projects: [] };
    const result = queryMedia(projDoc.projects || [], {
      projectId: url.searchParams.get("projectId") || "all",
      engine: url.searchParams.get("engine") || "all",
      kind: url.searchParams.get("kind") || "all",
      pinnedOnly: url.searchParams.get("pinned") === "1",
      limit: Math.min(200, Number(url.searchParams.get("limit") || 72)),
      offset: Math.max(0, Number(url.searchParams.get("offset") || 0)),
      force: url.searchParams.get("refresh") === "1",
    });
    return sendJson(res, 200, { ok: true, ...result });
  }

  const mediaFileMatch = p.match(/^\/api\/media\/file\/([a-f0-9]+)$/);
  if ((req.method === "GET" || req.method === "HEAD") && mediaFileMatch) {
    let target = resolveMediaToken(mediaFileMatch[1]);
    if (!target) {
      const projDoc = readJsonSafe(PROJECTS_FILE, { projects: [] }) || { projects: [] };
      buildMediaIndex(projDoc.projects || [], true);
      target = resolveMediaToken(mediaFileMatch[1]);
    }
    return serveFileWithRange(req, res, target, "public, max-age=86400");
  }

  if (req.method === "POST" && p === "/api/media/pin") {
    const body = await readBody(req);
    const target = resolveMediaToken(body.id);
    if (!target) return sendJson(res, 404, { error: "Media item not found" });
    return sendJson(res, 200, { ok: true, id: body.id, pinned: togglePin(target) });
  }

  const setCoverMatch = p.match(/^\/api\/project\/([^/]+)\/cover$/);
  if (req.method === "POST" && setCoverMatch) {
    const projectId = decodeURIComponent(setCoverMatch[1]);
    const body = await readBody(req);
    const srcPath = resolveMediaToken(body.mediaId);
    if (!srcPath || !fs.existsSync(srcPath)) return sendJson(res, 404, { error: "Image not found" });
    const ext = path.extname(srcPath).toLowerCase() || ".png";
    if (!/\.(png|jpe?g|webp|svg)$/i.test(ext)) return sendJson(res, 400, { error: "Cover must be an image" });
    if (!fs.existsSync(COVERS_DIR)) fs.mkdirSync(COVERS_DIR, { recursive: true });
    const destName = `${projectId}${ext}`;
    fs.copyFileSync(srcPath, path.join(COVERS_DIR, destName));

    const doc = readJsonSafe(PROJECTS_FILE, { version: 1, projects: [] });
    doc.projects = (doc.projects || []).map((pr) => (pr.id === projectId ? { ...pr, cover: destName } : pr));
    writeJsonAtomic(PROJECTS_FILE, doc);
    return sendJson(res, 200, { ok: true, coverUrl: `/covers/${encodeURIComponent(destName)}?v=${Date.now()}` });
  }

  const briefMatch = p.match(/^\/api\/project\/([^/]+)\/brief$/);
  if (req.method === "GET" && briefMatch) {
    const projectId = decodeURIComponent(briefMatch[1]);
    const chatId = url.searchParams.get("chatId") || null;
    const force = url.searchParams.get("refresh") === "1";

    const projDoc = readJsonSafe(PROJECTS_FILE, { projects: [] }) || { projects: [] };
    const project = (projDoc.projects || []).find((pr) => pr.id === projectId);
    if (!project) return sendJson(res, 404, { error: "Project not found" });

    const key = `${projectId}:${chatId || ""}`;
    let brief = !force && cache.briefs.get(key)?.data;
    if (!brief || Date.now() - (cache.briefs.get(key)?.ts || 0) > 10000) {
      brief = buildProjectBrief(project, chatId);
      cache.briefs.set(key, { ts: Date.now(), data: brief });
    }

    const notesMap = readJsonSafe(NOTES_FILE, {}) || {};
    const projectNotes = notesMap[projectId] || { items: [], doneAuto: {} };
    const mediaRes = queryMedia(projDoc.projects || [], { projectId, limit: 120, force });
    const turnsWithMedia = Array.isArray(brief.recentChat) ? attachMediaToTurns(brief.recentChat, mediaRes.items) : [];

    return sendJson(res, 200, {
      ok: true,
      project: { ...project, coverUrl: coverUrl(project) || mediaRes.items.find((m) => m.kind === "image")?.url || null },
      brief: { ...brief, recentChat: turnsWithMedia },
      notes: projectNotes,
      visuals: mediaRes.items,
      totalVisuals: mediaRes.total,
      activeJob: getActiveProjectJob(projectId),
    });
  }

  const followMatch = p.match(/^\/api\/project\/([^/]+)\/codex-followup$/);
  if (req.method === "POST" && followMatch) {
    const projectId = decodeURIComponent(followMatch[1]);
    const body = await readBody(req, 16 * 1024 * 1024);
    const projDoc = readJsonSafe(PROJECTS_FILE, { projects: [] }) || { projects: [] };
    const project = (projDoc.projects || []).find((pr) => pr.id === projectId);
    if (!project) return sendJson(res, 404, { error: "Project not found" });

    const imagePaths = [];
    for (const img of Array.isArray(body.images) ? body.images.slice(0, 4) : []) {
      if (img?.dataUrl) {
        const saved = saveBase64Upload(img.dataUrl, img.name || "ref.png");
        if (saved) imagePaths.push(saved);
      } else if (img?.mediaId) {
        const existing = resolveMediaToken(img.mediaId);
        if (existing) imagePaths.push(existing);
      }
    }
    const started = runCodexFollowUp({
      projectId,
      sessionId: body.chatId || project.codexId,
      cwd: project.folder,
      prompt: body.prompt,
      imagePaths,
    });
    return sendJson(res, started.ok ? 200 : 400, started);
  }

  const jobMatch = p.match(/^\/api\/codex-job\/([^/]+)$/);
  if (req.method === "GET" && jobMatch) {
    const job = getJob(decodeURIComponent(jobMatch[1]));
    if (!job) return sendJson(res, 404, { error: "Job not found" });
    if (job.status === "done") {
      for (const k of [...cache.briefs.keys()]) if (k.startsWith(`${job.projectId}:`)) cache.briefs.delete(k);
    }
    return sendJson(res, 200, { ok: true, job });
  }

  const statusMatch = p.match(/^\/api\/project\/([^/]+)\/status$/);
  if (req.method === "POST" && statusMatch) {
    const projectId = decodeURIComponent(statusMatch[1]);
    const body = await readBody(req);
    const valid = new Set(["Active", "Building", "Review", "Paused", "Finished"]);
    if (!valid.has(body.status)) return sendJson(res, 400, { error: "Invalid status" });
    const doc = readJsonSafe(PROJECTS_FILE, { version: 1, projects: [] });
    let updated = null;
    doc.projects = (doc.projects || []).map((pr) => (pr.id === projectId ? (updated = { ...pr, status: body.status }) : pr));
    if (!updated) return sendJson(res, 404, { error: "Project not found" });
    writeJsonAtomic(PROJECTS_FILE, doc);
    return sendJson(res, 200, { ok: true, project: updated });
  }

  const hiddenMatch = p.match(/^\/api\/project\/([^/]+)\/hidden$/);
  if (req.method === "POST" && hiddenMatch) {
    const projectId = decodeURIComponent(hiddenMatch[1]);
    const body = await readBody(req);
    const nextHidden = Boolean(body.hidden);
    const doc = readJsonSafe(PROJECTS_FILE, { version: 1, projects: [] });
    let updated = null;
    doc.projects = (doc.projects || []).map((pr) => {
      if (pr.id !== projectId) return pr;
      updated = { ...pr, hidden: nextHidden };
      if (!nextHidden) delete updated.hidden;
      return updated;
    });
    if (!updated) return sendJson(res, 404, { error: "Project not found" });
    writeJsonAtomic(PROJECTS_FILE, doc);
    return sendJson(res, 200, { ok: true, project: updated });
  }

  const renameMatch = p.match(/^\/api\/project\/([^/]+)\/rename$/);
  if (req.method === "POST" && renameMatch) {
    const projectId = decodeURIComponent(renameMatch[1]);
    const body = await readBody(req);
    const cleanName = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 64);
    if (!cleanName) return sendJson(res, 400, { error: "Name cannot be empty" });
    const doc = readJsonSafe(PROJECTS_FILE, { version: 1, projects: [] });
    let updated = null;
    doc.projects = (doc.projects || []).map((pr) => {
      if (pr.id !== projectId) return pr;
      const next = { ...pr, name: cleanName, lastExternalTitle: cleanName };
      if (typeof next.note === "string" && /^Auto-discovered /i.test(next.note)) {
        const kind = next.category === "personal" ? "Antigravity" : "Codex";
        next.note = `Auto-discovered ${kind} project · ${cleanName}`;
      }
      updated = next;
      return next;
    });
    if (!updated) return sendJson(res, 404, { error: "Project not found" });
    writeJsonAtomic(PROJECTS_FILE, doc);

    const titlesMap = readJsonSafe(CHAT_TITLES_FILE, {}) || {};
    if (updated.codexId) titlesMap[updated.codexId] = cleanName;
    if (updated.antigravityId) titlesMap[updated.antigravityId] = cleanName;
    writeJsonAtomic(CHAT_TITLES_FILE, titlesMap);

    writeExternalChatRename({
      codexId: updated.category !== "personal" ? updated.codexId : null,
      antigravityId: updated.category === "personal" ? updated.antigravityId : null,
      title: cleanName,
    });
    for (const k of [...cache.briefs.keys()]) if (k.startsWith(`${projectId}:`)) cache.briefs.delete(k);
    return sendJson(res, 200, { ok: true, project: updated });
  }

  const chatRenameMatch = p.match(/^\/api\/project\/([^/]+)\/chat-rename$/);
  if (req.method === "POST" && chatRenameMatch) {
    const projectId = decodeURIComponent(chatRenameMatch[1]);
    const body = await readBody(req);
    const chatId = String(body.chatId || "").trim();
    const cleanTitle = String(body.title || "").replace(/\s+/g, " ").trim().slice(0, 64);
    if (!chatId || !cleanTitle) return sendJson(res, 400, { error: "Missing chatId or title" });

    const titlesMap = readJsonSafe(CHAT_TITLES_FILE, {}) || {};
    titlesMap[chatId] = cleanTitle;
    writeJsonAtomic(CHAT_TITLES_FILE, titlesMap);

    const doc = readJsonSafe(PROJECTS_FILE, { version: 1, projects: [] });
    const proj = (doc.projects || []).find((pr) => pr.id === projectId);
    if (proj) {
      writeExternalChatRename({
        codexId: proj.category !== "personal" ? chatId : null,
        antigravityId: proj.category === "personal" ? chatId : null,
        title: cleanTitle,
      });
      if (proj.codexId === chatId || proj.antigravityId === chatId) {
        proj.name = cleanTitle;
        proj.lastExternalTitle = cleanTitle;
        writeJsonAtomic(PROJECTS_FILE, doc);
      }
    }
    for (const k of [...cache.briefs.keys()]) if (k.startsWith(`${projectId}:`)) cache.briefs.delete(k);
    return sendJson(res, 200, { ok: true, chatId, title: cleanTitle });
  }

  const swapMatch = p.match(/^\/api\/project\/([^/]+)\/swap$/);
  if (req.method === "POST" && swapMatch) {
    const projectId = decodeURIComponent(swapMatch[1]);
    const doc = readJsonSafe(PROJECTS_FILE, { version: 1, projects: [] });
    let updated = null;
    doc.projects = (doc.projects || []).map((pr) => {
      if (pr.id !== projectId) return pr;
      const nextCat = pr.category === "personal" ? "work" : "personal";
      updated = { ...pr, category: nextCat, antigravity: nextCat === "personal" };
      return updated;
    });
    if (!updated) return sendJson(res, 404, { error: "Project not found" });
    writeJsonAtomic(PROJECTS_FILE, doc);
    return sendJson(res, 200, { ok: true, project: updated });
  }

  if (req.method === "GET" && p === "/api/settings/health") {
    const hs = readJsonSafe(HEALTH_SETTINGS_FILE, {}) || {};
    const ml = readJsonSafe(MACRO_LOG_FILE, {}) || {};
    return sendJson(res, 200, {
      ok: true,
      weeklyRideGoalHours: hs.weeklyRideGoalHours ?? 5,
      weeklyLiftGoalCount: hs.weeklyLiftGoalCount ?? 3,
      rhrAlertBpm: hs.rhrAlertBpm ?? 55,
      ouraTokenSet: Boolean(hs.ouraToken),
      intervalsAthleteId: hs.intervalsAthleteId || "",
      intervalsKeySet: Boolean(hs.intervalsApiKey),
      macroGoals: ml.goals || { calories: 2200, protein: 170, carbs: 230, fat: 65 },
    });
  }

  if (req.method === "POST" && p === "/api/settings/health") {
    const body = await readBody(req);
    const hs = readJsonSafe(HEALTH_SETTINGS_FILE, {}) || {};
    if (Number.isFinite(Number(body.weeklyRideGoalHours))) hs.weeklyRideGoalHours = Math.max(0.5, Math.min(30, Number(body.weeklyRideGoalHours)));
    if (Number.isFinite(Number(body.weeklyLiftGoalCount))) hs.weeklyLiftGoalCount = Math.max(1, Math.min(14, Math.round(Number(body.weeklyLiftGoalCount))));
    if (Number.isFinite(Number(body.rhrAlertBpm))) hs.rhrAlertBpm = Math.max(35, Math.min(90, Math.round(Number(body.rhrAlertBpm))));
    if (typeof body.ouraToken === "string" && body.ouraToken.trim()) hs.ouraToken = body.ouraToken.trim();
    if (typeof body.intervalsAthleteId === "string") hs.intervalsAthleteId = body.intervalsAthleteId.trim();
    if (typeof body.intervalsApiKey === "string" && body.intervalsApiKey.trim()) hs.intervalsApiKey = body.intervalsApiKey.trim();
    writeJsonAtomic(HEALTH_SETTINGS_FILE, hs);

    const ml = readJsonSafe(MACRO_LOG_FILE, { version: 1, goals: { calories: 2200, protein: 170, carbs: 230, fat: 65 }, entries: [] });
    if (body.macroGoals) {
      ml.goals = {
        calories: Math.max(800, Math.round(Number(body.macroGoals.calories) || ml.goals?.calories || 2200)),
        protein: Math.max(40, Math.round(Number(body.macroGoals.protein) || ml.goals?.protein || 170)),
        carbs: Math.max(20, Math.round(Number(body.macroGoals.carbs) || ml.goals?.carbs || 230)),
        fat: Math.max(15, Math.round(Number(body.macroGoals.fat) || ml.goals?.fat || 65)),
      };
    }
    writeJsonAtomic(MACRO_LOG_FILE, ml);
    cache.health.ts = 0;
    const health = await getLiveHealth(true);
    const macros = fetchMacrosSnapshot();
    return sendJson(res, 200, { ok: true, health, macros });
  }

  const notesMatch = p.match(/^\/api\/project\/([^/]+)\/notes$/);
  if (req.method === "POST" && notesMatch) {
    const projectId = decodeURIComponent(notesMatch[1]);
    const body = await readBody(req);
    const notesMap = readJsonSafe(NOTES_FILE, {}) || {};
    const cur = notesMap[projectId] || { items: [], doneAuto: {} };
    if (!Array.isArray(cur.items)) cur.items = [];
    if (!cur.doneAuto || typeof cur.doneAuto !== "object") cur.doneAuto = {};
    if (body.action === "add" && typeof body.text === "string" && body.text.trim()) {
      cur.items.unshift({ id: `t-${Date.now().toString(36)}`, text: body.text.trim().slice(0, 240), done: false });
    } else if (body.action === "toggle" && body.itemId) {
      cur.items = cur.items.map((it) => (it.id === body.itemId ? { ...it, done: !it.done } : it));
    } else if (body.action === "delete" && body.itemId) {
      cur.items = cur.items.filter((it) => it.id !== body.itemId);
    } else if (body.action === "toggleAuto" && typeof body.key === "string") {
      cur.doneAuto[body.key] = !cur.doneAuto[body.key];
    } else {
      return sendJson(res, 400, { error: "Unsupported note action" });
    }
    notesMap[projectId] = cur;
    writeJsonAtomic(NOTES_FILE, notesMap);
    return sendJson(res, 200, { ok: true, notes: cur });
  }

  const untrackMatch = p.match(/^\/api\/project\/([^/]+)\/untrack$/);
  if (req.method === "POST" && untrackMatch) {
    const projectId = decodeURIComponent(untrackMatch[1]);
    const body = await readBody(req);
    if (!body.chatId) return sendJson(res, 400, { error: "Missing chatId" });
    const map = readJsonSafe(UNTRACKED_FILE, {}) || {};
    const set = new Set(Array.isArray(map[projectId]) ? map[projectId] : []);
    if (body.untrack) set.add(body.chatId);
    else set.delete(body.chatId);
    map[projectId] = [...set];
    writeJsonAtomic(UNTRACKED_FILE, map);
    for (const k of [...cache.briefs.keys()]) if (k.startsWith(`${projectId}:`)) cache.briefs.delete(k);
    return sendJson(res, 200, { ok: true, untracked: map[projectId] });
  }

  if (req.method === "GET" && p === "/api/todos") {
    return sendJson(res, 200, { ok: true, items: readTodos().items });
  }

  if (req.method === "POST" && p === "/api/todos") {
    const body = await readBody(req);
    const doc = readTodos();
    if (body.action === "add") {
      const text = typeof body.text === "string" ? body.text.trim().slice(0, 320) : "";
      if (!text) return sendJson(res, 400, { error: "Missing todo text" });
      const now = new Date();
      const item = {
        id: `td-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        category: body.category === "personal" ? "personal" : "work",
        text,
        projectId: typeof body.projectId === "string" && body.projectId.trim() ? body.projectId.trim() : null,
        createdAt: now.toISOString(),
        createdDate: localDateIso(now),
        done: false,
        completedAt: null,
        completedDate: null,
      };
      doc.items.unshift(item);
      writeJsonAtomic(TODOS_FILE, doc);
      return sendJson(res, 200, { ok: true, item, items: doc.items });
    }
    if (body.action === "toggle" && body.id) {
      let updated = null;
      const now = new Date();
      doc.items = doc.items.map((it) => {
        if (it.id !== body.id) return it;
        const nextDone = !it.done;
        updated = { ...it, done: nextDone, completedAt: nextDone ? now.toISOString() : null, completedDate: nextDone ? localDateIso(now) : null };
        return updated;
      });
      if (!updated) return sendJson(res, 404, { error: "Todo not found" });
      writeJsonAtomic(TODOS_FILE, doc);
      return sendJson(res, 200, { ok: true, item: updated, items: doc.items });
    }
    if (body.action === "delete" && body.id) {
      doc.items = doc.items.filter((it) => it.id !== body.id);
      writeJsonAtomic(TODOS_FILE, doc);
      return sendJson(res, 200, { ok: true, items: doc.items });
    }
    return sendJson(res, 400, { error: "Unsupported todo action" });
  }

  if (req.method === "POST" && p === "/api/strategy/microtask") {
    const body = await readBody(req);
    const roadmap = readJsonSafe(ROADMAP_FILE, null);
    if (!roadmap || !Array.isArray(roadmap?.currentFocus?.items)) return sendJson(res, 404, { error: "Roadmap not found" });
    let found = false;
    const now = new Date();
    roadmap.currentFocus.items = roadmap.currentFocus.items.map((item) => {
      if (item.id !== body.focusId) return item;
      const nextTasks = (item.microTasks || []).map((mt) => {
        if (mt.id !== body.taskId) return mt;
        found = true;
        const nextDone = !mt.done;
        return { ...mt, done: nextDone, completedAt: nextDone ? now.toISOString() : null, completedDate: nextDone ? localDateIso(now) : null };
      });
      const allDone = nextTasks.length > 0 && nextTasks.every((t) => Boolean(t.done));
      return { ...item, microTasks: nextTasks, done: nextTasks.length > 0 ? allDone : item.done };
    });
    if (!found) return sendJson(res, 404, { error: "Micro-task not found" });
    writeJsonAtomic(ROADMAP_FILE, roadmap);
    return sendJson(res, 200, { ok: true, strategy: roadmap });
  }

  if (req.method === "POST" && p === "/api/strategy/month") {
    const body = await readBody(req);
    const roadmap = readJsonSafe(ROADMAP_FILE, null);
    if (!roadmap || !Array.isArray(roadmap.months)) return sendJson(res, 404, { error: "Roadmap not found" });
    if (!roadmap.months.some((m) => m.id === body.monthId)) return sendJson(res, 400, { error: "Invalid month" });
    roadmap.activeMonthId = body.monthId;
    writeJsonAtomic(ROADMAP_FILE, roadmap);
    return sendJson(res, 200, { ok: true, strategy: roadmap });
  }

  if (req.method === "GET" && p === "/api/ram") {
    if (url.searchParams.get("full") === "1") return sendJson(res, 200, await getFullRam());
    return sendJson(res, 200, getQuickRam());
  }
  if (req.method === "POST" && p === "/api/ram/kill") {
    const body = await readBody(req);
    if (body.allStaleDev) return sendJson(res, 200, await killAllStaleDevNodes());
    return sendJson(res, 200, await killNodePids(body.pids || []));
  }

  if (req.method === "POST" && p === "/api/desktop/open") {
    if (!isLocalClient(req)) return sendJson(res, 403, { error: "Desktop actions are local-only" });
    const body = await readBody(req);
    if (body.kind === "folder" && body.path) {
      let targetDir = String(body.path);
      let usedFallback = false;
      while (targetDir && !fs.existsSync(targetDir)) {
        const parent = path.dirname(targetDir);
        if (!parent || parent === targetDir || /^[A-Za-z]:\\?$/.test(parent)) { targetDir = ""; break; }
        targetDir = parent;
        usedFallback = true;
      }
      if (targetDir && fs.existsSync(targetDir)) {
        spawnDetached("explorer.exe", [targetDir]);
        return sendJson(res, 200, { ok: true, usedFallback, openedPath: targetDir });
      }
      return sendJson(res, 404, { error: "Folder not found on disk" });
    }
    if (body.kind === "reveal" && body.mediaId) {
      const target = resolveMediaToken(body.mediaId);
      if (target && fs.existsSync(target)) {
        spawnDetached("explorer.exe", ["/select,", target]);
        return sendJson(res, 200, { ok: true });
      }
      return sendJson(res, 404, { error: "File not found on disk" });
    }
    if (body.kind === "revealPath" && body.path) {
      if (fs.existsSync(body.path)) {
        spawnDetached("explorer.exe", ["/select,", body.path]);
        return sendJson(res, 200, { ok: true });
      }
      return sendJson(res, 404, { error: "File not found on disk" });
    }
    if (body.kind === "antigravity") {
      const args = body.folder && fs.existsSync(body.folder) ? [body.folder] : [];
      spawnDetached(ANTIGRAVITY_EXE, args);
      return sendJson(res, 200, { ok: true });
    }
    if (body.kind === "chatgpt") {
      spawnDetached(CHATGPT_EXE, []);
      return sendJson(res, 200, { ok: true });
    }
    return sendJson(res, 400, { error: "Invalid desktop target" });
  }

  if (req.method === "POST" && p === "/api/sync/health") {
    return sendJson(res, 200, { ok: true, health: await getLiveHealth(true) });
  }

  return sendJson(res, 404, { error: "Unknown API route" });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const p = url.pathname;
    if (p.startsWith("/api/")) return await handleApi(req, res, url);
    if (p.startsWith("/covers/")) return serveStaticDir(req, res, COVERS_DIR, decodeURIComponent(p.slice(8)), "public, max-age=3600");
    if (p === "/" || p === "/index.html") return serveStaticDir(req, res, PUBLIC_DIR, "index.html", "no-cache");

    const cleanRel = decodeURIComponent(p.replace(/^\/+/, ""));
    const full = path.join(PUBLIC_DIR, cleanRel);
    if (full.startsWith(PUBLIC_DIR) && fs.existsSync(full) && fs.statSync(full).isFile()) {
      const cc = /\.(html|js|css)$/i.test(cleanRel) ? "no-cache" : "public, max-age=3600";
      return serveFileWithRange(req, res, full, cc);
    }
    return serveStaticDir(req, res, PUBLIC_DIR, "index.html", "no-cache");
  } catch (err) {
    sendJson(res, 500, { error: String(err?.message || err) });
  }
});

server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") {
    console.log(`[studio-hub] Port ${PORT} already in use — server already running.`);
    process.exit(0);
  }
  console.error("[studio-hub] Server error:", err);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`[studio-hub] Live at http://127.0.0.1:${PORT} and http://${getLanIp()}:${PORT}`);
  startRamWatcher();
  refreshHealth(false).catch(() => {});
  setInterval(() => refreshHealth(false).catch(() => {}), 180000);
});
