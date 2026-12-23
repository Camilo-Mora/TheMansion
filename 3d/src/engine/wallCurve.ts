import type { Point2D } from '../types/cad';
import type { PartOpening, PartProject, PartWall } from '../types/partStudio';

// A wall may carry `curve`: points it passes through between its two ends.
// One point gives an arc of a circle, more points give a smooth free curve.

const dist = (p: Point2D, q: Point2D) => Math.hypot(p.u - q.u, p.v - q.v);
const mix = (p: Point2D, q: Point2D, t: number): Point2D => ({
  u: p.u + (q.u - p.u) * t,
  v: p.v + (q.v - p.v) * t,
});
export const isCurved = (w: PartWall) => !!w.curve?.length;

function arc(a: Point2D, m: Point2D, b: Point2D): Point2D[] {
  const d = 2 * (a.u * (m.v - b.v) + m.u * (b.v - a.v) + b.u * (a.v - m.v));
  if (Math.abs(d) < 1e-3 * dist(a, b)) return [a, m, b];
  const A = a.u * a.u + a.v * a.v;
  const M = m.u * m.u + m.v * m.v;
  const B = b.u * b.u + b.v * b.v;
  const c = {
    u: (A * (m.v - b.v) + M * (b.v - a.v) + B * (a.v - m.v)) / d,
    v: (A * (b.u - m.u) + M * (a.u - b.u) + B * (m.u - a.u)) / d,
  };
  const r = dist(a, c);
  const ang = (p: Point2D) => Math.atan2(p.v - c.v, p.u - c.u);
  const turn = (x: number) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const a0 = ang(a);
  let sweep = turn(ang(b) - a0);
  if (turn(ang(m) - a0) > sweep) sweep -= 2 * Math.PI;
  const n = Math.max(6, Math.min(96, Math.ceil(Math.max((Math.abs(sweep) * r) / 0.35, Math.abs(sweep) / 0.12))));
  return Array.from({ length: n + 1 }, (_, i) =>
    i === 0 ? a : i === n ? b
      : { u: c.u + r * Math.cos(a0 + (sweep * i) / n), v: c.v + r * Math.sin(a0 + (sweep * i) / n) });
}

/** Natural cubic spline through the points, spaced by the distance between them */
function spline(p: Point2D[]): Point2D[] {
  const n = p.length - 1;
  const h = p.slice(1).map((q, i) => Math.max(1e-3, dist(p[i], q)));
  const second = (y: number[]) => {
    const M = new Array<number>(n + 1).fill(0);
    const c = new Array<number>(n + 1).fill(0);
    const d = new Array<number>(n + 1).fill(0);
    for (let i = 1; i < n; i++) {
      const k = 2 * (h[i - 1] + h[i]) - h[i - 1] * c[i - 1];
      c[i] = h[i] / k;
      d[i] = (6 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1]) - h[i - 1] * d[i - 1]) / k;
    }
    for (let i = n - 1; i > 0; i--) M[i] = d[i] - c[i] * M[i + 1];
    return M;
  };
  const us = p.map((q) => q.u);
  const vs = p.map((q) => q.v);
  const Mu = second(us);
  const Mv = second(vs);
  const at = (y: number[], M: number[], i: number, s: number) => {
    const q = 1 - s;
    return q * y[i] + s * y[i + 1] + ((h[i] * h[i]) / 6) * ((q ** 3 - q) * M[i] + (s ** 3 - s) * M[i + 1]);
  };
  const out: Point2D[] = [p[0]];
  for (let i = 0; i < n; i++) {
    const m = Math.max(5, Math.min(48, Math.ceil(h[i] / 0.35)));
    for (let k = 1; k < m; k++) out.push({ u: at(us, Mu, i, k / m), v: at(vs, Mv, i, k / m) });
    out.push(p[i + 1]);
  }
  return out;
}

const cache = new WeakMap<PartWall, Point2D[]>();
/** The centre line of a wall as a chain of short straight pieces */
export function wallPath(w: PartWall): Point2D[] {
  if (!w.curve?.length) return [w.a, w.b];
  let p = cache.get(w);
  if (!p) {
    p = w.curve.length === 1 ? arc(w.a, w.curve[0], w.b) : spline([w.a, ...w.curve, w.b]);
    cache.set(w, p);
  }
  return p;
}
export function wallLength(w: PartWall): number {
  const p = wallPath(w);
  let s = 0;
  for (let i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]);
  return s;
}

/** Point and direction at a fraction t (0..1) of the wall's length */
export function pointOnWall(w: PartWall, t: number): Point2D & { du: number; dv: number } {
  const p = wallPath(w);
  let left = Math.max(0, Math.min(1, t)) * wallLength(w);
  for (let i = 1; i < p.length; i++) {
    const L = dist(p[i - 1], p[i]);
    if (left <= L || i === p.length - 1) {
      const q = mix(p[i - 1], p[i], L > 1e-9 ? Math.min(1, left / L) : 0);
      return { ...q, du: (p[i].u - p[i - 1].u) / (L || 1), dv: (p[i].v - p[i - 1].v) / (L || 1) };
    }
    left -= L;
  }
  return { ...w.a, du: 1, dv: 0 };
}

