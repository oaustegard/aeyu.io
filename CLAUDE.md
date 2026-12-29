# CLAUDE.md — aeyu.io (Participation Awards)

## What This Is

A 100% client-side cycling awards app. Connects to Strava via OAuth, syncs activity/segment data into IndexedDB, computes personal awards that Strava doesn't offer (year bests, season firsts, consistency streaks, comeback tracking, etc.), and displays them in a PWA.

**No backend stores user data.** The only server component is a Cloudflare Worker (`worker/`) that proxies OAuth token exchange (Strava requires server-side client_secret). All data lives in the user's browser.

## Code Navigation

**Always start by reading `_MAP.md` and `_FEATURES.md` to orient yourself.** `_MAP.md` describes code *structure* (exports, signatures, line numbers). `_FEATURES.md` describes app *behavior* (what users see, interactions, invariants). Read both before exploring or modifying code. Only open source files when you need implementation details.

```
_MAP.md              → root overview, subdirectory links (code structure)
_FEATURES.md         → behavioral documentation: screens, interactions, invariants
src/_MAP.md          → all src modules with exports and signatures
src/components/_MAP.md → component exports
worker/_MAP.md       → worker endpoints
test/_MAP.md         → harness functions
```

## Tech Stack

- **Preact + HTM + Signals** — no build step, vendored ESM bundles in `vendor/`
- **IndexedDB** — client-side storage (activities, segments, sync_state, auth)
- **Tailwind CSS** — pre-built via `@tailwindcss/cli`, output in `vendor/tailwind.css`
- **Cloudflare Worker** — OAuth proxy only (`worker/worker.js`)
- **GitHub Pages** — static hosting at aeyu.io
- **Playwright** — test harness (`test/harness.py`)

## Architecture

```
index.html          Entry point, loads src/app.js as ESM module
src/
  app.js            Router (hash-based), init, render loop
  auth.js           OAuth flow, token management, authState signal
  config.js         Public config (client ID, worker URL, redirect URI)
  db.js             IndexedDB wrapper — all data access goes through here
  sync.js           Strava API sync: backfill, incremental, rate limiting
  awards.js         Award computation engine (26+ award types)
  units.js          Metric/imperial formatting, signal-based preference
  demo.js           Demo mode: load canned data, fake auth, isDemo signal
  icons.js          SVG icon rendering (Preact components + Canvas drawing)
  heatmap.js        Heatmap data prep: polyline decode, projection, GPU packing, filters
  heatmap-render.js WebGPU density renderer + Canvas2D fallback
  places.js         Heatmap town labels: tile loading, nearness to rides, collision-free layout
  ride-scene.js     Ride replay math: stream projection, effort time ranges, ghost pacing, camera
  ride-render.js    Ride replay ribbon + curtain renderer (WebGPU, Canvas2D fallback)
  demo-streams.js   Synthetic GPS/power streams for demo rides, built from their polylines
  ride-streams.js   Full per-second streams (#302): typed-array codec, 1 Hz power with the gap rule
  fatigue-curve.js  Fatigue-binned power curve: duration grid, per-ride table (CPU reference), reduce, CP/W′ fit
  fatigue-gpu.js    WebGPU kernel for the same per-ride table, bit-identical to the CPU one
  components/
    Landing.js      Pre-auth landing page with FAQ, demo link
    Dashboard.js    Main screen: activities, awards, sync, settings
    ActivityDetail.js  Per-activity view with segment efforts and share card
    Heatmap.js      Ride heatmap page: filters, pan/zoom, backfill button (#301)
    RideReplay.js   Per-ride 3D replay and segment ghost race (top of ActivityDetail)
    SyncProgress.js    Legacy sync screen (now inline in Dashboard)
  bike-fit/         Bike Fit: films a rider on a trainer, measures joint angles, suggests saddle and bar changes. Imports nothing from the rest of src/. oaustegard/experiments/bike-fit is a second, independent copy: make fixes to the measuring code in both
    app.js          Screens, hash routes (#/new, #/fit/ID, #/compare/A/B), header
    pose.js         The joint-finding model (RTMPose-m): download, cache, WebGPU engine, ONNX Runtime where there is no WebGPU
    capture.js      Camera, voice prompts, automatic start of the recording
    measure.js      Plays the video through the model; returns the measurements and one stretch of frames to show with the result
    fit.js          Joints per frame to angles; no DOM, so test/bike-fit.test.js runs it in Node
    advice.js       Compares each angle with its published range and says what to change
    draw.js         Skeleton on the picture, share picture
    store.js        IndexedDB database aeyu-bike-fit: saved fits and settings
bike-fit.html       Bike Fit entry page; styles in bike-fit.css
assets/bike-fit/    Pictures and joints of a drawn rider, shown by "See an example"
callback.html       OAuth redirect target
geo/cities/         GeoNames populated places (pop 5000+, CC BY 4.0) in 10°×10° JSON tiles, [name, lat, lng, pop]
demo-data.json      Canned demo data (~60 activities, 10 segments)
sw.js               Service worker for PWA offline support
vendor/
  preact.mjs        Preact 10.28.4 ESM bundle
  hooks.mjs         Preact hooks ESM bundle
  signals.mjs       @preact/signals 2.8.2 ESM bundle
  signals-core.mjs  @preact/signals-core 1.14.0 ESM bundle
  htm.mjs           HTM 3.1.1 base module
  htm-preact.mjs    HTM/Preact bindings (exports html tagged template)
  tailwind.css      Pre-built Tailwind CSS (generated from tailwind-input.css)
  tailwind-input.css  Tailwind CLI input with @source directives
  webgpu-kit/       ONNX model runner for WebGPU, Bike Fit only (copied from oaustegard/webgpu-kit, version in vendor/webgpu-kit/webgpu-kit.lock.json; do not edit)
  onnxruntime/      onnxruntime-web 1.23.2 wasm build, Bike Fit only, for browsers without WebGPU
worker/
  worker.js         Cloudflare Worker: /auth/token, /auth/refresh
  wrangler.toml     Worker config (STRAVA_CLIENT_SECRET in env)
test/
  harness.py        Playwright-based test harness with mock data generation
  fixture-real.json Real Strava data fixture (owner's data, do not publish)
  inject.html       Helper page for IndexedDB injection during tests
  setup.sh          Test environment setup script
```

