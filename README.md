# Studio Hub

**Studio Hub** is an artist-first, local-first desktop and mobile command center for **ChatGPT Codex** and **Google Antigravity** workflows — uniting project briefs, 2-way chat rename sync, PureRef-style visual contact sheets with A/B wipe comparison, micro-task roadmaps, Oura/Intervals training telemetry, and a live PC RAM & stale Node.js server inspector.

Built with **zero external npm dependencies** and **zero background AI token usage** — it reads local session stores directly on disk and ships as a single-file portable Windows x64 executable (`StudioHub.exe`).

---

## Highlights

- **Zero-Scroll Home Dashboard (`1`):** Instant overview of ChatGPT Codex & Antigravity quota gauges, active **Work** and **Personal** project portals, Oura Ring + weekly training bars, and daily macro targets on a single screen.
- **Auto-Discovery & 2-Way Chat Rename Sync (`2` Work · `3` Personal):**
  - Automatically discovers local ChatGPT Codex (`~/.codex`) and Antigravity (`~/.gemini/antigravity`) sessions.
  - Pulls renamed thread titles automatically and lets you rename projects or chats directly inside Studio Hub (`✎`) with 2-way write-back.
  - Pause/Set Inactive (`⏸`) projects off the Home active list without deleting history, move projects between Work ↔ Personal, or hide archived cards.
- **Dated Work To-Do & Collapsible Q1 Roadmap:**
  - Work To-Do board with a searchable, date-grouped **Completed Log** recording exact finish timestamps.
  - Personal Strategy card breaking quarterly goals into inline 20–45 minute micro-tasks that auto-minimize once 100% complete.
- **PureRef-Style Visual Contact Sheet (`4` Visuals):**
  - Automatically indexes generated images, renders, lookdev sheets, and videos across Codex, Antigravity, and project art folders.
  - Includes ★ Favorites pinning, full-resolution Lightbox, one-click image copy (`Ctrl+V` straight into PureRef, Photoshop, or AI), project cover assignment, and an interactive **A/B Wipe Compare Slider**.
- **2-Column Project Workbench & Live Codex Composer:**
  - Inspect *"Where We Left Off"*, open questions, action items, recent files, and a visual prompt timeline for every project.
  - Send follow-up prompts (with pasted or drag-and-dropped reference images) directly into an active ChatGPT Codex thread (`Ctrl+Enter`).
- **Training, Oura & Macro Telemetry (`5` Health):**
  - Single-screen bento for **Oura Ring Cloud v2** (sleep stages, readiness, HRV, minimum HR alert, live steps, 7-day sleep bars), **Today's Macros**, **Intervals.icu** weekly cycling & strength goals, and 6-sport **Activity Cadence**.
  - Ships with realistic demo telemetry out of the box — connect your own Oura Personal Access Token and Intervals.icu API key anytime via `⚙ Sync Settings`.
- **PC Memory & Node.js Server Inspector:**
  - Live RAM badge in the top bar, automatic Windows toast notifications at ≥80% and ≥90% memory pressure, and one-click cleanup for orphaned Node.js dev servers.
- **Mobile Wi-Fi Companion PWA:**
  - Open `http://<your-pc-lan-ip>:8820` on your phone over local Wi-Fi (or copy the URL from the Studio Hub system tray icon) and **Add to Home Screen**.

---

## Quick Start (Portable Windows `.exe`)

1. Download **`StudioHub.exe`** from the latest [GitHub Release](https://github.com/goldwerks/StudioHub/releases).
2. Double-click **`StudioHub.exe`**.
   - Starts the local Studio Hub server in the background on `http://127.0.0.1:8820` (no console window, Node runtime bundled).
   - Opens a dark borderless desktop app window (`Chrome` or `Edge` `--app` mode) and adds a **Studio Hub** icon to the Windows System Tray (`Open Studio Hub`, `Copy Mobile Wi-Fi URL`, `Open Data Folder`, `Quit Studio Hub`).

---

## Run from Source

Requires **Node.js 20+** on Windows 10/11 (no `npm install` needed — zero third-party packages):

```powershell
git clone https://github.com/goldwerks/StudioHub.git
cd StudioHub
node server.mjs
```

Then open `http://127.0.0.1:8820` in your browser.

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `STUDIO_HUB_PORT` | `8820` | HTTP port for desktop & LAN mobile access |
| `STUDIO_HUB_HOST` | `0.0.0.0` | Bind address (`127.0.0.1` for local-only) |
| `STUDIO_HUB_DATA_DIR` | `~/.config/studio-hub` | Local directory for user state, notes, todos & settings |
| `OURA_ACCESS_TOKEN` | *(optional)* | Oura Cloud API v2 Personal Access Token (can also be set in UI) |
| `INTERVALS_ATHLETE_ID` | *(optional)* | Intervals.icu Athlete ID (can also be set in UI) |
| `INTERVALS_API_KEY` | *(optional)* | Intervals.icu API Key (can also be set in UI) |

---

## Building `StudioHub.exe` Locally

On any Windows 10/11 x64 PC with Node.js installed (uses built-in `.NET Framework` `csc.exe` — no Visual Studio install required):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-exe.ps1
```

Outputs a single self-contained portable executable to `dist\StudioHub.exe`.

---

## Keyboard & Mouse Shortcuts

| Shortcut | Action |
| --- | --- |
| `1` | **Home** overview |
| `2` | **Work** projects & dated Work To-Do log |
| `3` | **Personal** Q1 roadmap & projects |
| `4` | **Visuals** PureRef-style contact sheet |
| `5` | **Health** Oura, macros & training overview |
| `Ctrl + Enter` | Send follow-up prompt in Project Workbench Codex composer |
| `←` / `→` | Previous / Next visual in full-screen Lightbox |
| `Esc` | Close Lightbox or active modal |
| `Mouse Back / Forward` | Navigate view and project history |

---

## Privacy & Local Storage

Studio Hub is **100% local-first**:
- All user data, project metadata, to-do logs, custom covers, and optional API keys are stored locally in `~/.config/studio-hub/` outside the repository.
- First launch seeds clean 3D/concept-art demo projects, procedural SVG lookdev contact sheets, and demo telemetry so you can explore every workflow immediately.

---

## License

MIT © [Dmitriy Golovinov (goldwerks)](https://github.com/goldwerks)
