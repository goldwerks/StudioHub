// Live 2-Way ChatGPT Codex Follow-Up Runner (`codex exec resume <SESSION_ID> -i <IMG> --json`)

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, execFileSync } from "node:child_process";
import { UPLOADS_DIR } from "./store.mjs";

let cachedCodexExe = null;
const jobs = new Map();

export function findCodexExe() {
  if (cachedCodexExe && fs.existsSync(cachedCodexExe)) return cachedCodexExe;
  if (process.platform === "win32") {
    try {
      const out = execFileSync(
        "powershell.exe",
        ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "(Get-AppxPackage -Name '*Codex*' -ErrorAction SilentlyContinue | Sort-Object Version -Descending | Select-Object -First 1).InstallLocation"],
        { timeout: 6000, windowsHide: true, encoding: "utf8" },
      ).trim();
      if (out) {
        const cand = path.join(out, "app", "resources", "codex.exe");
        if (fs.existsSync(cand)) {
          cachedCodexExe = cand;
          return cand;
        }
      }
    } catch {}
  }
  return null;
}

export function saveBase64Upload(dataUrl, filename = "ref.png") {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const m = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!m) return null;
  const ext = m[1].replace("jpeg", "jpg").replace(/[^a-z0-9]/gi, "") || "png";
  const safeBase = path.basename(filename, path.extname(filename)).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "ref";
  const outPath = path.join(UPLOADS_DIR, `${Date.now()}_${safeBase}.${ext}`);
  fs.writeFileSync(outPath, Buffer.from(m[2], "base64"));
  return outPath;
}

export function getJob(jobId) {
  return jobs.get(jobId) || null;
}

export function getActiveProjectJob(projectId) {
  let latest = null;
  for (const j of jobs.values()) {
    if (j.projectId !== projectId) continue;
    if (!latest || j.startedAt > latest.startedAt) latest = j;
  }
  return latest;
}

export function runCodexFollowUp({ projectId, sessionId, cwd, prompt, imagePaths = [] }) {
  const codexExe = findCodexExe();
  if (!codexExe) return { ok: false, error: "Could not find codex.exe on this PC. Install ChatGPT Codex Desktop to use live 2-way follow-ups." };
  if (!sessionId) return { ok: false, error: "This project has no Codex session ID linked yet." };
  const cleanPrompt = String(prompt || "").trim();
  if (!cleanPrompt) return { ok: false, error: "Prompt is empty." };

  const jobId = `cx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const job = {
    id: jobId,
    projectId,
    sessionId,
    prompt: cleanPrompt,
    imageCount: imagePaths.length,
    status: "running",
    startedAt: Date.now(),
    finishedAt: null,
    lastMessage: "",
    statusLine: "Resuming ChatGPT Codex session…",
    error: null,
  };
  jobs.set(jobId, job);

  if (jobs.size > 20) {
    const oldest = [...jobs.values()].sort((a, b) => a.startedAt - b.startedAt)[0];
    if (oldest && oldest.status !== "running") jobs.delete(oldest.id);
  }

  const args = ["exec", "resume", "--skip-git-repo-check", "--json"];
  for (const imgPath of imagePaths) {
    if (imgPath && fs.existsSync(imgPath)) args.push("-i", imgPath);
  }
  args.push(sessionId, cleanPrompt);

  const safeCwd = cwd && fs.existsSync(cwd) ? cwd : os.homedir();
  const child = spawn(codexExe, args, { cwd: safeCwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });

  let stdoutBuf = "";
  let stderrBuf = "";
  child.stdout.on("data", (chunk) => {
    stdoutBuf += chunk.toString("utf8");
    const lines = stdoutBuf.split(/\r?\n/);
    stdoutBuf = lines.pop() || "";
    for (const ln of lines) {
      const trimmed = ln.trim();
      if (!trimmed.startsWith("{")) continue;
      try {
        const ev = JSON.parse(trimmed);
        if (ev.type === "item.completed" && ev.item?.type === "agent_message" && ev.item?.text) {
          job.lastMessage = String(ev.item.text);
          job.statusLine = "Codex replied";
        } else if (ev.type === "item.started" && ev.item?.type === "command_execution") {
          job.statusLine = `Running: ${String(ev.item.command || "").slice(0, 64)}`;
        } else if (ev.type === "item.completed" && ev.item?.type === "reasoning") {
          job.statusLine = "Thinking & working…";
        } else if (ev.type === "turn.completed") {
          job.statusLine = "Turn complete";
        } else if (ev.type === "error" && ev.message) {
          job.error = String(ev.message);
        }
      } catch {}
    }
  });

  child.stderr.on("data", (chunk) => {
    stderrBuf += chunk.toString("utf8");
    if (stderrBuf.length > 8000) stderrBuf = stderrBuf.slice(-4000);
  });

  child.on("close", (code) => {
    job.finishedAt = Date.now();
    if (code === 0) {
      job.status = "done";
      job.statusLine = "Done — synced into Codex session";
    } else {
      job.status = "error";
      job.error = job.error || stderrBuf.trim().slice(-300) || `Codex exited with code ${code}`;
      job.statusLine = "Error";
    }
  });

  child.on("error", (err) => {
    job.finishedAt = Date.now();
    job.status = "error";
    job.error = String(err?.message || err);
    job.statusLine = "Failed to launch Codex";
  });

  return { ok: true, job };
}
