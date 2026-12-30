// Studio Hub — Artist-First Unified Desktop & Mobile SPA (Zero External Dependencies, Zero Background AI Token Cost)

const state = {
  tab: "home", // home | work | personal | visuals | health | project
  prevTab: "home",
  overview: null,
  loading: true,
  syncing: false,

  // Work & Personal filters
  workFilter: "All",
  personalFilter: "All",
  searchQuery: "",
  collapsedFocus: (() => {
    try { return JSON.parse(localStorage.getItem("studiohub.collapsedFocus") || "{}") || {}; } catch { return {}; }
  })(),
  todoUi: {
    work: { view: "active", search: "", dateFilter: "all", pickDate: "" },
    personal: { view: "active", search: "", dateFilter: "all", pickDate: "" },
  },

  // Visuals gallery
  visuals: { items: [], total: 0, loading: false, engine: "all", projectId: "all", kind: "all", pinnedOnly: false, limit: 60 },
  compareMode: false,
  comparePair: [], // up to 2 media objects

  // Active Project Workbench
  project: { id: null, chatId: null, data: null, loading: false, activeJob: null, pollTimer: null },
  composer: { text: "", attachments: [] }, // attachments: { name, dataUrl?, mediaId?, previewUrl }

  // Overlays
  modal: null,
  lightbox: null,
};

const $topbar = document.getElementById("topbar");
const $main = document.getElementById("main");
const $mtab = document.getElementById("mobile-tabbar");
const $modal = document.getElementById("modal-root");
const $lb = document.getElementById("lightbox-root");
const $toast = document.getElementById("toast");

let toastTimer = null;
function showToast(msg) {
  $toast.textContent = msg;
  $toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.add("hidden"), 2600);
}

// ---------- SVG Icons ----------
const ICONS = {
  home: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  work: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>`,
  personal: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/></svg>`,
  visuals: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>`,
  health: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  refresh: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`,
  folder: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>`,
  eye: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>`,
  back: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`,
  ext: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
  imgPlus: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>`,
  send: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
  swap: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/></svg>`,
  gear: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`,
  pause: `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1.2"/><rect x="14" y="4" width="4" height="16" rx="1.2"/></svg>`,
  play: `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  edit: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
};

// ---------- Helpers ----------
function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function formattedDate() {
  return new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

function relTime(iso) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86400);
  if (d === 1) return "Yesterday";
  if (d < 14) return `${d}d ago`;
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function fmtHours(h) {
  if (h == null || !Number.isFinite(Number(h))) return "—";
  const v = Number(h);
  const hrs = Math.floor(v);
  const mins = Math.round((v - hrs) * 60);
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function fmtShortDate(iso) {
  if (!iso) return "—";
  const dt = new Date(`${iso}T12:00:00`);
  return Number.isNaN(dt.getTime()) ? iso : dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function localTodayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fmtLogDateHeader(dateIso) {
  if (!dateIso) return "Undated";
  const today = localTodayIso();
  const yestD = new Date(); yestD.setDate(yestD.getDate() - 1);
  const yest = `${yestD.getFullYear()}-${String(yestD.getMonth() + 1).padStart(2, "0")}-${String(yestD.getDate()).padStart(2, "0")}`;
  const dt = new Date(`${dateIso}T12:00:00`);
  const pretty = Number.isNaN(dt.getTime())
    ? dateIso
    : dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  if (dateIso === today) return `Today · ${pretty}`;
  if (dateIso === yest) return `Yesterday · ${pretty}`;
  return pretty;
}

function fmtClockTime(iso) {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function fmtReset(unixSec) {
  if (!unixSec || !Number.isFinite(unixSec)) return "";
  const diff = unixSec - Math.floor(Date.now() / 1000);
  if (diff <= 0) return "Resetting";
  const d = Math.floor(diff / 86400), h = Math.floor((diff % 86400) / 3600), m = Math.floor((diff % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

function fmtNum(n) {
  return n == null || !Number.isFinite(Number(n)) ? "—" : Math.round(Number(n)).toLocaleString("en-US");
}

function fmtMemMb(mb) {
  const v = Number(mb) || 0;
  return v >= 1024 ? `${(v / 1024).toFixed(2)} GB` : `${Math.round(v)} MB`;
}

function statusClass(st) {
  return { Active: "badge-active", Building: "badge-building", Review: "badge-review", Paused: "badge-paused", Finished: "badge-finished" }[st] || "badge-paused";
}

function gaugeColor(pct) {
  if (pct == null) return "#636366";
  return pct >= 50 ? "#30d158" : pct >= 20 ? "#ff9f0a" : "#ff453a";
}

function ramColor(pct) {
  if (pct == null) return "#6c7385";
  return pct >= 85 ? "#ff453a" : pct >= 75 ? "#ff9f0a" : pct >= 65 ? "#32ade6" : "#30d158";
}

function cyclingColor(pct) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0)) / 100;
  const lerp = (a, b, k) => Math.round(a + (b - a) * k);
  let r, g, b;
  if (p < 0.45) {
    const k = p / 0.45;
    r = lerp(58, 31, k); g = lerp(123, 168, k); b = lerp(213, 154, k);
  } else {
    const k = (p - 0.45) / 0.55;
    r = lerp(31, 48, k); g = lerp(168, 209, k); b = lerp(154, 88, k);
  }
  const hx = (n) => n.toString(16).padStart(2, "0");
  return `#${hx(r)}${hx(g)}${hx(b)}`;
}

