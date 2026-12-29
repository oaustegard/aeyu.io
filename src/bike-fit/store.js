const DB = "aeyu-bike-fit",
  MODEL_CACHE = "bike-fit-model";
let db = null;

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("fits", { keyPath: "id" });
      req.result.createObjectStore("settings");
    };
    req.onsuccess = () => {
      // "Delete all data" in another tab waits for this connection to close
      req.result.onversionchange = () => {
        req.result.close();
        db = null;
      };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  });
}

async function run(name, mode, action) {
  db ||= open().catch((e) => {
    db = null;
    throw e;
  });
  const tx = (await db).transaction(name, mode);
  const req = action(tx.objectStore(name));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

const examples = new Map();

async function loadExample(id) {
  const base = `/assets/bike-fit/${id}`;
  const [fit, bytes] = await Promise.all([
    fetch(base + ".json").then((r) => r.json()),
    fetch(base + ".bin").then((r) => r.arrayBuffer()),
  ]);
  for (const v of ["side", "front"]) {
    if (fit[v])
      fit[v].flip.pictures = fit[v].flip.at.map(([at, n]) => new Blob([bytes.slice(at, at + n)], { type: "image/jpeg" }));
  }
  return { ...fit, id, example: true };
}

function example(id) {
  if (!examples.has(id)) {
    const job = loadExample(id);
    job.catch(() => examples.delete(id));
    examples.set(id, job);
  }
  return examples.get(id);
}

export const all = async () => (await run("fits", "readonly", (s) => s.getAll())).sort((a, b) => a.date - b.date);
export const get = (id) => (id.startsWith("example-") ? example(id) : run("fits", "readonly", (s) => s.get(id)));
export const remove = (id) => run("fits", "readwrite", (s) => s.delete(id));
export async function put(fit) {
  await run("fits", "readwrite", (s) => s.put(fit));
  navigator.storage?.persist?.().catch(() => {});
  return fit;
}

export async function settings() {
  const found = new Map();
  await run("settings", "readonly", (s) => {
    s.openCursor().onsuccess = (e) => {
      const c = e.target.result;
      if (c) {
        found.set(c.key, c.value);
        c.continue();
      }
    };
  });
  return found;
}
export const putSetting = (key, value) => run("settings", "readwrite", (s) => s.put(value, key));
