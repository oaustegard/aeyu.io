# src/
*Files: 33 | Subdirectories: 2*

## Subdirectories

- [bike-fit/](./bike-fit/_MAP.md)
- [components/](./components/_MAP.md)

## Files

### app.js
> Imports: `preact, preact, signals, auth.js, demo.js`...
- **route** (variable) :28
- **routeParams** (variable) :29
- **navigate** (f) `(url)` :50

### auth.js
> Imports: `signals, config.js, db.js`
- **authState** (variable) :17
- **initAuth** (f) `()` :20
- **startOAuth** (f) `()` :28
- **handleOAuthCallback** (f) `(code)` :43
- **getValidToken** (f) `()` :77
- **disconnect** (f) `()` :114

### avatar.js
- **resolveAvatarUrl** (f) `(profile)` :13

### award-config.js
- **AWARD_LABELS** (variable) :9
- **AWARD_COLORS** (variable) :73
- **AWARD_PRIORITY** (variable) :91
- **ALL_TIME_PRIORITY_FLOOR** (variable) :158
- **isCapReinstatable** (f) `(award)` :180
- **awardStrength** (f) `(award)` :205
- **awardScore** (f) `(award)` :222
- **AWARD_GROUPS** (variable) :228
- **marginOverRunnerUp** (f) `(current, values, lowerIsBetter = true)` :337

### awards.js
> Imports: `db.js, units.js, routes.js, critical-power.js, award-config.js`
- **rankSegmentAwards** (f) `(awards)` :243
- **computeAwards** (f) `(activity, resetEvent = null, referencePoints = [])` :648
- **computeRideLevelAwards** (f) `(activity, allActivities, resetEvent = null)` :1302
- **computeAwardsForActivities** (f) `(activities, disabledAwardTypes = null)` :2048
- **computeWeeklyStreaks** (f) `(allActivities)` :2206
- **detectGroupRides** (f) `(allActivities, routes = [])` :2328
- **computeStreakData** (f) `(allActivities, routes = [])` :2529

### config.js
- **STRAVA_CLIENT_ID** (variable) :6
- **WORKER_URL** (variable) :7
- **STRAVA_AUTH_URL** (variable) :8
- **STRAVA_API_BASE** (variable) :9
- **OAUTH_REDIRECT_URI** (variable) :10
- **OAUTH_SCOPE** (variable) :11

### critical-power.js
- **CP_FIT_DURATIONS** (variable) :29
- **estimateCriticalPower** (f) `(powerCurve)` :48
- **timeToExhaustion** (f) `(power, cp, wPrime)` :106
- **sustainablePower** (f) `(seconds, cp, wPrime)` :116
- **canFitCP** (f) `(powerCurve)` :124

### db.js
- **switchToDemoDB** (f) `()` :14
- **switchToRealDB** (f) `()` :20
- **deleteDemoDB** (f) `()` :26
- **openDB** (f) `()` :35
- **getAuth** (f) `()` :116
- **setAuth** (f) `(session)` :126
- **clearAuth** (f) `()` :136
- **putActivity** (f) `(activity)` :148
- **putActivities** (f) `(activities)` :158
- **getActivity** (f) `(id)` :171
- **getActivitiesByIds** (f) `(ids)` :181
- **getActivitiesByYear** (f) `(year)` :193
- **getActivitiesWithoutEfforts** (f) `()` :207
- **getActivitiesWithoutPower** (f) `()` :226
- **getActivitiesWithoutHeartRate** (f) `()` :243
- **getActivitiesWithoutZones** (f) `()` :256
- **getAllActivities** (f) `()` :272
- **putSegment** (f) `(segment)` :284
- **getSegment** (f) `(id)` :294
- **getAllSegments** (f) `()` :304
- **appendEffort** (f) `(segmentId, segmentData, effort)` :314
- **setSegmentKom** (f) `(segmentId, komSeconds, athleteCount = null)` :361
- **removeEffortsForActivity** (f) `(activityId)` :387
- **getResetEvent** (f) `()` :423
- **setResetEvent** (f) `(event)` :433
- **clearResetEvent** (f) `()` :445
- **recordRecoveryMilestone** (f) `(segmentId, threshold)` :459
- **getUserConfig** (f) `()` :477
- **setUserConfig** (f) `(config)` :487
- **getSyncState** (f) `()` :513
- **updateSyncState** (f) `(updates)` :523
- **putRoutes** (f) `(routes)` :537
- **getAllRoutes** (f) `()` :551
- **putStravaRoutes** (f) `(routes)` :563
- **getStravaRoutes** (f) `()` :573
- **exportSettings** (f) `()` :585
- **importSettings** (f) `(data)` :605
- **getStreams** (f) `(activityId)` :641
- **putStreams** (f) `(record)` :650
- **getRideStreams** (f) `(activityId)` :660
- **putRideStreams** (f) `(record)` :669
- **forEachRideStreams** (f) `(fn)` :681
- **clearAllData** (f) `()` :705

