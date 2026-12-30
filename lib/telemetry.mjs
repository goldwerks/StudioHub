// Built-in Health, Macros & AI Quota Telemetry (Oura Cloud v2 + Intervals.icu v1 + Demo Fallback)

import fs from "node:fs";
import path from "node:path";
import {
  HOME,
  HEALTH_SETTINGS_FILE,
  HEALTH_CACHE_FILE,
  OURA_HISTORY_FILE,
  MACRO_LOG_FILE,
  readJsonSafe,
  writeJsonAtomic,
  localDateIso,
} from "./store.mjs";

const KM_PER_MI = 1.609344;

function daysBetween(aIso, bIso) {
  if (!aIso || !bIso) return null;
  const a = Date.parse(`${aIso}T12:00:00Z`);
  const b = Date.parse(`${bIso}T12:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.round((b - a) / 86400000)) : null;
}

function startOfWeekIso(todayIso) {
  const dt = new Date(`${todayIso}T12:00:00`);
  const dow = dt.getDay();
  dt.setDate(dt.getDate() + (dow === 0 ? -6 : 1 - dow));
  return localDateIso(dt);
}

function shiftDateIso(baseIso, deltaDays) {
  const dt = new Date(`${baseIso}T12:00:00`);
  dt.setDate(dt.getDate() + deltaDays);
  return localDateIso(dt);
}

function classifySport(name) {
  const n = String(name || "").toLowerCase();
  if (/cycl|ride|bike|biking|virtualride/.test(n)) return "cycling";
  if (/strength|lift|gym|kettlebell|cross|functional/.test(n)) return "lifting";
  if (/run|jog|trail/.test(n)) return "running";
  if (/surf/.test(n)) return "surfing";
  if (/swim/.test(n)) return "swimming";
  if (/yoga|pilates|stretch/.test(n)) return "yoga";
  return "other";
}

function buildDemoHealth(todayIso, settings) {
  const rideGoal = Number(settings.weeklyRideGoalHours || 5);
  const liftGoal = Number(settings.weeklyLiftGoalCount || 3);
  const rhrAlertBpm = Number(settings.rhrAlertBpm || 55);
  const sleep7d = [
    { date: shiftDateIso(todayIso, -6), sleepHours: 7.4 },
    { date: shiftDateIso(todayIso, -5), sleepHours: 8.1 },
    { date: shiftDateIso(todayIso, -4), sleepHours: 7.8 },
    { date: shiftDateIso(todayIso, -3), sleepHours: 7.2 },
    { date: shiftDateIso(todayIso, -2), sleepHours: 8.3 },
    { date: shiftDateIso(todayIso, -1), sleepHours: 7.6 },
    { date: todayIso, sleepHours: 7.9 },
  ];
  return {
    scannedAt: Math.floor(Date.now() / 1000),
    today: todayIso,
    oura: {
      date: todayIso,
      sleepHours: 7.9,
      deepHours: 1.55,
      remHours: 1.95,
      coreHours: 4.4,
      efficiency: 90,
      rhr: 48,
      rhrAlertBpm,
      rhrAlertActive: 48 >= rhrAlertBpm,
      hrv: 62,
      readiness: 87,
      sleepScore: 86,
      respRate: 13.4,
      steps: 8420,
      stepsDate: todayIso,
      activeKcal: 540,
      liveApi: false,
      historyDaysCount: 7,
      sleep7d,
    },
    cycling: {
      ridesThisWeek: 2,
      hoursThisWeek: 3.2,
      milesThisWeek: 51.4,
      goalHours: rideGoal,
      hoursLeft: Math.max(0, Number((rideGoal - 3.2).toFixed(1))),
      pctComplete: Math.min(100, Math.round((3.2 / Math.max(0.5, rideGoal)) * 100)),
      recentRides: [
        { date: shiftDateIso(todayIso, -1), durationMin: 105, distanceMi: 28.6, avgPower: 172, avgHr: 138 },
        { date: shiftDateIso(todayIso, -3), durationMin: 87, distanceMi: 22.8, avgPower: 165, avgHr: 135 },
      ],
    },
    lifting: {
      thisWeekCount: 2,
      goalCount: liftGoal,
      liftsLeft: Math.max(0, liftGoal - 2),
      pctComplete: Math.min(100, Math.round((2 / Math.max(1, liftGoal)) * 100)),
      recentLifts: [
        { name: "Upper Strength", date: shiftDateIso(todayIso, -1), durationMin: 48, kcal: 295, avgHr: 112 },
        { name: "Lower & Core", date: shiftDateIso(todayIso, -4), durationMin: 45, kcal: 310, avgHr: 116 },
      ],
    },
    cadence: {
      lifting: { daysAgo: 1, durationMin: 48, thisWeekCount: 2 },
      cycling: { daysAgo: 1, durationMin: 105, thisWeekCount: 2 },
      running: { daysAgo: 5, durationMin: 34, thisWeekCount: 0 },
      surfing: { daysAgo: 9, durationMin: 75, thisWeekCount: 0 },
      swimming: { daysAgo: 6, durationMin: 40, thisWeekCount: 0 },
      yoga: { daysAgo: 3, durationMin: 25, thisWeekCount: 1 },
    },
    sources: { ouraLive: false, intervals: false, gdriveWorkouts: false, demoMode: true },
  };
}

export async function fetchHealthSnapshot(force = false) {
  const settings = readJsonSafe(HEALTH_SETTINGS_FILE, {}) || {};
  const ouraToken = String(process.env.OURA_ACCESS_TOKEN || settings.ouraToken || "").trim();
  const icuAthlete = String(process.env.INTERVALS_ATHLETE_ID || settings.intervalsAthleteId || "").trim();
  const icuKey = String(process.env.INTERVALS_API_KEY || settings.intervalsApiKey || "").trim();
  const todayIso = localDateIso();
  const weekStartIso = startOfWeekIso(todayIso);

  if (!ouraToken && (!icuAthlete || !icuKey)) {
    return buildDemoHealth(todayIso, settings);
  }

  const cache = readJsonSafe(HEALTH_CACHE_FILE, {}) || {};
  const history = readJsonSafe(OURA_HISTORY_FILE, { days: {} }) || { days: {} };
  const nowMs = Date.now();
  let ouraConnected = false;

  if (ouraToken) {
    if (!force && cache.ouraFetchedAt && nowMs - cache.ouraFetchedAt < 180000 && Object.keys(history.days || {}).length > 0) {
      ouraConnected = true;
    } else {
      const startIso = shiftDateIso(todayIso, -14);
      const endIso = shiftDateIso(todayIso, 1);
      const headers = { Authorization: `Bearer ${ouraToken}`, Accept: "application/json" };
      const getOura = async (ep) => {
        try {
          const r = await fetch(`https://api.ouraring.com/v2/usercollection/${ep}?start_date=${startIso}&end_date=${endIso}`, { headers, signal: AbortSignal.timeout(8000) });
          if (!r.ok) return null;
          const j = await r.json();
          return Array.isArray(j?.data) ? j.data : [];
        } catch {
          return null;
        }
      };
      const [readiness, activity, dailySleep, sleeps] = await Promise.all([
        getOura("daily_readiness"),
        getOura("daily_activity"),
        getOura("daily_sleep"),
        getOura("sleep"),
      ]);
      if (readiness || activity || dailySleep || sleeps) {
        ouraConnected = true;
        const touch = (d) => (history.days[d] = history.days[d] || { date: d });
        for (const r of readiness || []) if (r?.day && r.score != null) touch(r.day).readiness = Math.round(Number(r.score));
        for (const ds of dailySleep || []) if (ds?.day && ds.score != null) touch(ds.day).sleepScore = Math.round(Number(ds.score));
        for (const a of activity || []) {
          if (!a?.day) continue;
          const d = touch(a.day);
          if (a.steps != null) d.steps = Math.round(Number(a.steps));
          if (a.active_calories != null) d.activeKcal = Math.round(Number(a.active_calories));
        }
        const bestSleep = new Map();
        for (const s of sleeps || []) {
          if (!s?.day || s.type === "deleted") continue;
          const dur = Number(s.total_sleep_duration || 0);
          if (dur > (bestSleep.get(s.day)?.dur || 0)) bestSleep.set(s.day, { dur, s });
        }
        for (const [day, { dur, s }] of bestSleep.entries()) {
          const d = touch(day);
          d.sleepHours = Number((dur / 3600).toFixed(2));
          d.deepHours = Number((Number(s.deep_sleep_duration || 0) / 3600).toFixed(2));
          d.remHours = Number((Number(s.rem_sleep_duration || 0) / 3600).toFixed(2));
          d.coreHours = Number((Number(s.light_sleep_duration || 0) / 3600).toFixed(2));
          if (s.efficiency != null) d.efficiency = Math.round(Number(s.efficiency));
          if (s.lowest_heart_rate != null) d.rhr = Math.round(Number(s.lowest_heart_rate));
          if (s.average_hrv != null) d.hrv = Math.round(Number(s.average_hrv));
          if (s.average_breath != null) d.respRate = Number(Number(s.average_breath).toFixed(1));
        }
        cache.ouraFetchedAt = nowMs;
        writeJsonAtomic(OURA_HISTORY_FILE, history);
      }
    }
  }

  let icuConnected = false;
  let workouts = [];
  if (icuAthlete && icuKey) {
    if (!force && cache.icuFetchedAt && nowMs - cache.icuFetchedAt < 180000 && Array.isArray(cache.icuActivities)) {
      icuConnected = true;
      workouts = cache.icuActivities;
    } else {
      try {
        const auth = Buffer.from(`API_KEY:${icuKey}`).toString("base64");
        const oldest = shiftDateIso(todayIso, -60);
        const r = await fetch(`https://intervals.icu/api/v1/athlete/${encodeURIComponent(icuAthlete)}/activities?oldest=${oldest}&newest=${todayIso}`, {
          headers: { Authorization: `Basic ${auth}`, Accept: "application/json" },
          signal: AbortSignal.timeout(8500),
        });
        if (r.ok) {
          const arr = await r.json();
          icuConnected = true;
          workouts = (Array.isArray(arr) ? arr : []).map((a) => ({
            date: String(a.start_date_local || "").slice(0, 10),
            name: a.name || a.type || "Workout",
            sport: classifySport(a.type || a.name),
            durationMin: Math.round(Number(a.moving_time || a.elapsed_time || 0) / 60),
            distanceMi: a.distance ? Number((Number(a.distance) / 1000 / KM_PER_MI).toFixed(1)) : null,
            kcal: a.calories ? Math.round(Number(a.calories)) : null,
            avgHr: a.average_heartrate ? Math.round(Number(a.average_heartrate)) : null,
            avgPower: a.icu_average_watts ? Math.round(Number(a.icu_average_watts)) : null,
          })).filter((w) => w.date);
          cache.icuFetchedAt = nowMs;
          cache.icuActivities = workouts;
        }
      } catch {}
    }
  }
  writeJsonAtomic(HEALTH_CACHE_FILE, cache);

  workouts.sort((a, b) => b.date.localeCompare(a.date));
  const sortedDays = Object.values(history.days || {}).filter((d) => d?.date).sort((a, b) => a.date.localeCompare(b.date));
  const latestSleep = [...sortedDays].reverse().find((d) => Number(d.sleepHours) > 0) || sortedDays[sortedDays.length - 1] || {};
  const latestAct = [...sortedDays].reverse().find((d) => d.steps != null) || latestSleep;
  const rhrAlertBpm = Number(settings.rhrAlertBpm ?? 55);
  const rideGoal = Number(settings.weeklyRideGoalHours ?? 5);
  const liftGoal = Number(settings.weeklyLiftGoalCount ?? 3);

  const ridesWk = workouts.filter((w) => w.sport === "cycling" && w.date >= weekStartIso && w.date <= todayIso);
  const rideHrs = Number((ridesWk.reduce((s, r) => s + r.durationMin, 0) / 60).toFixed(2));
  const rideMiles = Number(ridesWk.reduce((s, r) => s + (r.distanceMi || 0), 0).toFixed(1));

  const cadence = {};
  for (const sp of ["lifting", "cycling", "running", "surfing", "swimming", "yoga"]) {
    const list = workouts.filter((w) => w.sport === sp);
    const wkCount = list.filter((w) => w.date >= weekStartIso && w.date <= todayIso).length;
    cadence[sp] = list[0]
      ? { date: list[0].date, daysAgo: daysBetween(list[0].date, todayIso), durationMin: list[0].durationMin, thisWeekCount: wkCount }
      : { date: null, daysAgo: null, durationMin: null, thisWeekCount: 0 };
  }

  return {
    scannedAt: Math.floor(Date.now() / 1000),
    today: todayIso,
    oura: {
      date: latestSleep.date || todayIso,
      sleepHours: latestSleep.sleepHours ?? null,
      deepHours: latestSleep.deepHours ?? null,
      remHours: latestSleep.remHours ?? null,
      coreHours: latestSleep.coreHours ?? null,
      efficiency: latestSleep.efficiency ?? null,
      rhr: latestSleep.rhr ?? null,
      rhrAlertBpm,
      rhrAlertActive: latestSleep.rhr != null && latestSleep.rhr >= rhrAlertBpm,
      hrv: latestSleep.hrv ?? null,
      readiness: latestSleep.readiness ?? null,
      sleepScore: latestSleep.sleepScore ?? null,
      respRate: latestSleep.respRate ?? null,
      steps: latestAct.steps ?? null,
      stepsDate: latestAct.date ?? todayIso,
      activeKcal: latestAct.activeKcal ?? null,
      liveApi: ouraConnected,
      historyDaysCount: sortedDays.length,
      sleep7d: sortedDays.filter((d) => Number(d.sleepHours) > 0).slice(-7).map((d) => ({ date: d.date, sleepHours: d.sleepHours })),
    },
    cycling: {
      ridesThisWeek: ridesWk.length,
      hoursThisWeek: rideHrs,
      milesThisWeek: rideMiles,
      goalHours: rideGoal,
      hoursLeft: Math.max(0, Number((rideGoal - rideHrs).toFixed(1))),
      pctComplete: rideGoal > 0 ? Math.min(100, Math.round((rideHrs / rideGoal) * 100)) : 0,
      recentRides: workouts.filter((w) => w.sport === "cycling").slice(0, 5),
    },
    lifting: {
      thisWeekCount: cadence.lifting.thisWeekCount,
      goalCount: liftGoal,
      liftsLeft: Math.max(0, liftGoal - cadence.lifting.thisWeekCount),
      pctComplete: liftGoal > 0 ? Math.min(100, Math.round((cadence.lifting.thisWeekCount / liftGoal) * 100)) : 0,
      recentLifts: workouts.filter((w) => w.sport === "lifting").slice(0, 5),
    },
    cadence,
    sources: { ouraLive: ouraConnected, intervals: icuConnected, gdriveWorkouts: false },
  };
}

