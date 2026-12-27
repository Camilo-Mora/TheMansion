import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Copy, FileUp, FolderOpen, History, Pencil, Plus, Redo2, Save, Trash2, Undo2,
} from 'lucide-react';
import { PartStudio } from '../components/PartStudio';
import type { ContourLine } from '../components/ContourLayer';
import contourLines from './contours.json';
import { FLOOR_BLUEPRINTS } from '../engine/floorObjects';
import { loadCustomBlueprints, saveCustomBlueprints } from '../engine/aiObjectBuilder';
import {
  addWall, deleteItems, duplicateItems, moveItems, moveNode, newId, resizeWall,
} from '../engine/partMutations';
import type { CustomObjectBlueprint, PartObject, PartOpening, PartProject } from '../types/partStudio';
import {
  FOLDER_PATH, canUseFolder, download, fileNameFor, folderReady, isPlan, pickFolder, readFolder, readPlan,
  readWebsite, rememberFolder, rememberedFolder, removePlan, writePlan,
  type FloorKind, type FloorPlan, type LoadedPlan, type PlanFolder,
} from './planFiles';

/** saved = the content of the file this plan came from, and fileSavedAt its date; '' for a plan never saved */
interface Item extends LoadedPlan {
  saved: string;
  fileSavedAt?: string;
}
const FLOORS: Array<[FloorKind, string]> = [
  ['upper', 'Upper floor'], ['lower', 'Lower floor'], ['garage', 'Garage'], ['bbq', 'BBQ area'], ['pool', 'Pool'], ['other', 'Other'],
];
const DRAFTS = 'mansion-floorplan-drafts-v1';
const LAST = 'mansion-floorplan-open';
const CONTOURS = 'mansion-floorplan-contours';
const text = (p: FloorPlan) => JSON.stringify({ ...p, savedAt: '', blueprints: undefined });
const isDirty = (i: Item) => text(i.plan) !== i.saved;
const toItem = (x: LoadedPlan): Item => ({ ...x, saved: text(x.plan), fileSavedAt: x.plan.savedAt });
const store = {
  get(k: string): string | null {
    try { return localStorage.getItem(k); } catch { return null; }
  },
  set(k: string, v: string) {
    try { localStorage.setItem(k, v); } catch { /* private mode or full */ }
  },
};

/** Files first, then any unsaved work this browser kept on top of them. */
function withDrafts(items: Item[]): Item[] {
  let drafts: Item[] = [];
  try {
    const d = JSON.parse(store.get(DRAFTS) ?? '[]');
    if (Array.isArray(d)) drafts = d.filter((x) => isPlan(x?.plan) && typeof x.file === 'string');
  } catch { /* ignore a damaged draft */ }
  return mergeUnsaved(items, drafts);
}
function mergeUnsaved(files: Item[], unsaved: Item[]): Item[] {
  const out = [...files];
  for (const d of unsaved) {
    const i = out.findIndex((x) => x.plan.id === d.plan.id);
    if (i < 0) out.push({ ...d, saved: '' });
    // keep the draft's own savedAt, so that Save can notice a newer file
    else out[i] = { ...d, file: out[i].file, saved: out[i].saved, fileSavedAt: out[i].fileSavedAt };
  }
  return out;
}