### demo-streams.js
> Imports: `heatmap.js, ride-streams.js`
- **synthesizeStreams** (f) `(activity)` :15
- **synthesizeRideStreams** (f) `(activity)` :86

### demo.js
> Imports: `signals, db.js, auth.js, routes.js, demo-streams.js`
- **isDemo** (variable) :12
- **demoError** (variable) :13
- **checkDemo** (f) `()` :25
- **startDemo** (f) `()` :54
- **exitDemo** (f) `()` :132

### durability.js
- **computeDecoupling** (f) `(watts, hr)` :38
- **computeSustainedBlocks** (f) `(hr, thresholds)` :99
- **computeDurability** (f) `(watts, hr, hrThresholds)` :124

### export-llm.js
> Imports: `db.js, fitness.js, awards.js, units.js, award-config.js`...
- **buildLLMContext** (f) `(options = {})` :318
- **convertContextUnits** (f) `(ctx)` :416
- **contextToMarkdown** (f) `(ctx)` :423
- **buildRideExport** (f) `(activityId, options = {})` :655
- **rideToMarkdown** (f) `(ctx)` :796
- **buildSegmentExport** (f) `(segmentId)` :947
- **segmentToMarkdown** (f) `(ctx)` :1001

### fatigue-curve.js
> Imports: `critical-power.js, power-curve.js`
- **KJ_BINS** (variable) :15
- **MAX_DURATION** (variable) :16
- **NONE** (variable) :17
- **DURATIONS** (variable) :32
- **packRides** (f) `(rides, kjBins = KJ_BINS)` :40
- **computeTableCPU** (f) `(packed, durations = DURATIONS, rideFrom = 0, rideTo = packed.count, out = null)` :71
- **reduceCurves** (f) `(table, packed, include = null, durations = DURATIONS)` :104
- **fitBin** (f) `(bin, durations = DURATIONS)` :126

### fatigue-gpu.js
> Imports: `fatigue-curve.js`
- **webgpuAvailable** (f) `()` :59
- **createFatigueGPU** (f) `({ groupSamples = Infinity } = {})` :64

### fitness.js
> Imports: `db.js`
- **computePerformanceCapacity** (f) `()` :79
- **computeAerobicEfficiency** (f) `()` :280
- **computeFitnessSummary** (f) `()` :447

### gear-stats.js
- **bikeStats** (f) `(activities, gears)` :49
- **gearAwards** (f) `(stats)` :130

### heatmap-render.js
> Imports: `heatmap.js`
- **webgpuAvailable** (f) `()` :118
- **createWebGPURenderer** (f) `(canvas, data)` :122
- **createCanvasRenderer** (f) `(canvas, data)` :252

### heatmap.js
- **NO_GEAR** (variable) :6
- **MAX_SLOTS** (variable) :7
- **SEG_STRIDE** (variable) :8
- **decodePolyline** (f) `(str)` :11
- **encodePolyline** (f) `(points)` :30
- **project** (f) `(lat, lng)` :47
- **dayNumber** (f) `(isoLocal)` :52
- **buildHeatmapData** (f) `(activities)` :71
- **matchesFilter** (f) `(m, f)` :149
- **fitBounds** (f) `(meta, f)` :160

### icons.js
> Imports: `preact`
- **renderIconSVG** (f) `(type, { size = 16, color = "#6B6260", strokeWidth } = {})` :369
- **AwardIcon** (f) `({ type, size, color, strokeWidth })` :416
- **drawIcon** (f) `(ctx, type, x, y, size, color, strokeWidth = 2)` :435
- **ICON_TYPES** (variable) :519

### install.js
> Imports: `signals`
- **installContext** (variable) :9
- **initInstallDetection** (f) `()` :23
- **triggerInstall** (f) `()` :52
- **dismissInstallBanner** (f) `()` :62

### places.js
> Imports: `heatmap.js`
- **unproject** (f) `(x, y)` :13
- **tilesForTracks** (f) `(meta, origin)` :25
- **placesNearTracks** (f) `(rows, meta, origin)` :44
- **loadPlaces** (f) `(meta, origin, fetchFn = fetch)` :59
- **placeCounts** (f) `(places, meta, filter, playhead = null)` :73
- **layoutLabels** (f) `(places, counts, view, width, height, measure, { max = 40, pad = 0, reserved = [] } = {})` :90

### power-curve.js
> Imports: `db.js`
- **POWER_CURVE_DURATIONS** (variable) :22
- **DURATION_LABELS** (variable) :25
- **computePowerCurve** (f) `(watts)` :39
- **estimateFTP** (f) `(powerCurve)` :66
- **getAllTimeBestCurve** (f) `()` :75

### ride-render.js
> Imports: `ride-scene.js`
- **createRideGPURenderer** (f) `(canvas, ribbon)` :144
- **createRideCanvasRenderer** (f) `(canvas, ribbon)` :218