function renderMarkdown(raw) {
  const lines = String(raw || "").split(/\r?\n/);
  const out = [];
  let inList = false;
  const inline = (s) => {
    let x = esc(s);
    x = x.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, lbl, href) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${lbl}</a>`);
    x = x.replace(/\[([^\]]+)\]\(((?:file:\/\/\/|\/?[A-Za-z]:[\\/])[^)]+)\)/g, (_, lbl, rawPath) => {
      const winPath = rawPath.replace(/^file:\/\/\//i, "").replace(/^\/([A-Za-z]:)/, "$1").replace(/\//g, "\\");
      return isLocalDesktop()
        ? `<button type="button" style="color:#7dd3fc;text-decoration:underline;text-underline-offset:2px;font-weight:600;text-align:left" data-desktop-reveal-path="${winPath}" title="${winPath}">${lbl}</button>`
        : `<strong>${lbl}</strong>`;
    });
    x = x.replace(/(^|[\s(])(https?:\/\/[^\s)<]+)/g, (_, pre, href) => `${pre}<a href="${href}" target="_blank" rel="noopener noreferrer">${href}</a>`);
    x = x.replace(/`([^`]+)`/g, "<code>$1</code>");
    x = x.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    return x;
  };
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) { if (inList) { out.push("</ul>"); inList = false; } continue; }
    if (t.startsWith("|") && t.endsWith("|") && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
      if (inList) { out.push("</ul>"); inList = false; }
      const parseCells = (row) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim()));
      const headers = parseCells(t);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|") && lines[i].trim().endsWith("|")) {
        rows.push(parseCells(lines[i]));
        i++;
      }
      i--;
      out.push(`<div class="md-table-wrap"><table class="md-table"><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${headers.map((_, ci) => `<td>${r[ci] ?? ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (/^---+$/.test(t)) { if (inList) { out.push("</ul>"); inList = false; } out.push("<hr style='border:none;border-top:1px solid var(--border);margin:10px 0'/>"); continue; }
    const h = t.match(/^(#{1,3})\s+(.*)$/);
    if (h) { if (inList) { out.push("</ul>"); inList = false; } out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); continue; }
    const li = t.match(/^[-*•]\s+(.*)$/) || t.match(/^\d+\.\s+(.*)$/);
    if (li) { if (!inList) { out.push("<ul>"); inList = true; } out.push(`<li>${inline(li[1])}</li>`); continue; }
    if (inList) { out.push("</ul>"); inList = false; }
    out.push(`<p>${inline(t)}</p>`);
  }
  if (inList) out.push("</ul>");
  return out.join("");
}

function isLocalDesktop() {
  return Boolean(state.overview?.isLocalDesktop);
}

// ---------- Browser History (Mouse Back / Forward Side Buttons) ----------
function pushRoute(tab, projectId = null) {
  const hash = tab === "project" && projectId ? `#project/${encodeURIComponent(projectId)}` : `#${tab}`;
  if (location.hash !== hash) {
    history.pushState({ tab, projectId }, "", hash);
  }
}

function navigateTab(target, push = true) {
  state.tab = target;
  if (push) pushRoute(target);
  window.scrollTo({ top: 0, behavior: "instant" });
  render();
  if (target === "visuals" && !state.visuals.items.length) fetchVisuals(false);
}

window.addEventListener("popstate", (e) => {
  if (state.lightbox) { state.lightbox = null; renderLightbox(); return; }
  if (state.modal) { state.modal = null; renderModal(); return; }
  const st = e.state;
  if (st?.tab === "project" && st.projectId) {
    openProject(st.projectId, null, false, false);
    return;
  }
  const hash = location.hash.replace(/^#/, "");
  if (hash.startsWith("project/")) {
    openProject(decodeURIComponent(hash.slice(8)), null, false, false);
    return;
  }
  const valid = new Set(["home", "work", "personal", "visuals", "health"]);
  navigateTab(valid.has(st?.tab) ? st.tab : (valid.has(hash) ? hash : "home"), false);
});

// ---------- API Actions ----------
function isUserTyping() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(el.isContentEditable);
}

async function fetchOverview(force = false, { background = false } = {}) {
  try {
    const res = await fetch(`/api/overview${force ? "?refresh=1" : ""}`, { cache: "no-store" });
    const data = await res.json();
    state.overview = data;
    state.loading = false;
    if (background) {
      renderTopbar();
      if (state.tab === "project" || state.tab === "visuals" || isUserTyping()) return;
      const scrollSnaps = [...$main.querySelectorAll(".home-portal-list, .todo-log-groups, .health-scroll-log")].map((el) => el.scrollTop);
      renderMain();
      [...$main.querySelectorAll(".home-portal-list, .todo-log-groups, .health-scroll-log")].forEach((el, idx) => {
        if (scrollSnaps[idx] != null) el.scrollTop = scrollSnaps[idx];
      });
      return;
    }
    render();
  } catch {
    state.loading = false;
    if (!background) render();
  }
}

async function fetchVisuals(force = false, append = false) {
  const v = state.visuals;
  v.loading = true;
  if (!append) renderMain();
  const qs = new URLSearchParams({
    projectId: v.projectId,
    engine: v.engine,
    kind: v.kind,
    pinned: v.pinnedOnly ? "1" : "0",
    limit: String(v.limit),
    offset: append ? String(v.items.length) : "0",
  });
  if (force) qs.set("refresh", "1");
  try {
    const res = await fetch(`/api/media/list?${qs}`, { cache: "no-store" });
    const data = await res.json();
    v.total = data.total || 0;
    v.items = append ? [...v.items, ...(data.items || [])] : (data.items || []);
  } finally {
    v.loading = false;
    renderMain();
  }
}

async function openProject(projectId, chatId = null, force = false, push = true) {
  if (state.tab !== "project") state.prevTab = state.tab;
  state.tab = "project";
  if (push) pushRoute("project", projectId);
  state.project.id = projectId;
  state.project.chatId = chatId;
  state.project.loading = true;
  if (state.project.data?.project?.id !== projectId) {
    state.project.data = null;
    state.composer = { text: "", attachments: [] };
  }
  render();
  window.scrollTo({ top: 0, behavior: "instant" });

  const qs = new URLSearchParams();
  if (chatId) qs.set("chatId", chatId);
  if (force) qs.set("refresh", "1");
  try {
    const res = await fetch(`/api/project/${encodeURIComponent(projectId)}/brief${qs.toString() ? `?${qs}` : ""}`, { cache: "no-store" });
    const data = await res.json();
    if (state.project.id === projectId) {
      state.project.data = data;
      state.project.chatId = data?.brief?.selectedChatId || chatId;
      state.project.activeJob = data.activeJob || null;
      state.project.loading = false;
      if (state.project.activeJob?.status === "running") startJobPoll(state.project.activeJob.id);
      renderMain();
    }
  } catch {
    state.project.loading = false;
    renderMain();
  }
}

function startJobPoll(jobId) {
  clearInterval(state.project.pollTimer);
  state.project.pollTimer = setInterval(async () => {
    try {
      const res = await fetch(`/api/codex-job/${encodeURIComponent(jobId)}`, { cache: "no-store" });
      const d = await res.json();
      if (!d.ok || !d.job) { clearInterval(state.project.pollTimer); return; }
      state.project.activeJob = d.job;
      if (d.job.status !== "running") {
        clearInterval(state.project.pollTimer);
        state.project.pollTimer = null;
        showToast(d.job.status === "done" ? "Codex finished — refreshing visuals & chat" : `Codex error: ${d.job.error}`);
        if (state.tab === "project" && state.project.id === d.job.projectId) {
          openProject(d.job.projectId, state.project.chatId, true);
        }
        fetchOverview(true);
      } else if (state.tab === "project") {
        const banner = document.getElementById("codex-job-banner");
        if (banner) banner.textContent = `● Codex running: ${d.job.statusLine}`;
      }
    } catch {}
  }, 2000);
}

async function sendCodexFollowUp() {
  const pid = state.project.id;
  const prompt = state.composer.text.trim();
  if (!pid || !prompt) { showToast("Type a follow-up prompt first"); return; }
  const payload = {
    prompt,
    chatId: state.project.chatId,
    images: state.composer.attachments.map((a) => (a.mediaId ? { mediaId: a.mediaId } : { dataUrl: a.dataUrl, name: a.name })),
  };
  try {
    const res = await fetch(`/api/project/${encodeURIComponent(pid)}/codex-followup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!d.ok) { showToast(d.error || "Could not send to Codex"); return; }
    state.composer = { text: "", attachments: [] };
    state.project.activeJob = d.job;
    showToast("Sent to ChatGPT Codex!");
    renderMain();
    startJobPoll(d.job.id);
  } catch {
    showToast("Failed to reach Codex runner");
  }
}

async function desktopOpen(payload) {
  try {
    const res = await fetch("/api/desktop/open", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast(d.usedFallback ? `Subfolder cleaned up — opened ${d.openedPath}` : (payload.toast || "Opening on PC…"));
    } else {
      showToast(d.error || "Target path not found on PC");
    }
  } catch {
    showToast("Could not reach desktop launcher");
  }
}

async function openRamModal() {
  state.modal = { type: "ram", data: null, loading: true, tab: "node", killing: null };
  renderModal();
  try {
    const res = await fetch("/api/ram?full=1", { cache: "no-store" });
    const d = await res.json();
    if (state.modal?.type === "ram") {
      state.modal.data = d;
      state.modal.loading = false;
      if (state.overview) state.overview.ram = { totalGb: d.totalGb, usedGb: d.usedGb, freeGb: d.freeGb, pct: d.pct, level: d.level };
      renderTopbar();
      renderModal();
    }
  } catch {
    if (state.modal?.type === "ram") { state.modal.loading = false; renderModal(); }
  }
}

async function openHealthSettingsModal() {
  state.modal = { type: "health-settings", loading: true, saving: false, form: null };
  renderModal();
  try {
    const res = await fetch("/api/settings/health", { cache: "no-store" });
    const d = await res.json();
    if (state.modal?.type === "health-settings") {
      state.modal.loading = false;
      state.modal.form = d;
      renderModal();
    }
  } catch {
    if (state.modal?.type === "health-settings") { state.modal.loading = false; renderModal(); }
  }
}

async function killRamTargets({ pids = null, allStaleDev = false, label = "Node servers" }) {
  if (!state.modal || state.modal.type !== "ram") return;
  state.modal.killing = allStaleDev ? "__all__" : label;
  renderModal();
  try {
    const res = await fetch("/api/ram/kill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(allStaleDev ? { allStaleDev: true } : { pids }),
    });
    const d = await res.json();
    if (d.ok && d.report) {
      state.modal.data = d.report;
      if (state.overview) state.overview.ram = d.report;
      showToast(`Stopped ${d.killed} proc${d.killed === 1 ? "" : "s"}${d.freedGb > 0 ? ` · Freed ~${d.freedGb} GB` : ""}`);
      renderTopbar();
    }
  } finally {
    if (state.modal?.type === "ram") { state.modal.killing = null; renderModal(); }
  }
}

async function copyImageToClipboard(url) {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext("2d").drawImage(img, 0, 0);
    const blob = await new Promise((res) => c.toBlob(res, "image/png"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    showToast("Copied image — Ctrl+V into Photoshop, PureRef, or AI");
  } catch {
    showToast("Right-click image → Copy image");
  }
}

async function toggleVisualPin(mediaId) {
  const res = await fetch("/api/media/pin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: mediaId }),
  });
  const d = await res.json();
  if (!d.ok) return;
  const apply = (arr) => (arr || []).forEach((it) => { if (it.id === mediaId) it.pinned = d.pinned; });
  apply(state.visuals.items);
  apply(state.overview?.recentVisuals);
  apply(state.project.data?.visuals);
  if (state.lightbox?.mode === "single") apply(state.lightbox.list);
  showToast(d.pinned ? "Pinned to Favorites ★" : "Unpinned");
  renderMain();
  renderLightbox();
}

async function setProjectCoverFromMedia(projectId, mediaId) {
  if (!projectId) { showToast("No project linked to this visual"); return; }
  const res = await fetch(`/api/project/${encodeURIComponent(projectId)}/cover`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mediaId }),
  });
  const d = await res.json();
  if (d.ok) {
    showToast("Updated project cover thumbnail!");
    fetchOverview(true);
  }
}

// ---------- UI Components ----------
function renderThumb(p, cls = "") {
  if (p.coverUrl) {
    return `<div class="proj-thumb ${cls}" style="border-color:${esc(p.color || "#444")}66"><img src="${esc(p.coverUrl)}" alt="" loading="lazy"/></div>`;
  }
  return `<div class="proj-thumb ${cls}" style="background:${esc(p.color || "#0a84ff")}">${esc((p.name || "?")[0].toUpperCase())}</div>`;
}

function renderShortcuts(p) {
  const list = (p?.shortcuts || []).filter((s) => s && (s.url || (s.folder && isLocalDesktop())));
  if (!list.length) return "";
  return `
    <div class="shortcut-row">
      ${list.map((s) => s.url
        ? `<a class="shortcut-pill" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">${esc(s.label)} ${ICONS.ext}</a>`
        : `<button type="button" class="shortcut-pill" data-desktop-folder="${esc(s.folder)}" title="${esc(s.folder)}">${ICONS.folder} ${esc(s.label)}</button>`
      ).join("")}
    </div>
  `;
}

function renderMediaTile(m, listSource, idx) {
  const inCompare = state.comparePair.some((x) => x.id === m.id);
  return `
    <div class="media-tile ${inCompare ? "selected-compare" : ""}" data-media-click="${esc(m.id)}" data-media-src="${esc(listSource)}" data-media-idx="${idx}">
      <div class="media-thumb-box">
        ${m.kind === "video"
          ? `<video src="${esc(m.url)}" muted loop playsinline preload="metadata"></video>`
          : `<img src="${esc(m.url)}" alt="${esc(m.name)}" loading="lazy" decoding="async"/>`}
        <div class="media-overlay-top">
          <span class="media-chip" style="border-color:${esc(m.projectColor || "#555")}66">${esc(m.projectName)} · ${esc(m.sourceTag)}</span>
          <button class="pin-btn ${m.pinned ? "pinned" : ""}" data-pin-media="${esc(m.id)}" title="${m.pinned ? "Unpin" : "Pin favorite"}">${m.pinned ? "★" : "☆"}</button>
        </div>
      </div>
      <div class="media-foot">
        <span class="media-title">${esc(m.name)}</span>
        <span class="media-time">${relTime(m.mtimeIso)}</span>
      </div>
    </div>
  `;
}

// ---------- Views ----------
function renderHomeView() {
  const ov = state.overview;
  if (!ov) return `<div style="padding:48px;text-align:center;color:var(--muted)">Loading Studio Hub…</div>`;

  const projects = ov.projects || [];
  const workVis = projects.filter((p) => p.category === "work" && !p.hidden);
  const workAct = workVis.filter((p) => p.status !== "Finished" && p.status !== "Paused");
  const workPaused = workVis.filter((p) => p.status === "Paused");
  const workFin = workVis.filter((p) => p.status === "Finished");
  const persVis = projects.filter((p) => p.category === "personal" && !p.hidden);
  const persAct = persVis.filter((p) => p.status !== "Finished" && p.status !== "Paused");
  const persPaused = persVis.filter((p) => p.status === "Paused");
  const persFin = persVis.filter((p) => p.status === "Finished");

  const u = ov.usage || {};
  const codexW = u.codex?.weekly, agyW = u.antigravity?.weekly, agy5 = u.antigravity?.shortWindow;
  const h = ov.health || {}, oura = h.oura || {}, cyc = h.cycling || {}, lift = h.lifting || {}, cad = h.cadence || {};
  const m = ov.macros || {}, mg = m.goals || { calories: 2200, protein: 170, carbs: 230, fat: 65 }, mt = m.totals || { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const rhrAlert = Boolean(oura.rhrAlertActive) || (oura.rhr != null && oura.rhr >= (oura.rhrAlertBpm || 55));

  const rideGoal = Number(cyc.goalHours || 5), rideDone = Number(cyc.hoursThisWeek || 0), rideLeft = Math.max(0, Number(cyc.hoursLeft ?? (rideGoal - rideDone))), ridePct = Math.min(100, Math.round(cyc.pctComplete ?? (rideDone / rideGoal) * 100));
  const liftGoal = Number(lift.goalCount || 3), liftDone = Number(lift.thisWeekCount ?? cad.lifting?.thisWeekCount ?? 0), liftLeft = Math.max(0, liftGoal - liftDone), liftPct = Math.min(100, Math.round((liftDone / Math.max(1, liftGoal)) * 100));
  const rideCol = cyclingColor(ridePct), liftCol = cyclingColor(liftPct);

  const allTodos = ov.todos || [];
  const workOpenTodos = allTodos.filter((t) => t.category === "work" && !t.done).length;

  const renderPortal = (cat, title, color, actList, pausedList, finList, todoCount) => `
    <div class="portal-card ${cat}" style="padding:12px 14px;gap:8px">
      <div class="portal-head" data-nav-tab="${cat}">
        <div style="display:flex;align-items:center;gap:9px">
          <div class="portal-squircle" style="width:32px;height:32px;border-radius:9px;background:${color}">${cat === "work" ? ICONS.work : ICONS.personal}</div>
          <span style="font-size:17px;font-weight:700">${title}</span>
          ${todoCount > 0 ? `<span class="badge badge-tag">${todoCount} to-do</span>` : ""}
        </div>
        <span class="section-link" style="font-size:12px">Open →</span>
      </div>
      <div class="home-portal-list">
        ${actList.length ? actList.map((p) => `
          <div class="proj-row" style="padding:5px 9px" data-open-project="${esc(p.id)}">
            ${renderThumb(p, "sm")}
            <span class="proj-row-name" style="font-size:13px">${esc(p.name)}</span>
            ${p.mediaCount > 0 ? `<span class="badge badge-tag">${p.mediaCount}</span>` : ""}
            <span class="badge ${statusClass(p.status)}">${esc(p.status)}</span>
            <button class="icon-mini row-pause-btn" style="width:24px;height:24px" data-toggle-pause="${esc(p.id)}" data-cur-status="${esc(p.status)}" title="Pause project (remove from Home)">${ICONS.pause}</button>
            ${isLocalDesktop() && p.folder ? `<button class="icon-mini" style="width:24px;height:24px" data-desktop-folder="${esc(p.folder)}" title="Open Folder">${ICONS.folder}</button>` : ""}
          </div>
        `).join("") : `<div style="padding:10px 4px;font-size:12.5px;color:var(--muted)">No active ${title.toLowerCase()} projects right now.</div>`}
      </div>
      ${(pausedList.length || finList.length) ? `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:1px">
          ${pausedList.length ? `
            <div style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap">
              <button type="button" style="font-size:9.5px;font-weight:700;color:#ffb340" data-jump-paused="${cat}" title="View all paused projects">⏸ PAUSED</button>
              ${pausedList.slice(0, 3).map((pp) => `<button class="badge badge-paused" data-open-project="${esc(pp.id)}" title="Open paused project">${esc(pp.name)}</button>`).join("")}
              ${pausedList.length > 3 ? `<button class="badge badge-paused" data-jump-paused="${cat}">+${pausedList.length - 3} more</button>` : ""}
            </div>
          ` : ""}
          ${finList.length ? `
            <div style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap">
              <span style="font-size:9.5px;font-weight:700;color:#6ee7b7">✓ FINISHED</span>
              ${finList.map((fp) => `<button class="badge badge-finished" data-open-project="${esc(fp.id)}">${esc(fp.name)}</button>`).join("")}
            </div>
          ` : ""}
        </div>
      ` : ""}
    </div>
  `;

  const cadMini = (lbl, item, c) => {
    const d = item?.daysAgo;
    const txt = d == null ? "—" : d === 0 ? "Today" : d === 1 ? "1d" : `${d}d`;
    const fresh = d != null && d <= 4;
    return `<span class="cadence-mini"><span class="dot" style="width:5px;height:5px;background:${fresh ? c : "#555a6a"}"></span>${lbl} <strong style="color:${fresh ? "var(--text)" : "var(--muted)"}">${txt}</strong></span>`;
  };
  const recentMeals = (m.entries || []).slice(-2).reverse();

  return `
    <!-- Single-line compact greeting row -->
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
      <div style="display:flex;align-items:baseline;gap:10px">
        <span style="font-size:21px;font-weight:700;letter-spacing:-0.02em">${esc(greeting())}</span>
        <span class="kicker">${esc(formattedDate())}</span>
      </div>
      ${isLocalDesktop() ? `
        <div style="display:flex;gap:7px">
          <button class="btn sm codex" style="height:27px" data-desktop-app="chatgpt">ChatGPT ${ICONS.ext}</button>
          <button class="btn sm agy" style="height:27px" data-desktop-app="antigravity">Antigravity ${ICONS.ext}</button>
        </div>
      ` : ""}
    </div>

    <!-- AI Quotas 50/50 Strip -->
    <div class="grid-2" style="gap:12px">
      <div class="card" style="padding:10px 14px;gap:6px;border-color:rgba(16,163,127,0.32)">
        <div class="section-head">
          <span class="section-title" style="font-size:12.5px"><span class="dot" style="background:#10a37f"></span>ChatGPT · Codex <span class="badge badge-active">LIVE</span></span>
          <span style="font-size:12.5px;font-weight:700;color:${gaugeColor(codexW?.leftPercent)}">${codexW ? `${Math.round(codexW.leftPercent)}% left` : "—"} <span style="font-size:10.5px;color:var(--muted);font-weight:500">${codexW?.resetsAt ? `· ${fmtReset(codexW.resetsAt)}` : ""}</span></span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${codexW?.leftPercent ?? 0}%;background:${gaugeColor(codexW?.leftPercent)}"></div></div>
      </div>

      <div class="card" style="padding:10px 14px;gap:5px;border-color:rgba(125,95,255,0.32)">
        <div class="section-head">
          <span class="section-title" style="font-size:12.5px"><span class="dot" style="background:#7d5fff"></span>Antigravity <span class="badge badge-active">LIVE</span></span>
          <span style="font-size:12px;font-weight:700;color:${gaugeColor(agyW?.leftPercent)}">WK ${agyW ? `${Math.round(agyW.leftPercent)}%` : "—"} <span style="color:var(--muted);font-weight:500">${agyW?.resetsAt ? fmtReset(agyW.resetsAt) : ""}</span> · <span style="color:${gaugeColor(agy5?.leftPercent)}">5H ${agy5 ? `${Math.round(agy5.leftPercent)}%` : "—"}</span> <span style="color:var(--muted);font-weight:500">${agy5?.resetsAt ? fmtReset(agy5.resetsAt) : ""}</span></span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${agyW?.leftPercent ?? 0}%;background:${gaugeColor(agyW?.leftPercent)}"></div></div>
        ${agy5 ? `<div class="bar-track" style="height:4px"><div class="bar-fill" style="width:${agy5.leftPercent}%;background:${gaugeColor(agy5.leftPercent)}"></div></div>` : ""}
      </div>
    </div>

    <!-- 50/50 Work | Personal -->
    <div class="home-portals">
      ${renderPortal("work", "Work", "#0a84ff", workAct, workPaused, workFin, workOpenTodos)}
      ${renderPortal("personal", "Personal", "#30d158", persAct, persPaused, persFin, 0)}
    </div>

    <!-- Life & Health Overview Strip (Oura | Riding | Lifting | Cadence) -->
    <div class="card ${rhrAlert ? "alert-red" : ""}" style="padding:10px 14px;gap:8px;cursor:pointer;border-color:${rhrAlert ? "#ff453a" : "rgba(255,55,95,0.32)"}" data-nav-tab="health">
      <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:9px;min-width:210px">
          <div class="portal-squircle" style="width:30px;height:30px;border-radius:9px;background:${rhrAlert ? "#ff453a" : "#ff375f"}">${ICONS.health}</div>
          <div>
            <div style="display:flex;align-items:center;gap:5px;font-size:12.5px">
              <strong>Oura</strong>
              ${oura.readiness ? `<span class="badge badge-active">R${oura.readiness}</span>` : ""}
              <strong style="color:#4ce373">${fmtHours(oura.sleepHours)}</strong>
              <span style="color:${rhrAlert ? "#ff6961" : "var(--text-2)"};font-weight:700">${oura.rhr ?? "—"} bpm</span>
            </div>
            <div style="font-size:11px;color:var(--muted)">${fmtNum(oura.steps)} steps · Deep ${fmtHours(oura.deepHours)} · REM ${fmtHours(oura.remHours)}</div>
          </div>
        </div>

        <div style="flex:1;min-width:160px;display:flex;flex-direction:column;gap:5px">
          <div style="display:flex;justify-content:space-between;font-size:11.5px"><span><strong>Riding</strong> ${rideDone.toFixed(1)}/${rideGoal}h</span><strong style="color:${rideCol}">${rideLeft <= 0.05 ? "✓ Done" : `${rideLeft.toFixed(1)}h left`}</strong></div>
          <div class="bar-track"><div class="bar-fill" style="width:${ridePct}%;background:${rideCol}"></div></div>
        </div>

        <div style="width:150px;display:flex;flex-direction:column;gap:5px">
          <div style="display:flex;justify-content:space-between;font-size:11.5px"><span><strong>Lifting</strong> ${liftDone}/${liftGoal}</span><strong style="color:${liftCol}">${liftLeft <= 0 ? "✓ Done" : `${liftLeft} left`}</strong></div>
          <div class="bar-track"><div class="bar-fill" style="width:${liftPct}%;background:${liftCol}"></div></div>
        </div>

        <div style="display:flex;gap:5px;flex-wrap:wrap">
          ${cadMini("Lifted", cad.lifting, "#ff9f0a")}
          ${cadMini("Rode", cad.cycling, "#0a84ff")}
          ${cadMini("Surfed", cad.surfing, "#32ade6")}
          ${cadMini("Swam", cad.swimming, "#5e5ce6")}
        </div>
      </div>
    </div>

    <!-- Today's Macros Compact Row -->
    <div class="card" style="padding:10px 14px;gap:7px;border-color:rgba(48,209,88,0.28);cursor:pointer" data-nav-tab="health">
      <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
        <div style="min-width:170px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px">
            <strong><span style="color:#30d158">●</span> Today's Macros</strong>
            <span style="font-weight:700;color:${mt.calories > mg.calories ? "#ff6961" : "#4ce373"}">${mt.calories > mg.calories ? `${fmtNum(mt.calories - mg.calories)} over` : `${fmtNum(mg.calories - mt.calories)} left`}</span>
          </div>
          <div style="margin:2px 0 4px"><strong style="font-size:17px">${fmtNum(mt.calories)}</strong> <span style="font-size:11px;color:var(--muted)">/ ${fmtNum(mg.calories)} kcal</span></div>
          <div class="bar-track" style="height:4px"><div class="bar-fill" style="width:${Math.min(100, Math.round((mt.calories / Math.max(1, mg.calories)) * 100))}%;background:${mt.calories > mg.calories ? "#ff453a" : "#30d158"}"></div></div>
        </div>

        <div style="flex:1;min-width:240px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px">
          ${[["Protein", mt.protein, mg.protein, "#30d158"], ["Carbs", mt.carbs, mg.carbs, "#0a84ff"], ["Fat", mt.fat, mg.fat, "#ff9f0a"]].map(([l, v, g, c]) => `
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px"><span style="color:var(--muted)">${l}</span><strong>${Math.round(v)}/${g}g</strong></div>
              <div class="bar-track" style="height:4px"><div class="bar-fill" style="width:${Math.min(100, Math.round((v / Math.max(1, g)) * 100))}%;background:${v > g ? "#ff453a" : c}"></div></div>
            </div>
          `).join("")}
        </div>

        <div style="min-width:200px;max-width:300px;display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--text-2)">
          ${recentMeals.length ? recentMeals.map((me) => `<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">• ${esc(me.meal)} <span style="color:var(--muted)">${me.protein}P·${me.calories}</span></div>`).join("") : `<div style="color:var(--muted)">No meals logged for today yet</div>`}
        </div>
      </div>
    </div>
  `;
}

function renderTodoLogGroupsHtml(category) {
  const ov = state.overview;
  if (!ov) return "";
  const ui = state.todoUi[category] || { view: "active", search: "", dateFilter: "all", pickDate: "" };
  const projectsById = new Map((ov.projects || []).map((p) => [p.id, p]));
  const doneItems = (ov.todos || [])
    .filter((t) => t.category === category && t.done)
    .sort((a, b) => String(b.completedAt || "").localeCompare(String(a.completedAt || "")));

  const today = localTodayIso();
  const q = (ui.search || "").trim().toLowerCase();
  const nowMs = Date.now();

  const filtered = doneItems.filter((t) => {
    const dIso = t.completedDate || (t.completedAt ? t.completedAt.slice(0, 10) : "");
    if (ui.pickDate && dIso !== ui.pickDate) return false;
    if (!ui.pickDate && ui.dateFilter === "today" && dIso !== today) return false;
    if (!ui.pickDate && (ui.dateFilter === "7d" || ui.dateFilter === "30d")) {
      const days = ui.dateFilter === "7d" ? 7 : 30;
      const tMs = Date.parse(t.completedAt || `${dIso}T12:00:00`);
      if (Number.isFinite(tMs) && nowMs - tMs > days * 86400000) return false;
    }
    if (q) {
      const pName = t.projectId ? (projectsById.get(t.projectId)?.name || "") : "";
      if (!`${t.text} ${pName} ${dIso} ${fmtLogDateHeader(dIso)}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    return `<div style="padding:18px;text-align:center;color:var(--muted);font-size:12.5px">${doneItems.length ? "No completed tasks match that filter." : "Completed tasks will appear here with their exact finish date and time."}</div>`;
  }

  const groups = new Map();
  for (const it of filtered) {
    const key = it.completedDate || (it.completedAt ? it.completedAt.slice(0, 10) : "Undated");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }

  return [...groups.entries()].map(([dateKey, items]) => `
    <div class="todo-date-group">
      <div class="todo-date-head">
        <span>${esc(fmtLogDateHeader(dateKey))}</span>
        <span style="color:#4ce373">${items.length} done</span>
      </div>
      ${items.map((t) => {
        const proj = t.projectId ? projectsById.get(t.projectId) : null;
        return `
          <div class="todo-row done">
            <button type="button" class="check-box" data-todo-toggle="${esc(t.id)}" title="Reopen task">✓</button>
            <div class="todo-main">
              <span class="todo-text">${esc(t.text)}</span>
              ${proj ? `<button type="button" class="badge badge-tag" style="cursor:pointer" data-open-project="${esc(proj.id)}">${esc(proj.name)}</button>` : ""}
            </div>
            <div class="todo-meta">
              <span style="color:#4ce373;font-weight:600">${esc(fmtClockTime(t.completedAt))}</span>
              <button type="button" class="icon-mini" style="width:24px;height:24px" data-todo-del="${esc(t.id)}" title="Delete from log">✕</button>
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `).join("");
}

function renderTodoSection(category) {
  const ov = state.overview;
  if (!ov) return "";
  const isPersonal = category === "personal";
  const accent = isPersonal ? "#30d158" : "#0a84ff";
  const ui = state.todoUi[category] || { view: "active", search: "", dateFilter: "all", pickDate: "" };
  const allCat = (ov.todos || []).filter((t) => t.category === category);
  const openItems = allCat.filter((t) => !t.done);
  const doneItems = allCat.filter((t) => t.done).sort((a, b) => String(b.completedAt || "").localeCompare(String(a.completedAt || "")));
  const today = localTodayIso();
  const doneToday = doneItems.filter((t) => (t.completedDate || "") === today);
  const projects = (ov.projects || []).filter((p) => p.category === category && !p.hidden && p.status !== "Finished" && p.status !== "Paused");
  const projectsById = new Map((ov.projects || []).map((p) => [p.id, p]));

  return `
    <div class="todo-card ${category}">
      <div class="section-head" style="flex-wrap:wrap">
        <span class="section-title">
          <span class="dot" style="background:${accent}"></span>
          ${isPersonal ? "Personal" : "Work"} To-Do
          <span class="badge ${isPersonal ? "badge-active" : "badge-building"}">${openItems.length} open</span>
          ${doneItems.length ? `<span class="badge badge-tag">${doneItems.length} logged</span>` : ""}
        </span>
        <div class="filter-pills">
          <button type="button" class="pill sm-pill ${ui.view === "active" ? "active" : ""}" data-todo-view="active" data-todo-cat="${category}">To-Do (${openItems.length})</button>
          <button type="button" class="pill sm-pill ${ui.view === "log" ? "active" : ""}" data-todo-view="log" data-todo-cat="${category}">Completed Log (${doneItems.length})</button>
        </div>
      </div>

      ${ui.view === "active" ? `
        <form class="todo-add-form" data-todo-add="${category}">
          <input class="search-box todo-input" id="todo-inp-${category}" placeholder="Add a ${isPersonal ? "personal" : "work"} task…" autocomplete="off" />
          <select class="select-box todo-proj-select" id="todo-proj-${category}">
            <option value="">No project</option>
            ${projects.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}
          </select>
          <button class="btn sm ${isPersonal ? "agy" : "primary"}" type="submit">+ Add</button>
        </form>

        ${openItems.length ? `
          <div class="todo-list">
            ${openItems.map((t) => {
              const proj = t.projectId ? projectsById.get(t.projectId) : null;
              return `
                <div class="todo-row">
                  <button type="button" class="check-box" data-todo-toggle="${esc(t.id)}" title="Mark finished & log date"></button>
                  <div class="todo-main">
                    <span class="todo-text">${esc(t.text)}</span>
                    ${proj ? `<button type="button" class="badge badge-tag" style="cursor:pointer" data-open-project="${esc(proj.id)}">${esc(proj.name)}</button>` : ""}
                  </div>
                  <div class="todo-meta">
                    <span>${t.createdDate ? fmtShortDate(t.createdDate) : relTime(t.createdAt)}</span>
                    <button type="button" class="icon-mini" style="width:24px;height:24px" data-todo-del="${esc(t.id)}" title="Delete">✕</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        ` : `<div style="font-size:12.5px;color:var(--muted);padding:4px 2px">No open ${category} tasks — add one above.</div>`}

        ${doneToday.length ? `
          <div class="todo-today-strip">
            <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
              ✓ Finished today (${doneToday.length}): ${doneToday.slice(0, 2).map((d) => esc(d.text)).join(" · ")}
            </span>
            <button type="button" class="section-link" style="font-size:11.5px;color:#4ce373" data-todo-view="log" data-todo-cat="${category}">View Log →</button>
          </div>
        ` : ""}
      ` : `
        <div class="todo-log-toolbar">
          <input class="search-box todo-log-search" id="todo-log-search-${category}" data-todo-log-search="${category}" type="search" placeholder="Search completed ${category} tasks or date…" value="${esc(ui.search)}" />
          <div class="filter-pills">
            ${[["all", "All"], ["today", "Today"], ["7d", "7d"], ["30d", "30d"]].map(([k, lbl]) => `
              <button type="button" class="pill sm-pill ${!ui.pickDate && ui.dateFilter === k ? "active" : ""}" data-todo-date-filter="${k}" data-todo-cat="${category}">${lbl}</button>
            `).join("")}
            <input class="select-box todo-date-pick" type="date" data-todo-date-pick="${category}" value="${esc(ui.pickDate)}" title="Filter by exact finish date" />
            ${ui.pickDate ? `<button type="button" class="btn sm" style="height:30px" data-todo-clear-date="${category}">Clear</button>` : ""}
          </div>
        </div>
        <div class="todo-log-groups" id="todo-log-body-${category}">
          ${renderTodoLogGroupsHtml(category)}
        </div>
      `}
    </div>
  `;
}

function renderProjectsGridHtml(category) {
  const ov = state.overview;
  if (!ov) return "";
  const isPersonal = category === "personal";
  const all = (ov.projects || []).filter((p) => p.category === category);
  const activeFilter = isPersonal ? state.personalFilter : state.workFilter;
  const q = state.searchQuery.trim().toLowerCase();
  const filtered = all.filter((p) => {
    if (q && !`${p.name} ${p.note} ${p.tag}`.toLowerCase().includes(q)) return false;
    if (activeFilter === "Hidden") return Boolean(p.hidden);
    if (p.hidden) return false;
    if (activeFilter === "Finished") return p.status === "Finished";
    if (p.status === "Finished") return false;
    if (activeFilter === "Paused") return p.status === "Paused";
    if (p.status === "Paused") return false;
    if (activeFilter === "All") return true;
    return p.status === activeFilter;
  });
  return filtered.length ? filtered.map((p) => {
    const isPaused = p.status === "Paused";
    return `
    <div class="proj-grid-card ${isPaused ? "is-paused" : ""}" data-open-project="${esc(p.id)}">
      ${p.coverUrl ? `
        <div class="proj-card-preview">
          <img src="${esc(p.coverUrl)}" alt="${esc(p.name)}" loading="lazy"/>
          ${p.mediaCount > 0 ? `<span class="proj-card-preview-badge">${p.mediaCount} visuals</span>` : ""}
        </div>
      ` : ""}
      <div style="display:flex;align-items:center;gap:10px">
        ${!p.coverUrl ? renderThumb(p) : ""}
        <div style="flex:1;min-width:0">
          <div style="font-size:15.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</div>
          <div style="display:flex;gap:5px;margin-top:3px;flex-wrap:wrap">
            <span class="badge badge-tag">${esc(p.tag || "")}</span>
            <span class="badge ${statusClass(p.status)}">${esc(p.status)}</span>
            ${p.lastUpdatedIso ? `<span style="font-size:11px;color:var(--muted)">${relTime(p.lastUpdatedIso)}</span>` : ""}
          </div>
        </div>
      </div>
      <div class="proj-snippet">${esc(p.latestSnippet || p.note || "")}</div>
      ${renderShortcuts(p)}
      <div class="proj-card-actions">
        <button class="btn sm ${isPersonal ? "agy" : "codex"}" style="flex:1" data-open-project="${esc(p.id)}">Open & Visuals</button>
        ${isLocalDesktop() && p.folder ? `<button class="icon-mini" data-desktop-folder="${esc(p.folder)}" title="Open Folder">${ICONS.folder}</button>` : ""}
        <button class="icon-mini" data-rename-project="${esc(p.id)}" data-cur-name="${esc(p.name)}" title="Rename Project / Chat">${ICONS.edit}</button>
        <button class="icon-mini ${isPaused ? "paused-on" : ""}" data-toggle-pause="${esc(p.id)}" data-cur-status="${esc(p.status)}" title="${isPaused ? "Resume Active (show on Home)" : "Pause / Set Inactive (remove from Home)"}">${isPaused ? ICONS.play : ICONS.pause}</button>
        <button class="icon-mini" data-swap-project="${esc(p.id)}" title="Move to ${isPersonal ? "Work" : "Personal"}">${ICONS.swap}</button>
        <button class="icon-mini ${p.status === "Finished" ? "active" : ""}" data-toggle-finish="${esc(p.id)}" data-cur-status="${esc(p.status)}" title="${p.status === "Finished" ? "Reopen" : "Mark Finished"}">✓</button>
        <button class="icon-mini ${p.hidden ? "active" : ""}" data-toggle-hidden="${esc(p.id)}" data-next-hidden="${p.hidden ? "0" : "1"}" title="${p.hidden ? "Unhide" : "Hide"}">${p.hidden ? ICONS.eye : ICONS.eyeOff}</button>
      </div>
    </div>
  `;
  }).join("") : `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--muted);padding:36px">No projects in ${activeFilter === "All" ? "Active Work" : activeFilter}.</div>`;
}

function renderProjectsBoard(category) {
  const ov = state.overview;
  if (!ov) return `<div style="padding:48px;text-align:center;color:var(--muted)">Loading…</div>`;
  const isPersonal = category === "personal";
  const all = (ov.projects || []).filter((p) => p.category === category);
  const visible = all.filter((p) => !p.hidden);
  const curCount = visible.filter((p) => p.status !== "Finished" && p.status !== "Paused").length;
  const pausedCount = visible.filter((p) => p.status === "Paused").length;
  const finCount = visible.filter((p) => p.status === "Finished").length;
  const hidCount = all.filter((p) => Boolean(p.hidden)).length;
  const activeFilter = isPersonal ? state.personalFilter : state.workFilter;

  let stratHtml = "";
  if (isPersonal && ov.strategy) {
    const st = ov.strategy;
    const months = st.months || [];
    const curM = months.find((m) => m.id === st.activeMonthId) || months[0];
    const focusItems = st.currentFocus?.items || [];
    const totalSub = focusItems.reduce((acc, fi) => acc + (fi.microTasks?.length || 0), 0);
    const doneSub = focusItems.reduce((acc, fi) => acc + (fi.microTasks || []).filter((x) => x.done).length, 0);

    const isFocusCollapsed = (fi) => {
      if (Object.prototype.hasOwnProperty.call(state.collapsedFocus, fi.id)) {
        return Boolean(state.collapsedFocus[fi.id]);
      }
      const mt = fi.microTasks || [];
      return mt.length > 0 && mt.every((x) => x.done);
    };

    const colA = [], colB = [];
    let hA = 0, hB = 0;
    for (const fi of focusItems) {
      const collapsed = isFocusCollapsed(fi);
      const cardSpan = collapsed ? 3 : (fi.microTasks?.length || 0) + 3;
      if (hA <= hB) { colA.push(fi); hA += cardSpan; }
      else { colB.push(fi); hB += cardSpan; }
    }

    const renderFocusCard = (fi) => {
      const mt = fi.microTasks || [];
      const doneC = mt.filter((x) => x.done).length;
      const pct = mt.length ? Math.round((doneC / mt.length) * 100) : (fi.done ? 100 : 0);
      const collapsed = isFocusCollapsed(fi);
      return `
        <div class="focus-card ${fi.done ? "done" : ""} ${collapsed ? "collapsed" : ""}">
          <div class="focus-head-row" data-toggle-collapse-focus="${esc(fi.id)}" title="${collapsed ? "Click to expand subtasks" : "Click to minimize subtasks"}">
            <span class="focus-text">${esc(fi.text)}</span>
            <div class="focus-head-right">
              <span style="font-size:11.5px;font-weight:700;color:${pct >= 100 ? "#4ce373" : "#bda8ff"};white-space:nowrap">${doneC}/${mt.length}${pct >= 100 ? " ✓" : ""}</span>
              <button type="button" class="focus-detail-btn" data-open-focus="${esc(fi.id)}" title="Open full notes & details">Notes</button>
              <button type="button" class="focus-chevron" data-toggle-collapse-focus="${esc(fi.id)}" title="${collapsed ? "Expand subtasks" : "Minimize subtasks"}">${collapsed ? "▸" : "▾"}</button>
            </div>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${pct >= 100 ? "#30d158" : "#7d5fff"}"></div></div>
          ${!collapsed && mt.length ? `
            <div class="micro-inline-list">
              ${mt.map((t) => `
                <button type="button" class="micro-inline-item ${t.done ? "done" : ""}" data-toggle-microtask="${esc(t.id)}" data-focus-id="${esc(fi.id)}" title="${esc(t.detail || t.title)}">
                  <span class="check-box">${t.done ? "✓" : ""}</span>
                  <span class="micro-inline-title">${esc(t.title)}</span>
                  <span class="micro-inline-meta">
                    ${t.done && t.completedDate ? `<span style="color:#4ce373;font-weight:600">${esc(fmtShortDate(t.completedDate).replace(/^[A-Za-z]+,\s*/, ""))}</span>` : ""}
                    ${t.mins ? `<span class="badge badge-agy" style="padding:1px 6px;font-size:10px">${t.mins}m</span>` : ""}
                  </span>
                </button>
              `).join("")}
            </div>
          ` : ""}
        </div>
      `;
    };

    stratHtml = `
      <div class="strategy-card">
        <div class="section-head" style="flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <span style="font-size:18px;font-weight:700">${esc(st.title)}</span>
            <span class="badge ${doneSub === totalSub && totalSub > 0 ? "badge-active" : "badge-agy"}">${doneSub}/${totalSub} tasks done</span>
          </div>
          ${curM ? `<span class="badge badge-agy">${esc(curM.dates)} · ${esc(curM.theme)}</span>` : ""}
        </div>
        <div class="month-row">
          ${months.map((m) => `
            <button class="month-btn ${m.id === curM?.id ? "active" : ""}" data-strategy-month="${esc(m.id)}">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong style="font-size:12px;color:${m.id === curM?.id ? "#fff" : esc(m.color)}">${esc(m.short)}</strong>
                <span style="font-size:10.5px;color:var(--text-2)">${esc(m.dates || "")}</span>
              </div>
              <div style="font-size:11.5px;color:var(--text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.theme)}</div>
            </button>
          `).join("")}
        </div>
        ${curM ? `<div style="font-size:13px;color:var(--text-2)"><strong style="color:var(--text)">${esc(curM.goal)}</strong> — ${esc(curM.gate)}</div>` : ""}
        <div class="focus-columns">
          <div class="focus-col">${colA.map(renderFocusCard).join("")}</div>
          <div class="focus-col">${colB.map(renderFocusCard).join("")}</div>
        </div>
      </div>
    `;
  }

  const filters = ["All", "Active", "Building", "Paused", "Finished", "Hidden"];
  return `
    ${stratHtml}
    ${!isPersonal ? renderTodoSection("work") : ""}
    <div class="visuals-toolbar">
      <div class="filter-pills">
        ${filters.map((f) => {
          const lbl =
            f === "All" ? `Active Work (${curCount})` :
            f === "Paused" ? (pausedCount ? `Paused (${pausedCount})` : "Paused") :
            f === "Finished" && finCount ? `Finished (${finCount})` :
            f === "Hidden" && hidCount ? `Hidden (${hidCount})` : f;
          return `<button class="pill ${activeFilter === f ? "active" : ""}" data-board-filter="${f}" data-board-cat="${category}">${lbl}</button>`;
        }).join("")}
      </div>
      <input class="search-box" id="board-search" data-board-cat="${category}" type="search" placeholder="Search ${category} projects…" value="${esc(state.searchQuery)}" />
    </div>

    <div class="grid-3" id="board-grid">
      ${renderProjectsGridHtml(category)}
    </div>
  `;
}

function renderVisualsView() {
  const v = state.visuals;
  const projects = (state.overview?.projects || []).filter((p) => !p.hidden);
  return `
    <div class="hero-row">
      <div>
        <div class="kicker">PureRef-Style Artist Contact Sheet</div>
        <div class="page-title">Visuals (${fmtNum(v.total)})</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button class="pill ${state.compareMode ? "compare-on" : ""}" id="btn-toggle-compare">
          ${state.compareMode ? `A/B Compare (${state.comparePair.length}/2 selected)` : "A/B Compare"}
        </button>
        ${state.compareMode && state.comparePair.length === 2 ? `<button class="btn sm primary" id="btn-launch-ab">Open A/B Slider</button>` : ""}
        <button class="btn sm" id="btn-refresh-visuals">${ICONS.refresh} Rescan Disk</button>
      </div>
    </div>

    <div class="visuals-toolbar">
      <div class="filter-pills">
        ${[["all", "All"], ["codex", "ChatGPT Codex"], ["antigravity", "Antigravity"]].map(([id, lbl]) => `
          <button class="pill ${v.engine === id && !v.pinnedOnly && v.kind === "all" ? "active" : ""}" data-vis-engine="${id}">${lbl}</button>
        `).join("")}
        <button class="pill ${v.kind === "video" ? "active" : ""}" data-vis-kind="video">Videos</button>
        <button class="pill ${v.pinnedOnly ? "active" : ""}" data-vis-pinned="1">★ Pinned</button>
      </div>
      <select class="select-box" id="vis-project-select">
        <option value="all" ${v.projectId === "all" ? "selected" : ""}>All Projects</option>
        ${projects.map((p) => `<option value="${esc(p.id)}" ${v.projectId === p.id ? "selected" : ""}>${esc(p.name)} (${p.mediaCount || 0})</option>`).join("")}
      </select>
    </div>

    ${v.loading && !v.items.length
      ? `<div style="padding:48px;text-align:center;color:var(--muted)">Indexing Codex & Antigravity visuals…</div>`
      : v.items.length
        ? `
          <div class="contact-grid">
            ${v.items.map((m, i) => renderMediaTile(m, "gallery", i)).join("")}
          </div>
          ${v.items.length < v.total ? `<div style="text-align:center;padding:8px"><button class="btn" id="btn-load-more-visuals">Load More (${v.items.length} of ${v.total})</button></div>` : ""}
        `
        : `<div class="card" style="text-align:center;color:var(--muted);padding:42px">No visuals match this filter yet.</div>`}
  `;
}

function renderProjectWorkbench() {
  const st = state.project;
  const ovProj = (state.overview?.projects || []).find((p) => p.id === st.id);
  const data = st.data;
  const project = data?.project || ovProj || { id: st.id, name: st.id, status: "Active", category: "work" };
  const brief = data?.brief || null;
  const notes = data?.notes || { items: [], doneAuto: {} };
  const visuals = data?.visuals || [];
  const isPersonal = project.category === "personal";
  const job = st.activeJob;

  return `
    <!-- Project Header Card -->
    <div class="card" style="padding:14px 16px;border-color:${esc(project.color || "#444")}55">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:12px;min-width:0">
          <button class="btn sm" id="btn-proj-back">${ICONS.back} Back</button>
          ${renderThumb(project, "lg")}
          <div style="min-width:0">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span style="font-size:20px;font-weight:700">${esc(project.name)}</span>
              <button class="icon-mini" style="width:25px;height:25px" data-rename-project="${esc(project.id)}" data-cur-name="${esc(project.name)}" title="Rename Project & Primary Chat">${ICONS.edit}</button>
              <span class="badge ${isPersonal ? "badge-agy" : "badge-codex"}">${isPersonal ? "Antigravity" : "ChatGPT Codex"}</span>
              <span class="badge ${statusClass(project.status)}">${esc(project.status)}</span>
              ${project.hidden ? `<span class="badge badge-paused">Hidden</span>` : ""}
            </div>
            <div style="font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(project.folder || "")}</div>
          </div>
        </div>
        <div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap">
          <button class="btn sm ${project.status === "Paused" || project.status === "Finished" ? "green" : "amber"}" id="btn-proj-pause-toggle" data-toggle-pause="${esc(project.id)}" data-cur-status="${esc(project.status)}" title="${project.status === "Paused" || project.status === "Finished" ? "Mark Active & show on Home" : "Pause / Mark Inactive & remove from Home active list"}">
            ${project.status === "Paused" || project.status === "Finished" ? `${ICONS.play} Set Active (On Home)` : `${ICONS.pause} Pause (Off Home)`}
          </button>
          ${isLocalDesktop() && project.folder ? `<button class="btn sm" data-desktop-folder="${esc(project.folder)}">${ICONS.folder} Folder</button>` : ""}
          ${isLocalDesktop() && isPersonal ? `<button class="btn sm agy" data-desktop-app="antigravity" data-app-folder="${esc(project.folder || "")}">Antigravity ${ICONS.ext}</button>` : ""}
          <button class="btn sm" data-swap-project="${esc(project.id)}" title="Move to ${isPersonal ? "Work" : "Personal"}">${ICONS.swap} ${isPersonal ? "Move to Work" : "Move to Personal"}</button>
          <button class="btn sm" data-toggle-hidden="${esc(project.id)}" data-next-hidden="${project.hidden ? "0" : "1"}">${project.hidden ? `${ICONS.eye} Unhide` : `${ICONS.eyeOff} Hide`}</button>
          <button class="btn sm" id="btn-proj-refresh">${ICONS.refresh} Refresh</button>
        </div>
      </div>

      ${renderShortcuts(project)}

      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:2px">
        <span style="font-size:10.5px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.05em">On Home:</span>
        <div class="filter-pills">
          ${["Active", "Building", "Review"].map((s) => `
            <button class="pill ${project.status === s ? "active" : ""}" style="height:26px;font-size:11.5px" data-set-status="${s}">${s}</button>
          `).join("")}
        </div>
        <span style="font-size:10.5px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:0.05em;margin-left:4px">Off Home:</span>
        <div class="filter-pills">
          ${[["Paused", "⏸ Paused / Inactive"], ["Finished", "✓ Finished"]].map(([s, lbl]) => `
            <button class="pill ${project.status === s ? "active" : ""}" style="height:26px;font-size:11.5px" data-set-status="${s}">${lbl}</button>
          `).join("")}
        </div>
      </div>
    </div>

    ${st.loading && !brief ? `<div style="padding:48px;text-align:center;color:var(--muted)">Loading project status, visuals & conversation…</div>` : `
      <!-- Project Visual Contact Sheet Strip -->
      <div class="card" style="border-color:rgba(191,90,242,0.3)">
        <div class="section-head">
          <span class="section-title" style="color:#d694ff">${ICONS.visuals} Project Visuals (${data?.totalVisuals || visuals.length})</span>
          <div style="display:flex;gap:8px;align-items:center">
            <button class="pill ${state.compareMode ? "compare-on" : ""}" style="height:26px;font-size:11.5px" id="btn-toggle-compare">${state.compareMode ? `A/B (${state.comparePair.length}/2)` : "A/B Compare"}</button>
            ${state.compareMode && state.comparePair.length === 2 ? `<button class="btn sm primary" id="btn-launch-ab">Compare</button>` : ""}
            <button class="section-link" data-open-proj-visuals="${esc(project.id)}">Full Sheet →</button>
          </div>
        </div>
        ${visuals.length ? `
          <div class="filmstrip">
            ${visuals.slice(0, 24).map((vm, idx) => `
              <div class="film-tile ${state.comparePair.some((x) => x.id === vm.id) ? "selected-compare" : ""}" data-media-click="${esc(vm.id)}" data-media-src="project" data-media-idx="${idx}">
                ${vm.kind === "video"
                  ? `<video class="film-media" src="${esc(vm.url)}" muted loop playsinline preload="metadata"></video>`
                  : `<img class="film-media" src="${esc(vm.url)}" alt="${esc(vm.name)}" loading="lazy" decoding="async"/>`}
                <div class="film-meta">
                  <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(vm.sourceTag)}</span>
                  <span style="color:var(--muted)">${relTime(vm.mtimeIso)}</span>
                </div>
              </div>
            `).join("")}
          </div>
        ` : `<div style="font-size:12.5px;color:var(--muted)">No generated images or renders found for this project yet.</div>`}
      </div>

      <!-- 2-Column Workbench: Status & Todos | Visual Prompt Timeline + Live Composer -->
      <div class="project-workbench">
        <div style="display:flex;flex-direction:column;gap:14px">
          <div class="card">
            <div class="section-head">
              <span class="section-title">Where We Left Off</span>
              <span style="font-size:11.5px;color:var(--muted)">${brief?.lastUpdatedIso ? relTime(brief.lastUpdatedIso) : ""}</span>
            </div>
            <div class="md-box">${renderMarkdown(brief?.whereWeLeftOff || project.note || "")}</div>
          </div>

          ${(brief?.openQuestions || []).length ? `
            <div class="card" style="border-color:rgba(255,159,10,0.35)">
              <span class="section-title" style="color:#ffb340">Open Questions</span>
              ${brief.openQuestions.map((q) => `<div style="padding:9px 11px;border-radius:10px;background:rgba(255,159,10,0.1);color:#ffd38a;font-size:13px">${esc(q)}</div>`).join("")}
            </div>
          ` : ""}

          <div class="card">
            <span class="section-title">Action Items</span>
            <form id="form-add-note" style="display:flex;gap:8px">
              <input class="search-box" id="inp-add-note" style="flex:1" placeholder="Add action item…" autocomplete="off" />
              <button class="btn primary sm" type="submit">Add</button>
            </form>
            <div style="display:flex;flex-direction:column;gap:6px">
              ${(notes.items || []).map((it) => `
                <div class="check-item ${it.done ? "done" : ""}" style="align-items:center">
                  <button class="check-box" data-toggle-note="${esc(it.id)}">${it.done ? "✓" : ""}</button>
                  <span class="check-title" style="flex:1;cursor:pointer" data-toggle-note="${esc(it.id)}">${esc(it.text)}</span>
                  <button class="icon-mini" data-del-note="${esc(it.id)}">✕</button>
                </div>
              `).join("")}
              ${(brief?.actionItems || []).map((txt) => {
                const k = txt.toLowerCase().slice(0, 60);
                const done = Boolean(notes.doneAuto?.[k]);
                return `<button class="check-item ${done ? "done" : ""}" data-toggle-auto="${esc(k)}"><span class="check-box">${done ? "✓" : ""}</span><span class="check-title">${esc(txt)}</span></button>`;
              }).join("")}
            </div>
          </div>

          ${(brief?.recentFiles || []).length ? `
            <div class="card">
              <span class="section-title">Recent Files</span>
              <div class="log-list">
                ${brief.recentFiles.map((f) => `
                  <div class="log-row" style="padding:7px 10px">
                    ${isLocalDesktop()
                      ? `<button type="button" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;color:#7dd3fc;font-weight:600" data-desktop-reveal-path="${esc(f.path)}" title="${esc(f.path)}">${esc(f.rel || f.name)}</button>`
                      : `<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600">${esc(f.rel || f.name)}</span>`}
                    <span style="font-size:11px;color:var(--muted);flex-shrink:0">${relTime(f.mtimeIso)}</span>
                  </div>
                `).join("")}
              </div>
            </div>
          ` : ""}
        </div>

        <!-- Right Column: Visual Prompt Timeline + Live Follow-Up Composer -->
        <div class="card">
          <div class="section-head">
            <span class="section-title"><span class="dot" style="background:#30d158"></span>Visual Prompt Timeline</span>
            <div style="display:flex;align-items:center;gap:7px">
              <span style="font-size:11px;color:var(--muted)">${(brief?.chats || []).length} tracked chat${(brief?.chats || []).length === 1 ? "" : "s"}</span>
              ${brief?.selectedChatId ? `<button class="btn sm" style="height:24px;padding:0 8px;font-size:11px" data-rename-chat="${esc(brief.selectedChatId)}" data-cur-title="${esc((brief.chats || []).find((c) => c.id === brief.selectedChatId)?.title || project.name)}" title="Rename this chat">${ICONS.edit} Rename</button>` : ""}
              ${brief?.selectedChatId ? `<button class="btn sm" style="height:24px;padding:0 8px;font-size:11px" data-untrack-chat="${esc(brief.selectedChatId)}" title="Hide this chat from project">Untrack</button>` : ""}
            </div>
          </div>

          ${(brief?.chats || []).length > 1 ? `
            <div class="filter-pills">
              ${brief.chats.map((c) => `
                <button class="pill ${c.id === brief.selectedChatId ? "active" : ""}" style="height:26px;font-size:11px" data-select-chat="${esc(c.id)}">${esc(c.title)} · ${relTime(c.updatedIso)}</button>
              `).join("")}
            </div>
          ` : ""}

          ${(brief?.untrackedChats || []).length ? `
            <div class="filter-pills" style="padding-top:2px">
              <span style="font-size:10.5px;color:var(--muted);font-weight:600">Untracked:</span>
              ${brief.untrackedChats.map((c) => `
                <button class="pill" style="height:24px;font-size:10.5px;opacity:0.78" data-retrack-chat="${esc(c.id)}" title="Restore chat to this project">+ Restore: ${esc(c.title)}</button>
              `).join("")}
            </div>
          ` : ""}

          <div class="timeline-list">
            ${(brief?.recentChat || []).length ? brief.recentChat.map((turn) => `
              <div class="turn-card ${turn.role === "user" ? "user" : "assistant"}">
                <div class="turn-head">
                  <span>${turn.role === "user" ? "You" : (isPersonal ? "Antigravity" : "ChatGPT Codex")}</span>
                  <span>${turn.at ? relTime(turn.at) : ""}</span>
                </div>
                <div class="md-box">${renderMarkdown(turn.text)}</div>
                ${(turn.media || []).length ? `
                  <div class="turn-media-strip">
                    ${turn.media.map((tm) => `<img class="turn-media-thumb" src="${esc(tm.url)}" alt="${esc(tm.name)}" data-open-media-id="${esc(tm.id)}" loading="lazy"/>`).join("")}
                  </div>
                ` : ""}
              </div>
            `).join("") : `<div style="padding:24px;text-align:center;color:var(--muted);font-size:13px">No recent conversation turns loaded yet.</div>`}
          </div>

          ${job ? `
            <div id="codex-job-banner" class="job-banner ${job.status === "error" ? "err" : ""}">
              <span>${job.status === "running" ? `● Codex running: ${esc(job.statusLine)}` : job.status === "done" ? `✓ ${esc(job.statusLine)}` : `✕ ${esc(job.error || "Error")}`}</span>
            </div>
          ` : ""}

          <!-- Inline Follow-Up Composer -->
          ${!isPersonal ? `
            <div class="composer-box" id="codex-composer-box">
              <textarea class="composer-textarea" id="codex-prompt-input" placeholder="Send a follow-up directly to this ChatGPT Codex thread… (Drop or Ctrl+V reference images here)">${esc(state.composer.text)}</textarea>
              ${state.composer.attachments.length ? `
                <div class="composer-attachments">
                  ${state.composer.attachments.map((att, idx) => `
                    <div class="attach-chip">
                      <img src="${esc(att.previewUrl)}" alt=""/>
                      <button class="attach-remove" data-remove-attach="${idx}">×</button>
                    </div>
                  `).join("")}
                </div>
              ` : ""}
              <div class="composer-foot">
                <div style="display:flex;gap:6px;align-items:center">
                  <label class="btn sm" style="cursor:pointer">
                    ${ICONS.imgPlus} Attach Ref
                    <input type="file" id="codex-file-input" accept="image/*" multiple style="display:none"/>
                  </label>
                  <span style="font-size:11px;color:var(--muted)">Runs live in Codex session · Ctrl+Enter to send</span>
                </div>
                <button class="btn codex sm" id="btn-send-codex" ${job?.status === "running" ? "disabled" : ""}>${ICONS.send} Send to Codex</button>
              </div>
            </div>
          ` : `
            <div class="composer-box">
              <div style="font-size:12px;color:var(--text-2)">Antigravity Desktop manages its own chat store — review visuals here, then copy feedback or jump right in:</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn sm" id="btn-copy-proj-brief">Copy Status Brief</button>
                ${isLocalDesktop() ? `<button class="btn agy sm" data-desktop-app="antigravity" data-app-folder="${esc(project.folder || "")}">Open in Antigravity ${ICONS.ext}</button>` : ""}
                <a class="btn codex sm" href="https://chatgpt.com" target="_blank" rel="noopener noreferrer">Open ChatGPT ${ICONS.ext}</a>
              </div>
            </div>
          `}
        </div>
      </div>
    `}
  `;
}

function renderHealthView() {
  const ov = state.overview;
  if (!ov) return `<div style="padding:48px;text-align:center;color:var(--muted)">Loading Health…</div>`;
  const h = ov.health || {}, oura = h.oura || {}, cyc = h.cycling || {}, lift = h.lifting || {}, cad = h.cadence || {};
  const m = ov.macros || {}, mg = m.goals || { calories: 2200, protein: 170, carbs: 230, fat: 65 }, mt = m.totals || { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const rhrAlert = Boolean(oura.rhrAlertActive) || (oura.rhr != null && oura.rhr >= (oura.rhrAlertBpm || 55));

  const rideGoal = Number(cyc.goalHours || 5), rideDone = Number(cyc.hoursThisWeek || 0), rideLeft = Math.max(0, Number(cyc.hoursLeft ?? (rideGoal - rideDone))), ridePct = Math.min(100, Math.round(cyc.pctComplete ?? (rideDone / rideGoal) * 100));
  const liftGoal = Number(lift.goalCount || 3), liftDone = Number(lift.thisWeekCount ?? cad.lifting?.thisWeekCount ?? 0), liftLeft = Math.max(0, liftGoal - liftDone), liftPct = Math.min(100, Math.round((liftDone / Math.max(1, liftGoal)) * 100));
  const rideCol = cyclingColor(ridePct), liftCol = cyclingColor(liftPct);

  const deepH = Number(oura.deepHours || 0);
  const remH = Number(oura.remHours || 0);
  const coreH = Number(oura.coreHours || 0);
  const stageTot = deepH + remH + coreH;

  return `
    <!-- Single-line compact header -->
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
      <div style="display:flex;align-items:baseline;gap:10px">
        <span style="font-size:20px;font-weight:700;letter-spacing:-0.02em">Life & Health</span>
        <span class="kicker">Oura · Intervals · Strength · Macros</span>
      </div>
      <button class="btn sm" style="height:27px" id="btn-open-health-settings">${ICONS.gear} Sync Settings</button>
    </div>

    <!-- Row 1: 2-Column Bento (Oura Ring | Today's Macros) -->
    <div class="health-row-top">
      <!-- Oura Ring -->
      <div class="health-card ${rhrAlert ? "alert-red" : ""}" style="border-color:${rhrAlert ? "#ff453a" : "rgba(255,55,95,0.3)"}">
        <div class="section-head">
          <span class="section-title" style="font-size:12.5px">Oura Ring</span>
          <div style="display:flex;gap:4px;flex-wrap:wrap">
            ${oura.readiness ? `<span class="badge badge-active">R${oura.readiness}</span>` : ""}
            ${oura.sleepScore ? `<span class="badge badge-building">S${oura.sleepScore}</span>` : ""}
            ${oura.hrv ? `<span class="badge badge-agy">HRV ${oura.hrv}</span>` : ""}
          </div>
        </div>
        <div class="grid-3" style="gap:7px">
          <div class="stat-tile compact"><span class="stat-k">Sleep</span><span class="stat-v" style="color:#4ce373">${fmtHours(oura.sleepHours)}</span><span class="stat-sub">${oura.efficiency ? `${oura.efficiency}% eff` : "—"}</span></div>
          <div class="stat-tile compact"><span class="stat-k">Min HR</span><span class="stat-v" style="color:${rhrAlert ? "#ff453a" : "#ff5c7c"}">${oura.rhr ?? "—"}</span><span class="stat-sub">≥${oura.rhrAlertBpm || 55}${oura.respRate ? ` · ${oura.respRate}/m` : ""}</span></div>
          <div class="stat-tile compact"><span class="stat-k">Steps</span><span class="stat-v" style="color:#58a9ff">${fmtNum(oura.steps)}</span><span class="stat-sub">${oura.activeKcal ? `${oura.activeKcal} kcal` : "—"}</span></div>
        </div>
        ${stageTot > 0 ? `
          <div style="display:flex;flex-direction:column;gap:4px">
            <div class="stage-bar" style="height:5px">
              <div style="width:${((deepH / stageTot) * 100).toFixed(1)}%;background:#7d5fff"></div>
              <div style="width:${((remH / stageTot) * 100).toFixed(1)}%;background:#32ade6"></div>
              <div style="width:${((coreH / stageTot) * 100).toFixed(1)}%;background:#30d158"></div>
            </div>
            <div style="display:flex;gap:10px;font-size:10.5px;color:var(--text-2);flex-wrap:wrap">
              <span><span style="color:#7d5fff">●</span> Deep ${fmtHours(deepH)}</span>
              <span><span style="color:#32ade6">●</span> REM ${fmtHours(remH)}</span>
              <span><span style="color:#30d158">●</span> Core ${fmtHours(coreH)}</span>
            </div>
          </div>
        ` : ""}
        ${(oura.sleep7d || []).length ? `
          <div class="sleep-chart compact">
            ${oura.sleep7d.map((d) => {
              const hrs = Number(d.sleepHours || 0);
              const hp = Math.max(16, Math.min(100, Math.round((hrs / 9.5) * 100)));
              return `<div class="sleep-col" style="gap:2px"><span style="font-size:9.5px;color:var(--text-2)">${hrs ? hrs.toFixed(1) : "—"}</span><div class="sleep-bar" style="height:${hp}%;background:${hrs >= 7.5 ? "#30d158" : "#32ade6"}"></div><span style="font-size:9.5px;color:var(--muted)">${esc((d.date || "").slice(5))}</span></div>`;
            }).join("")}
          </div>
        ` : ""}
      </div>

      <!-- Today's Macros -->
      <div class="health-card" style="border-color:rgba(48,209,88,0.32)">
        <div class="section-head">
          <span class="section-title" style="font-size:12.5px">Today's Macros · ${fmtNum(mt.calories)} / ${fmtNum(mg.calories)} kcal</span>
          <span class="badge ${mt.calories > mg.calories ? "badge-review" : "badge-active"}">${mt.calories > mg.calories ? `${fmtNum(mt.calories - mg.calories)} over` : `${fmtNum(mg.calories - mt.calories)} left`}</span>
        </div>
        <div class="grid-3" style="gap:7px">
          ${[["Protein", mt.protein, mg.protein, "#30d158"], ["Carbs", mt.carbs, mg.carbs, "#0a84ff"], ["Fat", mt.fat, mg.fat, "#ff9f0a"]].map(([l, v, g, c]) => `
            <div class="stat-tile compact">
              <span class="stat-k">${l}</span>
              <span class="stat-v" style="font-size:14.5px">${Math.round(v)}<span style="font-size:10px;color:var(--muted)">/${g}g</span></span>
              <div class="bar-track" style="height:4px;margin-top:2px"><div class="bar-fill" style="width:${Math.min(100, Math.round((v / Math.max(1, g)) * 100))}%;background:${v > g ? "#ff453a" : c}"></div></div>
            </div>
          `).join("")}
        </div>
        <div class="health-scroll-log">
          ${(m.entries || []).length ? m.entries.map((me) => `
            <div class="log-row compact">
              <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><strong>${esc(me.meal)}</strong> <span style="color:var(--muted)">${me.protein}P · ${me.carbs}C · ${me.fat}F</span></span>
              <strong style="color:#4ce373;flex-shrink:0">${me.calories} kcal</strong>
            </div>
          `).join("") : `<div style="font-size:11.5px;color:var(--muted);padding:6px 2px">No meals logged for today yet.</div>`}
        </div>
      </div>
    </div>

    <!-- Row 2: Cycling + Strength -->
    <div class="health-row-mid">
      <div class="health-card">
        <div class="section-head">
          <span class="section-title" style="font-size:12.5px">Cycling · This Week <span style="font-weight:500;color:var(--muted)">(${rideDone.toFixed(1)}/${rideGoal}h · ${cyc.ridesThisWeek || 0} rides${cyc.milesThisWeek ? ` · ${Number(cyc.milesThisWeek).toFixed(1)} mi` : ""})</span></span>
          <strong style="font-size:12px;color:${rideCol}">${rideLeft <= 0.05 ? "✓ Goal hit" : `${rideLeft.toFixed(1)}h left`}</strong>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${ridePct}%;background:${rideCol}"></div></div>
        <div style="display:flex;flex-direction:column;gap:4px">
          ${(cyc.recentRides || []).slice(0, 4).map((r) => `
            <div class="log-row compact">
              <span><strong>${fmtShortDate(r.date)}</strong> <span style="color:var(--muted)">${r.distanceMi ? `· ${r.distanceMi} mi` : ""}</span></span>
              <span style="display:flex;gap:9px"><strong style="color:#58a9ff">${r.durationMin}m</strong>${r.avgPower ? `<span style="color:#ffb340">${r.avgPower}W</span>` : ""}${r.avgHr ? `<span style="color:#ff5c7c">${r.avgHr} bpm</span>` : ""}</span>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="health-card">
        <div class="section-head">
          <span class="section-title" style="font-size:12.5px">Strength & Lifting <span style="font-weight:500;color:var(--muted)">(${liftDone}/${liftGoal} this wk)</span></span>
          <strong style="font-size:12px;color:${liftCol}">${liftLeft <= 0 ? "✓ Goal hit" : `${liftLeft} left this wk`}</strong>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${liftPct}%;background:${liftCol}"></div></div>
        <div style="display:flex;flex-direction:column;gap:4px">
          ${(lift.recentLifts || []).slice(0, 4).map((l) => `
            <div class="log-row compact">
              <span><strong>${esc(l.name || "Strength")}</strong> <span style="color:var(--muted)">· ${fmtShortDate(l.date)}</span></span>
              <span style="display:flex;gap:9px"><strong style="color:#ffb340">${l.durationMin}m</strong>${l.kcal ? `<span style="color:var(--text-2)">${l.kcal} kcal</span>` : ""}${l.avgHr ? `<span style="color:#ff5c7c">${l.avgHr} bpm</span>` : ""}</span>
            </div>
          `).join("")}
        </div>
      </div>
    </div>

    <!-- Row 3: Compact Activity Cadence Strip -->
    <div class="health-card" style="padding:10px 14px;gap:7px">
      <span class="section-title" style="font-size:12px;color:var(--text-2)">Activity Cadence · Last Time You Trained</span>
      <div class="cadence-strip">
        ${[["Lifting", cad.lifting, "#ff9f0a"], ["Cycling", cad.cycling, "#0a84ff"], ["Running", cad.running, "#30d158"], ["Surfing", cad.surfing, "#32ade6"], ["Swimming", cad.swimming, "#5e5ce6"], ["Yoga", cad.yoga, "#bf5af2"]].map(([lbl, d, c]) => {
          const days = d?.daysAgo;
          const txt = days == null ? "None" : days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days}d ago`;
          return `<div class="stat-tile compact"><span class="stat-k" style="color:${c}">${lbl}</span><span class="stat-v" style="font-size:14.5px">${txt}</span><span class="stat-sub">${d?.durationMin ? `${d.durationMin}m` : "—"}</span></div>`;
        }).join("")}
      </div>
    </div>
  `;
}

// ---------- Chrome, Modals, Lightbox ----------
function renderTopbar() {
  const ram = state.overview?.ram;
  const pct = ram?.pct ?? null;
  const ramCls = pct >= 85 ? "crit" : pct >= 75 ? "warn" : "";
  const ramLabel = pct == null ? "RAM —" : pct >= 75 ? `RAM ${pct}% · ${Math.round(ram.usedGb)}G` : `RAM ${pct}%`;

  const navItems = [
    { id: "home", label: "Home", icon: ICONS.home, key: "1" },
    { id: "work", label: "Work", icon: ICONS.work, key: "2" },
    { id: "personal", label: "Personal", icon: ICONS.personal, key: "3" },
    { id: "visuals", label: "Visuals", icon: ICONS.visuals, key: "4" },
    { id: "health", label: "Health", icon: ICONS.health, key: "5" },
  ];

  $topbar.innerHTML = `
    <div class="topbar-left"></div>
    <nav class="nav-pill">
      ${navItems.map((it) => `
        <button class="nav-item ${state.tab === it.id ? "active" : ""}" data-tab="${it.id}" title="${it.label} (${it.key})">
          ${it.icon}<span>${it.label}</span><kbd class="nav-kbd">${it.key}</kbd>
        </button>
      `).join("")}
    </nav>
    <div class="topbar-right">
      <button class="top-pill-btn ${ramCls}" id="btn-open-ram" title="PC Memory & Node.js Servers Inspector">
        <span class="dot" style="background:${ramColor(pct)}"></span>
        <span>${ramLabel}</span>
      </button>
      <button class="top-pill-btn ${state.syncing ? "spinning" : ""}" id="btn-global-refresh" title="Refresh all live data">${ICONS.refresh}</button>
    </div>
  `;

  $mtab.innerHTML = navItems.map((it) => `
    <button class="m-tab ${state.tab === it.id ? "active" : ""}" data-tab="${it.id}">${it.icon}<span>${it.label}</span></button>
  `).join("");
}

function renderModal() {
  const m = state.modal;
  if (!m) {
    $modal.classList.add("hidden");
    $modal.setAttribute("aria-hidden", "true");
    return;
  }
  $modal.classList.remove("hidden");
  $modal.setAttribute("aria-hidden", "false");

  if (m.type === "ram") {
    const d = m.data;
    const pct = d?.pct ?? state.overview?.ram?.pct ?? 0;
    const col = ramColor(pct);
    const clusters = d?.nodeClusters || [];
    const topApps = d?.topApps || [];
    $modal.innerHTML = `
      <div class="modal-panel">
        <div class="modal-head">
          <div>
            <div style="font-size:16px;font-weight:700">PC Memory & Node Servers</div>
            <div style="font-size:11.5px;color:var(--muted)">Automatic Windows alert at ≥80% and ≥90% RAM</div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn sm" id="btn-ram-refresh">${ICONS.refresh} Refresh</button>
            <button class="btn sm" id="btn-modal-close">✕</button>
          </div>
        </div>
        <div class="modal-body">
          <div class="card" style="background:var(--bg);border-color:${col}55;padding:14px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
              <div>
                <div style="font-size:23px;font-weight:700">${(d?.usedGb ?? 0).toFixed(1)} GB <span style="font-size:13px;color:var(--muted);font-weight:500">/ ${(d?.totalGb ?? 64).toFixed(1)} GB</span> <span style="font-size:14px;color:${col}">(${pct}%)</span></div>
                <div style="font-size:11.5px;color:var(--muted)">${(d?.freeGb ?? 0).toFixed(1)} GB free · ${d?.nodeCount ?? 0} Node.js procs (${(d?.totalNodeGb ?? 0).toFixed(2)} GB)</div>
              </div>
              ${(d?.devReclaimableCount || 0) > 0 ? `<button class="btn danger sm" id="btn-ram-kill-all" ${m.killing ? "disabled" : ""}>${m.killing === "__all__" ? "Stopping…" : `Stop Stale Dev Node (${d.devReclaimableGb} GB)`}</button>` : ""}
            </div>
            <div class="bar-track lg"><div class="bar-fill" style="width:${pct}%;background:${col}"></div></div>
          </div>

          <div class="filter-pills">
            <button class="pill ${m.tab === "node" ? "active" : ""}" data-ram-tab="node">Node.js & Dev Servers (${d?.nodeCount ?? 0})</button>
            <button class="pill ${m.tab === "apps" ? "active" : ""}" data-ram-tab="apps">Top RAM Apps (${topApps.length})</button>
          </div>

          ${m.loading && !d ? `<div style="padding:30px;text-align:center;color:var(--muted)">Scanning running processes…</div>` : m.tab === "node" ? `
            <div class="log-list">
              ${clusters.map((cl) => `
                <div class="log-row">
                  <div style="min-width:0;flex:1">
                    <div style="font-weight:600;display:flex;align-items:center;gap:7px">
                      <span class="dot" style="background:${cl.protected ? "#30d158" : cl.mb >= 1024 ? "#ff453a" : "#ff9f0a"}"></span>
                      <span>${esc(cl.label)}</span>
                      ${cl.count > 1 ? `<span class="badge badge-tag">${cl.count} procs</span>` : ""}
                    </div>
                    <div style="font-size:11px;color:var(--muted)">${esc(cl.sub || "")}</div>
                  </div>
                  <div style="display:flex;align-items:center;gap:10px;flex-shrink:0">
                    <strong>${fmtMemMb(cl.mb)}</strong>
                    ${cl.protected
                      ? `<span class="badge badge-active">Protected</span>`
                      : `<button class="btn danger sm" data-ram-kill-cluster="${esc(cl.key)}" ${m.killing ? "disabled" : ""}>${cl.count > 1 ? "Stop All" : "Kill"}</button>`}
                  </div>
                </div>
              `).join("")}
            </div>
          ` : `
            <div class="log-list">
              ${topApps.map((a) => `
                <div class="log-row">
                  <span><strong>${esc(a.name)}</strong> ${a.count > 1 ? `<span style="color:var(--muted)">· ${a.count} procs</span>` : ""}</span>
                  <strong style="color:${a.gb >= 12 ? "#ff453a" : a.gb >= 4 ? "#ff9f0a" : "#58a9ff"}">${fmtMemMb(a.mb)}</strong>
                </div>
              `).join("")}
            </div>
          `}
        </div>
      </div>
    `;
  } else if (m.type === "focus") {
    const fi = (state.overview?.strategy?.currentFocus?.items || []).find((x) => x.id === m.focusId);
    if (!fi) { state.modal = null; renderModal(); return; }
    const tasks = fi.microTasks || [];
    const doneC = tasks.filter((x) => x.done).length;
    const pct = tasks.length ? Math.round((doneC / tasks.length) * 100) : 0;
    $modal.innerHTML = `
      <div class="modal-panel">
        <div class="modal-head">
          <div>
            <div style="font-size:15.5px;font-weight:700">20–45m Micro-Tasks (${doneC}/${tasks.length})</div>
            <div style="font-size:12px;color:var(--muted)">${esc(fi.text)}</div>
          </div>
          <button class="btn sm" id="btn-modal-close">✕</button>
        </div>
        <div class="modal-body">
          <div class="bar-track lg"><div class="bar-fill" style="width:${pct}%;background:${pct >= 100 ? "#30d158" : "#7d5fff"}"></div></div>
          <div style="display:flex;flex-direction:column;gap:7px">
            ${tasks.map((mt) => `
              <button class="check-item ${mt.done ? "done" : ""}" data-toggle-microtask="${esc(mt.id)}">
                <span class="check-box">${mt.done ? "✓" : ""}</span>
                <div style="flex:1;min-width:0">
                  <div style="display:flex;justify-content:space-between;gap:8px">
                    <span class="check-title" style="font-weight:600">${esc(mt.title)}</span>
                    ${mt.mins ? `<span class="badge badge-agy">${mt.mins}m</span>` : ""}
                  </div>
                  ${mt.detail ? `<div style="font-size:12px;color:var(--text-2);margin-top:3px">${esc(mt.detail)}</div>` : ""}
                </div>
              </button>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  } else if (m.type === "health-settings") {
    const f = m.form || {};
    const mg = f.macroGoals || { calories: 2200, protein: 170, carbs: 230, fat: 65 };
    const h = state.overview?.health || {};
    const src = h.sources || {};
    const daysSaved = h.oura?.historyDaysCount || 0;
    $modal.innerHTML = `
      <div class="modal-panel">
        <div class="modal-head">
          <div>
            <div style="font-size:16px;font-weight:700">Health & Sync Settings</div>
            <div style="font-size:11.5px;color:var(--muted)">Optional API connections & weekly/daily training targets</div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn sm primary" id="btn-sync-health">${ICONS.refresh} Sync Now</button>
            <button class="btn sm" id="btn-modal-close">✕</button>
          </div>
        </div>
        <div class="modal-body">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${src.demoMode ? `<span class="badge badge-agy">● Demo Telemetry Active</span>` : ""}
            <span class="badge ${src.ouraLive ? "badge-active" : "badge-paused"}">● Oura Cloud ${src.ouraLive ? `live (${daysSaved}d saved)` : "not connected"}</span>
            <span class="badge ${src.intervals ? "badge-active" : "badge-paused"}">● Intervals.icu ${src.intervals ? "live" : "not connected"}</span>
          </div>

          ${m.loading && !m.form ? `<div style="padding:26px;text-align:center;color:var(--muted)">Loading settings…</div>` : `
            <form id="form-health-settings" style="display:flex;flex-direction:column;gap:14px">
              <div class="settings-grid">
                <div class="field-group">
                  <label>Weekly Cycling Goal (hours)</label>
                  <input class="field-input" name="weeklyRideGoalHours" type="number" step="0.5" min="0.5" max="30" value="${esc(f.weeklyRideGoalHours ?? 5)}"/>
                </div>
                <div class="field-group">
                  <label>Weekly Lifting Goal (sessions)</label>
                  <input class="field-input" name="weeklyLiftGoalCount" type="number" step="1" min="1" max="14" value="${esc(f.weeklyLiftGoalCount ?? 3)}"/>
                </div>
                <div class="field-group">
                  <label>Oura Min HR Alert (bpm)</label>
                  <input class="field-input" name="rhrAlertBpm" type="number" step="1" min="35" max="90" value="${esc(f.rhrAlertBpm ?? 55)}"/>
                </div>
                <div class="field-group">
                  <label>Daily Calorie Target (kcal)</label>
                  <input class="field-input" name="calories" type="number" step="50" min="800" max="6000" value="${esc(mg.calories)}"/>
                </div>
                <div class="field-group">
                  <label>Protein Target (g)</label>
                  <input class="field-input" name="protein" type="number" step="5" min="40" max="400" value="${esc(mg.protein)}"/>
                </div>
                <div class="field-group">
                  <label>Carbs Target (g)</label>
                  <input class="field-input" name="carbs" type="number" step="5" min="20" max="600" value="${esc(mg.carbs)}"/>
                </div>
                <div class="field-group">
                  <label>Fat Target (g)</label>
                  <input class="field-input" name="fat" type="number" step="5" min="15" max="200" value="${esc(mg.fat)}"/>
                </div>
                <div class="field-group">
                  <label>Intervals.icu Athlete ID (optional)</label>
                  <input class="field-input" name="intervalsAthleteId" type="text" placeholder="e.g. i123456" value="${esc(f.intervalsAthleteId || "")}" autocomplete="off"/>
                </div>
                <div class="field-group">
                  <label>Oura Personal Access Token (optional)</label>
                  <input class="field-input" name="ouraToken" type="password" placeholder="${f.ouraTokenSet ? "Saved locally (enter to replace)" : "Paste Oura v2 token"}" autocomplete="off"/>
                </div>
                <div class="field-group">
                  <label>Intervals.icu API Key (optional)</label>
                  <input class="field-input" name="intervalsApiKey" type="password" placeholder="${f.intervalsKeySet ? "Saved locally (enter to replace)" : "Paste Intervals API key"}" autocomplete="off"/>
                </div>
              </div>
              <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:4px">
                <button type="button" class="btn sm" id="btn-modal-close">Cancel</button>
                <button type="submit" class="btn sm primary" ${m.saving ? "disabled" : ""}>${m.saving ? "Saving…" : "Save Settings"}</button>
              </div>
            </form>
          `}
        </div>
      </div>
    `;
  } else if (m.type === "rename") {
    $modal.innerHTML = `
      <div class="modal-panel" style="max-width:440px">
        <div class="modal-head">
          <div>
            <div style="font-size:15.5px;font-weight:700">${m.kind === "chat" ? "Rename Chat" : "Rename Project & Chat"}</div>
            <div style="font-size:11.5px;color:var(--muted)">Syncs name across Studio Hub & ChatGPT / Antigravity</div>
          </div>
          <button class="btn sm" id="btn-modal-close">✕</button>
        </div>
        <div class="modal-body">
          <form id="form-rename" style="display:flex;flex-direction:column;gap:12px">
            <input class="field-input" id="inp-rename-title" name="title" type="text" maxlength="64" value="${esc(m.current || "")}" autocomplete="off" required />
            <div style="display:flex;justify-content:flex-end;gap:8px">
              <button type="button" class="btn sm" id="btn-modal-close">Cancel</button>
              <button type="submit" class="btn sm primary" ${m.saving ? "disabled" : ""}>${m.saving ? "Saving…" : "Save Name"}</button>
            </div>
          </form>
        </div>
      </div>
    `;
    setTimeout(() => {
      const inp = document.getElementById("inp-rename-title");
      if (inp) { inp.focus(); inp.select(); }
    }, 10);
  }
}

function renderLightbox() {
  const lb = state.lightbox;
  if (!lb) {
    $lb.classList.add("hidden");
    $lb.setAttribute("aria-hidden", "true");
    return;
  }
  $lb.classList.remove("hidden");
  $lb.setAttribute("aria-hidden", "false");

  if (lb.mode === "ab") {
    const { a, b, split } = lb;
    $lb.innerHTML = `
      <div class="lb-top">
        <div style="display:flex;align-items:center;gap:10px">
          <strong style="color:#d694ff">A/B Wipe Compare</strong>
          <span style="font-size:12px;color:var(--muted)">Drag slider left/right to compare iterations</span>
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn sm" id="btn-ab-swap">Swap A ↔ B</button>
          <button class="btn sm" id="btn-lb-close">✕ Close (Esc)</button>
        </div>
      </div>
      <div class="lb-stage">
        <div class="ab-container">
          <img class="ab-img" src="${esc(b.url)}" alt=""/>
          <div class="ab-top-wrap" id="ab-top-wrap" style="clip-path:inset(0 ${100 - split}% 0 0)">
            <img class="ab-img" src="${esc(a.url)}" alt=""/>
          </div>
          <div class="ab-divider" id="ab-divider" style="left:${split}%"></div>
          <div class="ab-handle" id="ab-handle" style="left:${split}%">⇄</div>
          <span class="ab-label left">A · ${esc(a.projectName)} · ${relTime(a.mtimeIso)}</span>
          <span class="ab-label right">B · ${esc(b.projectName)} · ${relTime(b.mtimeIso)}</span>
          <input class="ab-range" id="ab-range" type="range" min="0" max="100" value="${split}"/>
        </div>
      </div>
    `;
    return;
  }

  const item = lb.list[lb.index];
  if (!item) { state.lightbox = null; renderLightbox(); return; }
  const proj = (state.overview?.projects || []).find((p) => p.id === item.projectId);
  const canCodexRef = proj && proj.category === "work" && item.kind === "image";

  $lb.innerHTML = `
    <div class="lb-top">
      <div style="display:flex;align-items:center;gap:10px;min-width:0">
        <span class="badge ${item.engine === "antigravity" ? "badge-agy" : "badge-codex"}">${esc(item.projectName)}</span>
        <span style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(item.name)}</span>
        <span style="font-size:11.5px;color:var(--muted)">${relTime(item.mtimeIso)} · ${item.sizeKb || 0} KB · ${lb.index + 1}/${lb.list.length}</span>
      </div>
      <div style="display:flex;gap:7px;flex-wrap:wrap">
        <button class="btn sm" data-pin-media="${esc(item.id)}">${item.pinned ? "★ Pinned" : "☆ Pin"}</button>
        ${item.kind === "image" ? `<button class="btn sm" id="btn-lb-copy">Copy Image</button>` : ""}
        ${item.kind === "image" && item.projectId ? `<button class="btn sm" id="btn-lb-cover">Set Cover</button>` : ""}
        ${canCodexRef ? `<button class="btn codex sm" id="btn-lb-codex-ref">Use as Codex Ref</button>` : ""}
        ${isLocalDesktop() ? `<button class="btn sm" id="btn-lb-reveal">${ICONS.folder} Reveal</button>` : ""}
        ${item.projectId ? `<button class="btn sm" id="btn-lb-open-proj">Open Project →</button>` : ""}
        <button class="btn sm" id="btn-lb-close">✕</button>
      </div>
    </div>
    <div class="lb-stage">
      ${lb.index > 0 ? `<button class="lb-nav prev" id="btn-lb-prev">‹</button>` : ""}
      ${item.kind === "video"
        ? `<video class="lb-media" src="${esc(item.url)}" controls autoplay loop playsinline></video>`
        : `<img class="lb-media" src="${esc(item.url)}" alt="${esc(item.name)}"/>`}
      ${lb.index < lb.list.length - 1 ? `<button class="lb-nav next" id="btn-lb-next">›</button>` : ""}
    </div>
  `;
}

function renderMain() {
  $main.classList.toggle("home-fit", state.tab === "home");
  $main.classList.toggle("health-fit", state.tab === "health");
  if (state.tab === "home") $main.innerHTML = renderHomeView();
  else if (state.tab === "work") $main.innerHTML = renderProjectsBoard("work");
  else if (state.tab === "personal") $main.innerHTML = renderProjectsBoard("personal");
  else if (state.tab === "visuals") $main.innerHTML = renderVisualsView();
  else if (state.tab === "health") $main.innerHTML = renderHealthView();
  else if (state.tab === "project") $main.innerHTML = renderProjectWorkbench();
}

function render() {
  renderTopbar();
  renderMain();
  renderModal();
  renderLightbox();
}

// ---------- Event Handling ----------
function handleMediaClick(mediaId, listSource, idx) {
  let list = [];
  if (listSource === "gallery") list = state.visuals.items;
  else if (listSource === "home") list = state.overview?.recentVisuals || [];
  else if (listSource === "project") list = state.project.data?.visuals || [];
  const item = list.find((x) => x.id === mediaId) || list[idx];
  if (!item) return;

  if (state.compareMode) {
    if (item.kind !== "image") { showToast("Pick 2 images for A/B compare"); return; }
    const exists = state.comparePair.findIndex((x) => x.id === item.id);
    if (exists >= 0) state.comparePair.splice(exists, 1);
    else {
      if (state.comparePair.length >= 2) state.comparePair.shift();
      state.comparePair.push(item);
    }
    if (state.comparePair.length === 2) {
      $toast.classList.add("hidden");
      state.lightbox = { mode: "ab", a: state.comparePair[0], b: state.comparePair[1], split: 50 };
      renderLightbox();
    }
    renderMain();
    return;
  }

  const realIdx = Math.max(0, list.findIndex((x) => x.id === item.id));
  state.lightbox = { mode: "single", list, index: realIdx };
  renderLightbox();
}

document.addEventListener("click", (e) => {
  const pinBtn = e.target.closest("[data-pin-media]");
  if (pinBtn) { e.stopPropagation(); toggleVisualPin(pinBtn.dataset.pinMedia); return; }

  const folderBtn = e.target.closest("[data-desktop-folder]");
  if (folderBtn) { e.stopPropagation(); desktopOpen({ kind: "folder", path: folderBtn.dataset.desktopFolder, toast: "Opening folder in Explorer" }); return; }

  const revPathBtn = e.target.closest("[data-desktop-reveal-path]");
  if (revPathBtn) { e.stopPropagation(); desktopOpen({ kind: "revealPath", path: revPathBtn.dataset.desktopRevealPath, toast: "Revealing file in Explorer" }); return; }

  const appBtn = e.target.closest("[data-desktop-app]");
  if (appBtn) { e.stopPropagation(); desktopOpen({ kind: appBtn.dataset.desktopApp, folder: appBtn.dataset.appFolder || null, toast: `Launching ${appBtn.dataset.desktopApp}` }); return; }

  const hidBtn = e.target.closest("[data-toggle-hidden]");
  if (hidBtn) {
    e.stopPropagation();
    const pid = hidBtn.dataset.toggleHidden, nextHid = hidBtn.dataset.nextHidden === "1";
    fetch(`/api/project/${encodeURIComponent(pid)}/hidden`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hidden: nextHid }) })
      .then(() => { showToast(nextHid ? "Moved to Hidden tab" : "Restored from Hidden"); fetchOverview(false); if (state.tab === "project" && state.project.id === pid) openProject(pid, state.project.chatId, false); });
    return;
  }

  const finBtn = e.target.closest("[data-toggle-finish]");
  if (finBtn) {
    e.stopPropagation();
    const pid = finBtn.dataset.toggleFinish, nextSt = finBtn.dataset.curStatus === "Finished" ? "Active" : "Finished";
    fetch(`/api/project/${encodeURIComponent(pid)}/status`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: nextSt }) })
      .then(() => { showToast(nextSt === "Finished" ? "Marked Finished" : "Reopened project"); fetchOverview(false); if (state.tab === "project" && state.project.id === pid) openProject(pid, state.project.chatId, false, false); });
    return;
  }

  const renProjBtn = e.target.closest("[data-rename-project]");
  if (renProjBtn) {
    e.stopPropagation();
    state.modal = { type: "rename", kind: "project", projectId: renProjBtn.dataset.renameProject, current: renProjBtn.dataset.curName || "", saving: false };
    renderModal();
    return;
  }

  const renChatBtn = e.target.closest("[data-rename-chat]");
  if (renChatBtn && state.project.id) {
    e.stopPropagation();
    state.modal = { type: "rename", kind: "chat", projectId: state.project.id, chatId: renChatBtn.dataset.renameChat, current: renChatBtn.dataset.curTitle || "", saving: false };
    renderModal();
    return;
  }

  const pauseBtn = e.target.closest("[data-toggle-pause]");
  if (pauseBtn) {
    e.stopPropagation();
    const pid = pauseBtn.dataset.togglePause;
    const cur = pauseBtn.dataset.curStatus;
    const nextSt = (cur === "Paused" || cur === "Finished") ? "Active" : "Paused";
    fetch(`/api/project/${encodeURIComponent(pid)}/status`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: nextSt }) })
      .then(() => {
        showToast(nextSt === "Paused" ? "Paused — removed from Home active list" : "Active — now showing on Home");
        fetchOverview(false);
        if (state.tab === "project" && state.project.id === pid) openProject(pid, state.project.chatId, false, false);
      });
    return;
  }

  const jumpPaused = e.target.closest("[data-jump-paused]");
  if (jumpPaused) {
    e.stopPropagation();
    const cat = jumpPaused.dataset.jumpPaused;
    if (cat === "personal") state.personalFilter = "Paused";
    else state.workFilter = "Paused";
    navigateTab(cat);
    return;
  }

  const swapBtn = e.target.closest("[data-swap-project]");
  if (swapBtn) {
    e.stopPropagation();
    const pid = swapBtn.dataset.swapProject;
    fetch(`/api/project/${encodeURIComponent(pid)}/swap`, { method: "POST" })
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) return;
        showToast(`Moved to ${d.project.category === "personal" ? "Personal" : "Work"}`);
        fetchOverview(false);
        if (state.tab === "project" && state.project.id === pid) openProject(pid, null, true, false);
      });
    return;
  }

  const tabEl = e.target.closest("[data-tab], [data-nav-tab]");
  if (tabEl) {
    const target = tabEl.dataset.tab || tabEl.dataset.navTab;
    navigateTab(target);
    return;
  }

  const openProj = e.target.closest("[data-open-project]");
  if (openProj) { openProject(openProj.dataset.openProject); return; }

  if (e.target.closest("#btn-proj-back")) {
    if (history.length > 1) history.back();
    else navigateTab(state.prevTab || "home");
    return;
  }
  if (e.target.closest("#btn-proj-refresh")) { openProject(state.project.id, state.project.chatId, true, false); return; }

  const pv = e.target.closest("[data-open-proj-visuals]");
  if (pv) {
    state.visuals.projectId = pv.dataset.openProjVisuals;
    state.visuals.engine = "all"; state.visuals.kind = "all"; state.visuals.pinnedOnly = false;
    navigateTab("visuals");
    fetchVisuals(false);
    return;
  }

  const mt = e.target.closest("[data-media-click]");
  if (mt) { handleMediaClick(mt.dataset.mediaClick, mt.dataset.mediaSrc, Number(mt.dataset.mediaIdx || 0)); return; }

  const tmThumb = e.target.closest("[data-open-media-id]");
  if (tmThumb) { handleMediaClick(tmThumb.dataset.openMediaId, "project", 0); return; }

  const ve = e.target.closest("[data-vis-engine]");
  if (ve) { state.visuals.engine = ve.dataset.visEngine; state.visuals.kind = "all"; state.visuals.pinnedOnly = false; fetchVisuals(false); return; }
  if (e.target.closest("[data-vis-kind]")) { state.visuals.kind = state.visuals.kind === "video" ? "all" : "video"; state.visuals.pinnedOnly = false; fetchVisuals(false); return; }
  if (e.target.closest("[data-vis-pinned]")) { state.visuals.pinnedOnly = !state.visuals.pinnedOnly; state.visuals.kind = "all"; fetchVisuals(false); return; }
  if (e.target.closest("#btn-refresh-visuals")) { fetchVisuals(true); showToast("Rescanned disk visuals"); return; }
  if (e.target.closest("#btn-load-more-visuals")) { fetchVisuals(false, true); return; }
  if (e.target.closest("#btn-toggle-compare")) {
    state.compareMode = !state.compareMode;
    if (!state.compareMode) state.comparePair = [];
    else showToast("Click any 2 images to compare side-by-side");
    renderMain();
    return;
  }
  if (e.target.closest("#btn-launch-ab") && state.comparePair.length === 2) {
    state.lightbox = { mode: "ab", a: state.comparePair[0], b: state.comparePair[1], split: 50 };
    renderLightbox();
    return;
  }

  const tv = e.target.closest("[data-todo-view]");
  if (tv) {
    const cat = tv.dataset.todoCat;
    if (state.todoUi[cat]) { state.todoUi[cat].view = tv.dataset.todoView; renderMain(); }
    return;
  }
  const tdf = e.target.closest("[data-todo-date-filter]");
  if (tdf) {
    const cat = tdf.dataset.todoCat;
    if (state.todoUi[cat]) {
      state.todoUi[cat].dateFilter = tdf.dataset.todoDateFilter;
      state.todoUi[cat].pickDate = "";
      renderMain();
    }
    return;
  }
  const tcd = e.target.closest("[data-todo-clear-date]");
  if (tcd) {
    const cat = tcd.dataset.todoClearDate;
    if (state.todoUi[cat]) { state.todoUi[cat].pickDate = ""; renderMain(); }
    return;
  }
  const tt = e.target.closest("[data-todo-toggle]");
  if (tt) {
    fetch("/api/todos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "toggle", id: tt.dataset.todoToggle }) })
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) return;
        if (state.overview) state.overview.todos = d.items;
        showToast(d.item?.done ? `Done · Logged for ${fmtShortDate(d.item.completedDate)}` : "Reopened task");
        renderMain();
      });
    return;
  }
  const td = e.target.closest("[data-todo-del]");
  if (td) {
    fetch("/api/todos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete", id: td.dataset.todoDel }) })
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) return;
        if (state.overview) state.overview.todos = d.items;
        showToast("Deleted task");
        renderMain();
      });
    return;
  }

  const bf = e.target.closest("[data-board-filter]");
  if (bf) {
    if (bf.dataset.boardCat === "personal") state.personalFilter = bf.dataset.boardFilter;
    else state.workFilter = bf.dataset.boardFilter;
    renderMain();
    return;
  }

  const sm = e.target.closest("[data-strategy-month]");
  if (sm) {
    fetch("/api/strategy/month", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ monthId: sm.dataset.strategyMonth }) })
      .then((r) => r.json()).then((d) => { if (d.ok && state.overview) { state.overview.strategy = d.strategy; renderMain(); } });
    return;
  }
  const of = e.target.closest("[data-open-focus]");
  if (of) { e.stopPropagation(); state.modal = { type: "focus", focusId: of.dataset.openFocus }; renderModal(); return; }
  const cf = e.target.closest("[data-toggle-collapse-focus]");
  if (cf) {
    const fid = cf.dataset.toggleCollapseFocus;
    const fi = (state.overview?.strategy?.currentFocus?.items || []).find((x) => x.id === fid);
    const mt = fi?.microTasks || [];
    const cur = Object.prototype.hasOwnProperty.call(state.collapsedFocus, fid)
      ? Boolean(state.collapsedFocus[fid])
      : (mt.length > 0 && mt.every((x) => x.done));
    state.collapsedFocus[fid] = !cur;
    try { localStorage.setItem("studiohub.collapsedFocus", JSON.stringify(state.collapsedFocus)); } catch {}
    renderMain();
    return;
  }
  const tm = e.target.closest("[data-toggle-microtask]");
  if (tm) {
    const focusId = tm.dataset.focusId || (state.modal?.type === "focus" ? state.modal.focusId : null);
    if (focusId) {
      const prevFi = (state.overview?.strategy?.currentFocus?.items || []).find((x) => x.id === focusId);
      const wasAllDone = Boolean(prevFi?.done);
      fetch("/api/strategy/microtask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ focusId, taskId: tm.dataset.toggleMicrotask }) })
        .then((r) => r.json()).then((d) => {
          if (d.ok && state.overview) {
            state.overview.strategy = d.strategy;
            const nextFi = (d.strategy?.currentFocus?.items || []).find((x) => x.id === focusId);
            if (!wasAllDone && nextFi?.done) {
              state.collapsedFocus[focusId] = true;
              try { localStorage.setItem("studiohub.collapsedFocus", JSON.stringify(state.collapsedFocus)); } catch {}
              showToast("All subtasks done · Minimized (click to expand)");
            }
            renderMain();
            if (state.modal?.type === "focus") renderModal();
          }
        });
      return;
    }
  }

  const ss = e.target.closest("[data-set-status]");
  if (ss && state.project.id) {
    const nextSt = ss.dataset.setStatus;
    fetch(`/api/project/${encodeURIComponent(state.project.id)}/status`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: nextSt }) })
      .then(() => {
        const homeHint = (nextSt === "Paused" || nextSt === "Finished") ? "removed from Home active list" : "showing on Home";
        showToast(`Status → ${nextSt} (${homeHint})`);
        fetchOverview(false);
        openProject(state.project.id, state.project.chatId, false, false);
      });
    return;
  }
  const sc = e.target.closest("[data-select-chat]");
  if (sc && state.project.id) { openProject(state.project.id, sc.dataset.selectChat, true, false); return; }

  const uc = e.target.closest("[data-untrack-chat]");
  if (uc && state.project.id) {
    fetch(`/api/project/${encodeURIComponent(state.project.id)}/untrack`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chatId: uc.dataset.untrackChat, untrack: true }) })
      .then(() => { showToast("Chat untracked"); openProject(state.project.id, null, true, false); });
    return;
  }
  const rc = e.target.closest("[data-retrack-chat]");
  if (rc && state.project.id) {
    fetch(`/api/project/${encodeURIComponent(state.project.id)}/untrack`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chatId: rc.dataset.retrackChat, untrack: false }) })
      .then(() => { showToast("Chat restored"); openProject(state.project.id, rc.dataset.retrackChat, true, false); });
    return;
  }

  const tn = e.target.closest("[data-toggle-note]");
  if (tn && state.project.id) {
    fetch(`/api/project/${encodeURIComponent(state.project.id)}/notes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "toggle", itemId: tn.dataset.toggleNote }) })
      .then((r) => r.json()).then((d) => { if (d.ok && state.project.data) { state.project.data.notes = d.notes; renderMain(); } });
    return;
  }
  const dn = e.target.closest("[data-del-note]");
  if (dn && state.project.id) {
    fetch(`/api/project/${encodeURIComponent(state.project.id)}/notes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete", itemId: dn.dataset.delNote }) })
      .then((r) => r.json()).then((d) => { if (d.ok && state.project.data) { state.project.data.notes = d.notes; renderMain(); } });
    return;
  }
  const ta = e.target.closest("[data-toggle-auto]");
  if (ta && state.project.id) {
    fetch(`/api/project/${encodeURIComponent(state.project.id)}/notes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "toggleAuto", key: ta.dataset.toggleAuto }) })
      .then((r) => r.json()).then((d) => { if (d.ok && state.project.data) { state.project.data.notes = d.notes; renderMain(); } });
    return;
  }

  const remAtt = e.target.closest("[data-remove-attach]");
  if (remAtt) { state.composer.attachments.splice(Number(remAtt.dataset.removeAttach), 1); renderMain(); return; }
  if (e.target.closest("#btn-send-codex")) { sendCodexFollowUp(); return; }
  if (e.target.closest("#btn-copy-proj-brief") && state.project.data) {
    const pr = state.project.data.project, br = state.project.data.brief;
    navigator.clipboard?.writeText(`Project: ${pr.name}\n\n${br?.whereWeLeftOff || ""}`).then(() => showToast("Copied status brief"));
    return;
  }

  if (e.target.closest("#btn-open-ram")) { openRamModal(); return; }
  if (e.target.closest("#btn-open-health-settings")) { openHealthSettingsModal(); return; }
  if (e.target.closest("#btn-global-refresh")) {
    state.syncing = true; renderTopbar();
    fetchOverview(true).finally(() => { state.syncing = false; renderTopbar(); showToast("Synced live data"); });
    return;
  }
  if (e.target.closest("#btn-sync-health")) {
    showToast("Syncing Oura & Intervals…");
    fetch("/api/sync/health", { method: "POST" }).then(() => fetchOverview(true)).then(() => { showToast("Health synced"); if (state.modal?.type === "health-settings") renderModal(); });
    return;
  }

  if (e.target.closest("#btn-modal-close") || e.target === $modal) { state.modal = null; renderModal(); return; }
  if (e.target.closest("#btn-ram-refresh")) { openRamModal(); return; }
  const rtab = e.target.closest("[data-ram-tab]");
  if (rtab && state.modal?.type === "ram") { state.modal.tab = rtab.dataset.ramTab; renderModal(); return; }
  if (e.target.closest("#btn-ram-kill-all")) { killRamTargets({ allStaleDev: true }); return; }
  const rkc = e.target.closest("[data-ram-kill-cluster]");
  if (rkc && state.modal?.type === "ram") {
    const cl = (state.modal.data?.nodeClusters || []).find((c) => c.key === rkc.dataset.ramKillCluster);
    if (cl) killRamTargets({ pids: cl.pids, label: cl.label });
    return;
  }

  if (e.target.closest("#btn-lb-close")) { state.lightbox = null; renderLightbox(); return; }
  if (e.target.closest("#btn-lb-prev") && state.lightbox?.mode === "single") { state.lightbox.index = Math.max(0, state.lightbox.index - 1); renderLightbox(); return; }
  if (e.target.closest("#btn-lb-next") && state.lightbox?.mode === "single") { state.lightbox.index = Math.min(state.lightbox.list.length - 1, state.lightbox.index + 1); renderLightbox(); return; }
  if (e.target.closest("#btn-ab-swap") && state.lightbox?.mode === "ab") { const tmp = state.lightbox.a; state.lightbox.a = state.lightbox.b; state.lightbox.b = tmp; renderLightbox(); return; }
  if (e.target.closest("#btn-lb-copy") && state.lightbox?.mode === "single") { copyImageToClipboard(state.lightbox.list[state.lightbox.index].url); return; }
  if (e.target.closest("#btn-lb-cover") && state.lightbox?.mode === "single") { const it = state.lightbox.list[state.lightbox.index]; setProjectCoverFromMedia(it.projectId, it.id); return; }
  if (e.target.closest("#btn-lb-reveal") && state.lightbox?.mode === "single") { desktopOpen({ kind: "reveal", mediaId: state.lightbox.list[state.lightbox.index].id, toast: "Revealing in Explorer" }); return; }
  if (e.target.closest("#btn-lb-open-proj") && state.lightbox?.mode === "single") {
    const pid = state.lightbox.list[state.lightbox.index].projectId;
    state.lightbox = null; renderLightbox();
    if (pid) openProject(pid);
    return;
  }
  if (e.target.closest("#btn-lb-codex-ref") && state.lightbox?.mode === "single") {
    const it = state.lightbox.list[state.lightbox.index];
    state.lightbox = null; renderLightbox();
    if (it.projectId) {
      openProject(it.projectId).then(() => {
        state.composer.attachments.push({ name: it.name, mediaId: it.id, previewUrl: it.url });
        renderMain();
        showToast("Attached visual to Codex follow-up");
      });
    }
    return;
  }
});

// Inputs, Search, A/B Slider, File Uploads, Paste & Drag-Drop
document.addEventListener("input", (e) => {
  if (e.target.id === "board-search") {
    state.searchQuery = e.target.value;
    const grid = document.getElementById("board-grid");
    if (grid) grid.innerHTML = renderProjectsGridHtml(e.target.dataset.boardCat || state.tab);
    return;
  }
  const tls = e.target.dataset?.todoLogSearch;
  if (tls && state.todoUi[tls]) {
    state.todoUi[tls].search = e.target.value;
    const box = document.getElementById(`todo-log-body-${tls}`);
    if (box) box.innerHTML = renderTodoLogGroupsHtml(tls);
    return;
  }
  if (e.target.id === "codex-prompt-input") { state.composer.text = e.target.value; return; }
  if (e.target.id === "ab-range" && state.lightbox?.mode === "ab") {
    const v = Number(e.target.value);
    state.lightbox.split = v;
    const topWrap = document.getElementById("ab-top-wrap");
    const divEl = document.getElementById("ab-divider");
    const hndEl = document.getElementById("ab-handle");
    if (topWrap) topWrap.style.clipPath = `inset(0 ${100 - v}% 0 0)`;
    if (divEl) divEl.style.left = `${v}%`;
    if (hndEl) hndEl.style.left = `${v}%`;
  }
});

document.addEventListener("change", (e) => {
  if (e.target.id === "vis-project-select") { state.visuals.projectId = e.target.value; fetchVisuals(false); return; }
  const tdp = e.target.dataset?.todoDatePick;
  if (tdp && state.todoUi[tdp]) {
    state.todoUi[tdp].pickDate = e.target.value || "";
    renderMain();
    return;
  }
  if (e.target.id === "codex-file-input") {
    addFilesToComposer(e.target.files);
    e.target.value = "";
  }
});

document.addEventListener("submit", (e) => {
  const todoCat = e.target.dataset?.todoAdd;
  if (todoCat) {
    e.preventDefault();
    const inp = document.getElementById(`todo-inp-${todoCat}`);
    const sel = document.getElementById(`todo-proj-${todoCat}`);
    const txt = inp?.value?.trim();
    if (!txt) return;
    inp.value = "";
    const projectId = sel?.value || null;
    fetch("/api/todos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "add", category: todoCat, text: txt, projectId }) })
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) return;
        if (state.overview) state.overview.todos = d.items;
        renderMain();
        document.getElementById(`todo-inp-${todoCat}`)?.focus();
      });
    return;
  }
  if (e.target.id === "form-add-note" && state.project.id) {
    e.preventDefault();
    const inp = document.getElementById("inp-add-note");
    const txt = inp?.value?.trim();
    if (!txt) return;
    inp.value = "";
    fetch(`/api/project/${encodeURIComponent(state.project.id)}/notes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "add", text: txt }) })
      .then((r) => r.json()).then((d) => { if (d.ok && state.project.data) { state.project.data.notes = d.notes; renderMain(); } });
    return;
  }
  if (e.target.id === "form-rename" && state.modal?.type === "rename") {
    e.preventDefault();
    const inp = document.getElementById("inp-rename-title");
    const nextTitle = inp?.value?.trim();
    if (!nextTitle) return;
    const m = state.modal;
    m.saving = true;
    renderModal();
    const url = m.kind === "chat"
      ? `/api/project/${encodeURIComponent(m.projectId)}/chat-rename`
      : `/api/project/${encodeURIComponent(m.projectId)}/rename`;
    const body = m.kind === "chat" ? { chatId: m.chatId, title: nextTitle } : { name: nextTitle };
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then((r) => r.json())
      .then((d) => {
        state.modal = null;
        renderModal();
        if (!d.ok) { showToast(d.error || "Rename failed"); return; }
        showToast(`Renamed to "${nextTitle}"`);
        fetchOverview(false);
        if (state.tab === "project" && state.project.id === m.projectId) {
          openProject(m.projectId, state.project.chatId, true, false);
        }
      })
      .catch(() => {
        state.modal = null;
        renderModal();
        showToast("Rename failed");
      });
    return;
  }
  if (e.target.id === "form-health-settings" && state.modal?.type === "health-settings") {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      weeklyRideGoalHours: Number(fd.get("weeklyRideGoalHours")),
      weeklyLiftGoalCount: Number(fd.get("weeklyLiftGoalCount")),
      rhrAlertBpm: Number(fd.get("rhrAlertBpm")),
      intervalsAthleteId: String(fd.get("intervalsAthleteId") || "").trim(),
      ouraToken: String(fd.get("ouraToken") || "").trim(),
      intervalsApiKey: String(fd.get("intervalsApiKey") || "").trim(),
      macroGoals: {
        calories: Number(fd.get("calories")),
        protein: Number(fd.get("protein")),
        carbs: Number(fd.get("carbs")),
        fat: Number(fd.get("fat")),
      },
    };
    state.modal.saving = true;
    renderModal();
    fetch("/api/settings/health", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then((r) => r.json())
      .then((d) => {
        if (d.ok && state.overview) {
          if (d.health) state.overview.health = d.health;
          if (d.macros) state.overview.macros = d.macros;
        }
        state.modal = null;
        render();
        showToast("Health & macro settings saved");
      })
      .catch(() => {
        if (state.modal?.type === "health-settings") { state.modal.saving = false; renderModal(); }
        showToast("Failed to save settings");
      });
  }
});

