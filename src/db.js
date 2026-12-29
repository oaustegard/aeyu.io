/**
 * Participation Awards — IndexedDB Data Layer
 * Database: participation-awards
 * Stores: auth, activities, segments, sync_state, routes, streams
 */

const DB_NAME = "participation-awards";
const DEMO_DB_NAME = "participation-awards-demo";
const DB_VERSION = 5;

let dbPromise = null;
let activeDBName = DB_NAME;

export function switchToDemoDB() {
  if (activeDBName === DEMO_DB_NAME) return;
  activeDBName = DEMO_DB_NAME;
  dbPromise = null;
}

export function switchToRealDB() {
  if (activeDBName === DB_NAME) return;
  activeDBName = DB_NAME;
  dbPromise = null;
}

export function deleteDemoDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DEMO_DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

export function openDB() {
  if (dbPromise) return dbPromise;
  const thisPromise = dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(activeDBName, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      const oldVersion = event.oldVersion;

      if (!db.objectStoreNames.contains("auth")) {
        db.createObjectStore("auth");
      }

      if (!db.objectStoreNames.contains("activities")) {
        const activities = db.createObjectStore("activities", { keyPath: "id" });
        activities.createIndex("start_date_local", "start_date_local");
        activities.createIndex("sport_type", "sport_type");
        activities.createIndex("device_watts", "device_watts");
        activities.createIndex("trainer", "trainer");
      }

      if (!db.objectStoreNames.contains("segments")) {
        const segments = db.createObjectStore("segments", { keyPath: "id" });
        segments.createIndex("name", "name");
      }

      if (!db.objectStoreNames.contains("sync_state")) {
        db.createObjectStore("sync_state");
      }

      if (!db.objectStoreNames.contains("routes")) {
        db.createObjectStore("routes", { keyPath: "id", autoIncrement: true });
      }

      // Per-ride GPS/power streams for the ride replay, fetched on demand
      if (!db.objectStoreNames.contains("streams")) {
        db.createObjectStore("streams", { keyPath: "id" });
      }

      // Full per-second streams for every power ride (#302), typed arrays
      if (!db.objectStoreNames.contains("ride_streams")) {
        db.createObjectStore("ride_streams", { keyPath: "id" });
      }

      // Migration from v1 → v2: add power indexes to existing activities store
      if (oldVersion < 2 && db.objectStoreNames.contains("activities")) {
        const activitiesTx = event.target.transaction;
        const activities = activitiesTx.objectStore("activities");
        if (!activities.indexNames.contains("device_watts")) {
          activities.createIndex("device_watts", "device_watts");
        }
        if (!activities.indexNames.contains("trainer")) {
          activities.createIndex("trainer", "trainer");
        }
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      // Close when a delete or upgrade elsewhere needs the database (exitDemo deletes the demo
      // DB). A connection left open blocks that delete, and every later open of the same name
      // queues behind it, so re-entering the demo hung on "Loading demo…".
      db.onversionchange = () => {
        db.close();
        if (dbPromise === thisPromise) dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      // Another tab has the DB open at an older version — upgrade is blocked.
      // Reject so init() doesn't hang forever; the try/catch will let the app render.
      dbPromise = null; // Allow retry after closing other tabs
      reject(new Error("IndexedDB upgrade blocked — close other tabs and reload"));
    };
  });
  return dbPromise;
}

// --- Auth ---

export async function getAuth() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("auth", "readonly");
    const req = tx.objectStore("auth").get("session");
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function setAuth(session) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("auth", "readwrite");
    tx.objectStore("auth").put(session, "session");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAuth() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("auth", "readwrite");
    tx.objectStore("auth").delete("session");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// --- Activities ---