## Key Concepts

### Award Types (in awards.js)
Awards are per-segment-effort or per-ride. Segment awards require history depth (min efforts, calendar gates). The CV filter suppresses awards on high-variance segments (traffic lights). Key types: `season_first`, `year_best`, `recent_best`, `beat_median`, `top_quartile`, `top_decile`, `consistency`, `monthly_best`, `improvement_streak`, `comeback`, `milestone`, `best_month_ever`, `closing_in`, `anniversary`, `ytd_best_time`, `ytd_best_power`, `reference_best`. Comeback mode adds: `comeback_pb`, `recovery_milestone`, `comeback_full`.

### Data Flow
1. OAuth → `auth.js` gets tokens via worker proxy
2. `sync.js` fetches activity list, then detail-fetches each for segment efforts
3. Efforts stored in both `activities` (embedded) and `segments` (by segment ID) stores
4. `awards.js` computes awards by loading segment history from IndexedDB
5. Dashboard/ActivityDetail render awards with share card generation (Canvas)

### Sync & Rate Limiting
Strava API has 15-min and daily rate limits. Sync is resumable — `sync_state` tracks progress. Backfill happens over multiple sessions. `syncProgress` and `rateLimitStatus` are signals that drive UI.

### Demo Mode (demo.js)
Loads `demo-data.json` into IndexedDB with a fake auth session (athlete ID 99999999). Dashboard detects demo via `isDemo` signal and shows amber badge, hides sync, shows exit button. `exitDemo()` clears all stores.

### Bike Fit loading
Bike Fit must cost the rest of the app nothing. Nothing under `src/` outside `src/bike-fit/` imports it, the menu item is a plain page load, and its files stay out of `APP_SHELL` in `sw.js`; `test/bike-fit.test.js` and `verify.mjs` check this. `sw.js` leaves `*.r2.dev` requests alone and keeps the `bike-fit-model` cache across versions. The model's R2 bucket (`austegard-media`) lists `https://aeyu.io` in its CORS rule.

## Development Patterns

- **Minimal comments.** Only add comments that explain non-obvious logic (e.g. why a zero-height div exists, what a cryptic calculation does). Do not add section labels, JSDoc, file docblocks, or comments that restate what the code already says.
- **No build step.** Edit JS files directly, refresh browser. ESM deps are vendored locally.
- **Tailwind rebuild.** After adding new Tailwind utility classes, regenerate: `npx @tailwindcss/cli -i vendor/tailwind-input.css -o vendor/tailwind.css --minify`
- **Signals for state.** Preact signals (`@preact/signals`) drive reactivity. Key signals: `authState`, `route`, `syncProgress`, `isSyncing`, `unitSystem`, `isDemo`.
- **HTM templating.** `html\`...\`` tagged template literals instead of JSX. Closing tags use `<//>`.
- **IndexedDB everywhere.** All persistent state in IndexedDB. No localStorage, no cookies.
- **Test harness.** `test/harness.py` generates deterministic mock data, injects via Playwright, takes screenshots, audits award coverage. Requires Playwright + vendor bundles.
- **`_MAP.md` auto-generated at session start.** The SessionStart hook regenerates all `_MAP.md` files automatically. To manually regenerate:
  ```bash
  python3 .claude/skills/mapping-codebases/scripts/codemap.py . --skip vendor,design,assets,icons
  ```
