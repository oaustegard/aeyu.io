/**
 * Dashboard Screen
 * Main screen after login — shows recent activities, awards, sync controls,
 * and inline sync progress. Auto-triggers backfill for new users.
 *
 * Awards are deferred until initial backfill is complete so that comparative
 * awards (Year Best, Recent Best) have full segment history to work with.
 */

import { html } from "htm/preact";
import { signal, effect } from "@preact/signals";
import { useEffect, useState } from "preact/hooks";
import { authState, disconnect, startOAuth } from "../auth.js";
import {
  startAutoSync,
  stopAutoSync,
  manualSync,
  updateSyncWindow,
  syncRoutes,
  syncProgress,
  rateLimitStatus,
  isSyncing,
} from "../sync.js";
import { computeAwardsForActivities, computeStreakData } from "../awards.js";
import {
  getAllActivities,
  getAllSegments,
  getActivitiesWithoutEfforts,
  getSyncState,
  updateSyncState,
  clearAllData,
  getResetEvent,
  setResetEvent,
  clearResetEvent,
  getUserConfig,
  setUserConfig,
  exportSettings,
  importSettings,
  getAllRoutes,
  getStravaRoutes,
} from "../db.js";
import { navigate } from "../app.js";
import {
  unitSystem,
  loadUnitPreference,
  setUnitPreference,
  formatDistance,
  formatTime,
  formatDateWeekday,
  formatElevation,
  formatSpeed,
  formatPower,
} from "../units.js";
import { isDemo, exitDemo } from "../demo.js";
import { renderIconSVG } from "../icons.js";
import { AWARD_LABELS, AWARD_GROUPS } from "../award-config.js";
import { computeFitnessSummary } from "../fitness.js";
import { getAllTimeBestCurve, estimateFTP, POWER_CURVE_DURATIONS, DURATION_LABELS } from "../power-curve.js";
import { estimateCriticalPower } from "../critical-power.js";
import { StickyHeader, headerCompact } from "./StickyHeader.js";
import { buildLLMContext, contextToMarkdown, convertContextUnits } from "../export-llm.js";
import { detectRoutes } from "../routes.js";
import { TrendChart } from "./TrendChart.js";
import { ZoneBar, POWER_ZONE_COLORS } from "./ZoneBars.js";
import { installContext } from "../install.js";

// FAQ entries — searchable data structure. Award items derived from AWARD_GROUPS.
export const FAQ_ENTRIES = [
  {
    id: "awards",
    question: "What do the awards mean?",
    items: AWARD_GROUPS.flatMap(g => g.types.map(t => ({
      type: t.type,
      label: AWARD_LABELS[t.type]?.label || t.type,
      desc: t.desc,
    }))),
  },
  {
    id: "form-indicators",
    question: "What are the Form Indicators?",
    answer: "Climb Form (0–100) shows how your recent climb efforts compare to your personal history. It tracks segment times, converts them to estimated power-to-weight, and ranks recent efforts against your all-time range. The sparkline shows your 4-week rolling average over the last 6 months. Trend arrows compare the last 6 weeks to the prior 6 weeks. Aerobic Efficiency measures output per heartbeat (EF = Normalized Power / avg HR, per Friel). Higher = more work per heartbeat = fitter. Only steady-state rides ≥30 min with a power meter are included.",
  },
  {
    id: "no-server",
    question: "How does this work without a server?",
    answer: "Everything runs in your browser. Your activity data is fetched directly from Strava's API and stored locally. Awards are computed on your device. No server receives or stores your data.",
  },
  {
    id: "privacy",
    question: "Is my data private?",
    answer: "Completely. Your Strava data never leaves your browser. No analytics, no tracking, no cookies, no server logs. Apart from loading the app itself, and the Bike Fit model if you use that page, the only network requests go directly to Strava's API.",
  },
  {
    id: "cross-device",
    question: "Why don't I see my data on another device?",
    answer: "Your data lives in your browser's local storage. Each browser/device needs its own Strava connection and sync. No server means no sync between devices — that's the trade-off for complete privacy.",
  },
  {
    id: "missing-awards",
    question: "Why are some segments missing awards?",
    answer: "Segments dominated by traffic lights or stops produce wildly varying times. If your times on a segment vary by more than 50% (coefficient of variation), awards are suppressed since those times reflect traffic, not performance. Season First is the exception — it always counts.",
  },
  {
    id: "power",
    question: "What about power data?",
    answer: "Power is shown for rides with a power meter (measured watts only — estimated power is excluded). Average watts appear in ride summaries and per-segment details. YTD Power awards compare your power output by date across years.",
  },
  {
    id: "comeback-vs-reference",
    question: "Comeback Mode vs Reference Points?",
    answer: "Both track progress from a point in time, but they serve different purposes. Comeback Mode is for injury recovery — it shields you from demoralizing comparisons to your pre-injury self and replaces awards with recovery milestones. Reference Points are lightweight personal markers ('since I got my new bike', 'last 20 efforts') that add 'best since' awards without changing how other awards work. In short: Comeback Mode protects; Reference Points observe.",
  },
  {
    id: "segment-charts",
    question: "What are the segment charts?",
    answer: "Each segment effort in the activity detail view has a sparkline — a small inline chart showing your recent effort history (up to 20 efforts). A trend line overlays the chart using linear regression. Green means you're getting faster, red means you're slowing down, gray means stable. Tap the sparkline to expand it and see your best time, effort count, and improvement rate.",
  },
  {
    id: "share-cards",
    question: "How do share cards work?",
    answer: "From the activity detail view, you can generate shareable images of your rides or individual segment efforts. These are rendered locally on a canvas — nothing is uploaded. Activity share cards show the ride summary, award highlights, and top awards. Segment share cards include a performance chart of your effort history on that segment.",
  },
  {
    id: "search",
    question: "How does search work?",
    answer: "The search bar (magnifying glass icon in the header) filters your activity list by name, date, award type, or segment name. It also searches the FAQ — matching entries appear below your ride results. Press Escape to close the search.",
  },
  {
    id: "heatmap",
    question: "What is the Heatmap?",
    answer: "Every outdoor ride you've synced, drawn as one density map: the brighter the line, the more often you've ridden it. Open it from the avatar menu → Heatmap. Filter by date or year, ride type, bike and average speed, and the map redraws as you drag; pan by dragging, zoom with the scroll wheel or a pinch, and Fit re-centres on what's shown. Press play to watch the map build up over time: each ride draws itself along its route and glows briefly before joining the heat. Drag the timeline to scrub, and tap the 20s label to change the playback length. Town names mark the places your rides pass near (towns of 5,000+ people, from GeoNames); the most-ridden appear first and more show up as you zoom in. Turn them off with Place names in the filter panel. The names come from aeyu.io itself in small regional files, so nothing about where you ride is sent anywhere. It renders on your GPU with WebGPU (Canvas2D in browsers without it), entirely on your device. Rides synced before the heatmap existed need one extra step: press 'Load routes' and it fetches their GPS tracks from Strava's activity list.",
  },
  {
    id: "power-curve",
    question: "What is the fatigue power curve?",
    answer: "Your best average power at every duration from 1 second to 5 hours, split by how much work you had already done in the ride. Open it from the avatar menu → Power curve. Each line is a bin: Fresh is your ordinary power curve, and After 1,000 / 2,000 / 3,000 kJ holds the best efforts that started after at least that much work in the ride, so it shows how much power you keep when tired. The CP and W′ table refits Critical Power from each line's 3–30 minute bests and shows how far CP drops against Fresh. Filter by date or year and by indoor or outdoor rides, and toggle bins on or off; the lines and the fit update instantly. Hover or touch the chart to see the best power at that duration and the ride that set it, and click to open that ride. The heavy step runs once per page load on your GPU with WebGPU, and on the CPU in browsers without it, entirely on your device. It needs the full second-by-second power stream of each ride: new rides store it during sync, and older rides' streams download during sync too, one Strava request per ride paced by the rate limit. Press 'Download now' on the page to fetch them right away.",
  },
  {
    id: "bike-fit",
    question: "What is Bike Fit?",
    answer: "A page that measures your position on the bike from a video. Put the bike on a trainer and the phone about 3 metres to the side, then open Bike Fit from the avatar menu. It finds your joints in the video, measures your knee, hip, back and elbow angles, compares them with published ranges and suggests what to change. Record again after an adjustment to compare before with after. Compare two recordings rather than trust one number: in tests with a drawn rider the knee read 5 to 7° too straight, while the difference between two saddle heights was right within 1°. The video, pictures and measurements stay in this browser. The code loads only when you open the page, and the first recording downloads the model that finds your joints (28 MB). It needs no Strava data.",
  },
  {
    id: "wbal",
    question: "What is W′ balance?",
    answer: "W′ is the amount of work you can do above Critical Power (CP) before you are spent. It drains whenever you ride above CP and refills whenever you ride below it, faster the further below you go. The power page fits CP and W′ by replaying your hardest rides second by second, choosing the pair at which those rides just empty W′ without going below zero, and compares them with the fit from your best efforts alone. The ride page then shows the balance through the ride, with its lowest point and when it happened.",
  },
  {
    id: "ride-replay",
    question: "What is the ride replay and ghost race?",
    answer: "Every ride with GPS gets a replay at the top of its page. The route is a tilted 3D ribbon: its colour is your power, blue below the ride's average through cream to red above it (no power meter means a plain line), its height is elevation, and a curtain under it shows the climbs. Press play and the ride draws itself at its own pace, compressed to 15, 30 or 60 seconds, so slow climbs linger and descents rush by. Segments where you earned an award light up in that award's colour as you finish them, on the curtain under the ribbon when the ribbon is showing power. Drag to turn the view, scroll to zoom, tap the elevation profile to jump, and use the corner button for full screen. Under the replay, pick a segment to race your history: every stored effort on it runs with you, paced like today's effort and scaled to its own time. Together they form a faint glowing crowd that slides up the road, brighter where many of your past efforts are bunched. Your five fastest efforts, your 25th-percentile and median times, and today get their own dots (gold for your best, lavender for the median, a lavender ring for the 25th percentile, white for today), with a live leaderboard. The GPS data is fetched from Strava once per ride, the first time you open it, and kept on your device. The camera button in the replay's header makes a 30-second video to share: it starts on the whole route, follows you up close with the climbs stretched so they read on a phone, then pulls back to the full ride. Rendering takes a few seconds on your device; tap Share when it's ready.",
  },
  {
    id: "ride-streak",
    question: "What is Ride Streak?",
    answer: "Ride Streak counts consecutive weeks where you've ridden at least once. One missed week is forgiven (a 'mulligan') — two consecutive missed weeks break the streak. Group Rides are automatically detected by matching recurring rides on the same day of the week, similar time, and similar starting location. Each group ride includes a trend chart showing average speed and power over time so you can spot trends.",
  },
  {
    id: "power-curve",
    question: "What is the Power Curve?",
    answer: "If you ride with a power meter, the app can fetch your per-second power data and compute your power curve — your best average power at standard durations (5s sprint, 30s, 1 min, 5 min VO2max, 20 min FTP proxy, 60 min sustained). Your FTP is estimated as 95% of your best 20-minute power.",
  },
  {
    id: "durability",
    question: "What is Durability?",
    answer: "For rides with both power and heart-rate data, the activity page shows two within-ride fatigue metrics Strava doesn't. Aerobic decoupling compares your power-to-heart-rate ratio in the first half vs the second half — under 5% means you held your output against a steady heart-rate cost, the mark of a durable aerobic engine. It also reports what the same power band cost in heartbeats early vs late. Longest sustained block shows the longest unbroken stretch you held at or above each heart-rate level — how long you can actually sit in a zone, not just total time accumulated.",
  },
  {
    id: "units",
    question: "Can I switch between metric and imperial?",
    answer: "Yes — tap the unit toggle button in the header (km/mi). This switches all distance, elevation, and speed values between metric and imperial. Your preference is saved locally and persists between sessions.",
  },
  {
    id: "syncing",
    question: "How does syncing work?",
    answer: "After connecting Strava, the app fetches your cycling activities only and detail-fetches each for segment efforts. Sync uses a two-phase approach: your last 13 months are fetched first, then the app backfills to your full sync window. This is resumable — if you close the browser or hit a rate limit, sync picks up where it left off. Strava enforces API rate limits and the app pauses automatically when limits are approached.",
  },
  {
    id: "demo",
    question: "What is Demo Mode?",
    answer: "Demo Mode lets you explore the app without connecting Strava. It loads sample data (~60 activities, 10 segments) into a separate database so you can see how awards, charts, and the dashboard work. Your real data is never touched.",
  },
  {
    id: "routes",
    question: "What are routes and ride clusters?",
    answer: "The app automatically detects recurring routes (ride clusters) by comparing which segments appear on each ride. Two activities are considered the same route if they have similar total distance (within 30%) and at least 50% segment overlap. This powers the Route Season First award, and each route shows trend charts for average speed and power over time. By default, routes are named after the most common activity name in the cluster. To set a custom name, save any ride from the cluster as a Route in Strava and give it the name you want — the app syncs your saved Strava routes and uses those names. You can also manually sync routes from Settings. Route chips appear below the search bar; tap one to see its trend chart and filter to those rides. When searching, the app also clusters matching results to surface repeated routes in your search results.",
  },
  {
    id: "touch-tooltips",
    question: "How do I see award descriptions on my phone?",
    answer: "Long-press any award pill to see its description. On desktop you can hover, but touch screens don't have hover — so a half-second press triggers the tooltip instead.",
  },
  {
    id: "stuck-version",
    question: "The app seems stuck on an old version",
    answer: "The app uses a service worker to work offline, which can sometimes serve cached files after an update. Open Account & Data settings and tap 'Clear cached code and reload' to force a fresh download. This only clears app code — your activity data is not affected.",
  },
  {
    id: "bugs",
    question: "How do I report a bug or request a feature?",
    answer: "File an issue on the GitHub issue tracker at github.com/oaustegard/aeyu.io/issues. Bug reports, feature requests, and general feedback are all welcome.",
  },
  {
    id: "export",
    question: "Can I export my data for an AI coach?",
    answer: "Yes! Open Account & Data settings and use 'Export for AI Coach' to copy a compact summary of your recent training to the clipboard. The export includes weekly volume with kJ totals, week-over-week deltas, zone distribution, power curve trends, monthly trends, and awards. Enable 'Coach mode' for a leaner export that omits your athlete profile and ride list (ideal for a stateful AI coach that already has your baseline). You can also export a single ride from any Activity Detail page. Choose Markdown (best for chat) or JSON (best for structured prompts).",
  },
  {
    id: "toggle-awards",
    question: "Can I hide certain award types?",
    answer: "Yes. Open Rides & Awards settings and scroll to 'Award Toggles.' Each award type has a checkbox — uncheck it to stop that type from appearing on your dashboard and activity detail pages. You can toggle entire groups at once or individual types.",
  },
  {
    id: "aeyu",
    question: 'What does "aeyu" mean?',
    answer: "It's the sound you make at the top of the climb. Really though, it was a URL that was short and available. The letters are the vowels from left to right on the keyboard.",
  },
];

const recentActivities = signal([]);
const activityAwards = signal(new Map());
const stats = signal({ segments: 0, awards: 0 });
const loading = signal(true);
const backfillComplete = signal(false);
const showFaq = signal(false);
const showSettings = signal(false);
const settingsTab = signal("rides"); // "rides" | "account"
const searchQuery = signal("");
const showSearch = signal(false);
const groupFilterIds = signal(null);
const routeFilter = signal(null); // { name, frequency } when filtering by route chip
const allActivities = signal([]);
const deleteConfirmText = signal("");
const showDeleteConfirm = signal(false);
const activeResetEvent = signal(null);
const showResetForm = signal(false);
const resetName = signal("");
const resetDate = signal("");
const referencePoints = signal([]);
const showRefForm = signal(false);
const pendingCount = signal(0);
const steepestClimbName = signal(null);
const streakData = signal(null);
const fitnessData = signal(null);
const powerCurveData = signal(null);
const syncWindowChoice = signal("5y"); // "2y" | "3y" | "5y" | "all" | "custom"
const syncWindowCustomDate = signal("");
const currentSyncAfterEpoch = signal(null);
const showFirstSyncPrompt = signal(false);
const firstSyncChoice = signal("5y");
const exportDays = signal("90");
const exportFormat = signal("markdown");
const exportCoachMode = signal(localStorage.getItem("exportCoachMode") === "true");
const exportStatus = signal(null); // null | "loading" | "copied" | "error"
const COACH_ARTIFACT_URL = "/coach-claude.html";
const coachStatus = signal(null); // null | "loading" | "opened" | "error"
const activeChartHelp = signal(null);
const disabledAwardTypes = signal(new Set());
const dashboardRoutes = signal([]);
const settingsTransferStatus = signal(null); // null | "exported" | "imported" | "error"
const routeSyncStatus = signal(null); // null | "syncing" | "Synced N routes" | "error"
const showReauthPrompt = signal(false);
let searchAwardsTimer = null;
effect(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!query && !groupFilterIds.value) return;
  clearTimeout(searchAwardsTimer);
  searchAwardsTimer = setTimeout(async () => {
    const all = allActivities.value;
    if (!all.length) return;
    const matched = groupFilterIds.value
      ? all.filter((a) => groupFilterIds.value.has(a.id))
      : all.filter((a) => {
          if (a.name && a.name.toLowerCase().includes(query)) return true;
          if (a.start_date_local && a.start_date_local.toLowerCase().includes(query)) return true;
          try {
            if (formatDateWeekday(a.start_date_local).toLowerCase().includes(query)) return true;
          } catch (e) {}
          for (const route of dashboardRoutes.value) {
            if (route.activityIds.includes(a.id) &&
              (route.name.toLowerCase().includes(query) ||
               (route.strava_route_name && route.strava_route_name.toLowerCase().includes(query)))) return true;
          }
          return false;
        });
    const missing = matched.filter((a) => a.has_efforts && !activityAwards.value.has(a.id));
    if (missing.length === 0) return;
    const newAwards = await computeAwardsForActivities(missing, disabledAwardTypes.value);
    const merged = new Map(activityAwards.value);
    for (const [id, awards] of newAwards) {
      merged.set(id, awards);
    }
    activityAwards.value = merged;
  }, 300);
});