export async function putActivity(activity) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("activities", "readwrite");
    tx.objectStore("activities").put(activity);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function putActivities(activities) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("activities", "readwrite");
    const store = tx.objectStore("activities");
    for (const activity of activities) {
      store.put(activity);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getActivity(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("activities", "readonly");
    const req = tx.objectStore("activities").get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function getActivitiesByIds(ids) {
  const db = await openDB();
  const tx = db.transaction("activities", "readonly");
  const store = tx.objectStore("activities");
  const results = await Promise.all(ids.map(id => new Promise((resolve, reject) => {
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  })));
  return results.filter(Boolean);
}

export async function getActivitiesByYear(year) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("activities", "readonly");
    const index = tx.objectStore("activities").index("start_date_local");
    const start = `${year}-01-01`;
    const end = `${year + 1}-01-01`;
    const range = IDBKeyRange.bound(start, end, false, true);
    const req = index.getAll(range);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getActivitiesWithoutEfforts() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("activities", "readonly");
    const req = tx.objectStore("activities").getAll();
    req.onsuccess = () => {
      const results = req.result.filter((a) => !a.has_efforts);
      // Sort by start_date descending (newest first)
      results.sort((a, b) => b.start_date_local.localeCompare(a.start_date_local));
      resolve(results);
    };
    req.onerror = () => reject(req.error);
  });
}

/**
 * Get activities that were stored before power fields were tracked.
 * These lack the device_watts property entirely (not just false).
 */
export async function getActivitiesWithoutPower() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("activities", "readonly");
    const req = tx.objectStore("activities").getAll();
    req.onsuccess = () => {
      const results = req.result.filter((a) => !("device_watts" in a));
      resolve(results);
    };
    req.onerror = () => reject(req.error);
  });
}

/**
 * Get activities that were stored before HR fields were tracked.
 * These lack the has_heartrate property entirely.
 */