### ride-scene.js
- **buildRideScene** (f) `(streams, activity, awardsBySegment = new Map(), colors = {}, score = () => 0)` :29
- **sampleAt** (f) `(scene, time)` :123
- **pointAtDistance** (f) `(scene, dist)` :138
- **RIBBON_FLOATS** (variable) :152
- **packRibbon** (f) `(scene, baseRgb = [0.98, 0.93, 0.86])` :153
- **powerRgb** (f) `(f)` :184
- **hexToRgb** (f) `(hex)` :192
- **buildGhostRace** (f) `(scene, effort, history)` :204
- **crowdDensity** (f) `(race, clock, bins = 128)` :247
- **standings** (f) `(race, clock)` :268
- **makeCamera** (f) `(b, width, height, { yaw = 0, pitch = 0.9, zoom = 1, zScale = 1 } = {})` :320
- **sideOnYaw** (f) `(scene, tA = -Infinity, tB = Infinity)` :355
- **sliceBounds** (f) `(scene, tA, tB)` :371

### ride-streams.js
- **RIDE_STREAM_KEYS** (variable) :6
- **MAX_HOLD_SECONDS** (variable) :10
- **timeJumps** (f) `(time)` :25
- **sampleTimes** (f) `(rec)` :33
- **encodeRideStreams** (f) `(id, raw)` :47
- **decodeRideStreams** (f) `(rec)` :71
- **recordBytes** (f) `(rec)` :83
- **wattsPerSecond** (f) `(rec, maxHold = MAX_HOLD_SECONDS)` :96

### ride-video.js
> Imports: `ride-scene.js, ride-render.js, share-video.js`
- **VIDEO_FPS** (variable) :15
- **VIDEO_SECONDS** (variable) :16
- **VIDEO_W** (variable) :17
- **VIDEO_H** (variable) :18
- **zoomWeight** (f) `(u)` :30
- **clockAt** (f) `(scene, u)` :35
- **planVideo** (f) `(scene, { fps = VIDEO_FPS, seconds = VIDEO_SECONDS } = {})` :59
- **renderRideVideo** (f) `(scene, activity, fmt, { onProgress } = {})` :147

### routes.js
- **detectRoutes** (f) `(activities, stravaRoutes = [])` :102
- **findRouteForActivity** (f) `(activity, routes)` :223

### share-video.js
- **FPS** (variable) :33
- **videoDuration** (f) `(slideCount)` :48
- **slideAt** (f) `(t, slideCount)` :57
- **drawFrame** (f) `(ctx, slides, layout, t)` :71
- **pickEncoderConfig** (f) `(width, height, { fps = FPS, bitrate = 6_000_000 } = {})` :131
- **renderShareVideo** (f) `(drawSlides, { onProgress } = {})` :159
- **encodeVideo** (f) `(frame, { total, fps, draw, onProgress, bitrate })` :210

### sync.js
> Imports: `signals, config.js, auth.js, db.js, power-curve.js`...
- **syncProgress** (variable) :39
- **rateLimitStatus** (variable) :48
- **isSyncing** (variable) :55
- **parseXomTime** (f) `(str)` :127
- **backfillRideStreams** (f) `()` :590
- **syncRoutes** (f) `()` :723
- **STREAM_KEYS** (variable) :811
- **fetchRideStreams** (f) `(activityId)` :817
- **backfillMapData** (f) `(onProgress)` :835
- **startBackfill** (f) `(onProgress)` :974
- **incrementalSync** (f) `()` :1096
- **updateSyncWindow** (f) `(newEpoch)` :1171
- **manualSync** (f) `(onProgress)` :1196
- **startAutoSync** (f) `(onComplete)` :1222
- **stopAutoSync** (f) `()` :1231
- **resyncActivity** (f) `(activityId)` :1298

### touch-tooltip.js
- **initTouchTooltips** (f) `()` :69

### units.js
> Imports: `signals, db.js`
- **unitSystem** (variable) :10
- **loadUnitPreference** (f) `()` :13
- **setUnitPreference** (f) `(system)` :34
- **formatDistance** (f) `(meters)` :58
- **formatElevation** (f) `(meters)` :69
- **formatSpeed** (f) `(metersPerSecond)` :77
- **formatTime** (f) `(seconds)` :87
- **formatDate** (f) `(isoString)` :101
- **formatDateWeekday** (f) `(isoString)` :110
- **formatDateFull** (f) `(isoString)` :119
- **formatPower** (f) `(watts)` :129

### wbal-worker.js
> Imports: `wbal.js`
- *No top-level symbols*

### wbal.js
> Imports: `critical-power.js`
- **wbalSeries** (f) `(watts, cp, wPrime)` :14
- **maxDeficit** (f) `(watts, cp, wPrime, decay = recoveryTable(cp, wPrime))` :30
- **pickFitRides** (f) `(table, packed, durations, include = null, perDuration = 3)` :55
- **fitWbal** (f) `(rides, cpGuess)` :111
- **fitWbalAsync** (f) `(rides, cpGuess)` :139

