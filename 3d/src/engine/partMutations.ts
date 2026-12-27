import type { Point2D } from '../types/cad';
import type { PartOpening, PartProject, PartWall } from '../types/partStudio';
import { nearestOnWall, wallLength, wallPiece, withEnds } from './wallCurve';

// Pure editing steps for one floor plan. They follow the same rules as the Part
// Studio in App.tsx, without depending on the mountain project.
let seq = 0;
export const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}${(seq++).toString(36)}`;

const clampT = (t: number) => Math.max(0.02, Math.min(0.98, t));

function splitWall(p: PartProject, wallId: string, pt: Point2D): PartProject {
  const w = p.walls.find((x) => x.id === wallId);
  if (!w || wallLength(w) < 1e-3) return p;
  const { t } = nearestOnWall(pt, w);
  if (t <= 0.02 || t >= 0.98) return p;
  const w1: PartWall = { ...w, ...wallPiece(w, 0, t), id: newId('pw'), b: { ...pt } };
  const w2: PartWall = { ...w, ...wallPiece(w, t, 1), id: newId('pw'), a: { ...pt } };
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
    const n = nearestOnWall(pt, w);
    return n.t > 0.02 && n.t < 0.98 && n.dist < 0.05;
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
    walls: p.walls.map((w) => (s.has(w.id) ? { ...w, a: mv(w.a), b: mv(w.b), curve: w.curve?.map(mv) } : w)),
    objects: p.objects.map((o) => (s.has(o.id) ? { ...o, u: o.u + du, v: o.v + dv } : o)),
  };
}

/** A turn around a centre (degrees, anticlockwise), or a mirror: h swaps left and right, v swaps top and bottom */
export type ItemTurn = { centre: Point2D } & ({ deg: number } | { flip: 'h' | 'v' });

/** Turns or mirrors only the given walls and objects. Doors and windows go with their wall. */
export function turnItems(p: PartProject, ids: string[], turn: ItemTurn): PartProject {
  const s = new Set(ids);
  const { centre: c } = turn;
  const r = (n: number) => Math.round(n * 1e4) / 1e4;
  const flip = 'flip' in turn ? turn.flip : null;
  const deg = 'deg' in turn ? turn.deg : 0;
  const cos = Math.cos((deg * Math.PI) / 180);
  const sin = Math.sin((deg * Math.PI) / 180);
  const at = (q: Point2D): Point2D => {
    const x = q.u - c.u;
    const y = q.v - c.v;
    if (flip) return { u: flip === 'h' ? r(c.u - x) : q.u, v: flip === 'v' ? r(c.v - y) : q.v };
    return { u: r(c.u + x * cos - y * sin), v: r(c.v + x * sin + y * cos) };
  };
  const heading = (d: number) =>
    (((flip === 'h' ? -d : flip === 'v' ? 180 - d : Math.round((d + deg) * 10) / 10) % 360) + 360) % 360;
  return {
    ...p,
    walls: p.walls.map((w) => (s.has(w.id) ? { ...w, a: at(w.a), b: at(w.b), curve: w.curve?.map(at) } : w)),
    // In a mirror, a door opens to the other side of its wall
    openings: flip
      ? p.openings.map((o) => (o.kind === 'door' && s.has(o.wallId) ? { ...o, flipSide: o.flipSide ? undefined : true } : o))
      : p.openings,
    objects: p.objects.map((o) =>
      s.has(o.id) ? { ...o, ...at(o), rotationDeg: o.kind === 'RoomLabel' ? o.rotationDeg : heading(o.rotationDeg) } : o
    ),
  };
}

export function duplicateItems(p: PartProject, ids: string[]): { plan: PartProject; ids: string[] } {
  const s = new Set(ids);
  const map = new Map<string, string>();
  const mv = (q: Point2D) => ({ u: q.u + 1.5, v: q.v - 1.5 });
  const walls = p.walls.filter((w) => s.has(w.id)).map((w) => {
    const id = newId('pw');
    map.set(w.id, id);
    return { ...w, id, a: mv(w.a), b: mv(w.b), curve: w.curve?.map(mv) };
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
  const k = Math.max(0.2, lengthCm / 100) / (wallLength(w) || 1);
  const r = (n: number) => Math.round(n * 100) / 100;
  // Walls that share the moving corner follow it, so the room stays closed
  return moveNode(p, w.b, { u: r(w.a.u + dx * k), v: r(w.a.v + dv * k) });
}

export function moveNode(p: PartProject, from: Point2D, to: Point2D): PartProject {
  const hit = (q: Point2D) => Math.abs(q.u - from.u) < 0.02 && Math.abs(q.v - from.v) < 0.02;
  return {
    ...p,
    walls: p.walls.map((w) =>
      hit(w.a) || hit(w.b) ? withEnds(w, hit(w.a) ? { ...to } : w.a, hit(w.b) ? { ...to } : w.b) : w
    ),
  };
}

/**
 * Makes a wall exactly horizontal or vertical. Joined walls follow.
 * A wall that is only a little off keeps its place and straightens; one that points
 * elsewhere turns around one end and keeps its length.
 */
export function levelWall(p: PartProject, id: string, axis: 'h' | 'v'): PartProject {
  const w = p.walls.find((x) => x.id === id);
  if (!w) return p;
  const same = (q: Point2D, r: Point2D) => Math.abs(q.u - r.u) < 0.02 && Math.abs(q.v - r.v) < 0.02;
  const [along, across] = axis === 'h' ? (['u', 'v'] as const) : (['v', 'u'] as const);
  const L = Math.hypot(w.b.u - w.a.u, w.b.v - w.a.v);
  if (L < 0.01) return p;
  const reach = w.b[along] - w.a[along];
  const straighten = Math.abs(reach) >= L * 0.85;
  // Pieces of one straight wall are straightened together
  const nodes = [w.a, w.b];
  const run = new Set([id]);
  for (let grew = straighten && !w.curve?.length; grew; ) {
    grew = false;
    for (const x of p.walls) {
      if (run.has(x.id) || x.curve?.length) continue;
      const ha = nodes.some((q) => same(q, x.a));
      const hb = nodes.some((q) => same(q, x.b));
      const l = Math.hypot(x.b.u - x.a.u, x.b.v - x.a.v) || 1;
      const cross = ((x.b.u - x.a.u) * (w.b.v - w.a.v) - (x.b.v - x.a.v) * (w.b.u - w.a.u)) / (l * L);
      if ((!ha && !hb) || Math.abs(cross) > 0.05) continue;
      run.add(x.id);
      if (!hb) nodes.push(x.b);
      if (!ha) nodes.push(x.a);
      grew = true;
    }
  }
  // The end with more walls joined to it stays where it is
  const joined = (q: Point2D) => p.walls.filter((x) => !run.has(x.id) && (same(x.a, q) || same(x.b, q))).length;
  const keep = joined(w.b) > joined(w.a) ? w.b : w.a;
  // If a piece is already level, the others go to its line (the longest one wins)
  let line = keep[across];
  let best = 0;
  for (const x of p.walls) {
    const l = Math.hypot(x.b.u - x.a.u, x.b.v - x.a.v);
    if (x.id !== id && run.has(x.id) && l > best && Math.abs(x.a[across] - x.b[across]) < 1e-3) {
      best = l;
      line = x.a[across];
    }
  }
  const cm = (n: number) => Math.round(n * 100) / 100;
  const to = (q: Point2D): Point2D => {
    if (!nodes.some((n) => same(n, q))) return q;
    if (straighten) return q[across] === line ? q : { ...q, [across]: line };
    if (same(q, keep)) return q;
    const sign = (reach || 1) * (keep === w.a ? 1 : -1) < 0 ? -1 : 1;
    return { ...q, [across]: keep[across], [along]: cm(keep[along] + sign * L) };
  };
  const walls = p.walls.map((x) => {
    const a = to(x.a);
    const b = to(x.b);
    return a === x.a && b === x.b ? x : withEnds(x, a, b);
  });
  return walls.some((x) => Math.hypot(x.b.u - x.a.u, x.b.v - x.a.v) < 0.05) ? p : { ...p, walls };
}