/** Closest place on the wall: t = fraction of its length */
export function nearestOnWall(q: Point2D, w: PartWall): Point2D & { t: number; dist: number } {
  const p = wallPath(w);
  const total = wallLength(w) || 1;
  let best = { ...w.a, t: 0, dist: Infinity };
  let done = 0;
  for (let i = 1; i < p.length; i++) {
    const L = dist(p[i - 1], p[i]);
    if (L < 1e-9) continue;
    const s = Math.max(0, Math.min(1,
      ((q.u - p[i - 1].u) * (p[i].u - p[i - 1].u) + (q.v - p[i - 1].v) * (p[i].v - p[i - 1].v)) / (L * L)));
    const c = mix(p[i - 1], p[i], s);
    const d = dist(q, c);
    if (d < best.dist) best = { ...c, t: (done + s * L) / total, dist: d };
    done += L;
  }
  return best;
}

/** New ends for a wall; its curve turns and stretches with them */
export function withEnds(w: PartWall, a: Point2D, b: Point2D): PartWall {
  if (!w.curve?.length) return { ...w, a, b };
  const ox = w.b.u - w.a.u;
  const oy = w.b.v - w.a.v;
  const k = ox * ox + oy * oy;
  if (k < 1e-6 || dist(a, b) < 1e-3) return { ...w, a, b };
  const nx = b.u - a.u;
  const ny = b.v - a.v;
  const c = (ox * nx + oy * ny) / k;
  const s = (ox * ny - oy * nx) / k;
  return {
    ...w, a, b,
    curve: w.curve.map((p) => {
      const x = p.u - w.a.u;
      const y = p.v - w.a.v;
      return { u: a.u + x * c - y * s, v: a.v + x * s + y * c };
    }),
  };
}

/** The part of the wall between two fractions of its length, still editable as a curve */
export function wallPiece(w: PartWall, t0: number, t1: number): Pick<PartWall, 'a' | 'b' | 'curve'> {
  const at = (t: number) => {
    const { u, v } = pointOnWall(w, t);
    return { u, v };
  };
  const n = (w.curve?.length ?? 0) > 1 ? 3 : 1;
  return {
    a: t0 <= 0 ? w.a : at(t0),
    b: t1 >= 1 ? w.b : at(t1),
    curve: isCurved(w)
      ? Array.from({ length: n }, (_, i) => at(t0 + ((t1 - t0) * (i + 1)) / (n + 1)))
      : undefined,
  };
}

export type CurveShape = 'straight' | 'curve' | 's';
export function shapeWall(w: PartWall, shape: CurveShape): Point2D[] | undefined {
  if (shape === 'straight') return undefined;
  const dx = w.b.u - w.a.u;
  const dy = w.b.v - w.a.v;
  const p = (t: number, side: number) => ({
    u: w.a.u + dx * t - dy * side,
    v: w.a.v + dy * t + dx * side,
  });
  return shape === 'curve' ? [p(0.5, 0.18)] : [p(0.27, 0.1), p(0.73, -0.1)];
}
/** One more dot to drag, in the longest stretch without one */
export function addCurvePoint(w: PartWall): Point2D[] {
  const pts = w.curve ?? [];
  const ts = [0, ...pts.map((p) => nearestOnWall(p, w).t), 1];
  let k = 0;
  for (let i = 1; i < ts.length - 1; i++) if (ts[i + 1] - ts[i] > ts[k + 1] - ts[k]) k = i;
  const { u, v } = pointOnWall(w, (ts[k] + ts[k + 1]) / 2);
  return [...pts.slice(0, k), { u, v }, ...pts.slice(k)];
}

/**
 * The same plan with straight walls only, for the 3D model and for finding rooms.
 * A piece of a curved wall is called "<wall id>~<number>". A door or window gets
 * one straight piece of its own width.
 */
export function straightenCurves(project: PartProject): PartProject {
  if (!project.walls.some(isCurved)) return project;
  const walls: PartWall[] = [];
  const openings: PartOpening[] = project.openings.filter(
    (o) => !project.walls.some((w) => w.id === o.wallId && isCurved(w))
  );
  for (const w of project.walls) {
    if (!isCurved(w)) {
      walls.push(w);
      continue;
    }
    const L = wallLength(w);
    const n = Math.max(1, wallPath(w).length - 1);
    let cuts = Array.from({ length: n + 1 }, (_, i) => i / n);
    const mine = project.openings
      .filter((o) => o.wallId === w.id)
      .map((o) => {
        const half = Math.min(0.49, (o.widthCm / 100 + 0.12) / 2 / L);
        const mid = Math.max(half, Math.min(1 - half, o.offsetT));
        return { o, from: mid - half, to: mid + half, mid };
      });
    for (const m of mine) {
      cuts = [...cuts.filter((t) => t === 0 || t === 1 || t < m.from - 0.004 || t > m.to + 0.004), m.from, m.to];
    }
    cuts = [...new Set(cuts)].sort((x, y) => x - y);
    for (let i = 1; i < cuts.length; i++) {
      const id = `${w.id}~${i}`;
      const { a, b } = wallPiece({ ...w }, cuts[i - 1], cuts[i]);
      walls.push({ ...w, id, a, b, curve: undefined });
      for (const m of mine) {
        if (m.mid > cuts[i - 1] && m.mid <= cuts[i]) {
          openings.push({ ...m.o, wallId: id, offsetT: (m.mid - cuts[i - 1]) / (cuts[i] - cuts[i - 1]) });
        }
      }
    }
  }
  return { ...project, walls, openings };
}
