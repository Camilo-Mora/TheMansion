import type { CustomObjectBlueprint, PartProject } from '../types/partStudio';

export type FloorKind = 'upper' | 'lower' | 'garage' | 'bbq' | 'pool' | 'other';

/** One floor plan = one JSON file in the folder Pascal/floor plans. */
export interface FloorPlan extends PartProject {
  format: 'mansion-floorplan';
  version: 1;
  floor: FloorKind;
  savedAt: string;
  blueprints?: CustomObjectBlueprint[];
}
export interface LoadedPlan {
  file: string;
  plan: FloorPlan;
}

// The parts of the File System Access API that TypeScript does not know yet
type Dir = FileSystemDirectoryHandle & {
  values(): AsyncIterable<FileSystemHandle>;
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
};
type PickerWindow = Window & {
  showDirectoryPicker?: (o: { id: string; mode: 'readwrite' }) => Promise<Dir>;
};

const INDEX = 'index.json';
export const FOLDER = 'floor plans';
export const FOLDER_PATH = 'Pascal\\floor plans';
export const canUseFolder = () =>
  typeof (window as PickerWindow).showDirectoryPicker === 'function';

export function isPlan(x: unknown): x is FloorPlan {
  const p = x as FloorPlan;
  return (
    !!p && p.format === 'mansion-floorplan' && typeof p.id === 'string' &&
    typeof p.name === 'string' && Array.isArray(p.walls) &&
    Array.isArray(p.openings) && Array.isArray(p.objects)
  );
}

export const fileNameFor = (name: string, taken: string[]) => {
  const base =
    name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 _-]/g, '')
      .trim().replace(/\s+/g, ' ') || 'Floor plan';
  let f = `${base}.json`;
  const used = new Set(taken.map((t) => t.toLowerCase()));
  used.add(INDEX);
  for (let i = 2; used.has(f.toLowerCase()); i++) f = `${base} ${i}.json`;
  return f;
};

// ---- the folder is remembered in IndexedDB, because handles cannot go in localStorage
function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => {
    const open = indexedDB.open('mansion-floorplans', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const req = fn(open.result.transaction('kv', mode).objectStore('kv'));
      req.onsuccess = () => ok(req.result);
      req.onerror = () => no(req.error);
    };
  });
}
export const rememberedFolder = async (): Promise<Dir | null> => {
  try {
    return ((await idb('readonly', (s) => s.get('plans'))) as Dir | undefined) ?? null;
  } catch {
    return null;
  }
};
export const folderReady = async (d: Dir, ask: boolean) => {
  const o = { mode: 'readwrite' } as const;
  if ((await d.queryPermission(o)) === 'granted') return true;
  return ask && (await d.requestPermission(o)) === 'granted';
};
export async function pickFolder(): Promise<Dir | null> {
  let dir: Dir;
  try {
    dir = await (window as PickerWindow).showDirectoryPicker!({ id: 'floorplans', mode: 'readwrite' });
  } catch (e) {
    if ((e as DOMException).name === 'AbortError') return null;
    throw e;
  }
  // Choosing TheMansion or Pascal also works: go down to "floor plans" from there
  if (dir.name === FOLDER) return dir;
  const down = async (d: Dir, name: string) => {
    try {
      return (await d.getDirectoryHandle(name)) as Dir;
    } catch {
      return null;
    }
  };
  const pascal = (await down(dir, 'Pascal')) ?? dir;
  const found = await down(pascal, FOLDER);
  if (!found) throw new Error(`"${dir.name}" is not the right folder. Choose ${FOLDER_PATH}, inside TheMansion.`);
  return found;
}
export async function rememberFolder(dir: Dir) {
  try {
    await idb('readwrite', (s) => s.put(dir, 'plans'));
  } catch {
    /* works for this visit only */
  }
}

async function readJson(dir: Dir, file: string): Promise<unknown> {
  try {
    const h = await dir.getFileHandle(file);
    return JSON.parse(await (await h.getFile()).text());
  } catch {
    return null;
  }
}
async function writeJson(dir: Dir, file: string, data: unknown) {
  const h = await dir.getFileHandle(file, { create: true });
  const w = await h.createWritable();
  await w.write(JSON.stringify(data, null, 1));
  await w.close();
}
export async function readFolder(dir: Dir): Promise<LoadedPlan[]> {
  const out: LoadedPlan[] = [];
  for await (const h of dir.values()) {
    if (h.kind !== 'file' || !h.name.endsWith('.json') || h.name === INDEX) continue;
    const plan = await readJson(dir, h.name);
    if (isPlan(plan)) out.push({ file: h.name, plan });
  }
  return out;
}
export const readPlan = async (dir: Dir, file: string) => {
  const p = await readJson(dir, file);
  return isPlan(p) ? p : null;
};
async function writeIndex(dir: Dir) {
  // The published website cannot list a folder, so it reads this list
  await writeJson(dir, INDEX, (await readFolder(dir)).map((x) => x.file).sort());
}
export async function writePlan(dir: Dir, file: string, plan: FloorPlan) {
  await writeJson(dir, file, plan);
  await writeIndex(dir);
}
export async function removePlan(dir: Dir, file: string) {
  await dir.removeEntry(file).catch((e: DOMException) => {
    if (e.name !== 'NotFoundError') throw e;
  });
  await writeIndex(dir);
}
export type PlanFolder = Dir;

// ---- without a folder: the website's own copy, or the one built into the page
export async function readWebsite(): Promise<LoadedPlan[]> {
  try {
    const base = import.meta.env.DEV ? '/floor-plans/' : '../Pascal/floor%20plans/';
    const get = async (f: string) => {
      const r = await fetch(base + encodeURIComponent(f), { cache: 'no-cache' });
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    };
    const files = (await get(INDEX)) as string[];
    const got = await Promise.all(
      files.map(async (file) => ({ file, plan: await get(file).catch(() => null) }))
    );
    const ok = got.filter((x) => isPlan(x.plan)) as LoadedPlan[];
    if (ok.length) return ok;
  } catch {
    /* opened by double click, or offline */
  }
  const built = import.meta.glob('../../../Pascal/floor plans/*.json', { eager: true, import: 'default' });
  return Object.entries(built)
    .filter(([, plan]) => isPlan(plan))
    .map(([k, plan]) => ({ file: decodeURIComponent(k.split('/').pop()!), plan: plan as FloorPlan }));
}

export function download(file: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = file;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