function ChartHelp({ id, children }) {
  const isOpen = activeChartHelp.value === id;
  return html`
    <span class="relative" style="display: inline-flex; align-items: center;">
      <button
        onClick=${(e) => { e.stopPropagation(); activeChartHelp.value = isOpen ? null : id; }}
        class="inline-flex items-center justify-center rounded-full"
        style="width: 18px; height: 18px; font-size: 11px; font-weight: 600; color: var(--text-tertiary); border: 1.5px solid var(--text-tertiary); background: transparent; cursor: pointer; line-height: 1; padding: 0; margin-left: 6px; flex-shrink: 0;"
        aria-label="Help"
      >?</button>
      ${isOpen && html`
        <div onClick=${() => { activeChartHelp.value = null; }} style="position: fixed; inset: 0; z-index: 19;"></div>
        <div
          onClick=${(e) => e.stopPropagation()}
          class="absolute z-20 rounded-lg shadow-lg p-4"
          style="top: calc(100% + 8px); left: 50%; transform: translateX(-50%); width: 280px; background: var(--surface); border: 1px solid var(--border); font-family: var(--font-body); font-size: 0.8125rem; color: var(--text-secondary); line-height: 1.5;"
        >
          <button
            onClick=${() => { activeChartHelp.value = null; }}
            style="position: absolute; top: 6px; right: 8px; background: none; border: none; cursor: pointer; color: var(--text-tertiary); font-size: 16px; line-height: 1; padding: 2px;"
            aria-label="Close"
          >\u00D7</button>
          ${children}
        </div>
      `}
    </span>
  `;
}

function renderRouteTrendChart(route) {
  return html`<${TrendChart} rides=${route.rides || []} />`;
}

function renderGroupRideTrendChart(group) {
  return html`<${TrendChart} rides=${group.rides} />`;
}

function pickSteepestClimb(segments) {
  let best = null;
  for (const seg of segments) {
    if ((seg.average_grade || 0) >= 5 && (!best || seg.average_grade > best.average_grade)) {
      best = seg;
    }
  }
  steepestClimbName.value = best ? best.name : null;
}

async function loadDashboard() {
  loading.value = true;
  // Reset all data signals to prevent stale data flash when switching modes
  recentActivities.value = [];
  allActivities.value = [];
  activityAwards.value = new Map();
  stats.value = { segments: 0, awards: 0 };
  streakData.value = null;
  fitnessData.value = null;
  powerCurveData.value = null;
  backfillComplete.value = false;
  pendingCount.value = 0;
  try {
    await loadUnitPreference();
    activeResetEvent.value = await getResetEvent();
    const userConfig = await getUserConfig();
    referencePoints.value = userConfig.referencePoints || [];
    disabledAwardTypes.value = new Set(userConfig.disabledAwards || []);
    const activities = await getAllActivities();
    // Sort by date descending, take recent 20
    activities.sort((a, b) => b.start_date_local.localeCompare(a.start_date_local));
    const recent = activities.slice(0, 20);
    recentActivities.value = recent;
    allActivities.value = activities;

    // Compute streak data (#58) — uses all activities, not just recent 20
    if (activities.length > 0) {
      const routes = await getAllRoutes();
      // Enrich routes with ride data for trend charts
      const activityMap = new Map(activities.map(a => [a.id, a]));
      const enrichedRoutes = routes.map(r => ({
        ...r,
        rides: r.activityIds
          .map(id => activityMap.get(id))
          .filter(Boolean)
          .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local))
          .map(a => ({
            id: a.id,
            date: a.start_date_local,
            name: a.name,
            average_speed: a.average_speed || null,
            average_watts: (a.device_watts || a.sport_type === "VirtualRide") ? (a.average_watts || null) : null,
          })),
      }));
      dashboardRoutes.value = enrichedRoutes;
      streakData.value = computeStreakData(activities, routes);
    }

    // Check sync completion state
    const state = await getSyncState();
    backfillComplete.value = state.backfill_complete;

    // Load sync window preference (#111)
    currentSyncAfterEpoch.value = state.sync_after_epoch || null;
    if (state.sync_after_epoch) {
      // Determine which preset matches, if any
      const now = Date.now() / 1000;
      const diffYears = (now - state.sync_after_epoch) / (365.25 * 24 * 3600);
      if (Math.abs(diffYears - 2) < 0.1) syncWindowChoice.value = "2y";
      else if (Math.abs(diffYears - 3) < 0.1) syncWindowChoice.value = "3y";
      else if (Math.abs(diffYears - 5) < 0.1) syncWindowChoice.value = "5y";
      else {
        syncWindowChoice.value = "custom";
        syncWindowCustomDate.value = new Date(state.sync_after_epoch * 1000).toISOString().slice(0, 10);
      }
    } else {
      syncWindowChoice.value = "all";
    }

    // Count activities awaiting detail fetch (no efforts yet)
    const pending = await getActivitiesWithoutEfforts();
    pendingCount.value = pending.length;

    // Always compute awards for activities that have efforts — even during
    // backfill. As more data syncs across sessions, segment histories grow
    // and award calculations become richer (medians, quartiles, streaks
    // all improve with more data). Awards recalculate after every sync.
    const withEfforts = recent.filter((a) => a.has_efforts);
    if (withEfforts.length > 0) {
      const awards = await computeAwardsForActivities(withEfforts, disabledAwardTypes.value);
      activityAwards.value = awards;

      let totalAwards = 0;
      for (const [, awardList] of awards) {
        totalAwards += awardList.length;
      }
      const segments = await getAllSegments();
      stats.value = { segments: segments.length, awards: totalAwards };
      pickSteepestClimb(segments);
    } else {
      activityAwards.value = new Map();
      const segments = await getAllSegments();
      stats.value = { segments: segments.length, awards: 0 };
      pickSteepestClimb(segments);
    }

    // Compute form indicators (#106)
    try {
      fitnessData.value = await computeFitnessSummary();
    } catch (e) {
      console.warn("Fitness computation failed:", e);
    }

    // Load power curve data
    try {
      const bestCurve = await getAllTimeBestCurve();
      if (Object.keys(bestCurve).length > 0) {
        powerCurveData.value = {
          curve: bestCurve,
          ftp: estimateFTP(bestCurve),
          cp: estimateCriticalPower(bestCurve),
        };
      }
    } catch (e) {
      console.warn("Power curve computation failed:", e);
    }
  } finally {
    loading.value = false;
    if (window.dismissLoadingOverlay) window.dismissLoadingOverlay();
  }
}

/**
 * The add-a-reference-point form.
 *
 * Its own component with local `useState` rather than inline template reading
 * module-level signals. Reading a signal's `.value` in Dashboard's body
 * subscribes the whole component, so every keystroke in these fields used to
 * re-render the entire dashboard — all ride cards, every chart, the whole
 * settings modal. Measured at one full Dashboard render per character.
 *
 * Local state confines a keystroke to this form. `onAdd` hands the finished
 * reference point back; the parent still owns persistence.
 */
function ReferencePointForm({ onAdd, onCancel }) {
  const [type, setType] = useState("since_date");
  const [label, setLabel] = useState("");
  const [date, setDate] = useState("");
  const [count, setCount] = useState("10");
  const [birthday, setBirthday] = useState("");
  const [age, setAge] = useState("40");

  const complete =
    label.trim() &&
    (type !== "since_date" || date) &&
    (type !== "since_age" || (birthday && parseInt(age)));

  const fieldStyle = "border: 1px solid var(--border); font-family: var(--font-body);";
  const numStyle = "border: 1px solid var(--border); font-family: var(--font-mono);";

  return html`
    <div class="rounded-lg p-3 space-y-2" style="background: var(--bg);">
      <select
        value=${type}
        onChange=${(e) => {
          setType(e.target.value);
          setLabel(e.target.value === "last_n" ? "last " + count + " efforts" : "");
        }}
        class="w-full text-xs rounded px-2 py-1.5 focus:outline-none focus:ring-1"
        style="border: 1px solid var(--border); font-family: var(--font-body); background: var(--surface);"
      >
        <option value="since_date">Best since date</option>
        <option value="last_n">Best in last N efforts</option>
        <option value="since_age">Best since turning age</option>
      </select>

      <input
        type="text"
        placeholder=${type === "since_date" ? "Label (e.g. Since new bike)" : type === "last_n" ? "Label (e.g. Last 10 efforts)" : "Label (e.g. Since turning 40)"}
        value=${label}
        onInput=${(e) => setLabel(e.target.value)}
        class="w-full text-xs rounded px-2 py-1.5 focus:outline-none focus:ring-1" style=${fieldStyle}
      />

      ${type === "since_date" && html`
        <input
          type="date"
          value=${date}
          onInput=${(e) => setDate(e.target.value)}
          class="w-full text-xs rounded px-2 py-1.5 focus:outline-none focus:ring-1" style=${fieldStyle}
        />
      `}

      ${type === "last_n" && html`
        <div class="flex items-center gap-2">
          <input
            type="number"
            min="2"
            max="100"
            value=${count}
            onInput=${(e) => setCount(e.target.value)}
            class="w-20 text-xs rounded px-2 py-1.5 focus:outline-none focus:ring-1" style=${numStyle}
          />
          <span class="text-xs" style="color: var(--text-secondary);">efforts per segment</span>
        </div>
      `}

      ${type === "since_age" && html`
        <div class="space-y-2">
          <div>
            <label class="text-xs block mb-0.5" style="color: var(--text-secondary);">Birthday</label>
            <input
              type="date"
              value=${birthday}
              onInput=${(e) => setBirthday(e.target.value)}
              class="w-full text-xs rounded px-2 py-1.5 focus:outline-none focus:ring-1" style=${fieldStyle}
            />
          </div>
          <div class="flex items-center gap-2">
            <label class="text-xs" style="color: var(--text-secondary);">Age</label>
            <input
              type="number"
              min="1"
              max="120"
              value=${age}
              onInput=${(e) => setAge(e.target.value)}
              class="w-20 text-xs rounded px-2 py-1.5 focus:outline-none focus:ring-1" style=${numStyle}
            />
          </div>
        </div>
      `}

      <div class="flex gap-2">
        <button
          onClick=${() => {
            if (!complete) return;
            const rp = { id: Date.now().toString(), type, label: label.trim() };
            if (type === "since_date") rp.date = date;
            else if (type === "last_n") rp.count = parseInt(count) || 10;
            else if (type === "since_age") { rp.birthday = birthday; rp.age = parseInt(age); }
            onAdd(rp);
          }}
          disabled=${!complete}
          class="text-xs px-3 py-1.5 rounded font-medium transition-colors"
          style=${complete
            ? "background: var(--accent); color: white;"
            : "background: var(--border); color: var(--text-tertiary); cursor: not-allowed;"}
        >
          Add reference point
        </button>
        <button
          onClick=${onCancel}
          class="text-xs px-3 py-1.5 rounded transition-colors"
          style="color: var(--text-secondary);"
        >
          Cancel
        </button>
      </div>
    </div>
  `;
}

