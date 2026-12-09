import type { Point2D, SketchRelation } from '../types/cad';

function segDirection(a: Point2D, b: Point2D): { dx: number; dy: number; len: number } {
  const dx = b.u - a.u;
  const dy = b.v - a.v;
  const len = Math.hypot(dx, dy);
  return { dx, dy, len };
}

/**
 * Enforces SolidWorks-style 2D sketch relations (Horizontal, Vertical,
 * Perpendicular, Parallel) using iterative projection.
 * If `pinnedVertex` is provided (e.g. currently dragged vertex), that vertex
 * stays anchored while its partner adjusts.
 */
export function applySketchRelations(
  polygon: Point2D[],
  relations: SketchRelation[],
  pinnedVertex?: number
): Point2D[] {
  const n = polygon.length;
  if (n < 3 || relations.length === 0) return polygon;

  const pts = polygon.map((p) => ({ u: p.u, v: p.v }));

  for (let iter = 0; iter < 8; iter++) {
    for (const rel of relations) {
      if (rel.kind === 'horizontal') {
        const i = ((rel.segIndex % n) + n) % n;
        const j = (i + 1) % n;
        if (pinnedVertex === i) {
          pts[j].v = pts[i].v;
        } else if (pinnedVertex === j) {
          pts[i].v = pts[j].v;
        } else {
          const mid = (pts[i].v + pts[j].v) * 0.5;
          pts[i].v = mid;
          pts[j].v = mid;
        }
      } else if (rel.kind === 'vertical') {
        const i = ((rel.segIndex % n) + n) % n;
        const j = (i + 1) % n;
        if (pinnedVertex === i) {
          pts[j].u = pts[i].u;
        } else if (pinnedVertex === j) {
          pts[i].u = pts[j].u;
        } else {
          const mid = (pts[i].u + pts[j].u) * 0.5;
          pts[i].u = mid;
          pts[j].u = mid;
        }
      } else if (rel.kind === 'parallel' || rel.kind === 'perpendicular') {
        const a0 = ((rel.segA % n) + n) % n;
        const a1 = (a0 + 1) % n;
        const b0 = ((rel.segB % n) + n) % n;
        const b1 = (b0 + 1) % n;

        const dirA = segDirection(pts[a0], pts[a1]);
        const dirB = segDirection(pts[b0], pts[b1]);
        if (dirA.len < 1e-4 || dirB.len < 1e-4) continue;

        const ux = dirA.dx / dirA.len;
        const uy = dirA.dy / dirA.len;

        let targetX: number;
        let targetY: number;

        if (rel.kind === 'parallel') {
          const dot = dirB.dx * ux + dirB.dy * uy;
          const sign = dot >= 0 ? 1 : -1;
          targetX = ux * sign;
          targetY = uy * sign;
        } else {
          // Perpendicular: choose (-uy, ux) or (uy, -ux) closest to current dirB
          const p1x = -uy;
          const p1y = ux;
          const dot = dirB.dx * p1x + dirB.dy * p1y;
          const sign = dot >= 0 ? 1 : -1;
          targetX = p1x * sign;
          targetY = p1y * sign;
        }

        // Rotate segment B around its midpoint (or pinned vertex) to match target direction
        if (pinnedVertex === b0) {
          pts[b1].u = pts[b0].u + targetX * dirB.len;
          pts[b1].v = pts[b0].v + targetY * dirB.len;
        } else if (pinnedVertex === b1) {
          pts[b0].u = pts[b1].u - targetX * dirB.len;
          pts[b0].v = pts[b1].v - targetY * dirB.len;
        } else {
          const mu = (pts[b0].u + pts[b1].u) * 0.5;
          const mv = (pts[b0].v + pts[b1].v) * 0.5;
          const half = dirB.len * 0.5;
          pts[b0].u = mu - targetX * half;
          pts[b0].v = mv - targetY * half;
          pts[b1].u = mu + targetX * half;
          pts[b1].v = mv + targetY * half;
        }
      }
    }
  }

  return pts;
}

/**
 * Computes an inward-inset polygon for hollow wall extrusion (`Boss-Extrude`).
 */
export function insetPolygon(polygon: Point2D[], thickness: number): Point2D[] | null {
  const n = polygon.length;
  if (n < 3 || thickness <= 0) return null;

  // Determine signed area to know winding (CCW > 0, CW < 0)
  let signedArea = 0;
  for (let i = 0; i < n; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % n];
    signedArea += a.u * b.v - b.u * a.v;
  }
  const winding = signedArea >= 0 ? 1 : -1;

  const inset: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const prev = polygon[(i - 1 + n) % n];
    const curr = polygon[i];
    const next = polygon[(i + 1) % n];

    const e1u = curr.u - prev.u;
    const e1v = curr.v - prev.v;
    const l1 = Math.hypot(e1u, e1v) || 1;
    // Inward normal for edge 1
    const n1u = (-e1v / l1) * winding;
    const n1v = (e1u / l1) * winding;

    const e2u = next.u - curr.u;
    const e2v = next.v - curr.v;
    const l2 = Math.hypot(e2u, e2v) || 1;
    const n2u = (-e2v / l2) * winding;
    const n2v = (e2u / l2) * winding;

    // Intersect offset lines: (curr + t*n1) + s*e1 and (curr + t*n2) + r*e2
    const p1u = curr.u + n1u * thickness;
    const p1v = curr.v + n1v * thickness;
    const p2u = curr.u + n2u * thickness;
    const p2v = curr.v + n2v * thickness;

    const denom = e1u * e2v - e1v * e2u;
    if (Math.abs(denom) < 1e-5) {
      inset.push({ u: (p1u + p2u) * 0.5, v: (p1v + p2v) * 0.5 });
    } else {
      const du = p2u - p1u;
      const dv = p2v - p1v;
      const t = (du * e2v - dv * e2u) / denom;
      inset.push({
        u: p1u + t * e1u,
        v: p1v + t * e1v,
      });
    }
  }

  return inset;
}
