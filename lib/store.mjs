// Runtime Data Store & First-Run Demo Dataset Seeder
// Stores user configuration & local data in ~/.config/studio-hub (or STUDIO_HUB_DATA_DIR).
// On first launch, seeds realistic 3D/Concept Artist demo projects, roadmap, and procedural SVG renders.

import fs from "node:fs";
import path from "node:path";
import os from "node:os";

export const HOME = os.homedir();
export const DATA_DIR = process.env.STUDIO_HUB_DATA_DIR || path.join(HOME, ".config", "studio-hub");
export const COVERS_DIR = path.join(DATA_DIR, "covers");
export const DEMO_MEDIA_DIR = path.join(DATA_DIR, "demo-media");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

export const PROJECTS_FILE = path.join(DATA_DIR, "projects.json");
export const ROADMAP_FILE = path.join(DATA_DIR, "strategy-roadmap.json");
export const NOTES_FILE = path.join(DATA_DIR, "project-notes.json");
export const TODOS_FILE = path.join(DATA_DIR, "todos.json");
export const UNTRACKED_FILE = path.join(DATA_DIR, "untracked-chats.json");
export const CHAT_TITLES_FILE = path.join(DATA_DIR, "chat-titles.json");
export const PINS_FILE = path.join(DATA_DIR, "pinned-visuals.json");
export const DISCOVER_STATE_FILE = path.join(DATA_DIR, "auto-discover-state.json");
export const HEALTH_SETTINGS_FILE = path.join(DATA_DIR, "health-settings.json");
export const HEALTH_CACHE_FILE = path.join(DATA_DIR, "health-cache.json");
export const OURA_HISTORY_FILE = path.join(DATA_DIR, "oura-history.json");
export const MACRO_LOG_FILE = path.join(DATA_DIR, "macro-log.json");

export function readJsonSafe(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return fallback;
  }
}

export function writeJsonAtomic(filePath, obj) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, filePath);
}

