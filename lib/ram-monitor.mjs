// Self-Contained PC RAM & Node.js Dev-Server Cluster Monitor + Windows Toast Watcher

import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";

function execAsync(cmd, args, timeoutMs = 14000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs, maxBuffer: 6 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      if (err) resolve({ ok: false, stdout: String(stdout || ""), stderr: String(stderr || err.message) });
      else resolve({ ok: true, stdout: String(stdout || ""), stderr: String(stderr || "") });
    });
  });
}

export function getQuickRam() {
  const total = os.totalmem();
  const free = os.freemem();
  const used = Math.max(0, total - free);
  const pct = total > 0 ? Math.round((used / total) * 100) : 0;
  return {
    ok: true,
    scannedAt: Math.floor(Date.now() / 1000),
    totalGb: Number((total / 1073741824).toFixed(1)),
    usedGb: Number((used / 1073741824).toFixed(1)),
    freeGb: Number((free / 1073741824).toFixed(1)),
    pct,
    level: pct >= 85 ? "crit" : pct >= 75 ? "warn" : "ok",
  };
}

export async function getFullRam() {
  const quick = getQuickRam();
  if (process.platform !== "win32") {
    return { ...quick, nodeClusters: [], topApps: [], nodeCount: 0, totalNodeGb: 0, devReclaimableGb: 0, devReclaimableCount: 0 };
  }

  const ps = `
$procs = Get-CimInstance Win32_Process | Select-Object ProcessId, Name, WorkingSetSize, CommandLine;
$out = @{
  nodes = @($procs | Where-Object { $_.Name -ieq 'node.exe' } | ForEach-Object { @{ pid = $_.ProcessId; mb = [math]::Round($_.WorkingSetSize / 1MB, 1); cmd = [string]$_.CommandLine } })
  apps  = @($procs | Group-Object Name | ForEach-Object {
    $sumMb = [math]::Round((($_.Group | Measure-Object WorkingSetSize -Sum).Sum) / 1MB, 1);
    @{ name = $_.Name; count = $_.Count; mb = $sumMb; gb = [math]::Round($sumMb / 1024, 2) }
  } | Sort-Object { $_.mb } -Descending | Select-Object -First 12)
};
$out | ConvertTo-Json -Depth 4 -Compress
`;
  const res = await execAsync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps], 12000);
  if (!res.ok || !res.stdout.trim()) {
    return { ...quick, nodeClusters: [], topApps: [], nodeCount: 0, totalNodeGb: 0, devReclaimableGb: 0, devReclaimableCount: 0 };
  }

  try {
    const parsed = JSON.parse(res.stdout.trim());
    const nodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
    const topApps = Array.isArray(parsed.apps) ? parsed.apps : [];
    const myPid = process.pid;

    const clusterMap = new Map();
    for (const n of nodes) {
      const cmd = String(n.cmd || "");
      const isSelf = n.pid === myPid || /studio-hub|StudioHub/i.test(cmd);
      const isProtected = isSelf || /antigravity|vscode|codex|electron|claude/i.test(cmd);
      let key = `pid-${n.pid}`;
      let label = "Node.js Process";
      let sub = cmd.slice(0, 96);

      if (isSelf) {
        key = "studio-hub";
        label = "Studio Hub Server";
        sub = `PID ${n.pid} · Active dashboard server`;
      } else {
        const dirMatch = cmd.match(/([A-Za-z]:\\[^\s"']+\.(?:mjs|cjs|js|ts))/i);
        if (dirMatch) {
          const folder = path.basename(path.dirname(dirMatch[1]));
          const file = path.basename(dirMatch[1]);
          key = `dir-${folder.toLowerCase()}`;
          label = `${folder} (${file})`;
          sub = dirMatch[1];
        }
      }

      if (!clusterMap.has(key)) {
        clusterMap.set(key, { key, label, sub, mb: 0, count: 0, pids: [], protected: isProtected });
      }
      const cl = clusterMap.get(key);
      cl.mb = Number((cl.mb + (Number(n.mb) || 0)).toFixed(1));
      cl.count += 1;
      cl.pids.push(n.pid);
      if (isProtected) cl.protected = true;
    }

    const nodeClusters = [...clusterMap.values()].sort((a, b) => b.mb - a.mb);
    const totalNodeMb = nodes.reduce((s, n) => s + (Number(n.mb) || 0), 0);
    const reclaimClusters = nodeClusters.filter((c) => !c.protected);
    const reclaimMb = reclaimClusters.reduce((s, c) => s + c.mb, 0);

    return {
      ...quick,
      nodeClusters,
      topApps,
      nodeCount: nodes.length,
      totalNodeGb: Number((totalNodeMb / 1024).toFixed(2)),
      devReclaimableGb: Number((reclaimMb / 1024).toFixed(2)),
      devReclaimableCount: reclaimClusters.reduce((s, c) => s + c.count, 0),
    };
  } catch {
    return { ...quick, nodeClusters: [], topApps: [], nodeCount: 0, totalNodeGb: 0, devReclaimableGb: 0, devReclaimableCount: 0 };
  }
}

export async function killNodePids(pids) {
  const safePids = (Array.isArray(pids) ? pids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n !== process.pid);
  if (!safePids.length) return { ok: false, error: "No valid PIDs provided" };
  const before = getQuickRam();
  let killed = 0;
  for (const pid of safePids) {
    try { process.kill(pid); killed++; } catch {}
  }
  await new Promise((r) => setTimeout(r, 400));
  const report = await getFullRam();
  const freedGb = Math.max(0, Number((before.usedGb - report.usedGb).toFixed(2)));
  return { ok: true, killed, freedGb, report };
}

export async function killAllStaleDevNodes() {
  const full = await getFullRam();
  const targetPids = (full.nodeClusters || []).filter((c) => !c.protected).flatMap((c) => c.pids);
  if (!targetPids.length) return { ok: true, killed: 0, freedGb: 0, report: full };
  return killNodePids(targetPids);
}

function escapeXml(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function startRamWatcher() {
  if (process.platform !== "win32") return;
  const st = { lastTs: 0, lastLevel: "ok", busy: false };
  setInterval(async () => {
    if (st.busy) return;
    const q = getQuickRam();
    if (q.pct < 74) { st.lastLevel = "ok"; return; }
    const lvl = q.pct >= 90 ? "crit" : q.pct >= 80 ? "warn" : "ok";
    if (lvl === "ok") return;
    const now = Date.now();
    const escalated = lvl === "crit" && st.lastLevel !== "crit";
    if (!escalated && now - st.lastTs < 15 * 60 * 1000) return;

    st.busy = true;
    st.lastTs = now;
    st.lastLevel = lvl;
    try {
      const title = escapeXml(lvl === "crit" ? `CRITICAL RAM: ${q.usedGb}/${q.totalGb} GB (${q.pct}%)` : `RAM Heads-Up: ${q.usedGb}/${q.totalGb} GB (${q.pct}%)`);
      const body = escapeXml("Open the Studio Hub RAM pill to inspect & stop stale Node.js dev servers.");
      const ps = `
try {
  [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null;
  [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null;
  $xml = New-Object Windows.Data.Xml.Dom.XmlDocument;
  $xml.LoadXml('<toast><visual><binding template="ToastGeneric"><text>${title}</text><text>${body}</text></binding></visual></toast>');
  $toast = [Windows.UI.Notifications.ToastNotification]::new($xml);
  [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show($toast);
} catch {}`;
      await execAsync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps], 8000);
    } finally {
      st.busy = false;
    }
  }, 15000);
}