export default function FloorPlanner() {
  const [items, setItems] = useState<Item[]>([]);
  const [openId, setOpenId] = useState('');
  const [dir, setDir] = useState<PlanFolder | null>(null);
  const [linked, setLinked] = useState(false);
  const [note, setNote] = useState('');
  const [traceId, setTraceId] = useState('');
  const [contours, setContours] = useState(() => store.get(CONTOURS) === '1');
  const [custom, setCustom] = useState<CustomObjectBlueprint[]>([]);
  const [hist, setHist] = useState<Record<string, { back: FloorPlan[]; fwd: FloorPlan[] }>>({});
  const lastEdit = useRef({ key: '', at: 0 });
  const fileInput = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState(false);

  const show = useCallback((unsorted: Item[]) => {
    const list = [...unsorted].sort((a, b) => a.file.localeCompare(b.file));
    setItems(list);
    setOpenId((cur) => {
      if (list.some((x) => x.plan.id === cur)) return cur;
      const last = store.get(LAST);
      return (list.find((x) => x.plan.id === last) ??
        list.find((x) => x.plan.floor === 'upper') ?? list[0])?.plan.id ?? '';
    });
  }, []);

  useEffect(() => {
    let off = false;
    (async () => {
      const d = canUseFolder() ? await rememberedFolder() : null;
      const ready = d ? await folderReady(d, false).catch(() => false) : false;
      let files: LoadedPlan[] = [];
      if (d && ready) files = await readFolder(d).catch(() => []);
      if (!files.length) files = await readWebsite();
      if (off) return;
      setDir(d);
      setLinked(ready);
      show(withDrafts(files.map(toItem)));
      setLoaded(true);
      // Objects made with AI in the mountain app are available here too
      const lib = await fetch('../3d/custom-objects.json')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('none'))))
        .then((x) => (Array.isArray(x) ? (x as CustomObjectBlueprint[]) : []))
        .catch(() => (import.meta.env.DEV ? loadCustomBlueprints() : []));
      if (!off) setCustom(lib);
    })();
    return () => { off = true; };
  }, [show]);

  // Unsaved work survives closing the tab
  useEffect(() => {
    if (loaded) store.set(DRAFTS, JSON.stringify(items.filter(isDirty)));
  }, [items, loaded]);
  useEffect(() => { if (openId) store.set(LAST, openId); }, [openId]);

  const cur = items.find((x) => x.plan.id === openId);
  const blueprints = useMemo(() => {
    const m = new Map<string, CustomObjectBlueprint>();
    for (const b of [...items.flatMap((i) => i.plan.blueprints ?? []), ...custom, ...FLOOR_BLUEPRINTS]) m.set(b.id, b);
    return [...m.values()];
  }, [items, custom]);

  const setPlan = (id: string, fn: (p: FloorPlan) => FloorPlan) =>
    setItems((l) => l.map((x) => (x.plan.id === id ? { ...x, plan: fn(x.plan) } : x)));

  /** key: repeated edits with the same key (a drag, typing) become one undo step */
  const edit = (fn: (p: PartProject) => PartProject, key = '') => {
    if (!cur) return;
    const now = Date.now();
    const same = key !== '' && key === lastEdit.current.key &&
      (key.startsWith('drag-') || now - lastEdit.current.at < 900);
    lastEdit.current = { key, at: now };
    const before = cur.plan;
    if (!same) {
      setHist((h) => ({
        ...h, [before.id]: { back: [...(h[before.id]?.back ?? []), before].slice(-80), fwd: [] },
      }));
    }
    setPlan(before.id, (p) => fn(p) as FloorPlan);
  };
  const step = useCallback((redo: boolean) => {
    if (!cur) return;
    const h = hist[cur.plan.id];
    const from = redo ? h?.fwd : h?.back;
    if (!h || !from?.length) return;
    const target = from[from.length - 1];
    lastEdit.current = { key: '', at: 0 };
    setHist({
      ...hist,
      [cur.plan.id]: redo
        ? { back: [...h.back, cur.plan], fwd: h.fwd.slice(0, -1) }
        : { back: h.back.slice(0, -1), fwd: [...h.fwd, cur.plan] },
    });
    // savedAt is about the file, not about the drawing
    setPlan(cur.plan.id, (p) => ({ ...target, savedAt: p.savedAt, name: p.name, floor: p.floor }));
  }, [cur, hist]);

  /** Drops every change since the last save, as one step that Undo can bring back */
  const revert = () => {
    if (!cur || cur.saved === '' || !isDirty(cur)) return;
    if (!window.confirm(`Go back to the last saved version of "${cur.plan.name}"?\n\nThis removes all the changes you made since then. Undo brings them back.`)) return;
    const before = cur.plan;
    lastEdit.current = { key: '', at: 0 };
    setHist((h) => ({
      ...h, [before.id]: { back: [...(h[before.id]?.back ?? []), before].slice(-80), fwd: [] },
    }));
    const file = JSON.parse(cur.saved) as FloorPlan;
    setPlan(before.id, (p) => ({ ...file, savedAt: cur.fileSavedAt ?? p.savedAt, blueprints: p.blueprints }));
    setNote(`"${file.name}" is back to the last saved version.`);
  };

  const link = async (): Promise<PlanFolder | null> => {
    let d = dir;
    if (!d || !(await folderReady(d, true).catch(() => false))) d = await pickFolder();
    if (!d) return null;
    let files = await readFolder(d);
    if (!files.length) {
      // An empty or wrong folder: ask, because from now on this folder is what the page shows
      if (!window.confirm(`There are no floor plans in "${d.name}" yet. Use this folder and copy the current plans into it?`)) return null;
      for (const i of items.filter((x) => x.saved !== '' && !isDirty(x))) await writePlan(d, i.file, i.plan);
      files = await readFolder(d);
    }
    await rememberFolder(d);
    setDir(d);
    setLinked(true);
    const kept = items.filter((x) => isDirty(x) || !files.some((f) => f.plan.id === x.plan.id));
    show(mergeUnsaved(files.map(toItem), kept));
    return d;
  };

  const save = async () => {
    if (!cur) return;
    const used = new Set(cur.plan.objects.map((o) => o.kind as string));
    const own = new Set(FLOOR_BLUEPRINTS.map((b) => b.id));
    const extra = blueprints.filter((b) => used.has(b.id) && !own.has(b.id));
    const plan: FloorPlan = {
      ...cur.plan, savedAt: new Date().toISOString(), blueprints: extra.length ? extra : undefined,
    };
    const file = cur.file;
    const done = () =>
      setItems((l) => l.map((x) => (x.plan.id === plan.id
        ? { file, saved: text(plan), fileSavedAt: plan.savedAt, plan: { ...x.plan, savedAt: plan.savedAt, blueprints: plan.blueprints } } : x)));
    try {
      if (!canUseFolder()) {
        download(file, plan);
        done();
        setNote(`Downloaded "${file}". Put it in ${FOLDER_PATH}.` +
          (cur.saved === '' ? ` It is new, so add its name to index.json there too.` : ''));
        return;
      }
      const d = linked ? dir : await link();
      if (!d) return;
      if (!(await folderReady(d, true))) return setNote('Not saved: the browser has no permission for the folder.');
      const there = await readPlan(d, file);
      if (there && there.id !== plan.id) {
        return setNote(`Not saved: "${file}" already belongs to another plan. Rename this one.`);
      }
      if (there && there.savedAt > cur.plan.savedAt &&
        !window.confirm(`"${file}" was changed somewhere else after you opened it. Replace it with your version?`)) return;
      await writePlan(d, file, plan);
      done();
      setNote(`Saved in ${d.name}: ${file}`);
    } catch (e) {
      setNote(`Not saved: ${(e as Error).message}`);
    }
  };
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; });

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 's') { e.preventDefault(); void saveRef.current(); return; }
      const t = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA)$/.test(t.tagName)) return;
      if (k === 'z') { e.preventDefault(); step(e.shiftKey); }
      if (k === 'y') { e.preventDefault(); step(true); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [step]);

  const add = (plan: FloorPlan) => {
    const file = fileNameFor(plan.name, items.map((x) => x.file));
    setItems((l) => [...l, { file, plan, saved: '' }]);
    setOpenId(plan.id);
  };
  const create = (floor: FloorKind) => {
    const name = window.prompt('Name of the new plan:', 'New plan')?.trim();
    if (!name) return;
    const ctx = items.find((x) => x.plan.floor === floor)?.plan.context;
    add({
      format: 'mansion-floorplan', version: 1, id: newId('plan'), name, floor, savedAt: '',
      walls: [], openings: [], objects: [], context: ctx,
    });
  };
  const copyPlan = (i: Item) => {
    const name = window.prompt('Name of the copy:', `${i.plan.name} copy`)?.trim();
    if (name) add({ ...structuredClone(i.plan), id: newId('plan'), name, savedAt: '' });
  };
  const rename = (i: Item) => {
    const name = window.prompt('Name of the plan:', i.plan.name)?.trim();
    if (!name || name === i.plan.name) return;
    // A plan already in the folder keeps its file; a new one follows its name
    setItems((l) => l.map((x) => (x.plan.id !== i.plan.id ? x : {
      ...x, plan: { ...x.plan, name },
      file: x.saved === '' ? fileNameFor(name, l.filter((y) => y !== x).map((y) => y.file)) : x.file,
    })));
  };
  const remove = async (i: Item) => {
    const onDisk = i.saved !== '';
    if (onDisk && !linked) return setNote('Connect the folder first, then delete.');
    if (!window.confirm(`Delete "${i.plan.name}"?` + (onDisk ? ` This also deletes the file ${i.file}.` : ''))) return;
    try {
      if (onDisk && dir) await removePlan(dir, i.file);
      const rest = items.filter((x) => x !== i);
      setItems(rest);
      if (openId === i.plan.id) setOpenId(rest[0]?.plan.id ?? '');
      setNote(`Deleted "${i.plan.name}".`);
    } catch (e) {
      setNote(`Not deleted: ${(e as Error).message}`);
    }
  };
  const load = async (f: File) => {
    try {
      const p = JSON.parse(await f.text());
      if (!isPlan(p)) throw new Error('this is not a floor plan file');
      if (items.some((x) => x.plan.id === p.id)) {
        add({ ...p, id: newId('plan'), name: `${p.name} (loaded)`, savedAt: '' });
      } else add(p);
      setNote(`Opened "${f.name}". Press Save to keep it.`);
    } catch (e) {
      setNote(`Could not open "${f.name}": ${(e as Error).message}`);
    }
  };

  const h = cur && hist[cur.plan.id];
  const patch = <T extends { id: string }>(l: T[], id: string, p: Partial<T>) =>
    l.map((o) => (o.id === id ? { ...o, ...p } : o));

  return (
    <div className="fp-page">
      <nav className="fp-side" aria-label="Floor plans">
        <div className="fp-links">
          <a className="fp-back" href="../index.html"><ArrowLeft size={14} /> Main page</a>
          <a className="fp-back" href="../Pascal/index.html">3D mountain</a>
        </div>
        <h1>Floor plans</h1>
        <div className="fp-tree">
          {FLOORS.map(([floor, label]) => {
            const list = items.filter((x) => (x.plan.floor ?? 'other') === floor);
            if (floor === 'other' && !list.length) return null;
            return (
              <section key={floor}>
                <header>
                  <h2>{label}</h2>
                  <button type="button" title={`New plan: ${label}`} aria-label={`New plan: ${label}`} onClick={() => create(floor)}><Plus size={14} /></button>
                </header>
                {list.map((i) => (
                  <div key={i.plan.id} className={`fp-row ${i.plan.id === openId ? 'on' : ''}`}>
                    <button type="button" className="fp-name" aria-current={i.plan.id === openId} onClick={() => { setOpenId(i.plan.id); setNote(''); }}>
                      {i.plan.name}{isDirty(i) && <i title="Not saved yet"> •</i>}
                    </button>
                    {i.plan.id === openId && (
                      <span className="fp-acts">
                        <button type="button" title="Duplicate" aria-label="Duplicate" onClick={() => copyPlan(i)}><Copy size={13} /></button>
                        <button type="button" title="Rename" aria-label="Rename" onClick={() => rename(i)}><Pencil size={13} /></button>
                        <button type="button" title="Delete" aria-label="Delete" onClick={() => void remove(i)}><Trash2 size={13} /></button>
                      </span>
                    )}
                  </div>
                ))}
              </section>
            );
          })}
        </div>
        <label className="fp-trace">
          Show another floor as a guide
          <select value={traceId} onChange={(e) => setTraceId(e.target.value)}>
            <option value="">None</option>
            {items.filter((x) => x.plan.id !== openId).map((x) => (
              <option key={x.plan.id} value={x.plan.id}>
                {FLOORS.find(([f]) => f === x.plan.floor)?.[1] ?? 'Other'}: {x.plan.name}
              </option>
            ))}
          </select>
        </label>
        <label className="fp-check">
          <input type="checkbox" checked={contours} onChange={(e) => {
            setContours(e.target.checked);
            store.set(CONTOURS, e.target.checked ? '1' : '');
          }} />
          Show the mountain levels
        </label>
        <div className="fp-foot">
          <div className="fp-undo">
            <button type="button" disabled={!h?.back.length} onClick={() => step(false)}><Undo2 size={14} /> Undo</button>
            <button type="button" disabled={!h?.fwd.length} onClick={() => step(true)}><Redo2 size={14} /> Redo</button>
          </div>
          <button type="button" disabled={!cur || cur.saved === '' || !isDirty(cur)} onClick={revert}
            title="Remove all the changes made since the last save">
            <History size={14} /> Back to last saved
          </button>
          <button type="button" className="fp-save" disabled={!cur} onClick={() => void save()}>
            <Save size={15} /> {cur && isDirty(cur) ? 'Save changes' : 'Save'}
          </button>
          <div className="fp-undo">
            {canUseFolder() && (
              <button type="button" onClick={() => void link().catch((e: Error) => setNote(e.message))}>
                <FolderOpen size={14} /> {linked ? 'Reload folder' : 'Connect folder'}
              </button>
            )}
            <button type="button" onClick={() => fileInput.current?.click()}><FileUp size={14} /> Open file</button>
          </div>
          <input ref={fileInput} type="file" accept=".json" hidden onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void load(f);
          }} />
          <p role="status">
            {note || (linked ? `Saving into: ${dir?.name}`
              : canUseFolder() ? `The first time you save, choose ${FOLDER_PATH}.`
              : 'This browser cannot save into a folder. Save downloads the file. Chrome and Edge save directly.')}
          </p>
        </div>
      </nav>
      <main className="fp-stage">
        {cur ? (
          <PartStudio
            key={cur.plan.id}
            embedded
            contours={contours ? (contourLines as ContourLine[]) : undefined}
            traceWalls={items.find((x) => x.plan.id === traceId)?.plan.walls}
            projects={[cur.plan]}
            activeProjectId={cur.plan.id}
            onSelectProject={() => {}}
            onAddProject={() => {}}
            onBackToMountain={() => {}}
            onAddWall={(w, a, b) => edit((p) => addWall(p, w, a, b))}
            onAddOpening={(o) => {
              const id = newId('po');
              edit((p) => ({ ...p, openings: [...p.openings, { ...o, id }] }));
              return id;
            }}
            onUpdateOpening={(id, q: Partial<PartOpening>) =>
              edit((p) => ({ ...p, openings: patch(p.openings, id, q) }), `op-${id}`)}
            onDuplicateOpening={(id) => {
              const o = cur.plan.openings.find((x) => x.id === id);
              if (!o) return null;
              const nid = newId('po');
              const offsetT = o.offsetT + 0.15 <= 0.9 ? o.offsetT + 0.15 : Math.max(0.1, o.offsetT - 0.15);
              edit((p) => ({ ...p, openings: [...p.openings, { ...o, id: nid, offsetT }] }));
              return nid;
            }}
            onAddObject={(o) => {
              const id = newId('pobj');
              edit((p) => ({ ...p, objects: [...p.objects, { ...o, id }] }));
              return id;
            }}
            onMoveObject={(id, u, v) => edit((p) => ({ ...p, objects: patch(p.objects, id, { u, v }) }), `mv-${id}`)}
            onUpdateObject={(id, q: Partial<PartObject>) =>
              edit((p) => ({ ...p, objects: patch(p.objects, id, q) }), `ob-${id}`)}
            onRotateObject={(id) => edit((p) => ({
              ...p, objects: p.objects.map((o) => (o.id === id ? { ...o, rotationDeg: (o.rotationDeg + 45) % 360 } : o)),
            }))}
            customBlueprints={blueprints}
            onSaveCustomBlueprint={(b) => {
              const next = [...custom.filter((x) => x.id !== b.id), b];
              setCustom(next);
              void saveCustomBlueprints(next);
            }}
            onUpdateWall={(id, q) => edit((p) => ({ ...p, walls: p.walls.map((w) => (w.id === id ? { ...w, ...q } : w)) }), 'curve' in q && q.curve ? `cv-${id}-${q.curve.length}` : '')}
            onDragWalls={(walls, key) => edit((p) => ({ ...p, walls }), key)}
            onEditPlan={(q, key) => edit((p) => ({ ...p, walls: q.walls, openings: q.openings, objects: q.objects }), key)}
            onResizeWall={(id, cm) => edit((p) => resizeWall(p, id, cm), `rs-${id}`)}
            onMoveWallNode={(a, b) => edit((p) => moveNode(p, a, b), 'node')}
            onMoveItems={(ids, du, dv) => edit((p) => moveItems(p, ids, du, dv), 'group')}
            onDuplicateItems={(ids) => {
              const r = duplicateItems(cur.plan, ids);
              edit(() => r.plan);
              return r.ids;
            }}
            onDeleteItem={(id) => edit((p) => deleteItems(p, [id]))}
            onDeleteItems={(ids) => edit((p) => deleteItems(p, ids))}
          />
        ) : (
          <p className="fp-empty">{loaded ? 'No plans yet. Use + to start one.' : 'Loading plans…'}</p>
        )}
      </main>
    </div>
  );
}