function addFilesToComposer(fileList) {
  for (const f of Array.from(fileList || []).slice(0, 4)) {
    if (!f.type.startsWith("image/")) continue;
    const reader = new FileReader();
    reader.onload = () => {
      state.composer.attachments.push({ name: f.name, dataUrl: reader.result, previewUrl: reader.result });
      renderMain();
    };
    reader.readAsDataURL(f);
  }
}

document.addEventListener("paste", (e) => {
  if (state.tab !== "project") return;
  const items = e.clipboardData?.items || [];
  const imgs = [];
  for (const it of items) {
    if (it.type.startsWith("image/")) { const f = it.getAsFile(); if (f) imgs.push(f); }
  }
  if (imgs.length) { addFilesToComposer(imgs); showToast("Pasted reference image"); }
});

document.addEventListener("dragover", (e) => {
  const box = e.target.closest("#codex-composer-box");
  if (box) { e.preventDefault(); box.classList.add("drag-over"); }
});
document.addEventListener("dragleave", (e) => {
  const box = e.target.closest("#codex-composer-box");
  if (box) box.classList.remove("drag-over");
});
document.addEventListener("drop", (e) => {
  const box = e.target.closest("#codex-composer-box");
  if (!box) return;
  e.preventDefault();
  box.classList.remove("drag-over");
  if (e.dataTransfer?.files?.length) addFilesToComposer(e.dataTransfer.files);
});