export function Dashboard() {
  const auth = authState.value;
  const progress = syncProgress.value;
  const syncing = isSyncing.value;
  const rateLimit = rateLimitStatus.value;
  const units = unitSystem.value;

  useEffect(() => {
    loadDashboard();

    // Check if this is a first-time sync — prompt user for data window
    if (!isDemo.value) {
      getSyncState().then(async (state) => {
        // One-time prompt for existing users to re-authorize with routes scope
        if (state.last_sync && !state.routes_scope_prompted) {
          showReauthPrompt.value = true;
        }

        if (!state.last_sync && !state.backfill_complete && !state.initial_backfill_complete && state.sync_after_epoch === null) {
          showFirstSyncPrompt.value = true;
        } else {
          startAutoSync(() => loadDashboard());
        }
      });
    }

    return () => stopAutoSync();
  }, []);

  async function handleDisconnect() {
    await disconnect();
    navigate("/");
  }

  async function handleUnitToggle() {
    const next = units === "metric" ? "imperial" : "metric";
    await setUnitPreference(next);
    // Recompute awards to update formatted messages for all computed activities
    const computedIds = [...activityAwards.value.keys()];
    const allActs = allActivities.value;
    const toRecompute = allActs.filter((a) => a.has_efforts && computedIds.includes(a.id));
    if (toRecompute.length > 0) {
      const awards = await computeAwardsForActivities(toRecompute, disabledAwardTypes.value);
      activityAwards.value = awards;
    }
  }

  // Rate limit percentages for the inline indicator
  const shortPct = rateLimit.shortLimit
    ? Math.round((rateLimit.shortUsage / rateLimit.shortLimit) * 100)
    : 0;
  const dailyPct = rateLimit.dailyLimit
    ? Math.round((rateLimit.dailyUsage / rateLimit.dailyLimit) * 100)
    : 0;
  const isThrottled = shortPct > 80 || dailyPct > 80;

  const detailPct =
    progress.detailTotal && progress.detailTotal > 0
      ? Math.round((progress.detailed / progress.detailTotal) * 100)
      : 0;

  return html`
    <div class="min-h-screen" style="background: var(--bg);">
      <!-- Header -->
      <${StickyHeader}
        onHelp=${() => { showFaq.value = !showFaq.value; }}
        onSearch=${() => { showSearch.value = !showSearch.value; if (!showSearch.value) { searchQuery.value = ""; groupFilterIds.value = null; routeFilter.value = null; } }}
        searchActive=${showSearch.value}
        syncing=${syncing}
        unitSystem=${units}
        onUnitToggle=${handleUnitToggle}
        menuItems=${[
          ...(isDemo.value ? [{
            label: "Exit Demo",
            onClick: async () => {
              // Leave /demo before exiting: exiting while the route is still /demo makes App
              // restart the demo underneath the exit.
              navigate("/");
              await exitDemo();
              if (authState.value) navigate("/dashboard");
            },
          }] : [{
            label: syncing ? "Syncing…" : "Sync now",
            onClick: async () => { try { await manualSync(loadDashboard); } catch(e) { console.error("Manual sync error:", e); } await loadDashboard(); },
            hidden: syncing,
          }]),
          {
            label: "Heatmap",
            onClick: () => navigate("/heatmap"),
          },
          {
            label: "Power curve",
            onClick: () => navigate("/power"),
          },
          {
            label: "Bike Fit",
            onClick: () => { window.location.href = "/bike-fit"; },
          },
          {
            label: "Rides & Awards",
            onClick: () => { settingsTab.value = "rides"; showSettings.value = true; },
          },
          {
            label: "Account & Data",
            onClick: () => { settingsTab.value = "account"; showSettings.value = true; },
          },
          ...(!isDemo.value ? [{
            label: "Try Demo",
            onClick: () => navigate("/demo"),
          }] : []),
        ]}
      />

      ${showSearch.value && html`
        <div style="background: var(--accent);">
          <div class="max-w-3xl mx-auto px-6 pb-4">
            <div class="relative">
              <svg class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style="color: rgba(255,255,255,0.5);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"/>
              </svg>
              <input
                type="text"
                placeholder=${routeFilter.value ? `Filtering: ${routeFilter.value.name} (${routeFilter.value.frequency} rides)` : "Search activities by name, date, or award..."}
                value=${searchQuery.value}
                onInput=${(e) => { searchQuery.value = e.target.value; groupFilterIds.value = null; routeFilter.value = null; }}
                onKeyDown=${(e) => { if (e.key === "Escape") { searchQuery.value = ""; showSearch.value = false; groupFilterIds.value = null; routeFilter.value = null; } }}
                class="search-input w-full rounded-lg py-2 pl-9 pr-8 text-sm"
                style="background: rgba(255,255,255,0.15); color: white; border: 1px solid rgba(255,255,255,0.2); font-family: var(--font-body); outline: none;"
                ref=${(el) => { if (el && !routeFilter.value) setTimeout(() => el.focus(), 0); }}
              />
              ${(searchQuery.value || routeFilter.value) && html`
                <button
                  onClick=${() => { searchQuery.value = ""; groupFilterIds.value = null; routeFilter.value = null; }}
                  class="absolute right-2 top-1/2 -translate-y-1/2"
                  style="color: rgba(255,255,255,0.6);"
                >
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              `}
            </div>
            ${dashboardRoutes.value.length > 0 && (() => {
              const q = searchQuery.value.trim().toLowerCase();
              const filtered = dashboardRoutes.value
                .filter(r => !q || r.name.toLowerCase().includes(q) ||
                  (r.strava_route_name && r.strava_route_name.toLowerCase().includes(q)) ||
                  (r.rides && r.rides.some(ride => ride.name && ride.name.toLowerCase().includes(q))))
                .sort((a, b) => b.frequency - a.frequency)
                .slice(0, 8);
              if (filtered.length === 0) return null;
              const activeRoute = filtered.find(r => routeFilter.value && routeFilter.value.name === r.name);
              return html`
                <div class="flex flex-wrap gap-2 mt-2">
                  <span style="font-family: var(--font-body); font-size: 0.6875rem; color: rgba(255,255,255,0.5); align-self: center;">Routes</span>
                  ${filtered.map(r => {
                    const isActive = routeFilter.value && routeFilter.value.name === r.name;
                    return html`
                      <span class="inline-flex items-center rounded-full" style="background: rgba(255,255,255,${isActive ? "0.35" : "0.15"}); border: 1px solid rgba(255,255,255,${isActive ? "0.4" : "0.2"});">
                        <button
                          onClick=${() => {
                            if (isActive) {
                              groupFilterIds.value = null;
                              routeFilter.value = null;
                              searchQuery.value = "";
                            } else {
                              groupFilterIds.value = new Set(r.activityIds);
                              routeFilter.value = { name: r.name, frequency: r.frequency };
                              searchQuery.value = "";
                            }
                          }}
                          class="text-xs px-3 py-1"
                          style="color: white; font-family: var(--font-body); cursor: pointer; background: none; border: none;"
                        >
                          ${r.name} <span style="opacity: 0.6;">(${r.frequency})</span>
                        </button>
                        ${r.strava_id && html`
                          <a href="https://www.strava.com/routes/${r.strava_id}" target="_blank" rel="noopener"
                            onClick=${(e) => e.stopPropagation()}
                            class="pr-2" style="color: rgba(255,255,255,0.5); display: flex; align-items: center;"
                            title="View on Strava"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                          </a>
                        `}
                      </span>
                    `;
                  })}
                </div>
                ${activeRoute && activeRoute.rides && activeRoute.rides.length >= 2 && html`
                  <div class="mt-2 rounded-lg p-3" style="background: var(--surface); border: 1px solid var(--border);">
                    <p style="font-family: var(--font-body); font-size: 0.6875rem; color: var(--text-secondary); margin-bottom: 0.25rem;">${activeRoute.name} — ${activeRoute.rides.length} rides</p>
                    ${renderRouteTrendChart(activeRoute)}
                  </div>
                `}
              `;
            })()}
          </div>
        </div>
      `}

      <main class="max-w-3xl mx-auto px-6 py-6">
        ${!searchQuery.value.trim() && !routeFilter.value && html`
        <!-- Inline sync progress -->
        ${syncing && html`
          <div class="rounded-xl p-4 mb-6" style="background: var(--surface); border: 1px solid var(--border);">
            <div class="flex items-center gap-3 mb-2">
              <div class="w-4 h-4 border-2 border-t-transparent rounded-full animate-spin flex-shrink-0" style="border-color: var(--strava); border-top-color: transparent;"></div>
              <p style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">${progress.message || "Starting sync..."}</p>
            </div>

            ${progress.phase === "detail" && progress.detailTotal > 0 && html`
              <div class="mb-2">
                <div class="flex justify-between mb-1" style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--text-tertiary);">
                  <span>Loading activity details</span>
                  <span>${progress.detailed} / ${progress.detailTotal}</span>
                </div>
                <div class="w-full rounded-full h-1.5" style="background: var(--border);">
                  <div
                    class="h-1.5 rounded-full transition-all duration-300"
                    style="width: ${detailPct}%; background: var(--strava);"
                  ></div>
                </div>
              </div>
            `}

            ${isThrottled && html`
              <p class="mt-1" style="font-family: var(--font-body); font-size: 0.75rem; color: var(--accent);">
                Approaching Strava rate limit — sync will pause and resume next session.
              </p>
            `}
          </div>
        `}

        <!-- Sync paused banner (not actively syncing, but backfill incomplete) -->
        ${!syncing && !backfillComplete.value && !loading.value && html`
          <div class="rounded-xl p-4 mb-6" style="background: #FBF0D8; border: 1px solid #E8D4A0; font-family: var(--font-body); font-size: 0.875rem; color: #6E5010;">
            <div class="flex items-center justify-between mb-1">
              <p class="font-medium">Initial sync paused</p>
              <button
                onClick=${() => manualSync(loadDashboard).catch(() => {}).then(() => loadDashboard())}
                class="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
                style="background: var(--strava); color: white;"
              >Sync Now</button>
            </div>
            ${progress.phase === "error" ? html`
              <p>${progress.message}</p>
            ` : dailyPct > 80 ? html`
              <p>
                Strava's daily API limit has been reached. Sync will resume tomorrow.
              </p>
            ` : shortPct > 80 ? html`
              <p>
                Strava's 15-minute rate limit reached. Sync will resume shortly.
              </p>
            ` : html`
              <p>
                Your full activity history is still loading. Strava limits API requests,
                so this happens over a few sessions. Sync will resume automatically.
              </p>
            `}
            ${(dailyPct > 0 || shortPct > 0) && html`
              <p class="mt-2" style="font-family: var(--font-mono); font-size: 0.75rem; color: #8A6B10;">
                API usage: ${rateLimit.shortUsage}/${rateLimit.shortLimit} (15-min) · ${rateLimit.dailyUsage}/${rateLimit.dailyLimit} (daily)
              </p>
            `}
          </div>
        `}

        <!-- Comeback mode banner (#60) -->
        ${activeResetEvent.value && html`
          <div class="rounded-xl p-4 mb-6" style="background: #F4E4E8; border: 1px solid #DCC0C8;">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                ${renderIconSVG("comeback", { size: 20, color: "#A05060" })}
                <div>
                  <p style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: #6E2E3C;">Comeback Mode: ${activeResetEvent.value.name}</p>
                  <p style="font-family: var(--font-mono); font-size: 0.75rem; color: #A05060;">Since ${new Date(activeResetEvent.value.date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} — awards adjusted for recovery</p>
                </div>
              </div>
              <button
                onClick=${async () => {
                  activeResetEvent.value = null;
                  await clearResetEvent();
                  await loadDashboard();
                }}
                class="text-xs transition-colors"
                style="color: #A05060;"
              >
                End
              </button>
            </div>
          </div>
        `}

        <!-- Demo mode banner -->
        ${isDemo.value && html`
          <div class="rounded-xl p-4 mb-6" style="background: #FBF0D8; border: 1px solid #E8D4A0; font-family: var(--font-body); font-size: 0.875rem; color: #6E5010;">
            <p class="font-medium mb-1">Demo Mode</p>
            <p>
              You're viewing sample data from a fictional rider. Connect your Strava to see your own awards.
            </p>
          </div>
        `}

        <!-- Streak Danger Warning (#58) -->
        ${streakData.value?.weeklyStreak?.danger && html`
          <div class="rounded-xl p-4 mb-6" style="background: ${streakData.value.weeklyStreak.danger.level === 'critical' ? '#F6DED4' : '#FBF0D8'}; border: 1px solid ${streakData.value.weeklyStreak.danger.level === 'critical' ? '#E4B8A4' : '#E8D4A0'};">
            <div class="flex items-center gap-2">
              ${renderIconSVG("weekly_streak", { size: 20, color: streakData.value.weeklyStreak.danger.level === "critical" ? "#7A3418" : "#6E5010" })}
              <p style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: ${streakData.value.weeklyStreak.danger.level === 'critical' ? '#7A3418' : '#6E5010'};">
                ${streakData.value.weeklyStreak.danger.message}
              </p>
            </div>
          </div>
        `}

        <!-- Streaks & Group Rides (#58, #207) -->
        ${streakData.value && (() => {
          const ws = streakData.value.weeklyStreak;
          const groups = streakData.value.groupRides || [];
          const hasStreak = ws?.current >= 4;
          const hasGroups = groups.length > 0;
          if (!hasStreak && !hasGroups) return null;

          // Show full cards only when streak hits a new milestone tier
          const MILESTONE_TIERS = [4, 8, 12, 26, 52];
          const isNewMilestone = hasStreak && MILESTONE_TIERS.includes(ws.current);

          if (isNewMilestone) {
            return html`
              <div class="grid gap-4 mb-6" style="grid-template-columns: ${hasGroups ? '1fr 1fr' : '1fr'};">
                <div class="rounded-xl p-4" style="background: var(--surface); border: 1px solid var(--border);">
                  <div class="flex items-center gap-2 mb-2">
                    ${renderIconSVG("weekly_streak", { size: 18, color: "#3D7A4A" })}
                    <span style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">Ride Streak</span>
                    ${ws.mulliganUsed && html`
                      <span class="text-xs px-1.5 py-0.5 rounded-full" style="background: #FBF0D8; color: #6E5010; font-family: var(--font-mono);">mulligan</span>
                    `}
                  </div>
                  <div style="font-family: var(--font-display); font-size: 2rem; color: #3D7A4A;">${ws.current}</div>
                  <div style="font-family: var(--font-body); font-size: 0.75rem; color: var(--text-secondary);">
                    consecutive weeks${ws.streakStart ? ` since ${ws.streakStart.replace("-W", " W")}` : ""}
                  </div>
                  ${ws.longest > ws.current && html`
                    <div class="mt-1" style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--text-tertiary);">
                      Best: ${ws.longest} weeks
                    </div>
                  `}
                </div>
                ${hasGroups && (() => {
                  const topGroup = groups[0];
                  return html`
                    <div class="rounded-xl p-4" style="background: var(--surface); border: 1px solid var(--border);">
                      <div class="flex items-center gap-2 mb-2" style="cursor: pointer;"
                        onClick=${() => {
                          groupFilterIds.value = new Set(topGroup.rides.map((r) => r.id));
                          searchQuery.value = topGroup.name;
                          showSearch.value = true;
                        }}>
                        ${renderIconSVG("group_consistency", { size: 18, color: "#5B6CA0" })}
                        <span style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">Group Ride</span>
                      </div>
                      <div style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: #34406A; cursor: pointer;"
                        onClick=${() => {
                          groupFilterIds.value = new Set(topGroup.rides.map((r) => r.id));
                          searchQuery.value = topGroup.name;
                          showSearch.value = true;
                        }}>${topGroup.name}</div>
                      <div style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--text-secondary);">
                        ${topGroup.totalRides} rides total${topGroup.attendanceStreak >= 3 ? ` · ${topGroup.attendanceStreak}-week streak` : ""}
                      </div>
                      ${topGroup.attendanceMulligan && topGroup.attendanceStreak >= 3 && html`
                        <span class="text-xs px-1.5 py-0.5 rounded-full mt-1 inline-block" style="background: #FBF0D8; color: #6E5010; font-family: var(--font-mono);">mulligan used</span>
                      `}
                      ${renderGroupRideTrendChart(topGroup)}
                    </div>
                  `;
                })()}
              </div>
            `;
          }

          // Compact bar: single line for streak + group rides with expandable charts
          return html`
            <div class="mb-6 rounded-lg" style="background: var(--surface); border: 1px solid var(--border);">
              <div class="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
                ${hasStreak && html`
                  <span class="flex items-center gap-1.5" style="font-family: var(--font-body); font-size: 0.8125rem; color: #3D7A4A;">
                    ${renderIconSVG("weekly_streak", { size: 14, color: "#3D7A4A" })}
                    <span style="font-weight: 600;">${ws.current}-week</span> ride streak${ws.mulliganUsed ? html`<span class="text-xs px-1 py-0.5 rounded-full" style="background: #FBF0D8; color: #6E5010; font-family: var(--font-mono); font-size: 0.625rem;">m</span>` : ""}
                  </span>
                `}
                ${groups.slice(0, 3).map((g) => html`
                  <span class="flex items-center gap-1.5" style="font-family: var(--font-body); font-size: 0.8125rem; color: #5B6CA0; cursor: pointer;"
                    onClick=${() => {
                      groupFilterIds.value = new Set(g.rides.map((r) => r.id));
                      searchQuery.value = g.name;
                      showSearch.value = true;
                    }}>
                    ${renderIconSVG("group_consistency", { size: 14, color: "#5B6CA0" })}
                    <span style="font-weight: 500;">${g.name}</span>${g.attendanceStreak >= 3 ? ` — ${g.attendanceStreak}w streak` : ""} <span style="color: var(--text-tertiary);">(${g.totalRides})</span>
                  </span>
                `)}
              </div>
              ${groups.slice(0, 3).map((g) => {
                const hasChartData = g.rides.some((r) => r.average_speed);
                if (!hasChartData) return null;
                return html`
                  <details style="border-top: 1px solid var(--border);">
                    <summary class="px-3 py-1.5" style="font-family: var(--font-body); font-size: 0.6875rem; color: var(--text-tertiary); cursor: pointer; user-select: none; list-style: none;">
                      <span class="flex items-center gap-1">
                        ${renderIconSVG("group_consistency", { size: 12, color: "#5B6CA0" })}
                        ${g.name} trend
                        <svg class="w-3 h-3" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                      </span>
                    </summary>
                    <div class="px-3 pb-3">
                      ${renderGroupRideTrendChart(g)}
                    </div>
                  </details>
                `;
              })}
            </div>
          `;
        })()}

        <!-- Stats -->
        <div class="grid grid-cols-2 gap-4 mb-6">
          <div class="rounded-xl p-4 text-center" style="background: var(--surface); border: 1px solid var(--border);">
            <div style="font-family: var(--font-display); font-size: 1.875rem; color: var(--text);">${stats.value.segments}</div>
            <div style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">Segments tracked</div>
          </div>
          <div class="rounded-xl p-4 text-center" style="background: var(--surface); border: 1px solid var(--border);">
            <div style="font-family: var(--font-display); font-size: 1.875rem; color: var(--text);">${stats.value.awards}</div>
            <div style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">Awards (recent 20)</div>
            ${!backfillComplete.value && !loading.value && html`
              <div style="font-family: var(--font-body); font-size: 0.75rem; color: var(--text-tertiary); margin-top: 0.25rem;">May change as more data syncs</div>
            `}
          </div>
        </div>

        <!-- Form Indicators (#106, redesigned #189) -->
        ${!loading.value && fitnessData.value && (fitnessData.value.performanceCapacity.hasData || fitnessData.value.aerobicEfficiency.hasData) && html`
          <div class="mb-6 rounded-xl p-5" style="background: var(--surface); border: 1px solid var(--border);">
            <h2 class="inline-flex items-center" style="font-family: var(--font-display); font-size: 1.125rem; color: var(--text); margin-bottom: 1rem;">Form Indicators
              <${ChartHelp} id="form-indicators">
                These indicators track your recent form over 6-week windows. The sparkline shows your 4-week rolling score over the last 6 months. Trend arrows compare the last 6 weeks to the prior 6 weeks.
              <//>
            </h2>

            <div class="${fitnessData.value.performanceCapacity.hasData && fitnessData.value.aerobicEfficiency.hasData ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : 'grid grid-cols-1 gap-4'}">

              <!-- Climb Form (was Performance Capacity) -->
              ${fitnessData.value.performanceCapacity.hasData && html`
                <div class="rounded-lg p-4" style="background: linear-gradient(180deg, var(--surface) 0%, var(--surface-hover) 100%); border: 1px solid var(--border-light); box-shadow: 0 1px 2px rgba(26,22,16,0.04);">
                  <div class="flex items-center gap-2 mb-2">
                    <span style="font-family: var(--font-body); font-size: 0.8125rem; font-weight: 500; color: var(--text-secondary); display: inline-flex; align-items: center;">Climb Form
                      <${ChartHelp} id="climb-form">
                        <strong>Climb Form</strong> (0\u2013100) tracks how your recent climb efforts compare to your personal history. The sparkline shows your 4-week rolling average over 6 months. Trend arrow compares the last 6 weeks to the prior 6 weeks.
                      <//>
                    </span>
                    ${fitnessData.value.performanceCapacity.trend != null && html`
                      <span style="font-size: 0.75rem; color: ${fitnessData.value.performanceCapacity.trend > 2 ? '#3D7A4A' : fitnessData.value.performanceCapacity.trend < -2 ? '#A05060' : 'var(--text-tertiary)'};">
                        ${fitnessData.value.performanceCapacity.trend > 2 ? '\u2191' : fitnessData.value.performanceCapacity.trend < -2 ? '\u2193' : '\u2192'}
                      </span>
                    `}
                  </div>
                  <div class="flex items-baseline gap-2">
                    <div style="font-family: var(--font-display); font-size: 2rem; color: var(--text);">${fitnessData.value.performanceCapacity.score}</div>
                    <div style="font-family: var(--font-body); font-size: 0.75rem; color: var(--text-tertiary);">
                      riding climbs at ${fitnessData.value.performanceCapacity.score}% of your best
                    </div>
                  </div>
                  <div style="font-family: var(--font-body); font-size: 0.6875rem; color: var(--text-tertiary); margin-top: 0.125rem;">
                    Based on ${fitnessData.value.performanceCapacity.totalEfforts} effort${fitnessData.value.performanceCapacity.totalEfforts !== 1 ? 's' : ''} across ${fitnessData.value.performanceCapacity.climbCount} climb${fitnessData.value.performanceCapacity.climbCount !== 1 ? 's' : ''}
                  </div>
                  <!-- 6-month sparkline of 4-week rolling score -->
                  ${fitnessData.value.performanceCapacity.rollingHistory.length > 1 && (() => {
                    const pts = fitnessData.value.performanceCapacity.rollingHistory;
                    const scores = pts.map((p) => p.score);
                    const minS = Math.min(...scores);
                    const maxS = Math.max(...scores);
                    const range = maxS - minS || 1;
                    const W = 280, H = 50, ML = 4, MR = 4, MT = 4, MB = 4;
                    const cW = W - ML - MR, cH = H - MT - MB;
                    const xPos = (i) => ML + (i / (pts.length - 1)) * cW;
                    const yPos = (s) => MT + cH - ((s - minS) / range) * cH;
                    const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xPos(i).toFixed(1)},${yPos(p.score).toFixed(1)}`).join(' ');
                    const lastPt = pts[pts.length - 1];
                    const gradientD = pathD + ` L${xPos(pts.length - 1).toFixed(1)},${H - MB} L${ML},${H - MB} Z`;
                    const trend = fitnessData.value.performanceCapacity.trend;
                    const climbColor = trend > 2 ? '#3D7A4A' : trend < -2 ? '#A05060' : '#B85A28';
                    return html`
                      <svg viewBox="0 0 ${W} ${H}" style="width: 100%; height: auto; margin-top: 0.5rem; overflow: visible;">
                        <defs>
                          <linearGradient id="climbGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stop-color=${climbColor} stop-opacity="0.3" />
                            <stop offset="100%" stop-color=${climbColor} stop-opacity="0" />
                          </linearGradient>
                        </defs>
                        <path class="chart-fade" d="${gradientD}" fill="url(#climbGrad)" />
                        <path class="chart-draw" pathLength="1" d="${pathD}" fill="none" stroke=${climbColor} stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" />
                        <circle class="chart-halo" cx="${xPos(pts.length - 1)}" cy="${yPos(lastPt.score)}" r="3" fill=${climbColor} />
                        <circle cx="${xPos(pts.length - 1)}" cy="${yPos(lastPt.score)}" r="3.5" fill=${climbColor} stroke="#fff" stroke-width="1.5" />
                      </svg>
                    `;
                  })()}
                  <!-- Collapsible segment detail -->
                  ${fitnessData.value.performanceCapacity.segments.length > 0 && html`
                    <details style="margin-top: 0.5rem;">
                      <summary style="font-family: var(--font-body); font-size: 0.6875rem; color: var(--text-tertiary); cursor: pointer; user-select: none;">
                        Climb details
                      </summary>
                      <div class="mt-2" style="display: flex; flex-direction: column; gap: 4px;">
                        ${fitnessData.value.performanceCapacity.segments.slice(0, 8).map((seg) => html`
                          <div style="display: flex; align-items: center; gap: 6px;" title="${seg.segmentName}: ${Math.round(seg.score)}/100 from ${seg.effortCount} efforts (${seg.recentCount} recent)">
                            <span class="truncate" style="font-size: 0.625rem; color: var(--text-secondary); width: 40%; min-width: 0; flex-shrink: 0;">${seg.segmentName}</span>
                            <${ZoneBar} pct=${Math.round(seg.score)} color=${seg.score >= 70 ? '#5B9A68' : seg.score >= 40 ? '#6E9BC0' : '#C04A30'} sec=${0} i=${0} height=${10} />
                            <span style="font-family: var(--font-mono); font-size: 0.625rem; color: var(--text-tertiary); min-width: 1.5rem; text-align: right;">${Math.round(seg.score)}</span>
                          </div>
                        `)}
                      </div>
                    </details>
                  `}
                </div>
              `}

              <!-- Aerobic Efficiency -->
              ${fitnessData.value.aerobicEfficiency.hasData && html`
                <div class="rounded-lg p-4" style="background: linear-gradient(180deg, var(--surface) 0%, var(--surface-hover) 100%); border: 1px solid var(--border-light); box-shadow: 0 1px 2px rgba(26,22,16,0.04);">
                  <div class="flex items-center gap-2 mb-2">
                    <span style="font-family: var(--font-body); font-size: 0.8125rem; font-weight: 500; color: var(--text-secondary); display: inline-flex; align-items: center;">Aerobic Efficiency
                      <${ChartHelp} id="aerobic-eff">
                        <strong>Aerobic Efficiency</strong> (EF = Normalized Power / avg HR) measures output per heartbeat. Higher = fitter. Requires both a power meter and HR monitor \u2014 only rides with both are counted. Indoor rides with power but no HR strap are tracked separately. Bars show monthly averages over the last 12 months. Trend compares the last 6 weeks to the prior 6 weeks.
                      <//>
                    </span>
                    ${fitnessData.value.aerobicEfficiency.ef.trend != null && html`
                      <span style="font-size: 0.75rem; color: ${fitnessData.value.aerobicEfficiency.ef.trend > 2 ? '#3D7A4A' : fitnessData.value.aerobicEfficiency.ef.trend < -2 ? '#A05060' : 'var(--text-tertiary)'};">
                        ${fitnessData.value.aerobicEfficiency.ef.trend > 2 ? '\u2191' : fitnessData.value.aerobicEfficiency.ef.trend < -2 ? '\u2193' : '\u2192'}
                        ${fitnessData.value.aerobicEfficiency.ef.trend != null ? ` ${Math.abs(fitnessData.value.aerobicEfficiency.ef.trend).toFixed(1)}%` : ''}
                      </span>
                    `}
                  </div>
                  <div class="flex items-baseline gap-2">
                    ${fitnessData.value.aerobicEfficiency.ef.current != null ? html`
                      <div style="font-family: var(--font-display); font-size: 2rem; color: var(--text);">${fitnessData.value.aerobicEfficiency.ef.current}</div>
                    ` : ''}
                    <div style="font-family: var(--font-body); font-size: 0.75rem; color: var(--text-tertiary);">
                      ${fitnessData.value.aerobicEfficiency.ef.current != null ? 'EF (W/bpm) \u2022 ' : ''}${fitnessData.value.aerobicEfficiency.ef.recentCount} ride${fitnessData.value.aerobicEfficiency.ef.recentCount !== 1 ? 's' : ''} with HR+power in last 6\u00A0wk${fitnessData.value.aerobicEfficiency.ef.powerOnlyCount > 0 ? html`
                        <br/>${fitnessData.value.aerobicEfficiency.ef.powerOnlyCount} indoor power ride${fitnessData.value.aerobicEfficiency.ef.powerOnlyCount !== 1 ? 's' : ''} (avg ${fitnessData.value.aerobicEfficiency.ef.powerOnlyAvgNP}\u00A0W, no\u00A0HR)
                      ` : ''}
                    </div>
                  </div>
                  <!-- Monthly EF bar chart (replaces scatter plot) -->
                  ${fitnessData.value.aerobicEfficiency.ef.monthlyHistory.length > 1 && (() => {
                    const months = fitnessData.value.aerobicEfficiency.ef.monthlyHistory;
                    const efs = months.map((m) => m.ef);
                    const minEf = Math.min(...efs);
                    const maxEf = Math.max(...efs);
                    const efRange = maxEf - minEf || 0.1;
                    // Zoomed axis (EF moves a few %), padded below so the lowest month is a bar rather than a sliver
                    const padded = { min: Math.max(0, minEf - efRange * 0.6), max: maxEf + efRange * 0.1 };
                    const pRange = padded.max - padded.min;
                    const W = 280, H = 80, ML = 32, MR = 4, MT = 4, MB = 18;
                    const cW = W - ML - MR, cH = H - MT - MB;
                    const barW = Math.max(6, Math.min(20, (cW / months.length) - 3));
                    const yTicks = [padded.min, padded.min + pRange / 2, padded.max].map((v) => +v.toFixed(2));
                    const y = (ef) => MT + cH - ((ef - padded.min) / pRange) * cH;
                    const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
                    // Show ~4-6 labels max
                    const labelStep = Math.max(1, Math.ceil(months.length / 6));
                    return html`
                      <svg viewBox="0 0 ${W} ${H}" style="width: 100%; height: auto; margin-top: 0.75rem; overflow: visible;">
                        <defs>
                          <linearGradient id="efBar" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stop-color="#6E9BC0" />
                            <stop offset="100%" stop-color="#4882A8" stop-opacity="0.55" />
                          </linearGradient>
                          <linearGradient id="efBarLast" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stop-color="#D98B3A" />
                            <stop offset="100%" stop-color="#B85A28" />
                          </linearGradient>
                        </defs>
                        <!-- Y-axis ticks -->
                        ${yTicks.map((v) => html`
                          <text x="${ML - 3}" y="${y(v) + 1}" text-anchor="end" style="font-size: 7px; fill: var(--text-tertiary); font-family: var(--font-mono);">${v}</text>
                          <line x1="${ML}" y1="${y(v)}" x2="${W - MR}" y2="${y(v)}" stroke="var(--border)" stroke-width="0.5" stroke-dasharray="2,2" />
                        `)}
                        <!-- Monthly bars -->
                        ${months.map((m, i) => {
                          const xPos = ML + (i / (months.length - 1 || 1)) * (cW - barW) + barW / 2;
                          const barH = ((m.ef - padded.min) / pRange) * cH;
                          const barY = MT + cH - barH;
                          const monthIdx = parseInt(m.month.split('-')[1]) - 1;
                          const isLast = i === months.length - 1;
                          return html`
                            <g>
                              <rect class="ef-bar" style="--i: ${i};" x="${xPos - barW / 2}" y="${barY}" width="${barW}" height="${barH}" rx="2.5" fill=${isLast ? 'url(#efBarLast)' : 'url(#efBar)'} opacity=${isLast ? 1 : 0.45 + 0.45 * (m.ef - minEf) / (maxEf - minEf || 1)}>
                                <title>${monthNames[monthIdx]} ${m.month.split('-')[0]}: EF ${m.ef} (${m.count} ride${m.count !== 1 ? 's' : ''})</title>
                              </rect>
                              ${i % labelStep === 0 ? html`
                                <text x="${xPos}" y="${H - 2}" text-anchor="middle" style="font-size: 7px; fill: var(--text-tertiary); font-family: var(--font-mono);">${monthNames[monthIdx]}</text>
                              ` : ''}
                            </g>
                          `;
                        })}
                      </svg>
                    `;
                  })()}
                </div>
              `}
            </div>

            <!-- Contextual Interpretation (#189) -->
            ${fitnessData.value.interpretation && (() => {
              const interp = fitnessData.value.interpretation;
              const season = fitnessData.value.season;
              const capTrend = fitnessData.value.performanceCapacity.trend;
              const efTrend = fitnessData.value.aerobicEfficiency.ef?.trend;

              // Build contextual, directional descriptions instead of blunt labels
              const capDir = capTrend > 2 ? "climbing" : capTrend < -2 ? "dipping" : "holding steady";
              const efDir = efTrend > 2 ? "improving" : efTrend < -2 ? "dipping" : "steady";
              const efAbs = efTrend != null ? `${Math.abs(efTrend).toFixed(0)}%` : null;

              const powerOnlyCount = fitnessData.value.aerobicEfficiency.ef?.powerOnlyCount || 0;
              const powerOnlyNote = powerOnlyCount > 0 ? ` Indoor power training ongoing (${powerOnlyCount} ride${powerOnlyCount !== 1 ? 's' : ''} without HR).` : '';

              let message, detail;
              if (interp === "ideal") {
                message = `Climb power ${capDir} and efficiency ${efDir}`;
                detail = "Strong form \u2014 both metrics trending well." + powerOnlyNote;
              } else if (interp === "pushing") {
                message = `Climb power ${capDir}; efficiency ${efDir}`;
                detail = "Pushing harder \u2014 output rising while economy stays stable." + powerOnlyNote;
              } else if (interp === "building") {
                message = `Efficiency ${efDir}; climb power ${capDir}`;
                detail = "Base building \u2014 aerobic economy is improving." + powerOnlyNote;
              } else if (interp === "overreaching") {
                message = `Climb power ${capDir} but efficiency ${efDir}${efAbs ? ` (~${efAbs})` : ''}`;
                detail = "Output is up but costing more \u2014 consider recovery." + powerOnlyNote;
              } else if (interp === "detraining") {
                message = `Climb power ${capDir}; efficiency ${efDir}${efAbs ? ` (~${efAbs})` : ''}`;
                if (season === "off_season" || season === "early_season") {
                  detail = "Typical for this time of year \u2014 numbers usually rise once consistent riding resumes." + powerOnlyNote;
                } else {
                  detail = "Both metrics are dropping \u2014 could indicate insufficient volume or recovery needs." + powerOnlyNote;
                }
              } else {
                message = `Climb power ${capDir}; efficiency ${efDir}`;
                detail = "Fitness is holding at current levels." + powerOnlyNote;
              }

              // Muted colors: only ideal gets light green, others are neutral
              const bgColor = interp === "ideal" ? "#E8F2E6" : "var(--bg)";
              const borderColor = interp === "ideal" ? "#C0D8B8" : "var(--border)";
              const textColor = interp === "ideal" ? "#1E4D28" : "var(--text-secondary)";

              return html`
                <div class="mt-3 px-3 py-2 rounded-lg" style="background: ${bgColor}; border: 1px solid ${borderColor};">
                  <div style="font-family: var(--font-body); font-size: 0.8125rem; color: ${textColor}; font-weight: 500;">${message}</div>
                  <div style="font-family: var(--font-body); font-size: 0.75rem; color: ${textColor}; opacity: 0.8; margin-top: 0.125rem;">${detail}</div>
                </div>
              `;
            })()}
          </div>
        `}

        <!-- Power Curve -->
        ${!loading.value && powerCurveData.value && html`
          <div class="mb-6 rounded-xl p-5" style="background: var(--surface); border: 1px solid var(--border);">
            <div class="flex items-center justify-between mb-3" style="flex-wrap: wrap; column-gap: 1rem; row-gap: 0.25rem;">
              <h2 class="inline-flex items-center" style="font-family: var(--font-display); font-size: 1.125rem; color: var(--text); margin: 0; white-space: nowrap;">Power Curve
                <${ChartHelp} id="power-curve">
                  Your all-time best average power at each standard duration from your power meter data.<br/><br/>
                  <strong>FTP</strong> (Functional Threshold Power) is estimated as 95% of your best 20-minute power. Durations: 5s sprint, 30s, 1 min, 5 min VO\u2082max, 20 min FTP, 60 min sustained.<br/><br/>
                  <strong>CP</strong> (Critical Power) and <strong>W\u2032</strong> are fitted from your 3\u201330 min bests via W = CP\u00b7t + W\u2032. CP is the boundary between sustainable and unsustainable effort; W\u2032 is the finite work reservoir you can spend above CP (in kJ). More physiologically grounded than FTP \u2014 see the FAQ.
                <//>
              </h2>
              <div class="flex items-center gap-3" style="flex-wrap: wrap; white-space: nowrap;">
                ${powerCurveData.value.cp && html`
                  <div class="flex items-center gap-1.5" title="Critical Power: boundary between sustainable and unsustainable effort, fitted from 3\u201330 min bests">
                    <span style="font-family: var(--font-body); font-size: 0.75rem; color: var(--text-tertiary);">CP</span>
                    <span style="font-family: var(--font-display); font-size: 1.25rem; color: var(--text);">${powerCurveData.value.cp.cp}</span>
                    <span style="font-family: var(--font-body); font-size: 0.75rem; color: var(--text-tertiary);">W</span>
                  </div>
                  <div class="flex items-center gap-1.5" title="W\u2032: the finite work you can do above CP, fitted from 3\u201330 min bests">
                    <span style="font-family: var(--font-body); font-size: 0.75rem; color: var(--text-tertiary);">W\u2032</span>
                    <span style="font-family: var(--font-display); font-size: 1.25rem; color: var(--text);">${(powerCurveData.value.cp.wPrime / 1000).toFixed(1)}</span>
                    <span style="font-family: var(--font-body); font-size: 0.75rem; color: var(--text-tertiary);">kJ</span>
                  </div>
                `}
                ${powerCurveData.value.ftp && html`
                  <div class="flex items-center gap-1.5" title="Estimated FTP: 95% of 20-min best power">
                    <span style="font-family: var(--font-body); font-size: 0.75rem; color: var(--text-tertiary);">est. FTP</span>
                    <span style="font-family: var(--font-display); font-size: 1.25rem; color: var(--text);">${powerCurveData.value.ftp}</span>
                    <span style="font-family: var(--font-body); font-size: 0.75rem; color: var(--text-tertiary);">W</span>
                  </div>
                `}
              </div>
            </div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              ${(() => {
                const labels = { 5: "Sprint", 30: "30s", 60: "1 min", 300: "VO\u2082max", 1200: "20 min", 3600: "60 min" };
                const rows = POWER_CURVE_DURATIONS
                  .filter((dur) => powerCurveData.value.curve[dur])
                  .map((dur) => ({
                    label: labels[dur],
                    watts: powerCurveData.value.curve[dur],
                    title: `${DURATION_LABELS[dur]} best: ${powerCurveData.value.curve[dur]}W`,
                  }));
                if (powerCurveData.value.cp) {
                  rows.push({
                    label: "CP",
                    watts: powerCurveData.value.cp.cp,
                    title: `Critical Power (model fit from 3\u201330 min bests): ${powerCurveData.value.cp.cp}W \u2014 boundary between sustainable and unsustainable effort`,
                  });
                }
                rows.sort((a, b) => b.watts - a.watts);
                const maxWatts = rows.length > 0 ? rows[0].watts : 0;
                const ftp = powerCurveData.value.ftp || powerCurveData.value.cp?.cp;
                // Colour each best by the power zone it sits in, so the curve reads as intensity
                const zoneColor = (w) => {
                  if (!ftp) return "#4882A8";
                  const r = w / ftp;
                  const zi = [0.55, 0.75, 0.90, 1.05, 1.20, 1.50].filter((b) => r >= b).length;
                  return POWER_ZONE_COLORS[zi];
                };
                return rows.map((row, i) => {
                  const pct = maxWatts > 0 ? Math.round((row.watts / maxWatts) * 100) : 0;
                  return html`
                    <div style="display: flex; align-items: center; gap: 6px;" title="${row.title}">
                      <span style="font-size: 0.6875rem; color: var(--text-secondary); width: 52px; flex-shrink: 0; text-align: right;">${row.label}</span>
                      <${ZoneBar} pct=${pct} color=${zoneColor(row.watts)} sec=${0} i=${i} height=${14} />
                      <span style="font-family: var(--font-mono); font-size: 0.6875rem; color: var(--text); min-width: 2.5rem; text-align: right;">${row.watts}W</span>
                    </div>
                  `;
                });
              })()}
            </div>
          </div>
        `}

        `}

        <!-- Loading -->
        ${loading.value && html`
          <div class="text-center py-12" style="color: var(--text-tertiary);">Loading activities...</div>
        `}

        <!-- Activity list -->
        ${!loading.value && (() => {
          const query = searchQuery.value.trim().toLowerCase();
          const isSearching = query.length > 0 || groupFilterIds.value;
          const sourceActivities = isSearching ? allActivities.value : recentActivities.value;
          const displayActivities = isSearching
            ? groupFilterIds.value
              ? sourceActivities.filter((activity) => groupFilterIds.value.has(activity.id))
              : sourceActivities.filter((activity) => {
                // Search by activity name
                if (activity.name && activity.name.toLowerCase().includes(query)) return true;
                // Search by date
                if (activity.start_date_local && activity.start_date_local.toLowerCase().includes(query)) return true;
                // Search by formatted date
                try {
                  const formatted = formatDateWeekday(activity.start_date_local).toLowerCase();
                  if (formatted.includes(query)) return true;
                } catch (e) {}
                // Search by award labels
                const awards = activityAwards.value.get(activity.id) || [];
                for (const award of awards) {
                  const al = AWARD_LABELS[award.type];
                  if (al && al.label.toLowerCase().includes(query)) return true;
                  if (award.segment_name && award.segment_name.toLowerCase().includes(query)) return true;
                }
                // Search by route name (including Strava route names)
                for (const route of dashboardRoutes.value) {
                  if (route.activityIds.includes(activity.id) &&
                    (route.name.toLowerCase().includes(query) ||
                     (route.strava_route_name && route.strava_route_name.toLowerCase().includes(query)))) return true;
                }
                return false;
              })
            : sourceActivities;
          // Detect clusters in search results for trend charts
          const searchClusters = isSearching && !groupFilterIds.value && displayActivities.length >= 4
            ? (() => {
                const withEfforts = displayActivities.filter(a => a.has_efforts);
                if (withEfforts.length < 4) return [];
                const stravaForClustering = dashboardRoutes.value
                  .filter(r => r.strava_id)
                  .map(r => ({ strava_id: r.strava_id, name: r.name, segments: r.segments }));
                const clusters = detectRoutes(withEfforts, stravaForClustering);
                return clusters
                  .filter(c => c.activityIds.length >= 2)
                  .sort((a, b) => b.frequency - a.frequency)
                  .slice(0, 5)
                  .map(c => ({
                    ...c,
                    rides: c.activityIds
                      .map(id => displayActivities.find(a => a.id === id))
                      .filter(Boolean)
                      .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local))
                      .map(a => ({
                        id: a.id,
                        date: a.start_date_local,
                        name: a.name,
                        average_speed: a.average_speed || null,
                        average_watts: (a.device_watts || a.sport_type === "VirtualRide") ? (a.average_watts || null) : null,
                      })),
                  }));
              })()
            : [];

          return html`
          <div class="space-y-3">
            <h2 style="font-family: var(--font-display); font-size: 1.125rem; color: var(--text);">
              ${isSearching
                ? routeFilter.value
                  ? `${displayActivities.length} ride${displayActivities.length !== 1 ? "s" : ""} on ${routeFilter.value.name}`
                  : `${displayActivities.length} ride${displayActivities.length !== 1 ? "s" : ""} for "${searchQuery.value.trim()}"`
                : "Recent Activities"}
            </h2>
            ${searchClusters.length > 0 && html`
              <div class="space-y-2">
                ${searchClusters.map(cluster => html`
                  <details class="rounded-lg" style="background: var(--surface); border: 1px solid var(--border);">
                    <summary class="px-3 py-2" style="font-family: var(--font-body); font-size: 0.8125rem; color: var(--text-secondary); cursor: pointer; user-select: none; list-style: none;">
                      <span class="flex items-center gap-1.5">
                        <svg class="w-3.5 h-3.5" style="color: #5B6CA0;" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"/></svg>
                        <span style="font-weight: 500;">${cluster.name}</span>
                        <span style="color: var(--text-tertiary);">(${cluster.frequency} rides)</span>
                        <svg class="w-3 h-3" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                      </span>
                    </summary>
                    <div class="px-3 pb-3">
                      ${renderGroupRideTrendChart(cluster)}
                    </div>
                  </details>
                `)}
              </div>
            `}
            ${displayActivities.length === 0 && html`
              <p class="text-center py-8" style="color: var(--text-tertiary);">
                ${isSearching
                  ? "No activities match your search."
                  : syncing ? "Activities will appear here as they sync..." : "No activities yet. Tap Sync Now to get started."}
              </p>
            `}
            ${displayActivities.map((activity) => {
              const awards = activityAwards.value.get(activity.id) || [];
              const typeCounts = new Map();
              for (const a of awards) {
                typeCounts.set(a.type, (typeCounts.get(a.type) || 0) + 1);
              }
              const typeOrder = ["route_season_first", "route_season_first_more", "season_first", "year_best", "ytd_best_time", "ytd_best_power", "best_month_ever", "monthly_best", "recent_best", "reference_best", "improvement_streak", "comeback", "matched_pr", "all_time_top3", "near_kom", "closing_in", "top_decile", "top_quartile", "beat_median", "consistency", "milestone", "anniversary", "distance_record", "elevation_record", "segment_count", "endurance_record", "weekly_streak", "group_consistency", "season_first_power", "np_year_best", "np_recent_best", "work_year_best", "work_recent_best", "peak_power", "peak_power_recent", "watt_milestone", "kj_milestone", "power_progression", "power_consistency", "ftp_milestone", "cp_milestone", "curve_year_best", "curve_all_time", "indoor_np_year_best", "indoor_work_year_best", "trainer_streak", "indoor_vs_outdoor", "comeback_pb", "recovery_milestone", "comeback_full", "comeback_distance", "comeback_elevation", "comeback_endurance"];
              const summary = typeOrder
                .filter((t) => typeCounts.has(t))
                .map((t) => ({ type: t, count: typeCounts.get(t) }));

              const powerLabel = (activity.device_watts || activity.sport_type === "VirtualRide") && activity.average_watts
                ? formatPower(activity.average_watts)
                : null;

              return html`
                <button
                  key=${activity.id}
                  onClick=${() => navigate(`/activity?id=${activity.id}`)}
                  class="w-full text-left rounded-xl p-4 transition-colors"
                  style="background: var(--surface); border: 1px solid var(--border);"
                  onMouseOver=${(e) => e.currentTarget.style.background = 'var(--surface-hover)'}
                  onMouseOut=${(e) => e.currentTarget.style.background = 'var(--surface)'}
                >
                  <div style="font-family: var(--font-body); font-size: 16px; font-weight: 500; color: var(--text);">${activity.name}</div>
                  <div class="mt-1" style="font-family: var(--font-mono); font-size: 14px; color: var(--text-secondary);">
                    ${formatDateWeekday(activity.start_date_local)}
                    · ${formatDistance(activity.distance)}
                    · ${formatTime(activity.moving_time)}
                    ${activity.average_speed ? ` · ${formatSpeed(activity.average_speed)}` : ""}
                    ${activity.total_elevation_gain ? ` · ${formatElevation(activity.total_elevation_gain)}` : ""}
                    ${powerLabel ? ` · ${powerLabel}` : ""}
                  </div>
                  ${summary.length > 0 && html`
                    <div class="flex flex-wrap gap-1.5 mt-2">
                      ${summary.map(
                        (s) => {
                          const al = AWARD_LABELS[s.type];
                          const pillStyle = al ? `background: ${al.bg}; color: ${al.text}; border: 1px solid ${al.border};` : "background: #ECEAE6; color: #3E3A36;";
                          if (s.type === "route_season_first" || s.type === "route_season_first_more") {
                            const routeAward = awards.find((a) => a.type === s.type);
                            const routeName = routeAward?.route_name || "Route";
                            const count = routeAward?.collapsed_count;
                            const label = s.type === "route_season_first"
                              ? `Season First: ${routeName}`
                              : `${count ? count + " more" : "More"} Season Firsts: ${routeName}`;
                            return html`
                              <span class="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full cursor-help" style=${pillStyle} title=${al?.tip || ""}>
                                ${al ? renderIconSVG(s.type, { size: 12, color: al.dot }) : null}
                                ${label}
                              </span>
                            `;
                          }
                          return html`
                            <span class="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full cursor-help" style=${pillStyle} title=${al?.tip || ""}>
                              ${al ? renderIconSVG(s.type, { size: 12, color: al.dot }) : null}
                              ${s.count > 1 ? `${s.count}× ` : ""}${al?.label || s.type}
                            </span>
                          `;
                        }
                      )}
                    </div>
                  `}
                  ${!activity.has_efforts && html`
                    <div class="mt-2" style="font-family: var(--font-body); font-size: 0.75rem; color: var(--text-tertiary);">Details not yet loaded</div>
                  `}
                </button>
              `;
            })}
          </div>
        `;
        })()}

        <!-- FAQ search results -->
        ${!loading.value && (() => {
          const query = searchQuery.value.trim().toLowerCase();
          if (query.length < 3) return null;
          const matchingEntries = FAQ_ENTRIES.map(entry => {
            const qMatch = entry.question.toLowerCase().includes(query);
            const aMatch = entry.answer?.toLowerCase().includes(query);
            if (entry.items) {
              const matchedItems = entry.items.filter(item =>
                item.label.toLowerCase().includes(query) ||
                item.desc.toLowerCase().includes(query) ||
                item.type.replace(/_/g, " ").includes(query)
              );
              if (qMatch || matchedItems.length > 0) return { ...entry, items: matchedItems.length > 0 ? matchedItems : entry.items.slice(0, 5) };
            }
            if (qMatch || aMatch) return entry;
            return null;
          }).filter(Boolean);
          if (matchingEntries.length === 0) return null;
          return html`
          <div class="space-y-3 mt-6">
            <h2 style="font-family: var(--font-display); font-size: 1.125rem; color: var(--text);">
              FAQ
            </h2>
            ${matchingEntries.map(entry => html`
              <div class="rounded-xl p-4" style="background: var(--surface); border: 1px solid var(--border);">
                <button
                  class="w-full text-left cursor-pointer flex items-center justify-between"
                  style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);"
                  onClick=${() => { showFaq.value = true; }}
                >
                  ${entry.question}
                  <svg class="w-3.5 h-3.5 flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
                </button>
                ${entry.items ? html`
                  <div class="pt-2 space-y-1.5" style="font-family: var(--font-body); font-size: 0.8125rem; color: var(--text-secondary);">
                    ${entry.items.map(item => {
                      const al = AWARD_LABELS[item.type];
                      return html`
                        <div class="flex items-start gap-2">
                          <span class="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full whitespace-nowrap mt-0.5" style="background: ${al?.bg || '#ECEAE6'}; color: ${al?.text || '#3E3A36'}; border: 1px solid ${al?.border || '#D4D0C8'};">
                            ${al ? renderIconSVG(item.type, { size: 12, color: al.dot }) : null}
                            ${item.label}
                          </span>
                          <span>${item.desc}</span>
                        </div>
                      `;
                    })}
                  </div>
                ` : html`
                  <p class="pt-2" style="font-family: var(--font-body); font-size: 0.8125rem; color: var(--text-secondary);">
                    ${entry.answer}
                  </p>
                `}
              </div>
            `)}
          </div>
          `;
        })()}

      </main>

      <!-- Powered by Strava -->
      <footer class="text-center py-4 mt-4" style="border-top: 1px solid var(--border);">
        <img src="assets/strava/api_logo_pwrdBy_strava_horiz_orange.svg" alt="Powered by Strava" style="height: 18px; display: inline-block; opacity: 0.6;" />
      </footer>

      <!-- First Sync Data Window Prompt -->
      ${showReauthPrompt.value && html`
        <div
          class="fixed inset-0 z-50 flex items-start justify-center bg-black/40 backdrop-blur-sm overflow-y-auto p-4 pt-16 sm:pt-24"
        >
          <div class="rounded-xl shadow-xl w-full max-w-md p-6 my-4" style="background: var(--surface); border: 1px solid var(--border);">
            <div class="flex items-center gap-2.5 mb-3">
              <svg class="w-6 h-6 flex-shrink-0" style="color: #5B6CA0;" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"/>
              </svg>
              <h2 style="font-family: var(--font-display); font-size: 1.125rem; color: var(--text); margin: 0;">New Feature: Routes</h2>
            </div>
            <p class="text-sm mb-3" style="color: var(--text-secondary); font-family: var(--font-body); line-height: 1.5;">
              Routes are now a first-class feature! The app can sync your <strong>saved Strava routes</strong> to automatically name your ride clusters and show speed and power trend charts for each route.
            </p>
            <p class="text-sm mb-3" style="color: var(--text-secondary); font-family: var(--font-body); line-height: 1.5;">
              To enable this, we need to update your Strava permissions to include route access. This requires a quick re-authorization with Strava.
            </p>
            <div class="rounded-lg px-3 py-2 mb-4" style="background: #E8F2E6; border: 1px solid #C0D8B8;">
              <p class="text-xs" style="color: #1E4D28; font-family: var(--font-body); line-height: 1.4;">
                <strong>Your data is safe.</strong> All your synced activities, segments, awards, settings, and preferences are stored locally in your browser and will not be affected. Only the Strava connection is refreshed.
              </p>
            </div>
            <div class="flex gap-2">
              <button
                onClick=${async () => {
                  await updateSyncState({ routes_scope_prompted: true });
                  showReauthPrompt.value = false;
                  startOAuth();
                }}
                class="flex-1 text-sm px-4 py-2.5 rounded-lg font-medium transition-colors"
                style="background: var(--strava); color: white;"
              >
                Re-authorize with Strava
              </button>
              <button
                onClick=${async () => {
                  await updateSyncState({ routes_scope_prompted: true });
                  showReauthPrompt.value = false;
                }}
                class="text-sm px-4 py-2.5 rounded-lg font-medium transition-colors"
                style="border: 1px solid var(--border); color: var(--text-secondary);"
              >
                Later
              </button>
            </div>
            <p class="text-xs mt-2" style="color: var(--text-tertiary); font-family: var(--font-body);">
              You can always re-authorize later from Settings. Route detection still works without this — it just can't use your saved Strava route names.
            </p>
          </div>
        </div>
      `}

      ${showFirstSyncPrompt.value && html`
        <div
          class="fixed inset-0 z-50 flex items-start justify-center bg-black/40 backdrop-blur-sm overflow-y-auto p-4 pt-16 sm:pt-24"
        >
          <div class="rounded-xl shadow-xl w-full max-w-md p-6 my-4" style="background: var(--surface); border: 1px solid var(--border);">
            <h2 style="font-family: var(--font-display); font-size: 1.125rem; color: var(--text); margin-bottom: 0.5rem;">How far back should we sync?</h2>
            <p class="text-xs mb-3" style="color: var(--text-tertiary);">
              We'll fetch your last 13 months of rides first for quick results, then backfill to your chosen window. Only cycling activities are synced.
            </p>

            <div class="flex flex-wrap gap-1.5 mb-3">
              ${["2y", "3y", "5y", "all"].map((opt) => {
                const labels = { "2y": "Last 2 years", "3y": "Last 3 years", "5y": "Last 5 years", "all": "All time" };
                const descs = { "2y": "Fastest sync", "3y": "", "5y": "Recommended", "all": "May take several sessions" };
                const isActive = firstSyncChoice.value === opt;
                return html`
                  <button
                    key=${opt}
                    onClick=${() => { firstSyncChoice.value = opt; }}
                    class="text-xs px-2.5 py-1.5 rounded-lg transition-colors"
                    style=${isActive
                      ? "background: var(--text); color: var(--surface); font-family: var(--font-body);"
                      : "border: 1px solid var(--border); color: var(--text-secondary); font-family: var(--font-body);"}
                  >
                    ${labels[opt]}${descs[opt] ? html` <span class="opacity-60">(${descs[opt]})</span>` : ""}
                  </button>
                `;
              })}
            </div>

            <button
              onClick=${async () => {
                const now = Date.now() / 1000;
                let epoch = null;
                if (firstSyncChoice.value === "2y") epoch = Math.floor(now - 2 * 365.25 * 24 * 3600);
                else if (firstSyncChoice.value === "3y") epoch = Math.floor(now - 3 * 365.25 * 24 * 3600);
                else if (firstSyncChoice.value === "5y") epoch = Math.floor(now - 5 * 365.25 * 24 * 3600);
                // null = all time
                await updateSyncState({ sync_after_epoch: epoch });
                currentSyncAfterEpoch.value = epoch;
                syncWindowChoice.value = firstSyncChoice.value;
                showFirstSyncPrompt.value = false;
                startAutoSync(() => loadDashboard());
              }}
              class="text-xs px-4 py-2 rounded font-medium transition-colors w-full"
              style="background: var(--strava); color: white;"
            >
              Start Syncing
            </button>
          </div>
        </div>
      `}

      <!-- FAQ Modal Overlay -->
      ${showFaq.value && html`
        <div
          class="fixed inset-0 z-50 flex items-start justify-center bg-black/40 backdrop-blur-sm overflow-y-auto p-4 pt-16 sm:pt-24"
          onClick=${(e) => { if (e.target === e.currentTarget) showFaq.value = false; }}
        >
          <div class="rounded-xl shadow-xl w-full max-w-lg p-6 my-4" style="background: var(--surface); border: 1px solid var(--border);">
            <div class="flex items-center justify-between mb-4">
              <h2 style="font-family: var(--font-display); font-size: 1.125rem; color: var(--text);">FAQ</h2>
              <button
                onClick=${() => { showFaq.value = false; }}
                class="text-sm transition-colors"
                style="color: var(--text-tertiary);"
              >Close</button>
            </div>

            <div style="border-color: var(--border-light);" class="divide-y">
              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What do the awards mean?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 space-y-2" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  ${[
                    ["season_first", "Season First", "First effort on a segment this calendar year."],
                    ["year_best", "Year Best", "Fastest time on a segment this year (after March, with 3+ efforts)."],
                    ["ytd_best_time", "YTD Best", "Fastest time by this date across multiple years — your best performance at this point in the season."],
                    ["ytd_best_power", "YTD Power", "Highest measured power by this date across multiple years. Only counts power meter data."],
                    ["recent_best", "Recent Best", "Fastest of your last 5 attempts on a segment."],
                    ["beat_median", "Beat Median", "Beat your median time by 2%+ on a segment (requires 5+ efforts)."],
                    ["top_quartile", "Top Quartile", "In the top 25% of your own history on this segment (requires 5+ efforts)."],
                    ["top_decile", "Top 10%", "In the top 10% of your own history. Supersedes Top Quartile and Beat Median."],
                    ["consistency", "Metronome", "Remarkably consistent — low variance across your last 8 efforts (CV < 3%)."],
                    ["monthly_best", "Monthly Best", "Fastest time on a segment this calendar month."],
                    ["improvement_streak", "On a Roll", "3+ consecutive improving times on a segment — each ride faster than the last."],
                    ["comeback", "Comeback", "Beat your median after 3+ slower efforts in a row."],
                    ["milestone", "Milestone", "Round-number attempt on a segment (10th, 25th, 50th, 100th, etc.)."],
                    ["best_month_ever", "Best Month Ever", "Fastest time in this calendar month across all years — your best March ever, for example."],
                    ["closing_in", "Closing In", "Within 5% of your all-time PR on a segment — you're close to a personal best."],
                    ["all_time_top3", "All-Time Top 3", "Your 2nd or 3rd fastest effort ever on a segment. Strava gives these a small grey medal and moves on."],
                    ["near_kom", "Near KOM", "Within 15% of the segment's course record. Only checked when the effort is already one of your all-time top 3."],
                    ["anniversary", "Anniversary", "Rode this segment on the same date in a previous year."],
                    ["distance_record", "Longest Ride", "Your longest ride of the year by distance."],
                    ["elevation_record", "Most Climbing", "Most elevation gain in a single ride this year."],
                    ["segment_count", "Most Segments", "Most segments hit in a single ride this year."],
                    ["endurance_record", "Longest by Time", "Longest ride by moving time this year — your biggest endurance effort."],
                    ["reference_best", "Reference Best", "Best effort within a user-defined window — since a date, in last N efforts, or since turning an age. Configure in settings below."],
                    ["comeback_pb", "Comeback PB", "Post-injury personal best on a segment. Only appears when Comeback Mode is active."],
                    ["recovery_milestone", "Recovery", "You've reached 80%, 90%, or 95% of your pre-injury best on a segment."],
                    ["comeback_full", "You're Back!", "You've matched or beaten your pre-injury best. Full recovery on this segment."],
                    ["weekly_streak", "Ride Streak", "Consecutive weeks with at least one ride. One missed week is forgiven (mulligan) — two consecutive misses break the streak."],
                    ["group_consistency", "Group Ride", "Detects recurring rides by day, time, and location. Tracks your attendance streak on each group ride."],
                    ["watt_milestone", "Watt Milestone", "First ride where your average power exceeds a threshold (100W, 150W, ... 350W). Measures sustained effort."],
                    ["kj_milestone", "kJ Milestone", "First ride exceeding an energy threshold (500kJ, 1000kJ, ... 3000kJ). Energy is energy — sport-agnostic."],
                    ["power_progression", "Power Up", "Your Normalized Power is trending upward over your last 10 rides. Uses linear regression to detect real improvement."],
                    ["power_consistency", "Steady Power", "Low variation in NP across your last 10 rides — steady, repeatable power output."],
                    ["ftp_milestone", "FTP Milestone", "Your estimated FTP (95% of 20-min best) crosses a threshold (150W, 200W, ... 400W). Requires power curve data."],
                    ["cp_milestone", "CP Milestone", "Your Critical Power (fit from all-time 3–30 min bests) crosses a threshold (150W, 200W, ... 400W). Physiologically grounded — see the CP/W′ FAQ entry."],
                    ["curve_year_best", "Curve Year Best", "Year's best power at a standard duration (5s sprint, 1min anaerobic, 5min VO2max, 20min FTP, etc)."],
                    ["curve_all_time", "Curve Record", "All-time personal record at a standard power curve duration. Your best ever."],
                  ].map(([type, label, desc]) => {
                    const al = AWARD_LABELS[type];
                    return html`
                      <div class="flex items-start gap-2">
                        <span class="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full whitespace-nowrap mt-0.5" style="background: ${al?.bg || '#ECEAE6'}; color: ${al?.text || '#3E3A36'}; border: 1px solid ${al?.border || '#D4D0C8'};">
                          ${al ? renderIconSVG(type, { size: 12, color: al.dot }) : null}
                          ${label}
                        </span>
                        <span>${desc}</span>
                      </div>
                    `;
                  })}
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What are the Form Indicators?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 space-y-2" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  <p><strong>Climb Form</strong> (0\u2013100) shows how your recent climb efforts compare to your personal history. It tracks segment times, converts them to estimated power-to-weight, and ranks recent efforts against your all-time range. The sparkline shows your 4-week rolling average over the last 6 months. Trend arrows compare the last 6 weeks to the prior 6 weeks. Tap "Climb details" to see per-segment breakdowns.</p>
                  <p><strong>Aerobic Efficiency</strong> measures output per heartbeat (EF = Normalized Power / avg HR, per Friel). Higher = more work per heartbeat = fitter. Only steady-state rides \u226530 min with a power meter are included. The displayed value is the average EF from your last 6 weeks of qualifying rides. The bar chart shows monthly averages over the last 12 months. Trend compares the last 6 weeks to the prior 6 weeks.</p>
                  <p>The interpretation below describes the current trajectory with seasonal context \u2014 declining numbers in winter or early spring are normal for outdoor cyclists.</p>
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  How does this work without a server?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Everything runs in your browser. Your activity data is fetched directly from Strava's API and stored locally. Awards are computed on your device. No server receives or stores your data.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  Is my data private?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Completely. Your Strava data never leaves your browser. No analytics, no tracking, no cookies, no server logs. Apart from loading the app itself, and the Bike Fit model if you use that page, the only network requests go directly to Strava's API.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  Why don't I see my data on another device?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Your data lives in your browser's local storage. Each browser/device needs its own Strava connection and sync. No server means no sync between devices — that's the trade-off for complete privacy.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  Why are some segments missing awards?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Segments dominated by traffic lights or stops produce wildly varying times. If your times on a segment vary by more than 50% (coefficient of variation), awards are suppressed since those times reflect traffic, not performance. Season First is the exception — it always counts.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What about power data?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Power is shown for rides with a power meter (measured watts only — estimated power is excluded). Average watts appear in ride summaries and per-segment details. YTD Power awards compare your power output by date across years.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer text-sm font-medium text-gray-700 hover:text-gray-900">
                  Comeback Mode vs Reference Points?
                  <svg class="w-4 h-4 text-gray-400 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 text-sm text-gray-600 space-y-2">
                  <p>Both track progress from a point in time, but they serve different purposes:</p>
                  <p><strong class="text-rose-700">Comeback Mode</strong> is for injury recovery. It shields you from demoralizing comparisons to your pre-injury self. While you're rebuilding, awards like Year Best and Top Quartile are temporarily hidden — replaced by recovery milestones (80%, 90%, 95%) and a "You're Back!" celebration when you match your old form. One active at a time.</p>
                  <p><strong class="text-teal-700">Reference Points</strong> are lightweight personal markers — "since I got my new bike", "last 20 efforts", "since turning 50". They add "best since" awards without changing how other awards work. Stack as many as you like.</p>
                  <p class="text-xs text-gray-400">In short: Comeback Mode protects; Reference Points observe.</p>
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What are the segment charts?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 space-y-2" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  <p>Each segment effort in the activity detail view has a <strong>sparkline</strong> — a small inline chart showing your recent effort history (up to 20 efforts). The current effort is highlighted in orange.</p>
                  <p>A <strong>trend line</strong> overlays the chart using linear regression. Green means you're getting faster, red means you're slowing down, gray means stable. Tap the sparkline to expand it and see your best time, effort count, and improvement rate (seconds gained or lost per month).</p>
                  <p>The dashboard Form Indicators also include charts. <strong>Climb Form</strong> shows a sparkline of your 4-week rolling score over 6 months. <strong>Aerobic Efficiency</strong> shows monthly EF averages (Normalized Power / avg HR) as a bar chart over the last 12 months. Tap "Climb details" for per-segment breakdowns. Hover or long-press any bar for details.</p>
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  How do share cards work?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 space-y-2" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  <p>From the activity detail view, you can generate shareable images of your rides or individual segment efforts. These are rendered locally on a canvas — nothing is uploaded.</p>
                  <p><strong>Activity share cards</strong> show the ride summary (distance, time, elevation, power), award highlights, and top awards. <strong>Segment share cards</strong> include a performance chart of your effort history on that segment, plus award details. Both can be saved as images or shared directly.</p>
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  How does search work?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  The search bar (magnifying glass icon in the header) filters your activity list by name, date, award type, or segment name. It also searches the FAQ — matching entries appear below your ride results. Press Escape to close the search.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What is the Heatmap?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Every outdoor ride you've synced, drawn as one density map: the brighter the line, the more often you've ridden it. Open it from the avatar menu → Heatmap. Filter by date or year, ride type, bike and average speed, and the map redraws as you drag; pan by dragging, zoom with the scroll wheel or a pinch, and Fit re-centres on what's shown. Press play to watch the map build up over time: each ride draws itself along its route and glows briefly before joining the heat. Drag the timeline to scrub, and tap the 20s label to change the playback length. Town names mark the places your rides pass near (towns of 5,000+ people, from GeoNames); the most-ridden appear first and more show up as you zoom in. Turn them off with Place names in the filter panel. The names come from aeyu.io itself in small regional files, so nothing about where you ride is sent anywhere. It renders on your GPU with WebGPU (Canvas2D in browsers without it), entirely on your device. Rides synced before the heatmap existed need one extra step: press 'Load routes' and it fetches their GPS tracks from Strava's activity list.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What is the fatigue power curve?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Your best average power at every duration from 1 second to 5 hours, split by how much work you had already done in the ride. Open it from the avatar menu → Power curve. Each line is a bin: Fresh is your ordinary power curve, and After 1,000 / 2,000 / 3,000 kJ holds the best efforts that started after at least that much work in the ride, so it shows how much power you keep when tired. The CP and W′ table refits Critical Power from each line's 3–30 minute bests and shows how far CP drops against Fresh. Filter by date or year and by indoor or outdoor rides, and toggle bins on or off; the lines and the fit update instantly. Hover or touch the chart to see the best power at that duration and the ride that set it, and click to open that ride. The heavy step runs once per page load on your GPU with WebGPU, and on the CPU in browsers without it, entirely on your device. It needs the full second-by-second power stream of each ride: new rides store it during sync, and older rides' streams download during sync too, one Strava request per ride paced by the rate limit. Press 'Download now' on the page to fetch them right away.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What is Bike Fit?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  A page that measures your position on the bike from a video. Put the bike on a trainer and the phone about 3 metres to the side, then open Bike Fit from the avatar menu. It finds your joints in the video, measures your knee, hip, back and elbow angles, compares them with published ranges and suggests what to change. Record again after an adjustment to compare before with after. Compare two recordings rather than trust one number: in tests with a drawn rider the knee read 5 to 7° too straight, while the difference between two saddle heights was right within 1°. The video, pictures and measurements stay in this browser. The code loads only when you open the page, and the first recording downloads the model that finds your joints (28 MB). It needs no Strava data.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What is W′ balance?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  W′ is the amount of work you can do above Critical Power (CP) before you are spent. It drains whenever you ride above CP and refills whenever you ride below it, faster the further below you go. The power page fits CP and W′ by replaying your hardest rides second by second, choosing the pair at which those rides just empty W′ without going below zero, and compares them with the fit from your best efforts alone. The ride page then shows the balance through the ride, with its lowest point and when it happened.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What is the ride replay and ghost race?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Every ride with GPS gets a replay at the top of its page. The route is a tilted 3D ribbon: its colour is your power, blue below the ride's average through cream to red above it (no power meter means a plain line), its height is elevation, and a curtain under it shows the climbs. Press play and the ride draws itself at its own pace, compressed to 15, 30 or 60 seconds, so slow climbs linger and descents rush by. Segments where you earned an award light up in that award's colour as you finish them, on the curtain under the ribbon when the ribbon is showing power. Drag to turn the view, scroll to zoom, tap the elevation profile to jump, and use the corner button for full screen. Under the replay, pick a segment to race your history: every stored effort on it runs with you, paced like today's effort and scaled to its own time. Together they form a faint glowing crowd that slides up the road, brighter where many of your past efforts are bunched. Your five fastest efforts, your 25th-percentile and median times, and today get their own dots (gold for your best, lavender for the median, a lavender ring for the 25th percentile, white for today), with a live leaderboard. The GPS data is fetched from Strava once per ride, the first time you open it, and kept on your device. The camera button in the replay's header makes a 30-second video to share: it starts on the whole route, follows you up close with the climbs stretched so they read on a phone, then pulls back to the full ride. Rendering takes a few seconds on your device; tap Share when it's ready.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What is Ride Streak?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 space-y-2" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  <p>Ride Streak counts consecutive weeks where you've ridden at least once. One missed week is forgiven (a "mulligan") — two consecutive missed weeks break the streak. When your streak is at risk, you'll see a warning banner.</p>
                  <p><strong>Group Rides</strong> are automatically detected by matching recurring rides on the same day of the week, similar time, and similar starting location. Your attendance streak is tracked for each group ride, also with mulligan forgiveness. Each group ride has an expandable trend chart showing average speed and power over time.</p>
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What is the Power Curve?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 space-y-2" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  <p>If you ride with a power meter, the app can fetch your per-second power data and compute your <strong>power curve</strong> — your best average power at standard durations (5s sprint, 30s, 1 min, 5 min VO2max, 20 min FTP proxy, 60 min sustained).</p>
                  <p>Your <strong>FTP</strong> (Functional Threshold Power) is estimated as 95% of your best 20-minute power. Awards like Curve Year Best and Curve Record track improvements at each duration. Power curve data is fetched and cached locally over multiple sync sessions.</p>
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What are CP and W′? Why show them next to FTP?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 space-y-2" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  <p><strong>Critical Power (CP)</strong> is the boundary between two physiologically distinct regimes. Below CP, your oxygen uptake reaches a steady state and effort is sustainable in principle. Above CP, oxygen uptake keeps climbing toward maximum and exhaustion becomes mathematically inevitable.</p>
                  <p><strong>W′</strong> ("W-prime", in kJ) is the finite work reservoir you can spend above CP. The model predicts time-to-exhaustion at a constant power above CP as t = W′ / (P − CP).</p>
                  <p>aeyu fits CP and W′ from your power curve via the linear work-time form W = CP·t + W′, using bests in the 3–30 minute range where the model holds.</p>
                  <p>FTP, by contrast, is an operational definition (95% of a 20-minute max) without direct physiological grounding — it doesn't reliably align with CP, lactate threshold 1, or LT2. We show both: FTP for compatibility with training platforms you already use, CP/W′ for the science.</p>
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  Can I switch between metric and imperial?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Yes — tap the unit toggle button in the header (km/mi). This switches all distance, elevation, and speed values between metric and imperial. Your preference is saved locally and persists between sessions.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  How does syncing work?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 space-y-2" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  <p>After connecting Strava, the app fetches your <strong>cycling activities</strong> only (rides, virtual rides, gravel, MTB, e-bike) and detail-fetches each for segment efforts. Non-cycling activities (runs, walks, swims, etc.) are excluded.</p>
                  <p>Sync uses a <strong>two-phase approach</strong>: your last 13 months are fetched first so you get usable data quickly, then the app backfills to your full sync window (default 5 years, configurable in settings). This is <strong>resumable</strong> — if you close the browser or hit a rate limit, sync picks up where it left off.</p>
                  <p>Strava enforces API rate limits (per 15-minute window and daily). The app tracks usage and pauses automatically when limits are approached.</p>
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What is Demo Mode?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 space-y-2" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  <p>Demo Mode lets you explore the app without connecting Strava. It loads sample data (~60 activities, 10 segments) into a separate database so you can see how awards, charts, and the dashboard work. Your real data is never touched.</p>
                  <p>You can enter Demo Mode at any time, even while logged in. When you exit, you'll be returned to your own dashboard with all your data intact.</p>
                  ${!isDemo.value && html`
                    <button
                      onClick=${() => { showFaq.value = false; navigate("/demo"); }}
                      class="text-xs transition-colors"
                      style="color: var(--accent); font-family: var(--font-body);"
                    >Try the demo →</button>
                  `}
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What are routes and ride clusters?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  <p>The app automatically detects recurring routes (ride clusters) by comparing which segments appear on each ride. Two activities are considered the same route if they have similar total distance (within 30%) and at least 50% segment overlap. This powers the Route Season First award — rather than listing a Season First for every segment on a familiar ride, it collapses them into a single route-level award.</p>
                  <p class="mt-2">Each route shows trend charts for <strong>average speed</strong> and <strong>power</strong> over time so you can track how your performance evolves on familiar roads.</p>
                  <p class="mt-2"><strong>Naming routes:</strong> By default, route names come from the most common activity name in the cluster. To choose a custom name, save any ride from the cluster as a <strong>Route in Strava</strong> and give it the name you want. The app syncs your saved Strava routes automatically (or manually from Settings → Sync Routes) and uses those names for matching clusters.</p>
                  <p class="mt-2">Route chips appear below the search bar — tap one to see its trend chart and filter to those rides. When searching, the app also clusters matching results to surface repeated routes in your search results.</p>
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  How do I see award descriptions on my phone?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Long-press any award pill to see its description. On desktop you can hover, but touch screens don't have hover — so a half-second press triggers the tooltip instead.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  The app seems stuck on an old version
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  The app uses a service worker to work offline, which can sometimes serve cached files after an update. Open Account & Data settings and tap "Clear cached code and reload" to force a fresh download. This only clears app code — your activity data is not affected.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  How do I report a bug or request a feature?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  File an issue on the <a href="https://github.com/oaustegard/aeyu.io/issues" target="_blank" rel="noopener noreferrer" style="color: var(--accent); text-decoration: underline;">GitHub issue tracker</a>. Bug reports, feature requests, and general feedback are all welcome.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  Can I export my data for an AI coach?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 space-y-2" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  <p>Yes! Open Account & Data settings and use "Export for AI Coach" to copy a compact summary of your recent training to the clipboard. It includes weekly volume rollups, monthly trends, fitness indicators, consistency streaks, and your last 25 rides — everything an LLM needs to give you coaching advice.</p>
                  <p>You can also export a single ride from any Activity Detail page. The ride export includes all segment efforts with awards, and optionally your form context leading into the ride (training load from the preceding 7/14/30 days, recent rides, fitness indicators, and streaks).</p>
                  <p>Choose Markdown (best for chat) or JSON (best for structured prompts). Paste the result into ChatGPT, Claude, or any LLM and ask for training analysis.</p>
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  Can I hide certain award types?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Yes. Open Rides & Awards settings and scroll to "Award Toggles." Each award type has a checkbox — uncheck it to stop that type from appearing on your dashboard and activity detail pages. You can toggle entire groups at once (e.g. all Power Awards) or individual types. Your preference is saved locally and persists across sessions.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  Can I sync my settings across browsers?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  Yes. Open Account & Data settings and use "Sync Settings Across Browsers." Export saves your unit preference, award toggles, reference points, comeback mode, and sync window to a JSON file. Import that file on another browser to apply the same settings. Activity data syncs separately from Strava.
                </div>
              </details>

              <details class="group py-3">
                <summary class="flex items-center justify-between cursor-pointer" style="font-family: var(--font-body); font-size: 0.875rem; font-weight: 500; color: var(--text);">
                  What does "aeyu" mean?
                  <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0 ml-2" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </summary>
                <div class="pt-3 pb-1 space-y-2" style="font-family: var(--font-body); font-size: 0.875rem; color: var(--text-secondary);">
                  <p>It's the sound you make at the top of ${steepestClimbName.value ? steepestClimbName.value : "the climb"}.</p>
                  <p>Really though, it was a URL that was short and available. The letters are the vowels from left to right on the keyboard — which is how you'll remember it.</p>
                </div>
              </details>
            </div>

          </div>
        </div>
      `}

      <!-- Settings Modal Overlay -->
      ${showSettings.value && html`
        <div
          class="fixed inset-0 z-50 flex items-start justify-center bg-black/40 backdrop-blur-sm overflow-y-auto p-4 pt-16 sm:pt-24"
          onClick=${(e) => { if (e.target === e.currentTarget) { showSettings.value = false; showDeleteConfirm.value = false; deleteConfirmText.value = ""; } }}
        >
          <div class="rounded-xl shadow-xl w-full max-w-lg my-4" style="background: var(--surface); border: 1px solid var(--border);">
            <div class="flex items-center justify-between" style="padding: 1.25rem 1.5rem 0 1.5rem;">
              <div class="flex">
                <button
                  onClick=${() => { settingsTab.value = "rides"; }}
                  class="text-sm px-3 py-2 font-medium transition-colors"
                  style=${settingsTab.value === "rides"
                    ? "color: var(--text); border-bottom: 2px solid var(--accent); font-family: var(--font-display);"
                    : "color: var(--text-tertiary); border-bottom: 2px solid transparent; font-family: var(--font-display);"}
                >
                  Rides & Awards
                </button>
                <button
                  onClick=${() => { settingsTab.value = "account"; }}
                  class="text-sm px-3 py-2 font-medium transition-colors"
                  style=${settingsTab.value === "account"
                    ? "color: var(--text); border-bottom: 2px solid var(--accent); font-family: var(--font-display);"
                    : "color: var(--text-tertiary); border-bottom: 2px solid transparent; font-family: var(--font-display);"}
                >
                  Account & Data
                </button>
              </div>
              <button
                onClick=${() => { showSettings.value = false; showDeleteConfirm.value = false; deleteConfirmText.value = ""; }}
                class="text-sm transition-colors"
                style="color: var(--text-tertiary);"
              >Close</button>
            </div>
            <div style="border-bottom: 1px solid var(--border-light);"></div>

            <div class="p-6">

            ${settingsTab.value === "account" && html`
            ${!isDemo.value && html`
            <div class="space-y-3">
              <!-- Sync Window Settings (#111) -->
              <div>
                <p class="text-xs font-medium mb-1.5" style="color: var(--text-secondary); font-family: var(--font-body);">Sync Window</p>
                <p class="text-xs mb-2" style="color: var(--text-tertiary);">How far back to sync cycling activities from Strava. The last 13 months sync first, then historical data fills in.</p>

                <div class="flex flex-wrap gap-1.5 mb-2">
                  ${["2y", "3y", "5y", "all"].map((opt) => {
                    const labels = { "2y": "Last 2 years", "3y": "Last 3 years", "5y": "Last 5 years", "all": "All time" };
                    const isActive = syncWindowChoice.value === opt;
                    return html`
                      <button
                        key=${opt}
                        onClick=${() => { syncWindowChoice.value = opt; }}
                        class="text-xs px-2.5 py-1.5 rounded-lg transition-colors"
                        style=${isActive
                          ? "background: var(--text); color: var(--surface); font-family: var(--font-body);"
                          : "border: 1px solid var(--border); color: var(--text-secondary); font-family: var(--font-body);"}
                      >
                        ${labels[opt]}
                      </button>
                    `;
                  })}
                  <button
                    onClick=${() => { syncWindowChoice.value = "custom"; }}
                    class="text-xs px-2.5 py-1.5 rounded-lg transition-colors"
                    style=${syncWindowChoice.value === "custom"
                      ? "background: var(--text); color: var(--surface); font-family: var(--font-body);"
                      : "border: 1px solid var(--border); color: var(--text-secondary); font-family: var(--font-body);"}
                  >
                    Custom
                  </button>
                </div>

                ${syncWindowChoice.value === "custom" && html`
                  <input
                    type="date"
                    value=${syncWindowCustomDate.value}
                    onInput=${(e) => { syncWindowCustomDate.value = e.target.value; }}
                    class="w-full text-xs rounded px-2 py-1.5 mb-2 focus:outline-none focus:ring-1"
                    style="border: 1px solid var(--border); font-family: var(--font-mono);"
                  />
                `}

                <button
                  onClick=${async () => {
                    let epoch = null;
                    const now = Date.now() / 1000;
                    if (syncWindowChoice.value === "2y") epoch = Math.floor(now - 2 * 365.25 * 24 * 3600);
                    else if (syncWindowChoice.value === "3y") epoch = Math.floor(now - 3 * 365.25 * 24 * 3600);
                    else if (syncWindowChoice.value === "5y") epoch = Math.floor(now - 5 * 365.25 * 24 * 3600);
                    else if (syncWindowChoice.value === "custom" && syncWindowCustomDate.value) {
                      epoch = Math.floor(new Date(syncWindowCustomDate.value).getTime() / 1000);
                    }
                    // null = all time
                    if (epoch === currentSyncAfterEpoch.value) return;
                    await updateSyncWindow(epoch);
                    currentSyncAfterEpoch.value = epoch;
                    await loadDashboard();
                  }}
                  disabled=${syncing || (syncWindowChoice.value === "custom" && !syncWindowCustomDate.value)}
                  class="text-xs px-3 py-1.5 rounded font-medium transition-colors"
                  style=${syncing || (syncWindowChoice.value === "custom" && !syncWindowCustomDate.value)
                    ? "background: var(--border); color: var(--text-tertiary); cursor: not-allowed;"
                    : "background: var(--strava); color: white;"}
                >
                  Apply
                </button>

                ${currentSyncAfterEpoch.value && html`
                  <p class="text-xs mt-1.5" style="color: var(--text-tertiary); font-family: var(--font-mono);">
                    Currently syncing since ${new Date(currentSyncAfterEpoch.value * 1000).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                  </p>
                `}
              </div>
            </div>
            `}

            <div class="mt-4 pt-4" style="border-top: 1px solid var(--border-light);">
              <p class="text-xs font-medium mb-1.5" style="color: var(--text-secondary); font-family: var(--font-body);">Export for AI Coach</p>
              <p class="text-xs mb-2" style="color: var(--border);">Copy a compact summary of your recent training data for use with ChatGPT, Claude, or other LLMs.</p>
              <div class="flex items-center gap-2 mb-2">
                <select
                  value=${exportDays.value}
                  onChange=${(e) => { exportDays.value = e.target.value; exportStatus.value = null; }}
                  class="text-xs rounded px-2 py-1 focus:outline-none"
                  style="border: 1px solid var(--border); background: var(--bg-card); color: var(--text); font-family: var(--font-mono);"
                >
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="90">Last 90 days</option>
                  <option value="180">Last 6 months</option>
                  <option value="365">Last year</option>
                </select>
                <select
                  value=${exportFormat.value}
                  onChange=${(e) => { exportFormat.value = e.target.value; exportStatus.value = null; }}
                  class="text-xs rounded px-2 py-1 focus:outline-none"
                  style="border: 1px solid var(--border); background: var(--bg-card); color: var(--text); font-family: var(--font-mono);"
                >
                  <option value="markdown">Markdown</option>
                  <option value="json">JSON</option>
                </select>
              </div>
              <label class="flex items-center gap-1.5 mb-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked=${exportCoachMode.value}
                  onChange=${(e) => { exportCoachMode.value = e.target.checked; localStorage.setItem("exportCoachMode", e.target.checked); exportStatus.value = null; }}
                  class="rounded"
                  style="accent-color: var(--strava);"
                />
                <span class="text-xs" style="color: var(--text-secondary);">Coach mode</span>
                <span class="text-xs" style="color: var(--text-tertiary);">(stateful — omits athlete profile & ride list, condenses awards)</span>
              </label>
              <div class="flex items-center gap-3">
                <button
                  onClick=${async () => {
                    exportStatus.value = "loading";
                    try {
                      const days = parseInt(exportDays.value);
                      const fmt = exportFormat.value;
                      const coachMode = exportCoachMode.value;
                      const textPromise = (async () => {
                        const ctx = await buildLLMContext({ days, coachMode });
                        return fmt === "markdown" ? contextToMarkdown(ctx) : JSON.stringify(convertContextUnits(ctx), null, 2);
                      })();
                      const blobPromise = textPromise.then(t => new Blob([t], { type: "text/plain" }));
                      await navigator.clipboard.write([new ClipboardItem({ "text/plain": blobPromise })]);
                      exportStatus.value = "copied";
                      setTimeout(() => { exportStatus.value = null; }, 3000);
                    } catch (e) {
                      console.error("Export failed:", e);
                      exportStatus.value = "error";
                      setTimeout(() => { exportStatus.value = null; }, 3000);
                    }
                  }}
                  disabled=${exportStatus.value === "loading"}
                  class="text-xs transition-colors"
                  style="color: var(--accent);"
                >
                  ${exportStatus.value === "loading" ? "Building export..." : exportStatus.value === "copied" ? "Copied to clipboard!" : exportStatus.value === "error" ? "Export failed" : "Copy to clipboard"}
                </button>
                <button
                  onClick=${async () => {
                    exportStatus.value = "loading";
                    try {
                      const days = parseInt(exportDays.value);
                      const coachMode = exportCoachMode.value;
                      const ctx = await buildLLMContext({ days, coachMode });
                      const json = JSON.stringify(convertContextUnits(ctx), null, 2);
                      const blob = new Blob([json], { type: "application/json" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `training-${days}d-${new Date().toISOString().slice(0, 10)}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                      exportStatus.value = null;
                    } catch (e) {
                      console.error("Export failed:", e);
                      exportStatus.value = "error";
                      setTimeout(() => { exportStatus.value = null; }, 3000);
                    }
                  }}
                  disabled=${exportStatus.value === "loading"}
                  class="text-xs transition-colors"
                  style="color: var(--accent);"
                >
                  Download JSON
                </button>
              </div>
              <div class="mt-2 pt-2" style="border-top: 1px solid var(--border);">
                ${installContext.value.isMobile ? html`
                  <a
                    href=${COACH_ARTIFACT_URL}
                    target="_blank"
                    rel="noopener"
                    class="text-xs transition-colors"
                    style="color: var(--accent);"
                  >Coach with Claude →</a>
                  <p class="text-xs mt-1" style="color: var(--text-tertiary);">Copy your data to clipboard first, then paste it in the coach.</p>
                ` : html`
                  <button
                    onClick=${async () => {
                      coachStatus.value = "loading";
                      try {
                        const days = Number(exportDays.value) || 90;
                        const ctx = await buildLLMContext({ days, coachMode: exportCoachMode.value });
                        const text = contextToMarkdown(ctx);
                        await navigator.clipboard.writeText(text);
                        window.open(COACH_ARTIFACT_URL, "_blank");
                        coachStatus.value = "opened";
                        setTimeout(() => { coachStatus.value = null; }, 4000);
                      } catch (e) {
                        console.error("Coach export failed:", e);
                        coachStatus.value = "error";
                        setTimeout(() => { coachStatus.value = null; }, 3000);
                      }
                    }}
                    disabled=${coachStatus.value === "loading"}
                    class="text-xs transition-colors"
                    style="color: var(--accent); background: none; border: none; cursor: pointer; font-family: inherit; padding: 0;"
                  >
                    ${coachStatus.value === "loading" ? "Preparing..." : coachStatus.value === "opened" ? "Copied! Paste in the coach tab" : coachStatus.value === "error" ? "Failed — try again" : "Coach with Claude →"}
                  </button>
                  <p class="text-xs mt-1" style="color: var(--text-tertiary);">Copies training data to clipboard and opens the AI coach in a new tab.</p>
                `}
              </div>
            </div>

            ${!isDemo.value && html`
            <div class="mt-3">
              <p class="text-xs font-medium mb-1.5" style="color: var(--text-secondary); font-family: var(--font-body);">Routes</p>
              <p class="text-xs mb-2" style="color: var(--text-tertiary);">Sync your saved Strava routes so ride clusters use your preferred route names. Routes also sync automatically during regular sync.</p>
              <button
                onClick=${async () => {
                  routeSyncStatus.value = "syncing";
                  try {
                    const routes = await syncRoutes();
                    routeSyncStatus.value = routes.length > 0 ? `Synced ${routes.length} route${routes.length !== 1 ? "s" : ""}` : "No saved routes found (save a route in Strava to name your clusters)";
                    await loadDashboard();
                  } catch (e) {
                    routeSyncStatus.value = "error";
                    console.error("Route sync error:", e);
                  }
                }}
                disabled=${isSyncing.value || routeSyncStatus.value === "syncing"}
                class="text-xs px-3 py-1.5 rounded font-medium transition-colors"
                style=${isSyncing.value || routeSyncStatus.value === "syncing"
                  ? "background: var(--border); color: var(--text-tertiary); cursor: not-allowed;"
                  : "background: var(--strava); color: white;"}
              >
                ${routeSyncStatus.value === "syncing" ? "Syncing..." : "Sync Routes"}
              </button>
              ${routeSyncStatus.value && routeSyncStatus.value !== "syncing" && html`
                <p class="text-xs mt-1.5" style="color: ${routeSyncStatus.value === 'error' ? 'var(--accent)' : 'var(--text-tertiary)'}; font-family: var(--font-mono);">
                  ${routeSyncStatus.value === "error" ? "Route sync failed — may need to re-authorize with updated permissions" : routeSyncStatus.value}
                </p>
              `}
            </div>
            `}

            <div class="mt-4 pt-4" style="border-top: 1px solid var(--border-light);">
              <p class="text-xs font-medium mb-1.5" style="color: var(--text-secondary); font-family: var(--font-body);">Sync Settings Across Browsers</p>
              <p class="text-xs mb-2" style="color: var(--border);">Export your settings to a file, then import on another browser. Includes unit preference, award toggles, reference points, comeback mode, and sync window.</p>
              <div class="flex items-center gap-3">
                <button
                  onClick=${async () => {
                    try {
                      const data = await exportSettings();
                      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = "aeyu-settings.json";
                      a.click();
                      URL.revokeObjectURL(url);
                      settingsTransferStatus.value = "exported";
                      setTimeout(() => { settingsTransferStatus.value = null; }, 3000);
                    } catch (e) {
                      console.error("Settings export failed:", e);
                      settingsTransferStatus.value = "error";
                      setTimeout(() => { settingsTransferStatus.value = null; }, 3000);
                    }
                  }}
                  class="text-xs transition-colors"
                  style="color: var(--accent);"
                >
                  Export settings
                </button>
                <button
                  onClick=${() => {
                    const input = document.createElement("input");
                    input.type = "file";
                    input.accept = ".json";
                    input.onchange = async (e) => {
                      const file = e.target.files[0];
                      if (!file) return;
                      try {
                        const text = await file.text();
                        const data = JSON.parse(text);
                        await importSettings(data);
                        settingsTransferStatus.value = "imported";
                        setTimeout(() => { settingsTransferStatus.value = null; }, 3000);
                        await loadUnitPreference();
                        await loadDashboard();
                        const config = await getUserConfig();
                        referencePoints.value = config.referencePoints || [];
                        disabledAwardTypes.value = new Set(config.disabledAwards || []);
                        const event = await getResetEvent();
                        activeResetEvent.value = event;
                        const syncState = await getSyncState();
                        currentSyncAfterEpoch.value = syncState.sync_after_epoch;
                      } catch (e) {
                        console.error("Settings import failed:", e);
                        settingsTransferStatus.value = "error";
                        setTimeout(() => { settingsTransferStatus.value = null; }, 3000);
                      }
                    };
                    input.click();
                  }}
                  class="text-xs transition-colors"
                  style="color: var(--accent);"
                >
                  Import settings
                </button>
              </div>
              ${settingsTransferStatus.value && html`
                <p class="text-xs mt-1.5" style="color: ${settingsTransferStatus.value === 'error' ? '#A03020' : 'var(--accent)'};">
                  ${settingsTransferStatus.value === "exported" ? "Settings exported!" : settingsTransferStatus.value === "imported" ? "Settings imported and applied!" : "Failed — check that the file is a valid aeyu settings export."}
                </p>
              `}
            </div>

            ${!isDemo.value && html`
            <div class="mt-4 pt-4" style="border-top: 1px solid var(--border-light);">
              <p class="text-xs font-medium mb-1.5" style="color: var(--text-secondary); font-family: var(--font-body);">Disconnect Strava</p>
              <button
                onClick=${() => { showSettings.value = false; handleDisconnect(); }}
                class="text-xs transition-colors"
                style="color: #A03020;"
              >
                Disconnect your Strava account
              </button>
              <p class="text-xs mt-1" style="color: var(--border);">Removes your Strava connection from this browser. Your activity data stays until you delete it.</p>
            </div>
            `}

            <div class="mt-4 pt-4" style="border-top: 1px solid var(--border-light);">
              <p class="text-xs font-medium mb-1.5" style="color: var(--text-secondary); font-family: var(--font-body);">Hard Reload</p>
              <button
                onClick=${async () => {
                  try {
                    const cacheNames = await caches.keys();
                    await Promise.all(cacheNames.map(name => caches.delete(name)));
                    const registrations = await navigator.serviceWorker.getRegistrations();
                    await Promise.all(registrations.map(r => r.unregister()));
                  } catch (e) { /* SW/cache API may not be available */ }
                  window.location.reload(true);
                }}
                class="text-xs transition-colors"
                style="color: var(--accent);"
              >
                Clear cached code and reload
              </button>
              <p class="text-xs mt-1" style="color: var(--border);">Forces a fresh download of all app files. Your activity data is not affected.</p>
            </div>

            ${!isDemo.value && html`
            <div class="mt-4 pt-4" style="border-top: 1px solid var(--border-light);">
              <p class="text-xs font-medium mb-1.5" style="color: var(--text-secondary); font-family: var(--font-body);">Delete Data</p>
              ${!showDeleteConfirm.value ? html`
                <button
                  onClick=${() => { showDeleteConfirm.value = true; deleteConfirmText.value = ""; }}
                  class="text-xs transition-colors"
                  style="color: #A03020;"
                >
                  Delete all data from this browser
                </button>
              ` : html`
                <div class="p-3 rounded-lg" style="background: #F6DED4; border: 1px solid #E4B8A4;">
                  <p class="text-xs mb-2" style="color: #7A2E18;">
                    This will delete all your data from this browser. To confirm, type <span style="font-family: var(--font-mono); font-weight: 700;">delete my data</span> below.
                  </p>
                  <input
                    type="text"
                    value=${deleteConfirmText.value}
                    onInput=${(e) => { deleteConfirmText.value = e.target.value; }}
                    placeholder="delete my data"
                    class="w-full text-xs rounded px-2 py-1.5 mb-2 focus:outline-none focus:ring-1"
                    style="border: 1px solid #E4B8A4; font-family: var(--font-mono);"
                  />
                  <div class="flex gap-2">
                    <button
                      onClick=${async () => {
                        await clearAllData();
                        navigate("/");
                        window.location.reload();
                      }}
                      disabled=${deleteConfirmText.value !== "delete my data"}
                      class="text-xs px-3 py-1.5 rounded font-medium transition-colors"
                      style=${deleteConfirmText.value === "delete my data"
                        ? "background: #A03020; color: white;"
                        : "background: var(--border); color: var(--text-tertiary); cursor: not-allowed;"}
                    >
                      Delete everything
                    </button>
                    <button
                      onClick=${() => { showDeleteConfirm.value = false; deleteConfirmText.value = ""; }}
                      class="text-xs px-3 py-1.5 rounded transition-colors"
                      style="color: var(--text-secondary);"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              `}
            </div>
            `}
            `}

            ${settingsTab.value === "rides" && html`
            <div class="space-y-3">
              <!-- Reference Points Settings -->
              <div>
                <p class="text-xs font-medium mb-1.5" style="color: var(--text-secondary); font-family: var(--font-body);">Reference Points</p>
                <p class="text-xs mb-2" style="color: var(--text-tertiary);">Lightweight "best since" markers — track progress from a date, last N efforts, or an age. Doesn't change other awards.</p>

                ${referencePoints.value.length > 0 && html`
                  <div class="space-y-1.5 mb-2">
                    ${referencePoints.value.map((rp) => html`
                      <div key=${rp.id} class="flex items-center justify-between rounded-lg px-3 py-2" style="background: #ECEAE6;">
                        <div>
                          <p class="text-xs font-medium" style="color: var(--text);">${rp.label}</p>
                          <p class="text-xs" style="color: var(--text-secondary);">
                            ${rp.type === "since_date" ? `Since ${new Date(rp.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}
                            ${rp.type === "last_n" ? `Last ${rp.count} efforts` : ""}
                            ${rp.type === "since_age" ? `Since turning ${rp.age} (${new Date(rp.birthday).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })})` : ""}
                          </p>
                        </div>
                        <button
                          onClick=${async () => {
                            const updated = referencePoints.value.filter((r) => r.id !== rp.id);
                            referencePoints.value = updated;
                            await setUserConfig({ referencePoints: updated });
                            await loadDashboard();
                          }}
                          class="text-xs px-2 py-1 rounded transition-colors"
                          style="color: var(--text-tertiary);"
                        >
                          Remove
                        </button>
                      </div>
                    `)}
                  </div>
                `}

                ${showRefForm.value ? html`
                  <${ReferencePointForm}
                    onAdd=${async (rp) => {
                      const updated = [...referencePoints.value, rp];
                      referencePoints.value = updated;
                      await setUserConfig({ referencePoints: updated });
                      showRefForm.value = false;
                      await loadDashboard();
                    }}
                    onCancel=${() => { showRefForm.value = false; }}
                  />
                ` : html`
                  <button
                    onClick=${() => { showRefForm.value = true; }}
                    class="text-xs transition-colors"
                    style="color: var(--text-tertiary);"
                  >
                    Add a reference point
                  </button>
                `}
              </div>
            </div>

            <div class="mt-4 pt-4 space-y-3" style="border-top: 1px solid var(--border-light);">
              <!-- Comeback Mode Settings (#60) -->
              <div>
                <p class="text-xs font-medium mb-1.5" style="color: var(--text-secondary); font-family: var(--font-body);">Comeback Mode</p>
                ${activeResetEvent.value ? html`
                  <div class="flex items-center justify-between rounded-lg px-3 py-2" style="background: #F4E4E8;">
                    <div>
                      <p class="text-xs font-medium" style="color: #6E2E3C;">${activeResetEvent.value.name}</p>
                      <p class="text-xs" style="color: #A05060;">Since ${new Date(activeResetEvent.value.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>
                    </div>
                    <button
                      onClick=${async () => {
                        activeResetEvent.value = null;
                        await clearResetEvent();
                        await loadDashboard();
                      }}
                      class="text-xs px-2 py-1 rounded transition-colors"
                      style="color: #A05060;"
                    >
                      End comeback
                    </button>
                  </div>
                ` : html`
                  ${showResetForm.value ? html`
                    <div class="rounded-lg p-3 space-y-2" style="background: var(--bg);">
                      <input
                        type="text"
                        placeholder="Event name (e.g. Knee surgery)"
                        value=${resetName.value}
                        onInput=${(e) => { resetName.value = e.target.value; }}
                        class="w-full text-xs rounded px-2 py-1.5 focus:outline-none focus:ring-1"
                        style="border: 1px solid var(--border); font-family: var(--font-body); focus:ring-color: #A05060;"
                      />
                      <input
                        type="date"
                        value=${resetDate.value}
                        onInput=${(e) => { resetDate.value = e.target.value; }}
                        class="w-full text-xs rounded px-2 py-1.5 focus:outline-none focus:ring-1"
                        style="border: 1px solid var(--border); font-family: var(--font-mono);"
                      />
                      <div class="flex gap-2">
                        <button
                          onClick=${async () => {
                            if (!resetName.value.trim() || !resetDate.value) return;
                            const event = { name: resetName.value.trim(), date: resetDate.value, sport_types: null };
                            await setResetEvent(event);
                            activeResetEvent.value = event;
                            showResetForm.value = false;
                            resetName.value = "";
                            resetDate.value = "";
                            await loadDashboard();
                          }}
                          disabled=${!resetName.value.trim() || !resetDate.value}
                          class="text-xs px-3 py-1.5 rounded font-medium transition-colors"
                          style=${resetName.value.trim() && resetDate.value
                            ? "background: #A05060; color: white;"
                            : "background: var(--border); color: var(--text-tertiary); cursor: not-allowed;"}
                        >
                          Start comeback
                        </button>
                        <button
                          onClick=${() => { showResetForm.value = false; resetName.value = ""; resetDate.value = ""; }}
                          class="text-xs px-3 py-1.5 rounded transition-colors"
                          style="color: var(--text-secondary);"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ` : html`
                    <button
                      onClick=${() => { showResetForm.value = true; }}
                      class="text-xs transition-colors"
                      style="color: var(--text-tertiary);"
                    >
                      Set a reset date (injury recovery)
                    </button>
                    <p class="text-xs mt-1" style="color: var(--border);">Hides demoralizing comparisons while you rebuild. Tracks recovery milestones toward your pre-injury best.</p>
                  `}
                `}
              </div>
            </div>

            <div class="mt-4 pt-4" style="border-top: 1px solid var(--border-light);">
              <p class="text-xs font-medium mb-1.5" style="color: var(--text-secondary); font-family: var(--font-body);">Award Toggles</p>
              <p class="text-xs mb-2" style="color: var(--text-tertiary);">Turn off award types you don't want to see. Changes apply after recomputation.</p>
              <div class="space-y-3">
                ${AWARD_GROUPS.map(({ group, types }) => {
                  const allDisabled = types.every((t) => disabledAwardTypes.value.has(t.type));
                  const someDisabled = types.some((t) => disabledAwardTypes.value.has(t.type));
                  return html`
                    <details class="group" key=${group}>
                      <summary class="flex items-center justify-between cursor-pointer py-1">
                        <span class="text-xs font-medium" style="color: var(--text);">${group}</span>
                        <div class="flex items-center gap-2">
                          ${someDisabled && !allDisabled ? html`<span class="text-xs" style="color: var(--text-tertiary);">partial</span>` : null}
                          <button
                            onClick=${async (e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const next = new Set(disabledAwardTypes.value);
                              if (allDisabled) {
                                types.forEach((t) => next.delete(t.type));
                              } else {
                                types.forEach((t) => next.add(t.type));
                              }
                              disabledAwardTypes.value = next;
                              const config = await getUserConfig();
                              await setUserConfig({ ...config, disabledAwards: [...next] });
                              await loadDashboard();
                            }}
                            class="text-xs px-2 py-0.5 rounded transition-colors"
                            style=${allDisabled
                              ? "background: var(--border); color: var(--text-secondary);"
                              : "background: var(--bg); color: var(--text-tertiary);"}
                          >
                            ${allDisabled ? "Enable all" : "Disable all"}
                          </button>
                          <svg class="w-4 h-4 group-open:rotate-180 transition-transform flex-shrink-0" style="color: var(--text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                        </div>
                      </summary>
                      <div class="pt-1 pb-2 space-y-1">
                        ${types.map(({ type, desc }) => {
                          const al = AWARD_LABELS[type];
                          const isDisabled = disabledAwardTypes.value.has(type);
                          return html`
                            <label key=${type} class="flex items-start gap-2 py-1 cursor-pointer rounded px-1 transition-colors" style=${isDisabled ? "opacity: 0.5;" : ""}>
                              <input
                                type="checkbox"
                                checked=${!isDisabled}
                                onChange=${async () => {
                                  const next = new Set(disabledAwardTypes.value);
                                  if (isDisabled) next.delete(type); else next.add(type);
                                  disabledAwardTypes.value = next;
                                  const config = await getUserConfig();
                                  await setUserConfig({ ...config, disabledAwards: [...next] });
                                  await loadDashboard();
                                }}
                                class="mt-0.5 flex-shrink-0"
                                style="accent-color: ${al?.dot || '#6B6260'};"
                              />
                              <div class="min-w-0">
                                <span class="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full" style="background: ${al?.bg || '#ECEAE6'}; color: ${al?.text || '#3E3A36'}; border: 1px solid ${al?.border || '#D4D0C8'};">
                                  ${al ? renderIconSVG(type, { size: 10, color: al.dot }) : null}
                                  ${al?.label || type}
                                </span>
                                <p class="text-xs mt-0.5" style="color: var(--text-tertiary);">${desc}</p>
                              </div>
                            </label>
                          `;
                        })}
                      </div>
                    </details>
                  `;
                })}
              </div>
            </div>
            `}

            </div>
          </div>
        </div>
      `}
    </div>
  `;
}