- **`_FEATURES.md` documents app behavior.** Generated via `mapping-features` skill with browser automation + Claude vision. Captures screenshots, accessibility trees, and behavioral invariants for each page. When UI changes are made, regenerate incrementally:
  ```bash
  python3 /mnt/skills/user/mapping-features/scripts/featuremap.py \
    --app-url https://aeyu.io \
    --codebase . \
    --routes /,/demo.html,/dashboard.html,/activity.html,/export.html \
    --incremental
  ```
  The `--incremental` flag only re-describes pages whose screenshots changed. Dashboard and activity pages require Strava auth — they show the landing page without it.

## Common Tasks

**Add a new award type:**
1. Add computation logic in `awards.js` (in `computeAwards` for segment-level, `computeRideLevelAwards` for ride-level)
2. Add label/color in `AWARD_LABELS` in `src/award-config.js` (single source of truth for both Dashboard and ActivityDetail)
3. Add a priority in `AWARD_PRIORITY` in `src/award-config.js` — the single table read by both `rankSegmentAwards` and the share card (the old `AWARD_TIER` in `awards.js` is gone; two tables disagreed, see CHANGELOG 2026-08-02)
4. Add FAQ entry in Dashboard.js FAQ section (both the "What do the awards mean?" list and a dedicated entry if the feature is complex)
5. Add to test harness scenario in `test/harness.py` and to `ALL_TYPES` in its audit list
6. Add a case to `test/award-priority.test.js` if the type changes ranking behavior

**Add any new user-facing feature:**
1. Add an FAQ entry in the Dashboard.js FAQ modal explaining what it does and how to use it
2. If relevant to pre-auth users (explains what the app offers), also add an entry in the Landing.js FAQ section
3. After deploying, re-run `mapping-features` with `--incremental` to update `_FEATURES.md` behavioral docs

**Modify sync behavior:**
Edit `sync.js`. Rate limit tracking is automatic. New fields from Strava API need to be added to both the activity summary storage and the segment effort extraction.

**Deploy:**
Push to `main` → GitHub Pages auto-deploys. Worker changes need `wrangler deploy` separately.

## Gotchas

- **No `gh` CLI available.** Use the GitHub REST API with `$GH_TOKEN` env var for auth. Example PR creation:
  ```bash
  curl -s -X POST "https://api.github.com/repos/oaustegard/aeyu.io/pulls" \
    -H "Authorization: Bearer $GH_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"title":"...","head":"branch-name","base":"main","body":"..."}'
  ```
  Don't attempt `gh issue`, `gh pr`, etc.

- Segment efforts are stored in TWO places: embedded in activities AND in the segments store. Both must be populated.
- `summary_polyline` is tri-state: `undefined` = stored before the heatmap and never fetched (the heatmap's "Load routes" backfill fills it), `null` = Strava has no track (indoor/manual), string = the track
- Headless WebGPU needs `--enable-unsafe-webgpu --enable-features=Vulkan --use-vulkan=swiftshader --use-angle=swiftshader --use-webgpu-adapter=swiftshader`; without `--use-vulkan=swiftshader` the adapter appears but the canvas never presents ("A valid external Instance reference no longer exists")
- Ride streams live in the `streams` store (DB v4), one record per ride, fetched on first open of its ActivityDetail via `fetchRideStreams`; `latlng: null` marks a ride with no GPS so it isn't re-requested. Demo mode synthesizes them at `startDemo` (`demo-streams.js`). Efforts are placed on the stream clock by `start_date` minus the activity's `start_date`, so demo efforts must have start times inside their ride
- Full streams live in the `ride_streams` store (DB v5): one record per power ride, typed arrays (`watts` Uint16, `heartrate`/`cadence` Uint8, `velocity` Uint16 cm/s, `altitude` Uint16 dm above `altitude_base`, `time_jumps` [index, time] pairs where the clock isn't +1 s), about 29 KB per ride-hour. They come from the same `/streams` request as `power_curve` and `durability` in `fetchPowerCurves`; `streams_stored` on the activity is `undefined` (not yet), `true`, or `false` (no usable power stream). Storing stops above 80% of the storage quota. Separate from the replay's `streams` store
- The fatigue curve's GPU and CPU tables must match exactly: `node test/fatigue-gpu-check.mjs` (SwiftShader, correctness only). Timing comes from `power-bench.html` on a real GPU
- The `has_efforts` flag on activities distinguishes summary-only (from list endpoint) from detail-fetched activities
- Power awards require `device_watts: true` — estimated power is excluded
- Calendar gate: Year Best suppressed before March 1 to avoid thin early-season data
- CV filter: segments with coefficient of variation > 0.5 suppress most awards
- `fixture-real.json` contains real user data — never commit changes that expose PII
- **Demo data must stay in sync with the app.** Demo mode loads `demo-data.json` into an isolated IndexedDB — it uses the same code paths as real data, just with canned activities/segments. When adding new features that depend on data structure (new fields on activities, segments, or efforts), update `demo-data.json` to include those fields so demo mode exercises the same functionality as real usage. The demo is NOT a separate code path — it's the same app with fake auth and pre-loaded data.
