# aeyu.io Changelog

All merged pull requests for [aeyu.io](https://aeyu.io), a Strava-powered cycling analytics dashboard.

-----

## 2026-12-29

### Features

- **Bike Fit** — a new page (avatar menu → Bike Fit, or `/bike-fit` without signing in) measures a rider's position from a video, copied from the `bike-fit` page in `oaustegard/experiments` and restyled to Terrain. The rider puts the bike on a trainer and the phone about 3 m to the side, and recording starts once they pedal. RTMPose-m finds 26 joints per frame, and the page reads the knee, hip, back and elbow angles off the mean pedal stroke, compares them with published ranges, suggests changes, and lays two fits over each other. A second view from the front shows how far the knees swing sideways. The video, pictures and measurements stay in the browser: a full recording makes no request other than GETs for the page, its fonts and the model. On videos of a drawn rider with known angles the knee reads 5–7° too straight, and the difference between two saddle heights is right within 1°. No real rider has been measured against laboratory equipment.
- **Loaded only when opened** — Bike Fit is a page of its own (`bike-fit.html`, `src/bike-fit/`), so the dashboard gains a menu item and an FAQ entry and no code. Its files are left out of the service worker's `APP_SHELL`. The 28 MB model comes from R2 at the first recording and stays in a cache named `bike-fit-model`, which service worker updates keep. Browsers without WebGPU also load ONNX Runtime (12 MB, from `vendor/`). `verify.mjs` fails if anything of Bike Fit loads with the dashboard.
- **Delete all data** also removes the saved fits and the model.

### Fixes

- **Bike Fit blank with a tracker blocker** — EasyPrivacy, a filter list that uBlock Origin uses by default, blocks every file named `analyse.js`, so Bike Fit never started for those visitors. The file is now `measure.js`, a test rejects names of that kind, and a file that fails to load now shows a message instead of an empty page.

-----

## 2026-11-18

### Fixes

- **Demo stuck on "Loading demo…"** — "or try the demo →" on the landing page never reached the dashboard. The button started the demo before switching to `/demo`. The app then saw a demo session on the landing route, treated it as leaving the demo, and deleted the demo database while it was still open, and the restart waited on that delete forever. Exiting the demo had the mirror problem. It cleared the demo flag while still on `/demo`, the app restarted the demo underneath it, and the exit could land on a non-demo dashboard whose auto-sync called Strava with the demo token. Both demo buttons now go to `/demo` and let that route start the demo. Exit Demo leaves `/demo` before exiting, and database connections close when a delete needs them, so re-entering the demo after an exit works. The landing button also no longer stays disabled on "Loading demo..." after an exit. `.claude/skills/verify` drives this flow before every commit.

## 2026-10-30

### Features

- **Chart repaint** — zone colours move from Tailwind's primaries to an earthier ramp that sits with the Terrain palette. Each zone bar grows in, then a highlight crosses it in its duration divided by 60 (25 min in Z3 takes 25 s), floored at 1.5 s so short zones don't strobe. Durability's longest sustained block is now a chart in the same style, easiest HR floor at the top: the solid bar is the longest unbroken block and the pale bar behind it is total time above that floor. Aerobic decoupling gets a 0–20% meter with the 5% line marked. Segment sparklines get an area fill tinted by the trend (terracotta when flat), a gold ring on the best effort and a pulsing halo on the current one; route trend and W′ balance charts get area fills, and lines draw in on load. The ride replay and its share video move from near-black to an espresso radial gradient. All motion stops under `prefers-reduced-motion`. The replay ribbon gets a dark casing drawn in its own pass under the whole line, so the curtain's glow no longer blurs its edge against the lighter background. On the dashboard, the Climb Form sparkline takes its trend colour with a fill, draw-in and pulsing last point; Aerobic Efficiency bars grow in with gradients, shaded by value, the current month in terracotta; Power Curve bars are coloured by the power zone each best falls in; climb-detail bars use the zone-bar style; the two form cards are white instead of grey on white. The fatigue power curve gets a fill under each line and a draw-in. The Power Curve header no longer wraps mid-label: CP, W′ and est. FTP are separate groups that drop below the title together, and the stray "·" before W′ is gone. The Aerobic Efficiency axis pads further below the lowest month, so that month is a readable bar instead of a sliver. The replay's elevation profile and W′ strip scrub while dragged, with mouse or touch, instead of only jumping on press.

-----

## 2026-10-22 (later)

### Features

- **W′ balance fit** — the power page has a second CP/W′ estimate under the MMP table. W′ balance follows Skiba's 2015 differential model: each second above CP drains W′ by P − CP, and each second below lets the deficit decay by exp(−(CP − P)/W′). The fit replays the rides holding the top three efforts at each 3–30 min duration and picks the CP and W′ at which the hardest of them drain W′ to about zero. A ride that goes below zero costs 20× more than one that stops short, since a negative balance is a contradiction and a positive one only means the ride wasn't all-out. The search is a 8 W × 2 kJ grid, refined to 2 W × 500 J and then 1 W × 100 J, with a lookup table for the per-second recovery factor. It takes about 0.5 s for 20 rides and runs in a module worker, refitting when the filters change. The card shows both fits, the ride that sets the W′ balance fit with its trace, and how many rides overdraw by more than 5%. The fit over all rides is saved, and each ride's page charts its W′ balance against it, falling back to the MMP fit until the power page has run. On model-consistent rides with repeated efforts, the fit recovers CP within 3 W and W′ within 1.5 kJ, where the MMP fit misreads them. On the demo it gives 323 W / 17.3 kJ against the MMP fit's 271 W / 34.6 kJ, because demo efforts are generated without regard to W′ and back-to-back ones overdraw under any lower CP.
- **W′ balance in the ride replay** — on rides with a replay, W′ balance is a second line under the elevation profile on the same distance axis, so a drain lines up with the climb or surge that caused it. Tapping it scrubs the replay like the profile does, and its label reads the balance at the playhead. Rides without a replay (indoor, no GPS) keep it as a card. A (?) next to it, and next to the power page's W′ balance fit, opens the FAQ answer in place; `HelpButton` reads it from the exported `FAQ_ENTRIES`, so the help text and the FAQ stay the same text.
- **Power chart** — the duration axis is log(t + 10 s), so the first 15 s take about 11% of the width instead of 27%. The chart zooms (wheel or pinch around the pointer, drag to pan, Reset zoom), and ticks fall back to even steps when a deep zoom lands between the named ones. A corner button expands the card to fill the screen, and ✕ or Escape exits. The hover readout sits in the chart's top-right corner instead of following the pointer, so a finger doesn't cover it. The engine timing line is gone.

-----

## 2026-10-22

### Features

- **Full ride streams kept** (#302) — the `/activities/{id}/streams` request that already produced each power ride's six-point `power_curve` and `durability` now also asks for cadence, speed and altitude, and the whole response is stored instead of being discarded. Records go in a new `ride_streams` store (IndexedDB v5) as typed arrays: power Uint16, heart rate and cadence Uint8, speed Uint16 in cm/s, altitude Uint16 in decimetres above the ride's lowest point. The time stream is stored only where it is not +1 s per sample, as [index, time] pairs. Measured in Chromium, that is 28.9 KB per ride-hour in IndexedDB, against 52.5 KB for the same streams as plain arrays, so 1,500 ride-hours take about 43 MB. Power rides processed before this get one more request each, newest first, through the same rate-limited, resumable loop; `streams_stored` on the activity records the outcome. The app asks for persistent storage before it stores any and stops storing (curves and durability still compute) once the origin has used 80% of its quota, which matters most on iOS.
- **Fatigue power curve** (#302) — a new page (avatar menu → Power curve) shows the best mean power at 203 durations from 1 s to 5 h (every second to a minute, then about 4% steps), in four bins by the work the ride had already done when the effort started: fresh, after 1,000 kJ, after 2,000 kJ and after 3,000 kJ. Each bin's CP and W′ are refitted with the dashboard's model. The expensive step is one table per ride, (bin × duration) → best window sum in integer joules, computed once per page load: a WebGPU compute pass runs one thread per (ride, duration), walking window starts backward with a running sum so a single pass fills every bin. The CPU fallback is the same algorithm and the reference: `test/fatigue-gpu-check.mjs` checks the GPU table equals it cell for cell. Date, year and indoor/outdoor filters only reduce the table, so the curves and fits follow a drag without recomputing. Power is put on the elapsed clock at 1 Hz before the curve is computed: gaps up to 10 s are smart recording and take the next sample's value, longer gaps are stops at 0 W. `power-bench.html` times both engines on synthetic histories. On an Apple Metal GPU in Chrome, the GPU table matched the CPU table exactly at every size. It took 3.8 ms for 100 rides (197 ride-hours), 10 ms for 500 (1,011 h) and 37.5 ms for 2,000 (4,014 h), against 971 ms, 1,690 ms and 5,011 ms on the CPU, which is 134–255× faster. A filter change (reduce plus four CP fits) took 0.1–0.7 ms. Demo mode synthesizes per-second streams for every demo power ride, with hard efforts that fade as work accumulates, and gains four long rides (2,500–3,600 kJ) so every bin has data.

-----

## 2026-10-21

### Features

- **Shareable ride replay video** — a camera button in the replay header renders a 30 s, 1080×1350 MP4 of the ride for the share sheet. The camera path is planned for every frame before rendering and smoothed over ±1.5 s, so stops and switchbacks don't jerk the framing. It opens on the whole route, drops within 3 s into a chase view around the rider covering about 7% of the ride's time behind (minimum 90 s) and half that ahead, then pulls back out between 24 s and 28 s and holds the overview. Zoom is interpolated in log space, so it moves at an even visual rate. In the close-up the tilt lowers, the ribbon widens 1.8×, and relief gets up to 2.5× more exaggeration (the scene's 20%-of-extent rule applied to the window), so climbs and power bands read at phone size. `makeCamera` takes a `zScale` for that. The ride far behind the rider is dimmed and then dropped through the renderer's existing focus uniforms, so the route already ridden doesn't wall off the close-up. The window widens to the whole ride as the camera pulls out, so the dimming never pops on or off. Each frame has the ride name, date and totals, a HUD, award labels as the rider finishes highlighted segments, and the elevation profile with a cursor. Encoding reuses the share card's WebCodecs/mp4-muxer path, now `encodeVideo(frame, {total, fps, draw})`, at 30 fps and 8 Mbps, with the same MediaRecorder/WebM fallback. Sharing is a second tap after rendering, because iOS opens the share sheet only from a fresh gesture.

-----

## 2026-10-20

### Features

- **Ride replay and segment ghost race** — every ride with GPS now opens with a replay above its awards. Each measure gets its own channel instead of a colour menu. Speed is motion: the ride draws itself at its own pace, compressed to 15, 30 or 60 s. Power is the ribbon's width, from a 10 s rolling mean. Elevation is the ribbon's height above a tilted ground grid, with relief exaggerated to about 12% of the route's extent and a translucent curtain below. Colour is kept for awards: segments that earned one take that award's colour and pop a label as the rider finishes them. A HUD shows time, speed, power, grade and elevation in the user's units, and the elevation profile below doubles as a scrubber. Any segment with two or more stored efforts can be raced: every effort becomes a ghost on this ride's stretch of road, paced like today's effort and scaled to its own elapsed time, with best, median and today marked and a live leaderboard. Streams come from one `/activities/{id}/streams` request per ride, made on first open and cached in a new `streams` store (IndexedDB v4). Ghosts need no further requests, because efforts are placed on the ride's clock from their start times. WebGPU draws the ribbon and curtain from one upload, with the playhead and camera as uniforms; Canvas2D is the fallback. Demo mode synthesizes plausible streams from each demo ride's track, and demo effort start times were spread through their rides so the race has real stretches to run on.
- **Ride replay readability** — on a real ride the ribbon came out as a blotchy smear: power was smoothed over only 10 s, coasting zeros made the width jump, and it reached about 10 css px. Power is now a 30 s mean and the width tops out around 6 css px. Only the five best non-overlapping award efforts are coloured, ranked by `awardScore`, since a real ride earns awards on dozens of overlapping segments. Relief is exaggerated to 20% of the route's extent, the view is tilted further, and the box is 4:3 so a phone doesn't frame the route in empty space. Demo power is now spiky with coasting zeros, as real power is, so demo mode shows the same behaviour.
- **Ride replay layout** — a full-screen toggle in the replay header expands the replay to fill the viewport, respecting the iPhone safe areas; ✕ or Escape exits. It uses CSS rather than the Fullscreen API, which iPhone Safari only grants to video. The ghost-race leaderboard used to sit over the top-right of the map, where it hid the end of the segment; it now sits in a strip under the map. The segment list scrolls in its own box, so a long list no longer pushes the replay off-screen.
- **Less renderer chrome** — the WebGPU/Canvas2D labels are gone from the heatmap and the replay, along with the heatmap's Canvas2D notice. The segment list is 50% taller (9rem, or 6.75rem in full screen).
- **Ghost race shows only the segment** — the race camera frames one segment closely, so the rest of the ride drawn in dim grey fell into the near foreground. Perspective stretched it there, and it read as a stray line unrelated to the map. Outside the segment, only about a quarter of the segment's time (minimum 15 s) is now drawn on either side, fading out; everything beyond that is hidden. A new `test/modules-load.test.js` imports each renderer module, so a syntax error inside a WGSL template literal fails the tests instead of breaking the app at load.

### Ghost race crowd glow

- **Crowd glow in the ghost race** — every stored effort on the segment now races, not just 30. They're drawn as a kernel density estimate: a Gaussian on each ghost still riding, summed along the segment and stamped as a glow with additive blending. A tight pack is a bright patch; a spread-out field fades. Ghosts leave the glow as they finish. Bandwidth follows Silverman's rule, with a floor of 2% of the segment (minimum 10 m). Dots and drop lines are kept for the five fastest efforts, the P25 and median efforts, and today, in the original styles. The leaderboard lists those with their ranks among all efforts; the fastest is marked PR in place of its rank and shows its date (or Today). The glow is a faint warm white, so it reads as a halo behind the dots and doesn't compete with them. The race clock runs to the P90 time, or today's if that's longer, so one stopped-at-the-lights effort can't stretch it.

### Heatmap place names

- **Town labels on the heatmap** — the heatmap labels towns your rides pass near, so riders who ride in several places can tell the clusters apart without a basemap. Places are GeoNames populated places of 5,000+ (CC BY 4.0, credited in the filter panel). They are split into 267 tiles of 10°×10° under `geo/cities/` (2.35 MB in all, 25–115 KB each), and only the tiles your tracks touch are fetched, from aeyu.io itself. A town qualifies if a ride's bounding box passes within 2.5 km of it. Labels go most-ridden first, then by population, and are placed greedily with padding so none overlap; they keep clear of the filter panel and play bar. Zooming in frees room, so smaller towns appear. Filters change which towns count. During playback a town appears once its first ride has happened. A Place names chip turns them off.

-----

## 2026-10-19

### Features

- **Ride heatmap** (#301) — `/heatmap`, reached from the avatar menu, draws every synced outdoor ride as one density map and filters it live by date or year, ride type, bike and average speed. WebGPU renders each track segment as an instanced quad into a float density texture, then tone-maps it. The segment buffer is uploaded once; a filter change rewrites a 64-byte uniform that the vertex shader tests against a per-activity attribute buffer, so dragging a slider never re-sends points to the GPU. Browsers without WebGPU get a Canvas2D renderer with the same filters, and the page says which engine is running. Sync now keeps `summary_polyline` and `gear_id` from the activity list. Rides stored earlier get them from a "Load routes" button, which re-walks the list endpoint at 200 per page rather than re-fetching each activity, then resolves bike names via `/gear/{id}`. Demo data carries synthetic tracks, bikes and a few gravel rides so demo mode exercises the page.
- **Heatmap fixes** (#301) — opening `/heatmap` directly ignored the saved unit preference, so the speed filter read km/h for imperial users; it now loads the preference on mount. `/heatmap-bench.html` times upload, filter and pan/zoom frames on synthetic rides at 0.1M, 1M and 3M segments, waiting on `onSubmittedWorkDone`, and prints JSON to paste back.
- **Heatmap playback** (#301) — a play bar sweeps a playhead through the filtered date range in 10, 20 or 40 s. Each ride draws itself along its route over about 0.8 s and glows before settling into the accumulated heat. The scrubber jumps to any date, and ✕ returns to the full map. Each segment now carries its start position along the ride (the segment stride grows from 20 to 24 bytes), and the playhead, draw time and glow time are four more uniforms. Playback still uploads nothing per frame. A second density channel holds the glow, and the tone pass adds it over the heat ramp. Canvas2D draws the same animation on the CPU.
- **Heatmap play bar was off-screen** (#301) — its `bottom-3` class was added after the last Tailwind rebuild, so the bar laid out below the map area and was clipped. Separately, the page's `100dvh` height plus the body's safe-area padding made it taller than the screen in the iOS home-screen app; it now subtracts both insets.

-----

## 2026-08-19

### Fixes

- **Athletes with no Strava profile picture saw a broken-image glyph instead of an avatar** — Strava returns `athlete.profile` as the bare relative path `avatar/athlete/large.png` for anyone who has not uploaded a photo. `StickyHeader` branched on truthiness, so that sentinel took the `<img>` path, the browser resolved it against aeyu.io, and the 404 drew the glyph; the initial-letter fallback sitting right there never ran. `resolveAvatarUrl()` in a new `src/avatar.js` treats anything that is not an absolute http(s) URL as no avatar, applied at read time so existing sessions are fixed without re-authorising. A single `Avatar` component now backs all three render sites and carries an `onError` fallback for the failures a string check cannot predict — deleted CDN objects, hotlink blocks, offline devices. Also fixes a throw on an empty first name, and the dropdown avatar, which had no fallback at all.
- **Reference Points form no longer re-renders the whole dashboard on every keystroke** — its six fields were bound to module-level signals, and reading a signal's `.value` inside `Dashboard()` subscribes the entire component: 14 characters typed produced 14 full dashboard renders, ride cards and charts included. Reported from mobile as the field losing focus after each character. `ReferencePointForm` is now its own component holding those fields in `useState`, and a keystroke re-renders only the form. Separately, the settings inputs computed to 12px, which makes iOS Safari zoom the page on focus; `app.css` now sets 16px under `@media (pointer: coarse)` so touch devices stop triggering it and desktop keeps the compact type scale.
- **Award pills reported a margin over the field average while claiming a margin over the field** — `pctDelta` was computed as `|current - mean| / mean` across the whole set, then rendered inside `1st of N, X% faster`, which reads as the head-to-head gap to the runner-up. On segments that are only sometimes contested the mean sits far off the contested times, so the number inflated badly: a 40s sprint on Ridge to Ross-Sp showed *26.9% faster* against 26 efforts whose runner-up was 41s — an actual margin of 2.4%. Mormon Temple Hill showed 17.1% against a runner-up 8% back. A new `marginOverRunnerUp()` in `award-config.js` replaces the mean at all six call sites (Year Best, Recent Best, Monthly Best, Best Month Ever, YTD Best Time, YTD Best Power), returns `null` when the effort is not the best in its set — which also suppresses the figure on YTD awards ranked below 1st, where "3rd of 8, X% faster" had no coherent referent — and returns `0` on a tie, leaving the pill showing rank alone.

-----

## 2026-08-02

### Fixes

- **Award ranking now reflects how big the effort was, not where it fell in the ride** — Award priority lived in two tables that disagreed (`AWARD_TIER` in `awards.js` and a private `TIER` in `ActivityDetail.js`); the share card used the copy that ranked Closing In seven points below Year Best. Both now read a single `AWARD_PRIORITY` in `award-config.js`, reordered so all-time standing outranks calendar-window standing. A new `awardStrength()` scores magnitude within each band from all-time rank percentile and PR proximity, so two Year Bests no longer tie and fall back to array order — a 2nd-of-49 effort one second off a PR now outranks a 12th-of-54 effort that happens to be this year's fastest.
- **Overlapping segments no longer eat the share card** — Highlight dedupe keyed on `segment_id`, but Strava segments nest: three segments covering one climb each earned an award and between them consumed three of four slots. Efforts with intersecting wall-clock spans now collapse to their best award.

### Features

- **All-Time Top 3 award** — Strava has been sending `pr_rank` on every effort and `sync.js` has been storing it since #106 with nothing reading it. A 2nd- or 3rd-fastest-ever effort gets a small grey medal from Strava and no mention anywhere else; it now gets a trophy, with the gap to the PR in the message.
- **Near KOM award** — Fires when an effort lands within 15% of the segment's course record. Checked only on efforts that are already a personal top 3, so it costs a handful of extra API calls rather than one per segment per ride. The segment leaderboard itself is not in the Strava API; `xoms` on the segment detail endpoint is the only public standing available.

-----

## 2026-05-25

### Features

- **CP as a Power Curve chart row + CP Milestone award** — Critical Power now appears as a labelled bar in the Power Curve chart (not just in the header), with a distinctive striped fill that distinguishes the model-fit parameter from the raw duration bests around it. A new **CP Milestone** award fires when a ride pushes the all-time CP fit across a 50W threshold (150 / 200 / 250 / 300 / 350 / 400W), mirroring the existing FTP Milestone but anchored on the physiologically grounded CP rather than the 95%-of-20-min FTP proxy.
- **Critical Power model (CP and W′)** — Fit a physiologically grounded 2-parameter Critical Power model from the all-time best power curve and surface CP and W′ alongside the existing FTP estimate in the Dashboard Power Curve card. CP marks the boundary between sustainable and unsustainable effort; W′ is the finite work reservoir above CP. The AI coach export now includes CP, W′, and predicted time-to-exhaustion above CP. FTP is retained for compatibility with downstream platforms.

-----

## 2026-03-14

### Features

- **Per-segment LLM export for effort history analysis** — Export a single segment’s effort history as structured data for AI coaching analysis. [#194](https://github.com/oaustegard/aeyu.io/pull/194)
- **Increase LLM export data limits** — Raised export caps to support larger LLM context windows. [#195](https://github.com/oaustegard/aeyu.io/pull/195)
- **Single-ride LLM export with optional form context** — Export one ride’s data for AI analysis, optionally including current form indicators. [#191](https://github.com/oaustegard/aeyu.io/pull/191)
- **Award type toggles in settings** — Users can now enable/disable specific award categories from the settings panel. [#192](https://github.com/oaustegard/aeyu.io/pull/192)
- **Redesigned Form Indicators** — Renamed “Performance Capacity” → “Climb Form” with 6-month sparkline; replaced noisy Aerobic Efficiency scatter plot with monthly bar chart; shortened trend windows from 90 → 42 days to better reflect form. [#190](https://github.com/oaustegard/aeyu.io/pull/190)

### Fixes

- **Fix indoor power display** — Show VirtualRide power data and correctly track power-only rides. [#196](https://github.com/oaustegard/aeyu.io/pull/196)
- **Fix aerobic efficiency chart/text inconsistencies** — Resolved mismatches between chart visuals and textual interpretations. [#193](https://github.com/oaustegard/aeyu.io/pull/193)
- **Relax aerobic efficiency filters and prioritize recent data** — Loosened minimum-data filters so the chart renders for more users; weighted recent rides higher. [#188](https://github.com/oaustegard/aeyu.io/pull/188)
- **Fix aerobic efficiency to include VirtualRide power data** — Indoor rides with power now contribute to the efficiency chart. [#184](https://github.com/oaustegard/aeyu.io/pull/184)
- **Fix clipboard copy for AI Coach export** — Resolved issue where copy-to-clipboard silently failed. [#186](https://github.com/oaustegard/aeyu.io/pull/186)
- **Fix AI Coach export after clipboard timeout** — Export no longer errors out when the clipboard API times out. [#185](https://github.com/oaustegard/aeyu.io/pull/185)
- **Fix touch interaction on aerobic efficiency chart dots** — Tap targets now register correctly on mobile. [#183](https://github.com/oaustegard/aeyu.io/pull/183)
- **Fix aerobic efficiency to follow Friel methodology** — Corrected the calculation to align with Joe Friel’s published approach. [#182](https://github.com/oaustegard/aeyu.io/pull/182)
- **Fix aerobic efficiency: separate power/HR from speed/HR** — Split the two efficiency modes into distinct charts instead of blending them. [#181](https://github.com/oaustegard/aeyu.io/pull/181)

### AI Coaching

- **Add LLM export feature** — New “Export for AI Coach” button generates a structured data snapshot of your training for use with ChatGPT, Claude, etc. [#180](https://github.com/oaustegard/aeyu.io/pull/180)

### UX

- **Help icons with overlay explanations on all charts** — Added (?) icons that reveal contextual explanations for every chart. [#179](https://github.com/oaustegard/aeyu.io/pull/179)

-----

## 2026-03-13

### Fixes

- **Non-breaking spaces between values and units** — Prevents awkward line wraps like “42\nkm” on narrow screens. [#178](https://github.com/oaustegard/aeyu.io/pull/178)
- **Fix demo mode stuck on “Loading demo…”** — Resolved infinite loading state when entering demo mode. [#177](https://github.com/oaustegard/aeyu.io/pull/177)
- **Display average speed on activity cards** — Dashboard activity cards now show avg speed. [#176](https://github.com/oaustegard/aeyu.io/pull/176)
- **Fix poisoned `power_curve:null` entries** — Activities with failed power curve fetches are now retried instead of permanently skipped. [#175](https://github.com/oaustegard/aeyu.io/pull/175)
- **Fix power curve not showing + segment tooltip overflow** — Power curve chart renders correctly; tooltip no longer overflows viewport on segments. [#174](https://github.com/oaustegard/aeyu.io/pull/174)

-----

## 2026-03-12

### Features

- **Wire up power curve** — Integrated power curve sync from Strava streams and added a Dashboard power curve display. [#173](https://github.com/oaustegard/aeyu.io/pull/173)
- **Add speed to ride summary and share card** — Average and max speed now appear on ride summaries and shareable cards. [#172](https://github.com/oaustegard/aeyu.io/pull/172)

-----

## 2026-03-11

### Features

- **Average speed in segment effort details** — Segment efforts now display computed avg speed. [#170](https://github.com/oaustegard/aeyu.io/pull/170)
- **Cadence in segment effort details** — Added cadence column with sortable header. [#166](https://github.com/oaustegard/aeyu.io/pull/166)
- **Heart rate in segment effort details** — Segment efforts show avg/max HR. [#164](https://github.com/oaustegard/aeyu.io/pull/164)
- **Full-width touch-friendly segment chart** — Replaced sparkline with an interactive chart supporting tap and pan. [#158](https://github.com/oaustegard/aeyu.io/pull/158)
- **Hard reload option** — Menu item to bust the service worker cache and force a fresh code load. [#160](https://github.com/oaustegard/aeyu.io/pull/160)
- **FAQ entry for GitHub issue tracker** — Users can now discover and file issues from the FAQ. [#169](https://github.com/oaustegard/aeyu.io/pull/169)
- **FAQ, wordmark tooltip, tooltip persistence fix** — Added an aeyu-specific FAQ, a tooltip on the wordmark, and fixed tooltips staying open. [#167](https://github.com/oaustegard/aeyu.io/pull/167)

### Fixes

- **Fix scroll broken after long-press tooltip** — Touch scrolling no longer locks up after dismissing a tooltip. [#171](https://github.com/oaustegard/aeyu.io/pull/171)
- **Fix long-press selecting text** — Long press now shows tooltip instead of triggering text selection. [#156](https://github.com/oaustegard/aeyu.io/pull/156)
- **Fix chart tooltip overlapping data points** — Tooltip now repositions to avoid covering the data it describes. [#161](https://github.com/oaustegard/aeyu.io/pull/161)
- **Fix segment Strava links position** — Moved links to expected location; removed unnecessary sort X button. [#159](https://github.com/oaustegard/aeyu.io/pull/159)

### Awards

- **Reduce award noise** — Smarter ranking logic and tighter per-segment caps cut visual clutter. [#163](https://github.com/oaustegard/aeyu.io/pull/163)

### UX

- **Improved share card design** — Better space utilization, contrast, and readability. [#165](https://github.com/oaustegard/aeyu.io/pull/165)

### Infra

- **Limit backfill to 13 months, cycling only** — Initial sync now caps at 13 months and filters non-cycling activities. [#157](https://github.com/oaustegard/aeyu.io/pull/157)
- **Auto-generate codemap at session start** — `SessionStart` hook regenerates `_MAP.md` files. [#168](https://github.com/oaustegard/aeyu.io/pull/168)
- **`_MAP.md` navigation notes in `CLAUDE.md`** — Developer docs updated with codemap usage. [#162](https://github.com/oaustegard/aeyu.io/pull/162)

-----

## 2026-03-10

### Features

- **Sortable segment efforts** — Segment list in ActivityDetail supports sort by time, date, HR, power, cadence. [#136](https://github.com/oaustegard/aeyu.io/pull/136)
- **Effort trend sparklines per segment** — Visual mini-charts showing performance history for each segment. [#137](https://github.com/oaustegard/aeyu.io/pull/137)
- **Performance chart on segment share cards** — Shareable segment cards now include a trend chart. [#146](https://github.com/oaustegard/aeyu.io/pull/146)
- **Tooltips on award pills and Form Indicator charts** — Hover/tap for explanations on awards and fitness charts. [#148](https://github.com/oaustegard/aeyu.io/pull/148)
- **Long-press tooltip support for touch** — Mobile users can now long-press any tooltip target. [#153](https://github.com/oaustegard/aeyu.io/pull/153)
- **Enhanced Dashboard visualizations** — Added bar charts and scatter plots to the Dashboard. [#154](https://github.com/oaustegard/aeyu.io/pull/154)
- **Comprehensive FAQ section** — Full FAQ added to Dashboard. [#150](https://github.com/oaustegard/aeyu.io/pull/150)
- **Activity search in Dashboard header** — Search/filter activities by name. [#124](https://github.com/oaustegard/aeyu.io/pull/124)
- **Sticky header with compact scroll mode and avatar menu** — Header collapses on scroll; user avatar opens settings menu. [#125](https://github.com/oaustegard/aeyu.io/pull/125)
- **Path-based routing** — Switched from hash-based (`#/activity/123`) to clean path routing (`/activity/123`) using the History API. [#127](https://github.com/oaustegard/aeyu.io/pull/127)
- **Enrich comparative awards** — Awards now show rank position and percentage delta. [#138](https://github.com/oaustegard/aeyu.io/pull/138)
- **Rate limit details in sync banner** — When Strava rate-limits, the banner shows remaining cooldown. [#120](https://github.com/oaustegard/aeyu.io/pull/120)
- **Demo mode toggle for logged-in users** — Authenticated users can preview demo mode. [#151](https://github.com/oaustegard/aeyu.io/pull/151)
- **Heart rate data in demo activities** — Demo mode now includes realistic HR data. [#152](https://github.com/oaustegard/aeyu.io/pull/152)

### Design

- **Redesigned header and footer** — New layout across Dashboard and ActivityDetail. [#123](https://github.com/oaustegard/aeyu.io/pull/123)
- **Branding update to aeyu.io** — Consistent branding throughout the app. [#131](https://github.com/oaustegard/aeyu.io/pull/131)
- **OG-image banner color** — Lightened to dusty peach for logo contrast. [#126](https://github.com/oaustegard/aeyu.io/pull/126)
- **Darken header background** — Improved contrast with logo. [#143](https://github.com/oaustegard/aeyu.io/pull/143)
- **Form Indicators vertical stack on mobile** — Fixed layout overflow. [#142](https://github.com/oaustegard/aeyu.io/pull/142)

### Fixes

- **Fix sync ordering: newest first** — Backfill now fetches most recent rides first. [#122](https://github.com/oaustegard/aeyu.io/pull/122)
- **Refresh dashboard during backfill** — New activities appear immediately as they sync. [#135](https://github.com/oaustegard/aeyu.io/pull/135)
- **Fix demo mode leaking into user sessions** — Demo data no longer contaminates real data. [#155](https://github.com/oaustegard/aeyu.io/pull/155)
- **Fix demo mode destroying real data on exit** — Exiting demo now restores user data correctly. [#141](https://github.com/oaustegard/aeyu.io/pull/141)
- **Fix demo mode not replacing real activities** — Demo mode fully swaps in sample data. [#139](https://github.com/oaustegard/aeyu.io/pull/139)
- **Fix demo mode exit re-entry loop** — Exiting demo no longer re-triggers demo mode. [#147](https://github.com/oaustegard/aeyu.io/pull/147)
- **Fix broken import map** — Resolved a dependency map error preventing app load. [#144](https://github.com/oaustegard/aeyu.io/pull/144)
- **Hide Form Indicators when no data** — Renamed from “Fitness” to “Form Indicators”; hidden when insufficient data. [#134](https://github.com/oaustegard/aeyu.io/pull/134)

### Settings & Navigation

- **Move settings from FAQ to avatar menu** — Settings now accessible from the header avatar. [#132](https://github.com/oaustegard/aeyu.io/pull/132)
- **Move avatar to right of help button** — Increased spacing for touch targets. [#133](https://github.com/oaustegard/aeyu.io/pull/133)
- **Move delete data into settings modal** — Destructive action now behind a confirmation in settings. [#149](https://github.com/oaustegard/aeyu.io/pull/149)

### Infra

- **Vendor all dependencies** — Bundled Preact 10.28.4 and Signals 2.8.2; no more CDN dependency. [#140](https://github.com/oaustegard/aeyu.io/pull/140)

-----

## 2026-03-09

### Major Features

- **Fitness Indicators: Performance Capacity + Aerobic Efficiency** — New `fitness.js` module computing climb-based performance capacity and HR-derived aerobic efficiency. Includes schema v3 migration to capture HR data. [#113](https://github.com/oaustegard/aeyu.io/pull/113)
- **Power curve computation + trend/milestone awards** — Fetches second-by-second power streams from Strava, computes best power at standard durations (5s → 60min), estimates FTP. Awards include Watt Milestone, kJ Milestone, Power Progression, and FTP Record. [#97](https://github.com/oaustegard/aeyu.io/pull/97)
- **Weekly ride streaks and group ride detection** — Tracks consecutive weeks of riding (with mulligan support), detects group rides via day/time/location clustering, shows streak danger warnings. [#96](https://github.com/oaustegard/aeyu.io/pull/96)
- **Route detection via segment fingerprinting** — Clusters activities by shared segments (Jaccard ≥0.7) to identify routes; collapses multiple Season First awards into a single Route Season First badge. IndexedDB v3 adds routes store. [#77](https://github.com/oaustegard/aeyu.io/pull/77)
- **Indoor training awards** — Four new award types for trainer rides: Indoor NP Year Best, Indoor Work Year Best, Trainer Streak, and Indoor vs Outdoor NP comparison. [#76](https://github.com/oaustegard/aeyu.io/pull/76)
- **Activity-level power awards** — Awards engine for power metrics at the ride level. [#73](https://github.com/oaustegard/aeyu.io/pull/73)
- **Terrain v2 style guide** — Full visual overhaul: Instrument Serif, DM Sans, IBM Plex Mono fonts; CSS custom properties for surfaces/colors; SVG award icons; warm-paper share cards with topo texture. [#82](https://github.com/oaustegard/aeyu.io/pull/82)
- **Share card enhancements** — Logo watermark, per-segment share cards, clipboard copy support. [#102](https://github.com/oaustegard/aeyu.io/pull/102)
- **Comeback Mode** — Reset events for injury recovery: `comeback_pb`, `recovery_milestone`, `comeback_full`, and more. Tracks awarded thresholds per segment to prevent re-awarding. [#61](https://github.com/oaustegard/aeyu.io/pull/61)
- **User-defined reference points** — Custom “best since” awards based on user-set dates. [#68](https://github.com/oaustegard/aeyu.io/pull/68)
- **Demo mode with sample data** — Try the app without connecting Strava. [#71](https://github.com/oaustegard/aeyu.io/pull/71)
- **Mobile install interstitial** — Landing page prompts mobile users to add to home screen. [#95](https://github.com/oaustegard/aeyu.io/pull/95)

### Awards Engine

- **Consolidate AWARD_LABELS + segment award ranking** — Single source of truth for labels/colors in `award-config.js`; subsumption rules (year_best removes recent_best/monthly_best); per-segment cap of 3+1 awards. [#83](https://github.com/oaustegard/aeyu.io/pull/83)
- **Tighten award thresholds** — Reduced grade inflation by raising minimum bars. [#116](https://github.com/oaustegard/aeyu.io/pull/116)
- **Fix missing award icons and #demo route** — Restored icons; authenticated users can access `/demo`. [#117](https://github.com/oaustegard/aeyu.io/pull/117)

### Sync & Data

- **Power fields in IndexedDB + sync engine** — DB v2 with `device_watts` and `trainer` indexes; captures 6 power fields from Strava. [#69](https://github.com/oaustegard/aeyu.io/pull/69)
- **Power backfill via reset-and-refetch** — One-time migration re-processes legacy activities for power+segment data. [#70](https://github.com/oaustegard/aeyu.io/pull/70)
- **Interleaved sync with auto-scheduling** — Fetches in pages of 100 with detail fetch between pages; fully automatic sync replaces manual button; respects rate limits. [#93](https://github.com/oaustegard/aeyu.io/pull/93)
- **Configurable sync window** — Users can limit historical backfill depth. [#119](https://github.com/oaustegard/aeyu.io/pull/119)
- **Fix backfill syncing oldest first** — Backfill now processes newest activities first. [#112](https://github.com/oaustegard/aeyu.io/pull/112), [#114](https://github.com/oaustegard/aeyu.io/pull/114)
- **Resync button for individual activities** — Re-fetch a single activity from Strava. [#78](https://github.com/oaustegard/aeyu.io/pull/78)
- **Fix disconnect clearing all data** — Disconnect now removes only auth, not synced activities. [#92](https://github.com/oaustegard/aeyu.io/pull/92)

### UX

- **Consolidated ActivityDetail segment view** — Compact pill counts replace flat award list; expandable detail per award; segments without awards shown at reduced opacity. [#94](https://github.com/oaustegard/aeyu.io/pull/94)
- **FAQ rendered as modal overlay** — Moved from inline at page bottom to a centered overlay. [#75](https://github.com/oaustegard/aeyu.io/pull/75)
- **Strava deep links on activity detail** — Link directly to the activity on Strava. [#100](https://github.com/oaustegard/aeyu.io/pull/100)
- **Manual sync button in FAQ & Settings** — Fallback for users who want to trigger sync manually. [#98](https://github.com/oaustegard/aeyu.io/pull/98)

### Fixes

- **Resolve bugs in ActivityDetail and share card** — Route collapse in ActivityDetail, `device_watts` propagation, stacked segment layout, share card missing data. [#91](https://github.com/oaustegard/aeyu.io/pull/91)
- **Fix activity refresh showing Loading screen** — Refreshing stays on the activity page. [#79](https://github.com/oaustegard/aeyu.io/pull/79)
- **Fix loading screen stuck** — Added error boundary, safe render fallback, flag-based detection. [#99](https://github.com/oaustegard/aeyu.io/pull/99), [#101](https://github.com/oaustegard/aeyu.io/pull/101), [#103](https://github.com/oaustegard/aeyu.io/pull/103)
- **Fix duplicate `isoWeekKey`** — Resolved collision causing app load failure. [#105](https://github.com/oaustegard/aeyu.io/pull/105)
- **Fix demo mode with complete power data** — Demo now showcases full power features. [#104](https://github.com/oaustegard/aeyu.io/pull/104)
- **Fix award gate blocking badges** — Badges no longer suppressed when any activity lacks details. [#55](https://github.com/oaustegard/aeyu.io/pull/55)
- **Fix award badges not showing + Top 10% hierarchy** — Restored rendering; added superseding logic. [#52](https://github.com/oaustegard/aeyu.io/pull/52)
- **Fix missing import** — `getActivitiesWithoutEfforts` import and auto-trigger fix. [#66](https://github.com/oaustegard/aeyu.io/pull/66)

### Compliance

- **Strava Brand Guidelines compliance** — Updated logos, attribution, and link behavior per Strava requirements. [#118](https://github.com/oaustegard/aeyu.io/pull/118)

### Docs & Testing

- **CLAUDE.md and `_MAP.md` code maps** — Developer documentation and codebase navigation. [#72](https://github.com/oaustegard/aeyu.io/pull/72)
- **Comprehensive awards test harness** — Covers all 26 award types + comeback mode. [#65](https://github.com/oaustegard/aeyu.io/pull/65), [#67](https://github.com/oaustegard/aeyu.io/pull/67)

-----

## 2026-03-08

### Initial Launch

- **Full Participation Awards MVP** — Complete client app: IndexedDB data layer, Strava OAuth flow, paginated sync engine with rate limiting, awards engine (Year Best, Season First, Recent Best), and UI screens (Landing, Sync Progress, Dashboard, Activity Detail). [#37](https://github.com/oaustegard/aeyu.io/pull/37)
- **Fix callback stuck on “Exchanging authorization code”** — OAuth callback page error handling. [#41](https://github.com/oaustegard/aeyu.io/pull/41)
- **Minimum effort threshold + calendar gate for Year Best** — Year Best awards require meaningful effort and calendar spread. [#42](https://github.com/oaustegard/aeyu.io/pull/42)
- **Comparative awards, consistency, CV filtering** — Beat Median, Top Quartile, Metronome (CV <5%), high-variance segment suppression (CV >0.5). [#49](https://github.com/oaustegard/aeyu.io/pull/49)
- **Temporal, trend, milestone, and ride-level awards** — Monthly Best, Improvement Streak, Comeback, Milestone (10th/25th/50th/100th attempts), Distance Record, Elevation Record, Segment Count. [#50](https://github.com/oaustegard/aeyu.io/pull/50)
- **Best Month Ever, Closing In, Anniversary, Endurance Record** — Additional award types. [#51](https://github.com/oaustegard/aeyu.io/pull/51)

-----

## 2025-05-24 – 2025-05-25

### Prototype

- **Initial commit** — [#1](https://github.com/oaustegard/aeyu.io/pull/1)
- **JS refactoring** — Modularized JavaScript across three PRs. [#2](https://github.com/oaustegard/aeyu.io/pull/2), [#3](https://github.com/oaustegard/aeyu.io/pull/3), [#4](https://github.com/oaustegard/aeyu.io/pull/4)
- **Feed pagination fix** — [#14](https://github.com/oaustegard/aeyu.io/pull/14)
- **Fix relative time display** — [#16](https://github.com/oaustegard/aeyu.io/pull/16)