export async function getActivitiesWithoutHeartRate() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("activities", "readonly");
    const req = tx.objectStore("activities").getAll();
    req.onsuccess = () => {
      const results = req.result.filter((a) => !("has_heartrate" in a));
      resolve(results);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getActivitiesWithoutZones() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("activities", "readonly");
    const req = tx.objectStore("activities").getAll();
    req.onsuccess = () => {
      const results = req.result.filter(
        (a) => a.has_efforts && !a.zones && a.zones !== false && (a.has_heartrate || a.device_watts)
      );
      results.sort((a, b) => b.start_date_local.localeCompare(a.start_date_local));
      resolve(results);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getAllActivities() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("activities", "readonly");
    const req = tx.objectStore("activities").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// --- Segments ---

export async function putSegment(segment) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("segments", "readwrite");
    tx.objectStore("segments").put(segment);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getSegment(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("segments", "readonly");
    const req = tx.objectStore("segments").get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllSegments() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("segments", "readonly");
    const req = tx.objectStore("segments").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function appendEffort(segmentId, segmentData, effort) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("segments", "readwrite");
    const store = tx.objectStore("segments");
    const req = store.get(segmentId);

    req.onsuccess = () => {
      const existing = req.result;
      if (existing) {
        // Avoid duplicate efforts
        const isDuplicate = existing.efforts.some(
          (e) => e.effort_id === effort.effort_id
        );
        if (!isDuplicate) {
          existing.efforts.push(effort);
          store.put(existing);
        }
      } else {
        store.put({
          id: segmentId,
          name: segmentData.name,
          distance: segmentData.distance,
          average_grade: segmentData.average_grade,
          elevation_high: segmentData.elevation_high,
          elevation_low: segmentData.elevation_low,
          climb_category: segmentData.climb_category,
          efforts: [effort],
        });
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Store a segment's course record time (#131).
 * Fetched lazily by sync.js, only for segments where the athlete has put down
 * an all-time top-3 effort, so this is a rare write on a small subset.
 * No-op if the segment record does not exist yet.
 *
 * @param {number} segmentId
 * @param {number} komSeconds — course record in seconds
 * @param {number|null} athleteCount — how many athletes have ridden it
 */
export async function setSegmentKom(segmentId, komSeconds, athleteCount = null) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("segments", "readwrite");
    const store = tx.objectStore("segments");
    const req = store.get(segmentId);

    req.onsuccess = () => {
      const existing = req.result;
      if (existing) {
        existing.kom_time = komSeconds;
        existing.kom_checked_at = new Date().toISOString();
        if (athleteCount != null) existing.athlete_count = athleteCount;
        store.put(existing);
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Remove all efforts for a given activity from the segments store.
 * Used before re-appending updated efforts during activity resync.
 */
export async function removeEffortsForActivity(activityId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("segments", "readwrite");
    const store = tx.objectStore("segments");
    const req = store.openCursor();

    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        const segment = cursor.value;
        const before = segment.efforts.length;
        segment.efforts = segment.efforts.filter(
          (e) => e.activity_id !== activityId
        );
        if (segment.efforts.length !== before) {
          cursor.update(segment);
        }
        cursor.continue();
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// --- Reset Event (Comeback Mode) ---

/**
 * Get the active reset event, if any.
 * Stored in sync_state under "reset_event" key.
 * Shape: { name: string, date: string (ISO), sport_types: string[]|null, milestones: {} }
 * milestones tracks per-segment recovery thresholds already awarded:
 *   { [segmentId]: [80, 90, ...] }
 */
export async function getResetEvent() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sync_state", "readonly");
    const req = tx.objectStore("sync_state").get("reset_event");
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function setResetEvent(event) {
  const db = await openDB();
  // Ensure milestones tracker exists
  const stored = { ...event, milestones: event.milestones || {} };
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sync_state", "readwrite");
    tx.objectStore("sync_state").put(stored, "reset_event");
    tx.oncomplete = () => resolve(stored);
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearResetEvent() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sync_state", "readwrite");
    tx.objectStore("sync_state").delete("reset_event");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Record that a recovery milestone threshold was awarded for a segment.
 * Prevents re-awarding the same threshold.
 */
export async function recordRecoveryMilestone(segmentId, threshold) {
  const event = await getResetEvent();
  if (!event) return;
  if (!event.milestones) event.milestones = {};
  if (!event.milestones[segmentId]) event.milestones[segmentId] = [];
  if (!event.milestones[segmentId].includes(threshold)) {
    event.milestones[segmentId].push(threshold);
    await setResetEvent(event);
  }
}

// --- User Config (Reference Points) ---

/**
 * Get user configuration (reference points for custom awards).
 * Stored in sync_state under "user_config" key.
 * Shape: { referencePoints: Array<{ id, type, label, date?, count?, birthday?, age? }> }
 */
export async function getUserConfig() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sync_state", "readonly");
    const req = tx.objectStore("sync_state").get("user_config");
    req.onsuccess = () => resolve(req.result || { referencePoints: [] });
    req.onerror = () => reject(req.error);
  });
}

export async function setUserConfig(config) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sync_state", "readwrite");
    tx.objectStore("sync_state").put(config, "user_config");
    tx.oncomplete = () => resolve(config);
    tx.onerror = () => reject(tx.error);
  });
}

// --- Sync State ---

const DEFAULT_SYNC_STATE = {
  last_activity_fetch: null,
  backfill_complete: false,
  backfill_page: 1,
  total_activities: null,
  fetched_activities: 0,
  detailed_activities: 0,
  last_sync: null,
  power_backfill_complete: false,
  schema_version: 0,
  sync_after_epoch: null, // Unix timestamp — limits how far back to sync (#111)
  initial_backfill_complete: false, // true once the 13-month priority window is done
};

export async function getSyncState() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sync_state", "readonly");
    const req = tx.objectStore("sync_state").get("state");
    req.onsuccess = () => resolve(req.result || { ...DEFAULT_SYNC_STATE });
    req.onerror = () => reject(req.error);
  });
}

export async function updateSyncState(updates) {
  const db = await openDB();
  const current = await getSyncState();
  const next = { ...current, ...updates };
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sync_state", "readwrite");
    tx.objectStore("sync_state").put(next, "state");
    tx.oncomplete = () => resolve(next);
    tx.onerror = () => reject(tx.error);
  });
}

// --- Routes (#59) ---

