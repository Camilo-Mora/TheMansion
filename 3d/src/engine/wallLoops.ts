import type { Point2D } from '../types/cad';
import type { PartWall } from '../types/partStudio';

function ptKey(p: Point2D): string {
  return `${Math.round(p.u * 100)},${Math.round(p.v * 100)}`;
}

export function polygonSignedArea(pts: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.u * b.v - b.u * a.v;
  }
  return sum * 0.5;
}

/**
 * Extracts all minimal interior closed polygon loops formed by connected walls.
 */
export function findClosedWallLoops(walls: PartWall[]): Point2D[][] {
  if (walls.length < 3) return [];

  const coords = new Map<string, Point2D>();
  const adj = new Map<string, Array<{ to: string; angle: number }>>();

  const addDirected = (fromPt: Point2D, toPt: Point2D) => {
    const fk = ptKey(fromPt);
    const tk = ptKey(toPt);
    if (fk === tk) return;
    coords.set(fk, fromPt);
    coords.set(tk, toPt);
    const list = adj.get(fk) ?? [];
    if (!list.some((e) => e.to === tk)) {
      list.push({
        to: tk,
        angle: Math.atan2(toPt.v - fromPt.v, toPt.u - fromPt.u),
      });
      adj.set(fk, list);
    }
  };

  for (const w of walls) {
    addDirected(w.a, w.b);
    addDirected(w.b, w.a);
  }

  // Free-standing wall ends do not close a room: ignore them, so that the room
  // around them still gets its floor and area
  for (let again = true; again; ) {
    again = false;
    for (const [k, list] of adj) {
      if (list.length !== 1) continue;
      const other = adj.get(list[0].to);
      if (other) adj.set(list[0].to, other.filter((e) => e.to !== k));
      adj.delete(k);
      again = true;
    }
  }

  // Sort outgoing edges CCW around each vertex
  for (const list of adj.values()) {
    list.sort((a, b) => a.angle - b.angle);
  }

  const visited = new Set<string>();
  const loops: Point2D[][] = [];

  for (const [startKey, edges] of adj.entries()) {
    for (const edge of edges) {
      const startEdgeKey = `${startKey}->${edge.to}`;
      if (visited.has(startEdgeKey)) continue;

      const cycleKeys: string[] = [];
      let currFrom = startKey;
      let currTo = edge.to;
      let guard = 0;
      let closed = false;

      while (guard++ < 200) {
        const eKey = `${currFrom}->${currTo}`;
        if (visited.has(eKey)) break;
        visited.add(eKey);
        cycleKeys.push(currFrom);

        const nextList = adj.get(currTo);
        if (!nextList || nextList.length < 2) break;

        // Find reverse edge (currTo -> currFrom) and take the previous CCW edge
        const revIdx = nextList.findIndex((e) => e.to === currFrom);
        if (revIdx === -1) break;
        const nextIdx = (revIdx - 1 + nextList.length) % nextList.length;
        const nextTo = nextList[nextIdx].to;

        currFrom = currTo;
        currTo = nextTo;

        if (currFrom === startKey && currTo === edge.to) {
          closed = true;
          break;
        }
      }

      if (closed && cycleKeys.length >= 3) {
        const poly = cycleKeys.map((k) => coords.get(k)!);
        const area = polygonSignedArea(poly);
        // Positive signed area = minimal interior face (excludes outer boundary)
        if (area > 0.05) {
          loops.push(poly);
        }
      }
    }
  }

  return loops;
}
