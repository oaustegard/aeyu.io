# components/
*Files: 14*

## Files

### ActivityDetail.js
> Imports: `preact, signals, hooks, db.js, awards.js`...
- **ActivityDetail** (f) `({ id })` :1219

### Dashboard.js
> Imports: `preact, signals, hooks, auth.js, sync.js`...
- **FAQ_ENTRIES** (variable) :68
- **Dashboard** (f) `()` :596

### Heatmap.js
> Imports: `preact, hooks, db.js, sync.js, demo.js`...
- **Heatmap** (f) `()` :41

### HelpButton.js
> Imports: `preact, hooks, Dashboard.js`
- **HelpButton** (f) `({ faqId, dark = false, align = "right", below = false })` :6

### InstallBanner.js
> Imports: `preact, install.js`
- **InstallBanner** (f) `()` :93

### Landing.js
> Imports: `preact, auth.js, app.js, auth.js, icons.js`...
- **Landing** (f) `()` :59

### PowerCurve.js
> Imports: `preact, hooks, db.js, sync.js, demo.js`...
- **PowerCurve** (f) `()` :344

### RideReplay.js
> Imports: `preact, hooks, db.js, sync.js, demo.js`...
- **RideReplay** (f) `({ activity, awards, onStatus })` :53

### SegmentSparkline.js
> Imports: `preact, hooks, units.js`
- **SegmentSparkline** (f) `({ segment, currentEffortId, stravaSegmentId, onExportLLM, exportLlmStatus })` :59

### StickyHeader.js
> Imports: `preact, signals, hooks, auth.js, demo.js`...
- **headerCompact** (variable) :9
- **StickyHeader** (f) `({
  onHelp,
  onBack,
  backLabel = "Dashboard",
  contextLabel,
  rightSlot,
  menuItems = [],
  syncing = false,
  unitSystem: units,
  onUnitToggle,
  onSearch,
  searchActive = false,
})` :38

### SyncProgress.js
> Imports: `preact, hooks, sync.js, auth.js, app.js`
- **SyncProgress** (f) `()` :12

### TrendChart.js
> Imports: `preact, units.js`
- **TrendChart** (f) `({ rides: rawRides, highlightId })` :7

### WbalChart.js
> Imports: `preact, db.js, ride-streams.js, wbal.js, critical-power.js`...
- **fmtClock** (f) `(s)` :13
- **WbalChart** (f) `({ series, wPrime, at, testid })` :21
- **loadRideWbal** (f) `(activityId)` :66

### ZoneBars.js
> Imports: `preact`
- **HR_ZONE_COLORS** (variable) :3
- **POWER_ZONE_COLORS** (variable) :4
- **formatZoneTime** (f) `(seconds)` :10
- **ZoneBar** (f) `({ pct, color, sec, i, ghostPct, height })` :19
- **ZoneBarChart** (f) `({ title, zones, colors, labels, totalTime })` :33
- **SustainedBlocksChart** (f) `({ byThreshold })` :66
- **decouplingColor** (f) `(pct)` :94
- **DecouplingMeter** (f) `({ pct })` :98