export async function putRoutes(routes) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("routes", "readwrite");
    const store = tx.objectStore("routes");
    store.clear(); // Replace all routes each time
    for (const route of routes) {
      store.put(route);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllRoutes() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("routes", "readonly");
    const req = tx.objectStore("routes").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// --- Strava Routes (user-saved routes from Strava API) ---

export async function putStravaRoutes(routes) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sync_state", "readwrite");
    tx.objectStore("sync_state").put(routes, "strava_routes");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getStravaRoutes() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sync_state", "readonly");
    const req = tx.objectStore("sync_state").get("strava_routes");
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

// --- Settings Export/Import ---

export async function exportSettings() {
  const db = await openDB();
  const tx = db.transaction("sync_state", "readonly");
  const store = tx.objectStore("sync_state");
  const [prefs, config, resetEvent, state] = await Promise.all([
    new Promise(r => { const req = store.get("preferences"); req.onsuccess = () => r(req.result || null); req.onerror = () => r(null); }),
    new Promise(r => { const req = store.get("user_config"); req.onsuccess = () => r(req.result || null); req.onerror = () => r(null); }),
    new Promise(r => { const req = store.get("reset_event"); req.onsuccess = () => r(req.result || null); req.onerror = () => r(null); }),
    new Promise(r => { const req = store.get("state"); req.onsuccess = () => r(req.result || null); req.onerror = () => r(null); }),
  ]);
  return {
    _format: "aeyu-settings-v1",
    _exported: new Date().toISOString(),
    preferences: prefs,
    userConfig: config,
    resetEvent: resetEvent,
    syncAfterEpoch: state?.sync_after_epoch ?? null,
  };
}

export async function importSettings(data) {
  if (!data || data._format !== "aeyu-settings-v1") {
    throw new Error("Invalid settings file");
  }
  const db = await openDB();
  // Apply preferences
  if (data.preferences) {
    const tx = db.transaction("sync_state", "readwrite");
    tx.objectStore("sync_state").put(data.preferences, "preferences");
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
  }
  // Apply user config (reference points, disabled awards)
  if (data.userConfig) {
    const tx = db.transaction("sync_state", "readwrite");
    tx.objectStore("sync_state").put(data.userConfig, "user_config");
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
  }
  // Apply reset event (comeback mode)
  if (data.resetEvent !== undefined) {
    const tx = db.transaction("sync_state", "readwrite");
    if (data.resetEvent) {
      tx.objectStore("sync_state").put(data.resetEvent, "reset_event");
    } else {
      tx.objectStore("sync_state").delete("reset_event");
    }
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
  }
  // Apply sync window epoch
  if (data.syncAfterEpoch !== undefined) {
    const current = await getSyncState();
    const tx = db.transaction("sync_state", "readwrite");
    tx.objectStore("sync_state").put({ ...current, sync_after_epoch: data.syncAfterEpoch }, "state");
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
  }
}

export async function getStreams(activityId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction("streams", "readonly").objectStore("streams").get(activityId);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function putStreams(record) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("streams", "readwrite");
    tx.objectStore("streams").put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getRideStreams(activityId) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction("ride_streams", "readonly").objectStore("ride_streams").get(activityId);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function putRideStreams(record) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("ride_streams", "readwrite");
    tx.objectStore("ride_streams").put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Visit every stored ride stream record without holding them all at once. */
export async function forEachRideStreams(fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction("ride_streams", "readonly").objectStore("ride_streams").openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return resolve();
      fn(cur.value);
      cur.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

// Bike Fit is a separate page with its own database, see src/bike-fit/store.js
async function clearBikeFit() {
  await globalThis.caches?.delete("bike-fit-model").catch(() => {});
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase("aeyu-bike-fit");
    req.onsuccess = req.onblocked = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function clearAllData() {
  if (activeDBName === DB_NAME) await clearBikeFit();
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const storeNames = ["auth", "activities", "segments", "sync_state", "routes", "streams", "ride_streams"];
    const tx = db.transaction(storeNames, "readwrite");
    for (const name of storeNames) {
      tx.objectStore(name).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
