# bike-fit/
*Files: 8*

## Files

### advice.js
> Imports: `fit.js`
- **SIDE** (variable) :7
- **FRONT** (variable) :75
- **judge** (f) `(q, v, kind)` :118
- **show** (variable) :135
- **verdict** (variable) :136
- **moved** (f) `(stroke, { up = 0, back = 0 })` :158
- **moveFor** (f) `(stroke, key, target, how)` :191
- **advice** (f) `(fit)` :212

### app.js
> Imports: `preact, hooks, fit.js, advice.js, pose.js`...
- *No top-level symbols*

### capture.js
> Imports: `fit.js`
- **wakeVoice** (f) `()` :10
- **say** (variable) :24
- **beep** (f) `(hz = 880, s = 0.16, wait = 0)` :33
- **wakeLean** (f) `()` :51
- **lean** (f) `(user)` :67
- **check** (f) `(k, w, h, view)` :75

### draw.js
> Imports: `advice.js, fit.js`
- **DOWN** (variable) :5
- **UP** (variable) :6
- **BONE** (variable) :7
- **NODE** (variable) :8
- **crop** (f) `(view)` :14
- **paint** (f) `(
  x,
  img,
  view,
  n,
  size,
  { left = 0, top = 0, label = true, from = crop(view), flip = false, least = 0 } = {},
)` :69
- **kneeAt** (f) `(view, n)` :153
- **card** (f) `(fits)` :165

### fit.js
- **JOINTS** (variable) :34
- **median** (variable) :41
- **angle** (variable) :56
- **facing** (f) `(k)` :219
- **side** (f) `(track, o = {})` :249
- **front** (f) `(track, o = {})` :477
- **rescale** (f) `(r, crank)` :588
- **KINDS** (variable) :602
- **RANGES** (variable) :603
- **range** (variable) :615
- **outside** (variable) :617

### measure.js
> Imports: `fit.js`
- **analyse** (f) `(video, blob, pose, o)` :18
- **flipbook** (f) `(r, frames, pictures, w, h)` :139

### pose.js
> Imports: `graph.js, gpu.js`
- **fetchModel** (f) `(onProgress = () => {}, base = HOST)` :52

### store.js
- **all** (variable) :61
- **get** (variable) :62
- **remove** (variable) :63
- **put** (f) `(fit)` :64
- **settings** (f) `()` :70
- **putSetting** (variable) :83

