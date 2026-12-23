import type { Point2D } from '../types/cad';
import type { PartOpening, PartProject, PartWall } from '../types/partStudio';

// Pure editing steps for one floor plan. They follow the same rules as the Part
// Studio in App.tsx, without depending on the mountain project.
let seq = 0;
export const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}${(seq++).toString(36)}`;

const clampT = (t: number) => Math.max(0.02, Math.min(0.98, t));

function splitWall(p: PartProject, wallId: string, pt: Point2D): PartProject {
  const w = p.walls.find((x) => x.id === wallId);
  if (!w) return p;
  const dx = w.b.u - w.a.u;
  const dv = w.b.v - w.a.v;
  const lenSq = dx * dx + dv * dv;
  if (lenSq < 1e-6) return p;
  const t = ((pt.u - w.a.u) * dx + (pt.v - w.a.v) * dv) / lenSq;
  if (t <= 0.02 || t >= 0.98) return p;
  const w1: PartWall = { ...w, id: newId('pw'), b: { ...pt } };
  const w2: PartWall = { ...w, id: newId('pw'), a: { ...pt } };
  return {
    ...p,
    walls: p.walls.flatMap((x) => (x.id === wallId ? [w1, w2] : [x])),
    openings: p.openings.map((o) =>
      o.wallId !== wallId
        ? o
        : o.offsetT < t
        ? { ...o, wallId: w1.id, offsetT: clampT(o.offsetT / t) }
        : { ...o, wallId: w2.id, offsetT: clampT((o.offsetT - t) / (1 - t)) }
    ),
  };
}

const wallAt = (p: PartProject, pt: Point2D) =>
  p.walls.find((w) => {
    const dx = w.b.u - w.a.u;
    const dv = w.b.v - w.a.v;
    const lenSq = dx * dx + dv * dv;
    if (lenSq < 1e-6) return false;
    const t = ((pt.u - w.a.u) * dx + (pt.v - w.a.v) * dv) / lenSq;
    return (
      t > 0.02 && t < 0.98 &&
      Math.hypot(pt.u - w.a.u - dx * t, pt.v - w.a.v - dv * t) < 0.05
    );
  });

export function addWall(
  p: PartProject,
  wall: Omit<PartWall, 'id'>,
  s1?: { wallId: string; pt: Point2D },
  s2?: { wallId: string; pt: Point2D }
): PartProject {
  let q = s1 ? splitWall(p, s1.wallId, s1.pt) : p;
  if (s2) {
    const target = q.walls.some((w) => w.id === s2.wallId) ? s2.wallId : wallAt(q, s2.pt)?.id;
    if (target) q = splitWall(q, target, s2.pt);
  }
  return { ...q, walls: [...q.walls, { ...wall, id: newId('pw') }] };
}

export function deleteItems(p: PartProject, ids: string[]): PartProject {
  const s = new Set(ids);
  return {
    ...p,
    walls: p.walls.filter((w) => !s.has(w.id)),
    openings: p.openings.filter((o) => !s.has(o.id) && !s.has(o.wallId)),
    objects: p.objects.filter((o) => !s.has(o.id)),
  };
}

export function moveItems(p: PartProject, ids: string[], du: number, dv: number): PartProject {
  const s = new Set(ids);
  const mv = (q: Point2D) => ({ u: q.u + du, v: q.v + dv });
  return {
    ...p,
    walls: p.walls.map((w) => (s.has(w.id) ? { ...w, a: mv(w.a), b: mv(w.b) } : w)),
    objects: p.objects.map((o) => (s.has(o.id) ? { ...o, u: o.u + du, v: o.v + dv } : o)),
  };
}

export function duplicateItems(p: PartProject, ids: string[]): { plan: PartProject; ids: string[] } {
  const s = new Set(ids);
  const map = new Map<string, string>();
  const mv = (q: Point2D) => ({ u: q.u + 1.5, v: q.v - 1.5 });
  const walls = p.walls.filter((w) => s.has(w.id)).map((w) => {
    const id = newId('pw');
    map.set(w.id, id);
    return { ...w, id, a: mv(w.a), b: mv(w.b) };
  });
  const openings: PartOpening[] = p.openings
    .filter((o) => map.has(o.wallId))
    .map((o) => ({ ...o, id: newId('po'), wallId: map.get(o.wallId)! }));
  const objects = p.objects
    .filter((o) => s.has(o.id))
    .map((o) => ({ ...o, id: newId('pobj'), u: o.u + 1.5, v: o.v - 1.5 }));
  return {
    plan: {
      ...p,
      walls: [...p.walls, ...walls],
      openings: [...p.openings, ...openings],
      objects: [...p.objects, ...objects],
    },
    ids: [...walls.map((w) => w.id), ...objects.map((o) => o.id)],
  };
}

export function resizeWall(p: PartProject, id: string, lengthCm: number): PartProject {
  const w = p.walls.find((x) => x.id === id);
  if (!w) return p;
  const dx = w.b.u - w.a.u;
  const dv = w.b.v - w.a.v;
  const k = Math.max(0.2, lengthCm / 100) / (Math.hypot(dx, dv) || 1);
  const r = (n: number) => Math.round(n * 100) / 100;
  // Walls that share the moving corner follow it, so the room stays closed
  return moveNode(p, w.b, { u: r(w.a.u + dx * k), v: r(w.a.v + dv * k) });
}

export function moveNode(p: PartProject, from: Point2D, to: Point2D): PartProject {
  const hit = (q: Point2D) => Math.abs(q.u - from.u) < 0.02 && Math.abs(q.v - from.v) < 0.02;
  return {
    ...p,
    walls: p.walls.map((w) => ({
      ...w,
      a: hit(w.a) ? { ...to } : w.a,
      b: hit(w.b) ? { ...to } : w.b,
    })),
  };
}