export function fetchMacrosSnapshot() {
  const today = localDateIso();
  const doc = readJsonSafe(MACRO_LOG_FILE, { goals: { calories: 2200, protein: 170, carbs: 230, fat: 65 }, entries: [] }) || {};
  const goals = doc.goals || { calories: 2200, protein: 170, carbs: 230, fat: 65 };
  const allEntries = Array.isArray(doc.entries) ? doc.entries : [];
  const todayEntries = allEntries.filter((e) => e && e.date === today);
  const totals = todayEntries.reduce(
    (acc, e) => ({
      calories: acc.calories + (Number(e.calories) || 0),
      protein: acc.protein + (Number(e.protein) || 0),
      carbs: acc.carbs + (Number(e.carbs) || 0),
      fat: acc.fat + (Number(e.fat) || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
  return { date: today, goals, totals, entries: todayEntries };
}

export function fetchUsageSnapshot() {
  // Inspect latest local Codex session rate_limits event if available; otherwise return clean demo gauges
  let codexWeekly = null;
  const codexDir = path.join(HOME, ".codex", "sessions");
  if (fs.existsSync(codexDir)) {
    try {
      const files = [];
      const stack = [codexDir];
      while (stack.length) {
        const d = stack.pop();
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const full = path.join(d, e.name);
          if (e.isDirectory()) stack.push(full);
          else if (e.isFile() && e.name.endsWith(".jsonl")) {
            try { files.push({ full, mtime: fs.statSync(full).mtimeMs, size: fs.statSync(full).size }); } catch {}
          }
        }
      }
      files.sort((a, b) => b.mtime - a.mtime);
      for (const f of files.slice(0, 3)) {
        const len = Math.min(f.size, 131072);
        const fd = fs.openSync(f.full, "r");
        const buf = Buffer.alloc(len);
        fs.readSync(fd, buf, 0, len, f.size - len);
        fs.closeSync(fd);
        for (const ln of buf.toString("utf8").split(/\r?\n/).reverse()) {
          if (!ln.includes('"rate_limits"')) continue;
          try {
            const o = JSON.parse(ln);
            const sec = o.payload?.rate_limits?.secondary || o.payload?.rate_limits?.primary;
            if (sec && sec.used_percent != null) {
              codexWeekly = { leftPercent: Math.max(0, 100 - Number(sec.used_percent)), resetsAt: sec.resets_at || null };
              break;
            }
          } catch {}
        }
        if (codexWeekly) break;
      }
    } catch {}
  }

  const in4d = Math.floor(Date.now() / 1000) + 4 * 86400;
  const in3h = Math.floor(Date.now() / 1000) + 3 * 3600;
  return {
    codex: { weekly: codexWeekly || { leftPercent: 88, resetsAt: in4d } },
    antigravity: { weekly: { leftPercent: 84, resetsAt: in4d }, shortWindow: { leftPercent: 92, resetsAt: in3h } },
  };
}