// Keyboard shortcuts (Esc / Lightbox arrows / Ctrl+Enter Codex send / Top-row 1-5 tab navigation)
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && e.target?.id === "codex-prompt-input") {
    e.preventDefault();
    sendCodexFollowUp();
    return;
  }
  if (e.key === "Escape") {
    if (state.lightbox) { state.lightbox = null; renderLightbox(); return; }
    if (state.modal) { state.modal = null; renderModal(); return; }
  }
  if (state.lightbox?.mode === "single") {
    if (e.key === "ArrowLeft" && state.lightbox.index > 0) { state.lightbox.index--; renderLightbox(); return; }
    if (e.key === "ArrowRight" && state.lightbox.index < state.lightbox.list.length - 1) { state.lightbox.index++; renderLightbox(); return; }
  }
  if (state.lightbox || state.modal) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;

  const TAB_KEYS = { "1": "home", "2": "work", "3": "personal", "4": "visuals", "5": "health" };
  const target = TAB_KEYS[e.key];
  if (target) {
    e.preventDefault();
    navigateTab(target);
  }
});

// Lightweight live polls (pause cleanly when hidden -> ~0% background CPU!)
setInterval(async () => {
  if (document.hidden) return;
  try {
    const r = await fetch("/api/ram", { cache: "no-store" });
    const d = await r.json();
    if (d.ok && state.overview) {
      state.overview.ram = d;
      renderTopbar();
    }
  } catch {}
}, 12000);

setInterval(() => {
  if (!document.hidden && !state.syncing && !state.lightbox && !state.modal) {
    fetchOverview(false, { background: true });
  }
}, 30000);

// Boot
{
  const initialHash = location.hash.replace(/^#/, "");
  const validTabs = new Set(["home", "work", "personal", "visuals", "health"]);
  if (initialHash.startsWith("project/")) {
    const pid = decodeURIComponent(initialHash.slice(8));
    history.replaceState({ tab: "project", projectId: pid }, "", `#project/${encodeURIComponent(pid)}`);
    fetchOverview(false).then(() => openProject(pid, null, false, false));
  } else {
    const startTab = validTabs.has(initialHash) ? initialHash : "home";
    state.tab = startTab;
    history.replaceState({ tab: startTab, projectId: null }, "", `#${startTab}`);
    render();
    fetchOverview(false);
    if (startTab === "visuals") fetchVisuals(false);
  }
}