export function localDateIso(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function makeDemoSvg({ title, subtitle, accentA, accentB, gridColor }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0d111c"/>
      <stop offset="55%" stop-color="#141a2b"/>
      <stop offset="100%" stop-color="#090b11"/>
    </linearGradient>
    <linearGradient id="glow" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${accentA}" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="${accentB}" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <rect width="1280" height="720" fill="url(#bg)"/>
  <g stroke="${gridColor}" stroke-opacity="0.14" stroke-width="1">
    <line x1="0" y1="180" x2="1280" y2="180"/><line x1="0" y1="360" x2="1280" y2="360"/><line x1="0" y1="540" x2="1280" y2="540"/>
    <line x1="320" y1="0" x2="320" y2="720"/><line x1="640" y1="0" x2="640" y2="720"/><line x1="960" y1="0" x2="960" y2="720"/>
  </g>
  <circle cx="880" cy="320" r="210" fill="url(#glow)"/>
  <polygon points="480,520 690,190 910,520" fill="none" stroke="${accentA}" stroke-width="4" stroke-opacity="0.8"/>
  <rect x="330" y="250" width="280" height="270" rx="18" fill="#0d1018" fill-opacity="0.72" stroke="${accentB}" stroke-width="2.5"/>
  <text x="72" y="618" fill="#f5f6fa" font-family="Segoe UI, system-ui, sans-serif" font-size="40" font-weight="700">${title}</text>
  <text x="72" y="658" fill="#9ea7b8" font-family="Segoe UI, system-ui, sans-serif" font-size="20" font-weight="600">${subtitle}</text>
</svg>\n`;
}

export function ensureDataSeeded() {
  for (const dir of [DATA_DIR, COVERS_DIR, DEMO_MEDIA_DIR, UPLOADS_DIR]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }

  // Seed procedural SVG demo visuals if demo-media is empty
  const demoSpecs = [
    { file: "halcyon_canal_lighting_v03.svg", projectId: "project-halcyon", title: "Halcyon Canal — Sunlit Overhang Pass", subtitle: "UE5.5 Stylized HLSL · Directional Brushwork Post-Process", accentA: "#7d5fff", accentB: "#32ade6", gridColor: "#7d5fff" },
    { file: "halcyon_trim_sheet_01.svg", projectId: "project-halcyon", title: "Master Trim Sheet 01 — Brass & Stone", subtitle: "2K Painterly Normal + Curvature Mask Breakdown", accentA: "#30d158", accentB: "#7d5fff", gridColor: "#30d158" },
    { file: "chronos_forge_weapon_kit.svg", projectId: "chronos-forge", title: "Chronos Forge — Modular Hilt & Blade Kit", subtitle: "Hard-Surface Sub-D Blockout · Callout Sheet A", accentA: "#0a84ff", accentB: "#5e5ce6", gridColor: "#0a84ff" },
    { file: "chronos_forge_lookdev_turntable.svg", projectId: "chronos-forge", title: "Chronos Forge — Anisotropic Bronze Lookdev", subtitle: "Studio 3-Point Rig · Roughness Calibration", accentA: "#ff9f0a", accentB: "#ff375f", gridColor: "#ff9f0a" },
    { file: "aether_drift_cockpit_hud.svg", projectId: "aether-drift-vr", title: "Aether Drift VR — Diegetic Cockpit Shader", subtitle: "90Hz Stereo Frame Budget · Single-Pass Glass", accentA: "#32ade6", accentB: "#10a37f", gridColor: "#32ade6" },
    { file: "voxel_foundry_ao_bake.svg", projectId: "voxel-foundry", title: "Voxel Foundry — Greedy Mesh & Vertex AO", subtitle: "Automated Kitbash Chunker · 82% Tri Reduction", accentA: "#10a37f", accentB: "#0a84ff", gridColor: "#10a37f" },
  ];
  for (const sp of demoSpecs) {
    const out = path.join(DEMO_MEDIA_DIR, sp.file);
    if (!fs.existsSync(out)) {
      fs.writeFileSync(out, makeDemoSvg(sp), "utf8");
    }
  }

  if (!fs.existsSync(PROJECTS_FILE)) {
    writeJsonAtomic(PROJECTS_FILE, {
      version: 1,
      projects: [
        {
          id: "chronos-forge",
          name: "Chronos Forge",
          tag: "GAME",
          category: "work",
          antigravity: false,
          folder: DEMO_MEDIA_DIR,
          note: "Stylized action RPG · Modular weapon kit, trim sheets & shader lookdev",
          status: "Active",
          color: "#0a84ff",
          demoMediaPrefix: "chronos_forge_",
          shortcuts: [{ label: "Demo Renders", folder: DEMO_MEDIA_DIR }],
        },
        {
          id: "aether-drift-vr",
          name: "Aether Drift VR",
          tag: "VR",
          category: "work",
          antigravity: false,
          folder: DEMO_MEDIA_DIR,
          note: "90Hz stereo cockpit lookdev, diegetic glass HUD & draw-call budget pass",
          status: "Building",
          color: "#32ade6",
          demoMediaPrefix: "aether_drift_",
        },
        {
          id: "voxel-foundry",
          name: "Voxel Foundry",
          tag: "TOOL",
          category: "work",
          antigravity: false,
          folder: DEMO_MEDIA_DIR,
          note: "Procedural voxel-to-mesh kitbash generator & baked vertex AO pipeline",
          status: "Active",
          color: "#10a37f",
          demoMediaPrefix: "voxel_foundry_",
        },
        {
          id: "bastion-greybox",
          name: "Bastion Courtyard",
          tag: "MAP",
          category: "work",
          antigravity: false,
          folder: DEMO_MEDIA_DIR,
          note: "Sightline & vertical traversal blockout — parked until lighting lock",
          status: "Paused",
          color: "#ff9f0a",
        },
        {
          id: "shader-atlas",
          name: "Shader Atlas",
          tag: "ART",
          category: "work",
          antigravity: false,
          folder: DEMO_MEDIA_DIR,
          note: "Real-time anisotropic metal, foliage wind & subsurface material library",
          status: "Finished",
          color: "#5e5ce6",
        },
        {
          id: "project-halcyon",
          name: "Project Halcyon",
          tag: "UE5",
          category: "personal",
          antigravity: true,
          folder: DEMO_MEDIA_DIR,
          note: "UE5.5 stylized canal environment & custom painterly brushwork HLSL post-process",
          status: "Active",
          color: "#7d5fff",
          demoMediaPrefix: "halcyon_",
          shortcuts: [{ label: "Concept Sheets", folder: DEMO_MEDIA_DIR }],
        },
        {
          id: "studio-portfolio",
          name: "Artist Portfolio",
          tag: "WEB",
          category: "personal",
          antigravity: true,
          folder: DEMO_MEDIA_DIR,
          note: "Environment art breakdowns, shader interactive comparisons & reel",
          status: "Building",
          color: "#30d158",
        },
        {
          id: "macro-dial-pad",
          name: "CNC Macro Dial",
          tag: "HARDWARE",
          category: "personal",
          antigravity: true,
          folder: DEMO_MEDIA_DIR,
          note: "Anodized aluminum rotary encoder & OLED viewport shortcut pad",
          status: "Finished",
          color: "#30b0c7",
        },
      ],
    });
  }

  if (!fs.existsSync(ROADMAP_FILE)) {
    writeJsonAtomic(ROADMAP_FILE, {
      version: 1,
      title: "Q1 Studio Environment & Rendering Pipeline Sprint",
      activeMonthId: "jan",
      currentFocus: {
        phase: "Phase 1 · Lookdev & Greybox Lock",
        headline: "Lock Stylized HLSL Post-Process + Modular Canal Kit",
        items: [
          {
            id: "f1",
            text: "Lock stylized HLSL painterly post-process & hero lighting corner at 60fps",
            done: false,
            microTasks: [
              { id: "T1", mins: 30, title: "Directional Kuwahara post-process material pass", detail: "Tune 4-sector anisotropic kernel & edge-preserving depth falloff.", done: true, completedDate: localDateIso() },
              { id: "T2", mins: 25, title: "Shadow hue-shift & skylight bounce calibration", detail: "Cool teal occluded shadows vs warm sunlit limestone key.", done: true, completedDate: localDateIso() },
              { id: "T3", mins: 35, title: "Water surface shader — depth absorption & stylized foam", detail: "Single-layer water with hand-painted flowmap distortion.", done: false },
              { id: "T4", mins: 30, title: "60fps GPU profile & Lumen screen-trace budget check", detail: "Verify <11.5ms frame time at 1440p TSR Quality.", done: false },
            ],
          },
          {
            id: "f2",
            text: "Assemble 10-piece modular architectural kit + 2 master trim sheets",
            done: false,
            microTasks: [
              { id: "K1", mins: 35, title: "Master Trim Sheet 01 — Carved Stone & Molding", detail: "Sculpt high-poly bevels, bake normal/AO/curvature, author base generator.", done: true, completedDate: localDateIso() },
              { id: "K2", mins: 35, title: "Master Trim Sheet 02 — Aged Brass & Riveted Iron", detail: "Anisotropic brushed metal roughness + oxidation mask.", done: false },
              { id: "K3", mins: 40, title: "Archway, canal wall & balcony modular snap kit", detail: "50cm grid snaps, clean pivot conventions & lightmap UVs.", done: false },
            ],
          },
          {
            id: "f3",
            text: "Publish portfolio breakdown pages & side-by-side shader sliders",
            done: false,
            microTasks: [
              { id: "P1", mins: 25, title: "Capture lit / unlit / wireframe / normal buffer passes", detail: "High-res 4K stills from locked cine camera bookmarks.", done: false },
              { id: "P2", mins: 30, title: "Export 12-second H.264 60fps hero camera dolly clip", detail: "Subtle foliage wind & water reflection motion.", done: false },
            ],
          },
          {
            id: "f4",
            text: "Workspace folder structure, naming conventions & asset cap sheet",
            done: true,
            microTasks: [
              { id: "S1", mins: 20, title: "Lock UE5 project folder & naming prefixes (SM_, MI_, T_)", detail: "Clean marketplace-style content hierarchy.", done: true, completedDate: localDateIso() },
              { id: "S2", mins: 25, title: "Curate 15-frame lighting & brushwork reference board", detail: "Value hierarchy, color script & architectural proportions.", done: true, completedDate: localDateIso() },
            ],
          },
        ],
      },
      months: [
        { id: "jan", short: "M1", dates: "Month 1", theme: "Greybox & Shader Proof", color: "#7d5fff", goal: "100% Hero Corner @ 60fps + Custom Painterly Post-Process", gate: "Milestone 1: Locked Camera & Lighting Key" },
        { id: "feb", short: "M2", dates: "Month 2", theme: "Modular Kit & Trims", color: "#0a84ff", goal: "10-Piece Modular Kit, 2 Trim Sheets, Hero Prop & PCG Scatter", gate: "Milestone 2: Hard Asset Freeze" },
        { id: "mar", short: "M3", dates: "Month 3", theme: "Polish & Turntables", color: "#30d158", goal: "GPU Profiling, LODs, Buffer Breakdowns & 4K Cine Renders", gate: "Milestone 3: Final Portfolio Publish" },
        { id: "apr", short: "M4", dates: "Month 4", theme: "Open-Source Tooling", color: "#ff9f0a", goal: "Package Reusable Shader Nodes & Pipeline Utilities", gate: "Milestone 4: Public Release" },
      ],
    });
  }

  if (!fs.existsSync(TODOS_FILE)) {
    const now = new Date();
    const today = localDateIso(now);
    writeJsonAtomic(TODOS_FILE, {
      version: 1,
      items: [
        {
          id: "td-demo-1",
          category: "work",
          text: "Review anisotropic bronze roughness values under studio HDRI",
          projectId: "chronos-forge",
          createdAt: now.toISOString(),
          createdDate: today,
          done: false,
          completedAt: null,
          completedDate: null,
        },
        {
          id: "td-demo-2",
          category: "work",
          text: "Verify 90Hz stereo draw-call count on cockpit glass shader",
          projectId: "aether-drift-vr",
          createdAt: now.toISOString(),
          createdDate: today,
          done: false,
          completedAt: null,
          completedDate: null,
        },
        {
          id: "td-demo-3",
          category: "work",
          text: "Export greedy-mesh vertex AO test comparison sheet",
          projectId: "voxel-foundry",
          createdAt: now.toISOString(),
          createdDate: today,
          done: true,
          completedAt: now.toISOString(),
          completedDate: today,
        },
      ],
    });
  }

  if (!fs.existsSync(HEALTH_SETTINGS_FILE)) {
    writeJsonAtomic(HEALTH_SETTINGS_FILE, {
      weeklyRideGoalHours: 5,
      weeklyLiftGoalCount: 3,
      rhrAlertBpm: 55,
      ouraToken: "",
      intervalsAthleteId: "",
      intervalsApiKey: "",
      workoutMetricsDir: "",
    });
  }

  if (!fs.existsSync(MACRO_LOG_FILE)) {
    const today = localDateIso();
    writeJsonAtomic(MACRO_LOG_FILE, {
      version: 1,
      goals: { calories: 2200, protein: 170, carbs: 230, fat: 65 },
      entries: [
        { id: "m-demo-1", date: today, time: "8:30 AM", ts: Date.now() - 14400000, meal: "Double Espresso & Greek Yogurt Berry Bowl", calories: 460, protein: 38, carbs: 52, fat: 11, source: "demo" },
        { id: "m-demo-2", date: today, time: "12:45 PM", ts: Date.now() - 3600000, meal: "Grilled Chicken, Jasmine Rice & Avocado", calories: 780, protein: 62, carbs: 84, fat: 21, source: "demo" },
      ],
    });
  }
}
