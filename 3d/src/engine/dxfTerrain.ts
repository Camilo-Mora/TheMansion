import type { HeightfieldData } from '../types/terrain';

interface ContourPolyline {
  layer: string;
  elevation: number;
  points: Array<{ x: number; y: number }>;
}

/**
 * Parses ASCII DXF LWPOLYLINE topographic contours (C-TOPO-MAJR / C-TOPO-MINR)
 * and builds a 1:1 real-scale HeightfieldData using segment rasterization +
 * locked-contour Laplace interpolation.
 */
export function buildHeightfieldFromDxf(dxfText: string): HeightfieldData {
  const lines = dxfText.split(/\r?\n/);
  const polylines: ContourPolyline[] = [];

  let inEntities = false;
  let current: {
    layer: string;
    elevation: number | null;
    points: Array<{ x: number; y: number }>;
    pendingX: number | null;
  } | null = null;

  const flush = () => {
    if (
      current &&
      current.elevation !== null &&
      Number.isFinite(current.elevation) &&
      current.points.length >= 2
    ) {
      polylines.push({
        layer: current.layer,
        elevation: current.elevation,
        points: current.points,
      });
    }
    current = null;
  };

  for (let i = 0; i < lines.length - 1; i += 2) {
    const code = lines[i].trim();
    const val = lines[i + 1].trim();

    if (code === '2' && val === 'ENTITIES') {
      inEntities = true;
      continue;
    }
    if (!inEntities) continue;

    if (code === '0') {
      if (val === 'ENDSEC') {
        flush();
        break;
      }
      flush();
      if (val === 'LWPOLYLINE') {
        current = { layer: '', elevation: null, points: [], pendingX: null };
      }
    } else if (current) {
      if (code === '8') {
        current.layer = val;
      } else if (code === '38') {
        current.elevation = parseFloat(val);
      } else if (code === '10') {
        current.pendingX = parseFloat(val);
      } else if (code === '20' && current.pendingX !== null) {
        const py = parseFloat(val);
        if (Number.isFinite(current.pendingX) && Number.isFinite(py)) {
          current.points.push({ x: current.pendingX, y: py });
        }
        current.pendingX = null;
      }
    }
  }

  // Prefer explicit topo contour layers if present
  const topoOnly = polylines.filter(
    (p) => p.layer === 'C-TOPO-MAJR' || p.layer === 'C-TOPO-MINR'
  );
  const contours = topoOnly.length > 0 ? topoOnly : polylines;

  if (contours.length === 0) {
    throw new Error('No elevated contour polylines found in DXF.');
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const c of contours) {
    if (c.elevation < minZ) minZ = c.elevation;
    if (c.elevation > maxZ) maxZ = c.elevation;
    for (const pt of c.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  const width = Math.max(10, maxX - minX);
  const depth = Math.max(10, maxY - minY);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;

  // Grid at ~1.2m spacing for crisp detail & fast Laplace solve
  const targetStep = 1.2;
  const cols = Math.max(64, Math.min(260, Math.round(width / targetStep) + 1));
  const rows = Math.max(64, Math.min(260, Math.round(depth / targetStep) + 1));
  const total = cols * rows;

  const sumElev = new Float64Array(total);
  const countElev = new Uint16Array(total);

  const worldToGrid = (wx: number, wy: number) => {
    // +X = East, +Y (CAD North) -> -Z in Three.js, so r=0 is North (+Y)
    const u = (wx - minX) / width;
    const v = 1 - (wy - minY) / depth;
    return {
      c: Math.max(0, Math.min(cols - 1, u * (cols - 1))),
      r: Math.max(0, Math.min(rows - 1, v * (rows - 1))),
    };
  };

  // Rasterize every contour segment onto the grid
  for (const poly of contours) {
    const z = poly.elevation;
    for (let i = 0; i < poly.points.length - 1; i++) {
      const p0 = worldToGrid(poly.points[i].x, poly.points[i].y);
      const p1 = worldToGrid(poly.points[i + 1].x, poly.points[i + 1].y);

      const dc = p1.c - p0.c;
      const dr = p1.r - p0.r;
      const steps = Math.max(1, Math.ceil(Math.hypot(dc, dr) * 2));

      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const gc = Math.round(p0.c + dc * t);
        const gr = Math.round(p0.r + dr * t);
        const idx = gr * cols + gc;
        sumElev[idx] += z;
        countElev[idx] += 1;
      }
    }
  }

  const fixed = new Uint8Array(total);
  const heights = new Float32Array(total);
  const dist = new Float32Array(total);
  dist.fill(1e9);

  for (let i = 0; i < total; i++) {
    if (countElev[i] > 0) {
      fixed[i] = 1;
      heights[i] = sumElev[i] / countElev[i];
      dist[i] = 0;
    }
  }

  // Fast 2-pass chamfer distance propagation to initialize unknown cells
  const relaxDist = (r: number, c: number, nr: number, nc: number, stepCost: number) => {
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) return;
    const idx = r * cols + c;
    const nIdx = nr * cols + nc;
    const cand = dist[nIdx] + stepCost;
    if (cand < dist[idx]) {
      dist[idx] = cand;
      heights[idx] = heights[nIdx];
    }
  };

  for (let pass = 0; pass < 2; pass++) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (fixed[r * cols + c]) continue;
        relaxDist(r, c, r - 1, c, 1);
        relaxDist(r, c, r, c - 1, 1);
        relaxDist(r, c, r - 1, c - 1, 1.414);
        relaxDist(r, c, r - 1, c + 1, 1.414);
      }
    }
    for (let r = rows - 1; r >= 0; r--) {
      for (let c = cols - 1; c >= 0; c--) {
        if (fixed[r * cols + c]) continue;
        relaxDist(r, c, r + 1, c, 1);
        relaxDist(r, c, r, c + 1, 1);
        relaxDist(r, c, r + 1, c + 1, 1.414);
        relaxDist(r, c, r + 1, c - 1, 1.414);
      }
    }
  }

  // Locked-contour Gauss-Seidel Laplace relaxation for smooth linear slopes
  const iterations = 110;
  for (let iter = 0; iter < iterations; iter++) {
    for (let r = 0; r < rows; r++) {
      const rUp = r > 0 ? r - 1 : r;
      const rDn = r < rows - 1 ? r + 1 : r;
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (fixed[idx]) continue;
        const cLt = c > 0 ? c - 1 : c;
        const cRt = c < cols - 1 ? c + 1 : c;
        heights[idx] =
          0.25 *
          (heights[rUp * cols + c] +
            heights[rDn * cols + c] +
            heights[r * cols + cLt] +
            heights[r * cols + cRt]);
      }
    }
  }

  // Shift local 3D Y so lowest point sits at +2.0m, preserving exact 1:1 relief & real ASL offset
  const elevOffset = minZ - 2.0;
  let localMin = Infinity;
  let localMax = -Infinity;
  for (let i = 0; i < total; i++) {
    const localY = heights[i] - elevOffset;
    heights[i] = localY;
    if (localY < localMin) localMin = localY;
    if (localY > localMax) localMax = localY;
  }

  // Ignore unused center variables warning
  void cx;
  void cy;

  const baseY = Math.floor(localMin) - 6.0;

  return {
    cols,
    rows,
    width,
    depth,
    minElev: localMin,
    maxElev: localMax,
    elevOffset,
    baseY,
    heights,
  };
}
