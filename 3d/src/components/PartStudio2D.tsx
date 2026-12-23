import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Move,
  RotateCw,
  Trash2,
} from 'lucide-react';
import type { Point2D } from '../types/cad';
import type {
  CustomObjectBlueprint,
  DoorStyle,
  PartObject,
  PartObjectKind,
  PartOpening,
  PartProject,
  PartTool,
  PartWall,
} from '../types/partStudio';
import { getObjectSpec } from '../engine/objectCatalog';
import { renderBlueprint2D } from './ObjectPreview';
import { findClosedWallLoops, polygonSignedArea } from '../engine/wallLoops';
import {
  addCurvePoint, isCurved, nearestOnWall, pointOnWall, shapeWall, straightenCurves, wallLength, wallPath,
} from '../engine/wallCurve';

interface PartStudio2DProps {
  project: PartProject;
  linkedCutPolygon?: Point2D[];
  activeTool: PartTool;
  wallThicknessCm: number;
  wallHeightCm: number;
  doorStyle: DoorStyle;
  doorWidthCm: number;
  windowWidthCm: number;
  selectedObjectKind: PartObjectKind;
  editLayer?: 'floor' | 'roof';
  placementElevationCm?: number;
  roofCanPlace?: boolean;
  roofMateMode?: boolean;
  onMatePick?: (
    target:
      | { kind: 'vertex'; pt: Point2D }
      | { kind: 'line'; a: Point2D; b: Point2D; pt: Point2D }
  ) => void;
  previewObjects?: PartObject[];
  roofSpanPickStep?: 'start' | 'end' | null;
  roofSpanStart?: Point2D | null;
  roofSpanEnd?: Point2D | null;
  onPickRoofSpanPoint?: (pt: Point2D) => void;
  customBlueprints?: CustomObjectBlueprint[];
  aiDraftBlueprint?: CustomObjectBlueprint | null;
  selectedItemId: string | null;
  selectedItemIds: string[];
  centerSeq: number;
  onSelectItem: (id: string | null) => void;
  onSelectItems: (ids: string[]) => void;
  onSelectTool: (tool: PartTool) => void;
  onAddWall: (
    wall: Omit<PartWall, 'id'>,
    splitStart?: { wallId: string; pt: Point2D },
    splitEnd?: { wallId: string; pt: Point2D }
  ) => void;
  onAddOpening: (opening: Omit<PartOpening, 'id'>) => string;
  onUpdateOpening: (id: string, patch: Partial<PartOpening>) => void;
  onDuplicateOpening: (id: string) => string | null;
  onAddObject: (obj: Omit<PartObject, 'id'>) => string;
  onMoveObject: (id: string, u: number, v: number) => void;
  onRotateObject: (id: string) => void;
  onResizeWall: (id: string, lengthCm: number) => void;
  onMoveWallNode: (fromPt: Point2D, toPt: Point2D) => void;
  onMoveItems: (ids: string[], du: number, dv: number) => void;
  onDuplicateItems: (ids: string[]) => string[];
  onDeleteItem: (id: string) => void;
  onDeleteItems: (ids: string[]) => void;
  /** Walls of another floor, drawn faintly as a guide (Floor planner) */
  traceWalls?: PartWall[];
  /** Hide wall lengths that would not fit at the current zoom (Floor planner) */
  quietLengths?: boolean;
  /** Enables curved walls and editing a wall's height and thickness (Floor planner) */
  onUpdateWall?: (id: string, patch: Partial<Omit<PartWall, 'id'>>) => void;
}

function snapQuarter(val: number): number {
  return Math.round(val * 4) / 4;
}

/** Nearest place on a wall, kept away from its ends so that a door fits */
function projectPointOnWall(p: Point2D, w: PartWall) {
  const n = nearestOnWall(p, w);
  if (n.t >= 0.08 && n.t <= 0.92) return n;
  const t = Math.max(0.08, Math.min(0.92, n.t));
  const q = pointOnWall(w, t);
  return { u: q.u, v: q.v, t, dist: Math.hypot(p.u - q.u, p.v - q.v) };
}

export const PartStudio2D: React.FC<PartStudio2DProps> = ({
  project,
  linkedCutPolygon,
  activeTool,
  wallThicknessCm,
  wallHeightCm,
  doorStyle,
  doorWidthCm,
  windowWidthCm,
  selectedObjectKind,
  editLayer = 'floor',
  placementElevationCm = 0,
  roofCanPlace = true,
  roofMateMode = false,
  onMatePick,
  previewObjects = [],
  roofSpanPickStep = null,
  roofSpanStart = null,
  roofSpanEnd = null,
  onPickRoofSpanPoint,
  customBlueprints = [],
  aiDraftBlueprint = null,
  selectedItemId,
  selectedItemIds,
  centerSeq,
  onSelectItem,
  onSelectItems,
  onSelectTool,
  onAddWall,
  onAddOpening,
  onUpdateOpening,
  onDuplicateOpening,
  onAddObject,
  onMoveObject,
  onRotateObject,
  onResizeWall,
  onMoveWallNode,
  onMoveItems,
  onDuplicateItems,
  onDeleteItem,
  onDeleteItems,
  traceWalls = [],
  quietLengths = false,
  onUpdateWall,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragCurve, setDragCurve] = useState<{ wallId: string; index: number } | null>(null);
  const isRoofLayer =
    activeTool === 'roof' || (activeTool === 'select' && editLayer === 'roof');

  const findNearestRoofRef = (
    pt: Point2D,
    preferVertexOnly = false
  ):
    | { kind: 'vertex'; pt: Point2D }
    | { kind: 'line'; a: Point2D; b: Point2D; pt: Point2D }
    | null => {
    let bestVert: { pt: Point2D; dist: number } | null = null;
    const checkVert = (v: Point2D) => {
      const d = Math.hypot(v.u - pt.u, v.v - pt.v);
      if (d <= 0.45 && (!bestVert || d < bestVert.dist)) {
        bestVert = { pt: v, dist: d };
      }
    };
    for (const w of project.walls) {
      checkVert(w.a);
      checkVert(w.b);
    }
    for (const o of project.objects) {
      if ((o.baseElevationCm ?? 0) <= 0 || o.id === selectedItemId) continue;
      checkVert({ u: o.u, v: o.v });
      const spec = getObjectSpec(o.kind, customBlueprints);
      const hw = (o.widthCm ? o.widthCm / 100 : spec.w) * 0.5;
      const hd = (o.depthCm ? o.depthCm / 100 : spec.d) * 0.5;
      const rad = (o.rotationDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      for (const [lu, lv] of [
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd],
      ]) {
        checkVert({
          u: o.u + lu * cos - lv * sin,
          v: o.v + lu * sin + lv * cos,
        });
      }
    }
    if (bestVert) {
      return { kind: 'vertex', pt: (bestVert as { pt: Point2D; dist: number }).pt };
    }
    if (preferVertexOnly) return null;

    let bestLine: { a: Point2D; b: Point2D; pt: Point2D; dist: number } | null = null;
    const checkLine = (a: Point2D, b: Point2D) => {
      const dx = b.u - a.u;
      const dv = b.v - a.v;
      const lenSq = dx * dx + dv * dv;
      if (lenSq < 1e-6) return;
      const t = Math.max(0, Math.min(1, ((pt.u - a.u) * dx + (pt.v - a.v) * dv) / lenSq));
      const proj = { u: a.u + dx * t, v: a.v + dv * t };
      const d = Math.hypot(proj.u - pt.u, proj.v - pt.v);
      if (d <= 0.45 && (!bestLine || d < bestLine.dist)) {
        bestLine = { a, b, pt: proj, dist: d };
      }
    };
    for (const w of project.walls) {
      checkLine(w.a, w.b);
    }
    for (const o of project.objects) {
      if ((o.baseElevationCm ?? 0) <= 0 || o.id === selectedItemId) continue;
      const spec = getObjectSpec(o.kind, customBlueprints);
      const hw = (o.widthCm ? o.widthCm / 100 : spec.w) * 0.5;
      const rad = (o.rotationDeg * Math.PI) / 180;
      const dx = Math.cos(rad) * hw;
      const dv = Math.sin(rad) * hw;
      checkLine({ u: o.u - dx, v: o.v - dv }, { u: o.u + dx, v: o.v + dv });
    }
    return bestLine
      ? {
          kind: 'line',
          a: (bestLine as { a: Point2D; b: Point2D; pt: Point2D; dist: number }).a,
          b: (bestLine as { a: Point2D; b: Point2D; pt: Point2D; dist: number }).b,
          pt: (bestLine as { a: Point2D; b: Point2D; pt: Point2D; dist: number }).pt,
        }
      : null;
  };
  const [zoom, setZoom] = useState<number>(28); // pixels per meter
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 80, y: 0 });
  const [wallStart, setWallStart] = useState<Point2D | null>(null);
  const [wallStartSplit, setWallStartSplit] = useState<{
    wallId: string;
    pt: Point2D;
  } | null>(null);
  const [hoverWallSnap, setHoverWallSnap] = useState<{
    wall: PartWall;
    pt: Point2D;
  } | null>(null);
  const [hoverPt, setHoverPt] = useState<Point2D | null>(null);
  const [hoverInference, setHoverInference] = useState<WallInference | null>(null);
  const [panDrag, setPanDrag] = useState<{
    sx: number;
    sy: number;
    ox: number;
    oy: number;
  } | null>(null);
  const [draggingObjId, setDraggingObjId] = useState<string | null>(null);
  const [draggingNodePt, setDraggingNodePt] = useState<Point2D | null>(null);
  const [marqueeDrag, setMarqueeDrag] = useState<{
    start: Point2D;
    cur: Point2D;
  } | null>(null);
  const [groupDragPt, setGroupDragPt] = useState<Point2D | null>(null);
  const [snappedGroupNode, setSnappedGroupNode] = useState<Point2D | null>(null);
  const [draggingOpeningId, setDraggingOpeningId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'Escape') {
        setWallStart(null);
        setWallStartSplit(null);
        setHoverWallSnap(null);
        setHoverInference(null);
        onSelectItem(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedItemIds.length > 0) {
          onDeleteItems(selectedItemIds);
          onSelectItems([]);
        } else if (selectedItemId) {
          onDeleteItem(selectedItemId);
          onSelectItem(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedItemId, selectedItemIds, onDeleteItem, onDeleteItems, onSelectItem, onSelectItems]);

  // Reset chain when switching tools
  useEffect(() => {
    setWallStart(null);
  }, [activeTool]);

  // Center the current project's walls/objects in the working space
  useEffect(() => {
    if (centerSeq === 0) return;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const w of project.walls) {
      minU = Math.min(minU, w.a.u, w.b.u);
      maxU = Math.max(maxU, w.a.u, w.b.u);
      minV = Math.min(minV, w.a.v, w.b.v);
      maxV = Math.max(maxV, w.a.v, w.b.v);
    }
    for (const o of project.objects) {
      minU = Math.min(minU, o.u - 1);
      maxU = Math.max(maxU, o.u + 1);
      minV = Math.min(minV, o.v - 1);
      maxV = Math.max(maxV, o.v + 1);
    }
    if (!Number.isFinite(minU)) {
      setPan({ x: 80, y: 0 });
      setZoom(28);
      return;
    }
    const midU = (minU + maxU) * 0.5;
    const midV = (minV + maxV) * 0.5;
    const span = Math.max(4, maxU - minU, maxV - minV);
    const svg = svgRef.current;
    const availW = Math.max(300, (svg?.clientWidth ?? 1000) - 320);
    const availH = Math.max(300, (svg?.clientHeight ?? 700) - 100);
    const nextZoom = Math.max(10, Math.min(60, Math.min(availW, availH) / (span * 1.4)));
    setZoom(nextZoom);
    // Offset slightly right (+120px) to stay centered in the area right of the 256px card
    setPan({ x: 120 - midU * nextZoom, y: midV * nextZoom });
  }, [centerSeq, project.walls, project.objects]);

  const snapWithEndpoints = (raw: Point2D): Point2D => {
    for (const w of project.walls) {
      if (Math.hypot(raw.u - w.a.u, raw.v - w.a.v) < 0.5) return { ...w.a };
      if (Math.hypot(raw.u - w.b.u, raw.v - w.b.v) < 0.5) return { ...w.b };
    }
    return { u: snapQuarter(raw.u), v: snapQuarter(raw.v) };
  };

  interface WallInference {
    pt: Point2D;
    isHorizontal: boolean;
    isVertical: boolean;
    alignedCorners: Point2D[];
    equalLengthWallId: string | null;
  }

  const resolveWallInference = (raw: Point2D): WallInference => {
    const empty: WallInference = {
      pt: snapWithEndpoints(raw),
      isHorizontal: false,
      isVertical: false,
      alignedCorners: [],
      equalLengthWallId: null,
    };

    if (!wallStart || activeTool !== 'wall') return empty;

    // 1. Direct endpoint snap has highest priority
    for (const w of project.walls) {
      if (Math.hypot(raw.u - w.a.u, raw.v - w.a.v) < 0.5) {
        return {
          pt: { ...w.a },
          isHorizontal: Math.abs(w.a.v - wallStart.v) < 1e-3,
          isVertical: Math.abs(w.a.u - wallStart.u) < 1e-3,
          alignedCorners: [w.a],
          equalLengthWallId: null,
        };
      }
      if (Math.hypot(raw.u - w.b.u, raw.v - w.b.v) < 0.5) {
        return {
          pt: { ...w.b },
          isHorizontal: Math.abs(w.b.v - wallStart.v) < 1e-3,
          isVertical: Math.abs(w.b.u - wallStart.u) < 1e-3,
          alignedCorners: [w.b],
          equalLengthWallId: null,
        };
      }
    }

    let u = snapQuarter(raw.u);
    let v = snapQuarter(raw.v);
    let isHorizontal = false;
    let isVertical = false;
    const alignedCorners: Point2D[] = [];

    // 2. Horizontal / Vertical axis inference from wallStart
    if (Math.abs(raw.v - wallStart.v) < 0.35) {
      v = wallStart.v;
      isHorizontal = true;
    }
    if (Math.abs(raw.u - wallStart.u) < 0.35) {
      u = wallStart.u;
      isVertical = true;
    }

    // 3. Alignment to any existing wall corner (u or v)
    for (const w of project.walls) {
      for (const c of [w.a, w.b]) {
        if (!isVertical && Math.abs(raw.u - c.u) < 0.3) {
          u = c.u;
          alignedCorners.push(c);
        } else if (Math.abs(u - c.u) < 1e-3) {
          alignedCorners.push(c);
        }
        if (!isHorizontal && Math.abs(raw.v - c.v) < 0.3) {
          v = c.v;
          alignedCorners.push(c);
        } else if (Math.abs(v - c.v) < 1e-3) {
          alignedCorners.push(c);
        }
      }
    }

    // 4. Equal-length inference to existing walls (along current direction)
    let equalLengthWallId: string | null = null;
    const curLen = Math.hypot(u - wallStart.u, v - wallStart.v);
    if (curLen > 0.35 && alignedCorners.length === 0) {
      for (const w of project.walls) {
        const wLen = Math.hypot(w.b.u - w.a.u, w.b.v - w.a.v);
        if (wLen > 0.35 && Math.abs(curLen - wLen) < 0.2) {
          const dirU = (u - wallStart.u) / curLen;
          const dirV = (v - wallStart.v) / curLen;
          u = wallStart.u + dirU * wLen;
          v = wallStart.v + dirV * wLen;
          equalLengthWallId = w.id;
          break;
        }
      }
    }

    return {
      pt: { u, v },
      isHorizontal,
      isVertical,
      alignedCorners,
      equalLengthWallId,
    };
  };

  const screenToRawPlane = (clientX: number, clientY: number): Point2D => {
    const svg = svgRef.current;
    if (!svg) return { u: 0, v: 0 };
    const rect = svg.getBoundingClientRect();
    const cx = rect.width * 0.5 + pan.x;
    const cy = rect.height * 0.5 + pan.y;
    return {
      u: (clientX - rect.left - cx) / zoom,
      v: -(clientY - rect.top - cy) / zoom,
    };
  };

  const findNearestWall = (pt: Point2D) => {
    let best: { wall: PartWall; t: number; dist: number } | null = null;
    for (const w of project.walls) {
      const res = projectPointOnWall(pt, w);
      if (res.dist < 0.9 && (!best || res.dist < best.dist)) {
        best = { wall: w, t: res.t, dist: res.dist };
      }
    }
    return best;
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(8, Math.min(90, z * factor)));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || e.button === 2 || e.altKey) {
      e.preventDefault();
      if (wallStart && e.button === 2) {
        setWallStart(null);
        return;
      }
      setPanDrag({
        sx: e.clientX,
        sy: e.clientY,
        ox: pan.x,
        oy: pan.y,
      });
      return;
    }

    if (e.button !== 0) return;
    const raw = screenToRawPlane(e.clientX, e.clientY);
    const snappedPt = snapWithEndpoints(raw);

    if (activeTool === 'select') {
      setMarqueeDrag({ start: raw, cur: raw });
    } else if (activeTool === 'wall') {
      const inf = resolveWallInference(raw);
      // If hovering a wall segment (and not snapped to an existing endpoint), snap onto that wall T-junction
      let targetPt = inf.pt;
      let splitInfo: { wallId: string; pt: Point2D } | undefined;

      const nearExistingEndpoint = project.walls.some(
        (w) =>
          Math.hypot(targetPt.u - w.a.u, targetPt.v - w.a.v) < 0.05 ||
          Math.hypot(targetPt.u - w.b.u, targetPt.v - w.b.v) < 0.05
      );

      if (!nearExistingEndpoint) {
        const tHit = findNearestWall(raw);
        if (tHit && tHit.dist < 0.5) {
          const wx = pointOnWall(tHit.wall, tHit.t).u;
          const wy = pointOnWall(tHit.wall, tHit.t).v;
          targetPt = {
            u: Math.round(wx * 100) / 100,
            v: Math.round(wy * 100) / 100,
          };
          splitInfo = { wallId: tHit.wall.id, pt: targetPt };
        }
      }

      if (!wallStart) {
        setWallStart(targetPt);
        setWallStartSplit(splitInfo ?? null);
      } else if (Math.hypot(targetPt.u - wallStart.u, targetPt.v - wallStart.v) >= 0.25) {
        onAddWall(
          {
            a: wallStart,
            b: targetPt,
            thicknessCm: wallThicknessCm,
            heightCm: wallHeightCm,
          },
          wallStartSplit ?? undefined,
          splitInfo
        );
        setWallStart(targetPt);
        setWallStartSplit(splitInfo ?? null);
        setHoverInference(null);
      }
    } else if (activeTool === 'door' || activeTool === 'window') {
      const hit = findNearestWall(snappedPt);
      if (hit) {
        const newId = onAddOpening({
          kind: activeTool,
          doorStyle: activeTool === 'door' ? doorStyle : undefined,
          wallId: hit.wall.id,
          offsetT: hit.t,
          widthCm: activeTool === 'door' ? doorWidthCm : windowWidthCm,
          heightCm: activeTool === 'door' ? 210 : 140,
          sillCm: activeTool === 'door' ? 0 : 90,
        });
        onSelectItem(newId);
        setDraggingOpeningId(newId);
        onSelectTool('select');
      }
    } else if (activeTool === 'objects') {
      const newId = onAddObject({
        kind: selectedObjectKind,
        u: snappedPt.u,
        v: snappedPt.v,
        rotationDeg: 0,
      });
      onSelectItem(newId);
      setDraggingObjId(newId);
      onSelectTool('select');
    } else if (activeTool === 'roof') {
      if (roofMateMode && onMatePick) {
        const ref = findNearestRoofRef(raw, false);
        onMatePick(ref ?? { kind: 'vertex', pt: snappedPt });
        return;
      }
      if (roofSpanPickStep && onPickRoofSpanPoint) {
        const ref = findNearestRoofRef(raw, true);
        onPickRoofSpanPoint(ref ? ref.pt : snappedPt);
        return;
      }
      if (!roofCanPlace) return;
      const newId = onAddObject({
        kind: selectedObjectKind,
        u: snappedPt.u,
        v: snappedPt.v,
        rotationDeg: 0,
        baseElevationCm: placementElevationCm,
      });
      onSelectItem(newId);
      setDraggingObjId(newId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (panDrag) {
      setPan({
        x: panDrag.ox + (e.clientX - panDrag.sx),
        y: panDrag.oy + (e.clientY - panDrag.sy),
      });
      return;
    }
    const raw = screenToRawPlane(e.clientX, e.clientY);
    if (dragCurve) {
      const w = project.walls.find((x) => x.id === dragCurve.wallId);
      if (w?.curve) {
        const to = { u: Math.round(raw.u * 20) / 20, v: Math.round(raw.v * 20) / 20 };
        onUpdateWall?.(w.id, { curve: w.curve.map((p, i) => (i === dragCurve.index ? to : p)) });
      }
      return;
    }
    if (draggingOpeningId) {
      const op = project.openings.find((o) => o.id === draggingOpeningId);
      if (op) {
        let bestWall = project.walls.find((x) => x.id === op.wallId);
        let bestT = op.offsetT;
        let bestDist = Infinity;
        for (const wall of project.walls) {
          const proj = projectPointOnWall(raw, wall);
          if (proj.dist < bestDist) {
            bestDist = proj.dist;
            bestWall = wall;
            bestT = proj.t;
          }
        }
        if (bestWall && bestDist <= 1.2) {
          onUpdateOpening(op.id, { wallId: bestWall.id, offsetT: bestT });
        } else {
          const curWall = project.walls.find((x) => x.id === op.wallId);
          if (curWall) {
            const proj = projectPointOnWall(raw, curWall);
            onUpdateOpening(op.id, { offsetT: proj.t });
          }
        }
      }
      return;
    }
    if (marqueeDrag) {
      setMarqueeDrag({ ...marqueeDrag, cur: raw });
      return;
    }
    if (groupDragPt && selectedItemIds.length > 0) {
      const snapped = { u: snapQuarter(raw.u), v: snapQuarter(raw.v) };
      let du = snapped.u - groupDragPt.u;
      let dv = snapped.v - groupDragPt.v;

      // Node-to-node snapping: check if any selected wall endpoint lands near an unselected wall endpoint
      const selSet = new Set(selectedItemIds);
      const selectedWalls = project.walls.filter((w) => selSet.has(w.id));
      const otherNodes: Point2D[] = [];
      for (const w of project.walls) {
        if (!selSet.has(w.id)) {
          otherNodes.push(w.a, w.b);
        }
      }

      let foundSnap: Point2D | null = null;
      if (otherNodes.length > 0 && selectedWalls.length > 0) {
        let bestDist = 0.55;
        for (const w of selectedWalls) {
          for (const pt of [w.a, w.b]) {
            const candU = pt.u + du;
            const candV = pt.v + dv;
            for (const target of otherNodes) {
              const d = Math.hypot(candU - target.u, candV - target.v);
              if (d < bestDist) {
                bestDist = d;
                du = target.u - pt.u;
                dv = target.v - pt.v;
                foundSnap = target;
              }
            }
          }
        }
      }

      setSnappedGroupNode(foundSnap);
      if (Math.abs(du) >= 0.005 || Math.abs(dv) >= 0.005) {
        onMoveItems(selectedItemIds, du, dv);
        setGroupDragPt({ u: groupDragPt.u + du, v: groupDragPt.v + dv });
      }
      return;
    }
    if (draggingNodePt) {
      // Snap dragged node to other wall endpoints, or onto other wall segments, or 0.25m grid
      let target: Point2D = { u: snapQuarter(raw.u), v: snapQuarter(raw.v) };
      let snapped = false;
      const sameNode = (p: Point2D) =>
        Math.abs(p.u - draggingNodePt.u) < 0.02 &&
        Math.abs(p.v - draggingNodePt.v) < 0.02;

      for (const w of project.walls) {
        if (!sameNode(w.a) && Math.hypot(raw.u - w.a.u, raw.v - w.a.v) < 0.5) {
          target = { ...w.a };
          snapped = true;
          break;
        }
        if (!sameNode(w.b) && Math.hypot(raw.u - w.b.u, raw.v - w.b.v) < 0.5) {
          target = { ...w.b };
          snapped = true;
          break;
        }
      }

      if (!snapped) {
        for (const w of project.walls) {
          if (sameNode(w.a) || sameNode(w.b)) continue;
          const proj = projectPointOnWall(raw, w);
          if (proj.dist < 0.45) {
            target = {
              u: Math.round(proj.u * 100) / 100,
              v: Math.round(proj.v * 100) / 100,
            };
            break;
          }
        }
      }

      if (
        Math.abs(target.u - draggingNodePt.u) > 0.005 ||
        Math.abs(target.v - draggingNodePt.v) > 0.005
      ) {
        onMoveWallNode(draggingNodePt, target);
        setDraggingNodePt(target);
      }
      return;
    }

    const pt = snapWithEndpoints(raw);
    if (draggingObjId) {
      onMoveObject(draggingObjId, pt.u, pt.v);
      return;
    }
    setHoverPt(pt);
    if (activeTool === 'wall') {
      const inf = wallStart ? resolveWallInference(raw) : null;
      setHoverInference(inf);

      // Show blue dashed wall centerline + node when hovering over an existing wall
      const tHit = findNearestWall(raw);
      if (tHit && tHit.dist < 0.5) {
        const wx = pointOnWall(tHit.wall, tHit.t).u;
        const wy = pointOnWall(tHit.wall, tHit.t).v;
        setHoverWallSnap({
          wall: tHit.wall,
          pt: { u: Math.round(wx * 100) / 100, v: Math.round(wy * 100) / 100 },
        });
      } else {
        setHoverWallSnap(null);
      }
    } else {
      setHoverInference(null);
      setHoverWallSnap(null);
    }
  };

  const handlePointerUp = () => {
    if (marqueeDrag) {
      const minU = Math.min(marqueeDrag.start.u, marqueeDrag.cur.u);
      const maxU = Math.max(marqueeDrag.start.u, marqueeDrag.cur.u);
      const minV = Math.min(marqueeDrag.start.v, marqueeDrag.cur.v);
      const maxV = Math.max(marqueeDrag.start.v, marqueeDrag.cur.v);
      if (maxU - minU > 0.15 || maxV - minV > 0.15) {
        const inBox = (p: Point2D) =>
          p.u >= minU && p.u <= maxU && p.v >= minV && p.v <= maxV;
        const hits: string[] = [];
        if (isRoofLayer) {
          for (const o of project.objects) {
            if ((o.baseElevationCm ?? 0) > 0 && inBox({ u: o.u, v: o.v })) {
              hits.push(o.id);
            }
          }
        } else {
          for (const w of project.walls) {
            const mid = pointOnWall(w, 0.5);
            if (inBox(w.a) || inBox(w.b) || inBox(mid)) {
              hits.push(w.id);
            }
          }
          for (const o of project.objects) {
            if ((o.baseElevationCm ?? 0) === 0 && inBox({ u: o.u, v: o.v })) {
              hits.push(o.id);
            }
          }
        }
        onSelectItems(hits);
      } else {
        onSelectItems([]);
      }
      setMarqueeDrag(null);
    }
    setPanDrag(null);
    setDraggingObjId(null);
    setDraggingNodePt(null);
    setDragCurve(null);
    setDraggingOpeningId(null);
    setGroupDragPt(null);
    setSnappedGroupNode(null);
  };

  const toSvg = (u: number, v: number) => ({ x: u * zoom, y: -v * zoom });
  const linePoints = (w: PartWall) =>
    wallPath(w).map((p) => `${p.u * zoom},${-p.v * zoom}`).join(' ');
  const gridRange = 40; // -40m .. +40m

  const closedLoops = useMemo(
    () => findClosedWallLoops(straightenCurves({ ...project, openings: [] }).walls),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.walls]
  );

  // Temporary closing-fill preview while drawing a wall
  const previewClosedLoops = useMemo(() => {
    if (activeTool !== 'wall' || !wallStart || !hoverPt) return [];
    const endPt = hoverWallSnap?.pt ?? hoverInference?.pt ?? hoverPt;
    if (Math.hypot(endPt.u - wallStart.u, endPt.v - wallStart.v) < 0.25) {
      return [];
    }
    const simWalls: PartWall[] = [...straightenCurves({ ...project, openings: [] }).walls];
    const applyTempSplit = (wallId: string, splitPt: Point2D) => {
      const idx = simWalls.findIndex((w) => w.id === wallId);
      if (idx === -1) return;
      const orig = simWalls[idx];
      const dx = orig.b.u - orig.a.u;
      const dv = orig.b.v - orig.a.v;
      const lenSq = dx * dx + dv * dv;
      if (lenSq < 1e-6) return;
      const t = ((splitPt.u - orig.a.u) * dx + (splitPt.v - orig.a.v) * dv) / lenSq;
      if (t <= 0.02 || t >= 0.98) return;
      simWalls.splice(
        idx,
        1,
        { ...orig, id: `${orig.id}-a`, b: splitPt },
        { ...orig, id: `${orig.id}-b`, a: splitPt }
      );
    };
    if (wallStartSplit) applyTempSplit(wallStartSplit.wallId, wallStartSplit.pt);
    if (hoverWallSnap) applyTempSplit(hoverWallSnap.wall.id, hoverWallSnap.pt);
    simWalls.push({
      id: '__preview__',
      a: wallStart,
      b: endPt,
      thicknessCm: wallThicknessCm,
      heightCm: wallHeightCm,
    });
    const allLoops = findClosedWallLoops(simWalls);
    return allLoops.length > closedLoops.length ? allLoops : [];
  }, [
    activeTool,
    wallStart,
    wallStartSplit,
    hoverPt,
    hoverInference,
    hoverWallSnap,
    project.walls,
    wallThicknessCm,
    wallHeightCm,
    closedLoops.length,
  ]);

  const hoverWallHit =
    (activeTool === 'door' || activeTool === 'window') && hoverPt
      ? findNearestWall(hoverPt)
      : null;

  const selectedWall =
    selectedItemIds.length <= 1
      ? project.walls.find((w) => w.id === selectedItemId) ?? null
      : null;

  // Group bounding box for multi-selection (OpenPlan3D style Copy / Delete / Move handle)
  let groupBox: {
    minU: number;
    maxU: number;
    minV: number;
    maxV: number;
    screenTopX: number;
    screenTopY: number;
    screenCenterX: number;
    screenCenterY: number;
  } | null = null;

  if (selectedItemIds.length > 1 && svgRef.current) {
    const selSet = new Set(selectedItemIds);
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const w of project.walls) {
      if (!selSet.has(w.id)) continue;
      minU = Math.min(minU, w.a.u, w.b.u);
      maxU = Math.max(maxU, w.a.u, w.b.u);
      minV = Math.min(minV, w.a.v, w.b.v);
      maxV = Math.max(maxV, w.a.v, w.b.v);
    }
    for (const o of project.objects) {
      if (!selSet.has(o.id)) continue;
      minU = Math.min(minU, o.u - 0.5);
      maxU = Math.max(maxU, o.u + 0.5);
      minV = Math.min(minV, o.v - 0.5);
      maxV = Math.max(maxV, o.v + 0.5);
    }
    if (Number.isFinite(minU)) {
      const pad = 0.6;
      minU -= pad;
      maxU += pad;
      minV -= pad;
      maxV += pad;
      const cx = svgRef.current.clientWidth * 0.5 + pan.x;
      const cy = svgRef.current.clientHeight * 0.5 + pan.y;
      const midU = (minU + maxU) * 0.5;
      const midV = (minV + maxV) * 0.5;
      groupBox = {
        minU,
        maxU,
        minV,
        maxV,
        screenTopX: cx + midU * zoom,
        screenTopY: cy - maxV * zoom,
        screenCenterX: cx + midU * zoom,
        screenCenterY: cy - midV * zoom,
      };
    }
  }
  let selectedWallScreen: { x: number; y: number; lengthCm: number } | null = null;
  if (selectedWall && svgRef.current) {
    const mid = pointOnWall(selectedWall, 0.5);
    const cx = svgRef.current.clientWidth * 0.5 + pan.x;
    const cy = svgRef.current.clientHeight * 0.5 + pan.y;
    selectedWallScreen = {
      x: cx + mid.u * zoom,
      y: cy - mid.v * zoom,
      lengthCm: Math.round(wallLength(selectedWall) * 100),
    };
  }

  const selectedOpening =
    selectedItemIds.length <= 1
      ? project.openings.find((o) => o.id === selectedItemId) ?? null
      : null;
  let selectedOpeningScreen: { x: number; y: number } | null = null;
  if (selectedOpening && svgRef.current) {
    const ow = project.walls.find((x) => x.id === selectedOpening.wallId);
    if (ow) {
      const { u: cu, v: cv } = pointOnWall(ow, selectedOpening.offsetT);
      const cx = svgRef.current.clientWidth * 0.5 + pan.x;
      const cy = svgRef.current.clientHeight * 0.5 + pan.y;
      selectedOpeningScreen = {
        x: cx + cu * zoom,
        y: cy - cv * zoom,
      };
    }
  }

  const selectedObject =
    selectedItemIds.length <= 1
      ? project.objects.find((o) => o.id === selectedItemId) ?? null
      : null;
  let selectedObjectScreen: { x: number; y: number } | null = null;
  if (selectedObject && svgRef.current) {
    const cx = svgRef.current.clientWidth * 0.5 + pan.x;
    const cy = svgRef.current.clientHeight * 0.5 + pan.y;
    selectedObjectScreen = {
      x: cx + selectedObject.u * zoom,
      y: cy - selectedObject.v * zoom,
    };
  }

  return (
    <div
      className="ps-canvas-wrap"
      onDragOver={(e) => {
        if (
          e.dataTransfer.types.includes('application/x-part-object') ||
          e.dataTransfer.types.includes('text/plain')
        ) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        const kind = (e.dataTransfer.getData('application/x-part-object') ||
          e.dataTransfer.getData('text/plain')) as PartObjectKind;
        if (!kind) return;
        e.preventDefault();
        const raw = screenToRawPlane(e.clientX, e.clientY);
        const newId = onAddObject({
          kind,
          u: snapQuarter(raw.u),
          v: snapQuarter(raw.v),
          rotationDeg: 0,
          baseElevationCm: activeTool === 'roof' ? placementElevationCm : 0,
        });
        onSelectItem(newId);
        if (activeTool !== 'roof') {
          onSelectTool('select');
        }
      }}
    >
      {/* Floating Object Quick-Bar (Copy, Rotate 45°, Delete) */}
      {selectedObject && selectedObjectScreen && (
        <div
          className="ps-wall-popover"
          style={{
            left: selectedObjectScreen.x,
            top: Math.max(24, selectedObjectScreen.y - 56),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="ps-opening-btn"
            onClick={() => {
              const newIds = onDuplicateItems([selectedObject.id]);
              if (newIds.length > 0) onSelectItem(newIds[0]);
            }}
            title="Copy object"
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            className="ps-opening-btn"
            onClick={() => onRotateObject(selectedObject.id)}
            title="Rotate 45°"
          >
            <RotateCw size={14} />
          </button>
          <button
            type="button"
            className="ps-wall-del-btn"
            onClick={() => {
              onDeleteItem(selectedObject.id);
              onSelectItem(null);
            }}
            title="Delete object"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}

      {/* Floating Door / Opening Quick-Bar (Copy, Flip Hinge, Flip Swing, Delete) */}
      {selectedOpening && selectedOpeningScreen && (
        <div
          className="ps-wall-popover"
          style={{
            left: selectedOpeningScreen.x,
            top: Math.max(24, selectedOpeningScreen.y - 56),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="ps-top-icon-btn"
            onClick={() => {
              const newId = onDuplicateOpening(selectedOpening.id);
              if (newId) onSelectItem(newId);
            }}
            title="Copy"
          >
            <Copy size={13} />
          </button>
          {selectedOpening.kind === 'door' &&
            (selectedOpening.doorStyle ?? 'standard') === 'standard' && (
              <>
                <button
                  type="button"
                  className="ps-top-icon-btn"
                  onClick={() =>
                    onUpdateOpening(selectedOpening.id, {
                      flipHinge: !selectedOpening.flipHinge,
                    })
                  }
                  title="Flip hinge left / right"
                >
                  <FlipHorizontal2 size={13} />
                </button>
                <button
                  type="button"
                  className="ps-top-icon-btn"
                  onClick={() =>
                    onUpdateOpening(selectedOpening.id, {
                      flipSide: !selectedOpening.flipSide,
                    })
                  }
                  title="Flip swing in / out"
                >
                  <FlipVertical2 size={13} />
                </button>
              </>
            )}
          <button
            type="button"
            className="ps-wall-del-btn"
            onClick={() => {
              onDeleteItem(selectedOpening.id);
              onSelectItem(null);
            }}
            title="Delete"
          >
            <Trash2 size={13} />
          </button>
        </div>
      )}
      {/* Group Selection Floating Pill (Copy | Delete) & Center Move Handle */}
      {groupBox && (
        <>
          <div
            className="ps-wall-popover"
            style={{
              left: groupBox.screenTopX,
              top: Math.max(20, groupBox.screenTopY - 42),
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="ps-mini-btn"
              style={{ padding: '4px 8px' }}
              onClick={() => {
                const newIds = onDuplicateItems(selectedItemIds);
                onSelectItems(newIds);
              }}
              title="Copy selected items"
            >
              <Copy size={13} />
              <span>Copy</span>
            </button>
            <button
              type="button"
              className="ps-wall-del-btn"
              onClick={() => {
                onDeleteItems(selectedItemIds);
                onSelectItems([]);
              }}
              title="Delete selected items"
            >
              <Trash2 size={13} />
            </button>
          </div>

          <button
            type="button"
            className="ps-group-move-handle"
            style={{
              left: groupBox.screenCenterX,
              top: groupBox.screenCenterY,
            }}
            title="Drag to move selection (snaps to other wall nodes)"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              const raw = screenToRawPlane(e.clientX, e.clientY);
              setGroupDragPt({ u: snapQuarter(raw.u), v: snapQuarter(raw.v) });
            }}
          >
            <Move size={15} />
          </button>
        </>
      )}

      {/* Floating Wall Quick-Bar (Adjust Length cm + Delete) */}
      {selectedWall && selectedWallScreen && !wallStart && (
        <div
          className={`ps-wall-popover${onUpdateWall ? ' docked' : ''}`}
          style={
            onUpdateWall
              ? { pointerEvents: dragCurve ? 'none' : undefined }
              : { left: selectedWallScreen.x, top: Math.max(24, selectedWallScreen.y - 54) }
          }
          onPointerDown={(e) => e.stopPropagation()}
        >
          {onUpdateWall && <span className="ps-wall-unit">Length</span>}
          <input
            type="number"
            min={20}
            step={5}
            className="ps-wall-len-input"
            value={selectedWallScreen.lengthCm}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (Number.isFinite(val) && val >= 20) {
                onResizeWall(selectedWall.id, val);
              }
            }}
            title="Wall Length (cm)"
          />
          <span className="ps-wall-unit">cm</span>
          <button
            type="button"
            className="ps-wall-del-btn"
            onClick={() => {
              onDeleteItem(selectedWall.id);
              onSelectItem(null);
            }}
            title="Delete wall"
          >
            <Trash2 size={14} />
          </button>
          {onUpdateWall && (
            <div className="ps-wall-more">
              <div className="ps-shape-btns" role="group" aria-label="Wall shape">
                {([['straight', 'Straight'], ['curve', 'Curve'], ['s', 'S']] as const).map(([shape, label]) => {
                  const n = selectedWall.curve?.length ?? 0;
                  const on = shape === 'straight' ? n === 0 : shape === 'curve' ? n === 1 : n > 1;
                  return (
                    <button
                      key={shape}
                      type="button"
                      aria-pressed={on}
                      onClick={() => !on && onUpdateWall(selectedWall.id, { curve: shapeWall(selectedWall, shape) })}
                    >
                      {label}
                    </button>
                  );
                })}
                {isCurved(selectedWall) && (
                  <button
                    type="button"
                    title="Add one more dot to drag"
                    onClick={() => onUpdateWall(selectedWall.id, { curve: addCurvePoint(selectedWall) })}
                  >
                    + dot
                  </button>
                )}
              </div>
              {([['Height', 'heightCm', 30, 1000], ['Thick', 'thicknessCm', 5, 200]] as const).map(([label, field, min, max]) => (
                <label key={field}>
                  {label}
                  <input
                    key={`${selectedWall.id}-${selectedWall[field]}`}
                    type="number"
                    min={min}
                    max={max}
                    className="ps-wall-len-input"
                    defaultValue={selectedWall[field]}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    onBlur={(e) => {
                      const n = Math.round(parseFloat(e.target.value));
                      if (!Number.isFinite(n)) e.target.value = String(selectedWall[field]);
                      else if (n !== selectedWall[field]) onUpdateWall(selectedWall.id, { [field]: Math.max(min, Math.min(max, n)) });
                    }}
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      )}
      {/* Minimal Zoom Pill */}
      <div className="ps-zoom-pill">
        <button
          type="button"
          className="ps-zoom-btn"
          onClick={() => setZoom((z) => Math.min(90, z * 1.2))}
          title="Zoom In"
        >
          +
        </button>
        <button
          type="button"
          className="ps-zoom-btn"
          onClick={() => setZoom((z) => Math.max(8, z * 0.83))}
          title="Zoom Out"
        >
          −
        </button>
        <button
          type="button"
          className="ps-zoom-btn"
          onClick={() => {
            setPan({ x: 80, y: 0 });
            setZoom(28);
          }}
          title="Center View"
        >
          ⌖
        </button>
      </div>

      <svg
        ref={svgRef}
        className="ps-svg"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g
          transform={`translate(${
            (svgRef.current?.clientWidth ?? 1000) * 0.5 + pan.x
          }, ${(svgRef.current?.clientHeight ?? 700) * 0.5 + pan.y})`}
        >
          {/* 1m minor & 5m major grid */}
          {Array.from({ length: gridRange * 2 + 1 }, (_, i) => -gridRange + i).map(
            (m) => {
              const isMajor = m % 5 === 0;
              const stroke =
                m === 0
                  ? 'rgba(56, 189, 248, 0.35)'
                  : isMajor
                  ? 'rgba(255, 255, 255, 0.08)'
                  : 'rgba(255, 255, 255, 0.03)';
              return (
                <React.Fragment key={m}>
                  <line
                    x1={m * zoom}
                    y1={-gridRange * zoom}
                    x2={m * zoom}
                    y2={gridRange * zoom}
                    stroke={stroke}
                    strokeWidth={m === 0 ? 1.4 : 1}
                  />
                  <line
                    x1={-gridRange * zoom}
                    y1={m * zoom}
                    x2={gridRange * zoom}
                    y2={m * zoom}
                    stroke={stroke}
                    strokeWidth={m === 0 ? 1.4 : 1}
                  />
                </React.Fragment>
              );
            }
          )}

          {/* Linked Mountain Cut Boundary */}
          {linkedCutPolygon && linkedCutPolygon.length >= 3 && (
            <polygon
              points={linkedCutPolygon
                .map((p) => {
                  const s = toSvg(p.u, p.v);
                  return `${s.x},${s.y}`;
                })
                .join(' ')}
              fill="rgba(245, 158, 11, 0.05)"
              stroke="rgba(245, 158, 11, 0.65)"
              strokeWidth={1.8}
              strokeDasharray="6 5"
            />
          )}

          {/* Fixed background shapes and guide walls (Floor planner) */}
          {(project.context ?? []).map((c, i) => (
            <polygon
              key={`ctx-${i}`}
              points={c.points
                .map((p) => {
                  const s = toSvg(p.u, p.v);
                  return `${s.x},${s.y}`;
                })
                .join(' ')}
              fill={c.color}
              fillOpacity={0.2}
              stroke={c.color}
              strokeOpacity={0.5}
              strokeWidth={1.2}
              pointerEvents="none"
            />
          ))}
          {traceWalls.map((w) => {
            return (
              <polyline
                key={`trace-${w.id}`}
                points={linePoints(w)}
                fill="none"
                stroke="#f59e0b"
                strokeOpacity={0.55}
                strokeWidth={2}
                strokeDasharray="6 5"
                pointerEvents="none"
              />
            );
          })}

          {/* Closed Wall Loop Fills + Area (m²) */}
          {(previewClosedLoops.length > 0 ? previewClosedLoops : closedLoops).map(
            (loop, idx) => {
            const area = Math.abs(polygonSignedArea(loop));
            const cx =
              loop.reduce((acc, p) => acc + p.u, 0) / loop.length;
            const cy =
              loop.reduce((acc, p) => acc + p.v, 0) / loop.length;
            const sc = toSvg(cx, cy);
            return (
              <g key={`loop-${idx}`} pointerEvents="none">
                <polygon
                  points={loop
                    .map((p) => {
                      const s = toSvg(p.u, p.v);
                      return `${s.x},${s.y}`;
                    })
                    .join(' ')}
                  fill="rgba(232, 197, 147, 0.24)"
                />
                <text
                  x={sc.x}
                  y={sc.y + (quietLengths ? Math.max(16, zoom * 0.62) : 0)}
                  opacity={quietLengths && Math.sqrt(area) * zoom < 46 ? 0 : 1}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="rgba(232, 197, 147, 0.78)"
                  fontSize={12}
                  fontWeight={600}
                >
                  {area.toFixed(1)} m²
                </text>
      </g>
            );
          })}

          {/* AI Draft Preview in Main 2D Viewer */}
          {aiDraftBlueprint && (() => {
            const s = toSvg(0, 0);
            const wPx = aiDraftBlueprint.w * zoom;
            const dPx = aiDraftBlueprint.d * zoom;
            return (
              <g transform={`translate(${s.x}, ${s.y})`}>
                <rect
                  x={-wPx / 2 - 4}
                  y={-dPx / 2 - 4}
                  width={wPx + 8}
                  height={dPx + 8}
                  rx={4}
                  fill="rgba(56, 189, 248, 0.08)"
                  stroke="#38bdf8"
                  strokeWidth={1.4}
                  strokeDasharray="4 3"
                />
                {renderBlueprint2D(aiDraftBlueprint, wPx, dPx, '#38bdf8')}
                <text
                  y={-dPx / 2 - 10}
                  textAnchor="middle"
                  fill="#7dd3fc"
                  fontSize={11}
                  fontWeight={600}
                >
                  AI Draft: {aiDraftBlueprint.label} ({aiDraftBlueprint.w}×{aiDraftBlueprint.d}m)
                </text>
      </g>
            );
          })()}

          {/* Placed Objects */}
          {project.objects.map((obj) => {
            const spec = getObjectSpec(obj.kind, customBlueprints);
            const s = toSvg(obj.u, obj.v);
            const isSel =
              selectedItemId === obj.id || selectedItemIds.includes(obj.id);
            const wM = obj.widthCm ? obj.widthCm / 100 : spec.w;
            const dM = obj.depthCm ? obj.depthCm / 100 : spec.d;
            const wPx = wM * zoom;
            const dPx = dM * zoom;
            const strokeCol = isSel ? '#38bdf8' : 'rgba(226, 232, 240, 0.72)';
            const fillCol = isSel
              ? 'rgba(56, 189, 248, 0.22)'
              : 'rgba(203, 213, 225, 0.16)';
            const detailStroke = isSel ? '#7dd3fc' : 'rgba(226, 232, 240, 0.55)';

            const renderSymbol = () => {
              if (obj.kind === 'RoomLabel') {
                const lines = (obj.text || 'Room').split('\n');
                const fs = Math.max(9, Math.min(17, zoom * 0.42));
                return (
                  <g transform={`rotate(${obj.rotationDeg})`}>
                    <rect
                      x={-Math.max(...lines.map((l) => l.length)) * fs * 0.3 - 6}
                      y={-lines.length * fs * 0.62 - 3}
                      width={Math.max(...lines.map((l) => l.length)) * fs * 0.6 + 12}
                      height={lines.length * fs * 1.24 + 6}
                      rx={5}
                      fill={isSel ? 'rgba(56,189,248,0.25)' : 'rgba(13,17,23,0.55)'}
                    />
                    {lines.map((l, i) => (
                      <text
                        key={i}
                        y={(i - (lines.length - 1) / 2) * fs * 1.2}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={isSel ? '#7dd3fc' : '#fde9c8'}
                        fontSize={fs}
                        fontWeight={700}
                      >
                        {l}
                      </text>
                    ))}
                  </g>
                );
              }
              if (spec.blueprint) {
                return renderBlueprint2D(
                  spec.blueprint,
                  wPx,
                  dPx,
                  isSel ? '#38bdf8' : undefined
                );
              }
              switch (obj.kind) {
                case 'Sofa':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={3} fill="#a67c52" fillOpacity={0.35} stroke={strokeCol} strokeWidth={1.4} />
                      <rect x={-wPx * 0.44} y={-dPx * 0.42} width={wPx * 0.88} height={dPx * 0.24} rx={2} fill={fillCol} stroke={detailStroke} strokeWidth={1} />
                      {[-0.28, 0, 0.28].map((ox, idx) => (
                        <rect key={idx} x={ox * wPx - wPx * 0.13} y={-dPx * 0.14} width={wPx * 0.26} height={dPx * 0.56} rx={2} fill={fillCol} stroke={detailStroke} strokeWidth={1} />
                      ))}
                    </>
                  );
                case 'Armchair':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={3} fill="#a67c52" fillOpacity={0.35} stroke={strokeCol} strokeWidth={1.4} />
                      <rect x={-wPx * 0.36} y={-dPx * 0.42} width={wPx * 0.72} height={dPx * 0.24} rx={2} fill={fillCol} stroke={detailStroke} strokeWidth={1} />
                      <rect x={-wPx * 0.34} y={-dPx * 0.14} width={wPx * 0.68} height={dPx * 0.54} rx={2} fill={fillCol} stroke={detailStroke} strokeWidth={1} />
                    </>
                  );
                case 'CoffeeTable':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={2} fill="#c89d6c" fillOpacity={0.42} stroke={strokeCol} strokeWidth={1.4} />
                      <rect x={-wPx * 0.42} y={-dPx * 0.38} width={wPx * 0.84} height={dPx * 0.76} rx={1} fill="none" stroke={detailStroke} strokeWidth={0.8} strokeDasharray="3 2" />
                    </>
                  );
                case 'Bed':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={3} fill={fillCol} stroke={strokeCol} strokeWidth={1.4} />
                      {/* Headboard */}
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx * 0.08} fill="#78583c" fillOpacity={0.65} />
                      {/* Pillows */}
                      <rect x={-wPx * 0.42} y={-dPx * 0.38} width={wPx * 0.38} height={dPx * 0.18} rx={2} fill="#e2e8f0" fillOpacity={0.45} stroke={detailStroke} strokeWidth={1} />
                      <rect x={wPx * 0.04} y={-dPx * 0.38} width={wPx * 0.38} height={dPx * 0.18} rx={2} fill="#e2e8f0" fillOpacity={0.45} stroke={detailStroke} strokeWidth={1} />
                      {/* Duvet fold */}
                      <rect x={-wPx * 0.46} y={-dPx * 0.12} width={wPx * 0.92} height={dPx * 0.58} rx={2} fill="#4d7c0f" fillOpacity={0.38} stroke={detailStroke} strokeWidth={1} />
                    </>
                  );
                case 'Wardrobe':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={1} fill="#8b6946" fillOpacity={0.45} stroke={strokeCol} strokeWidth={1.4} />
                      <line x1={-wPx * 0.45} y1={dPx * 0.38} x2={wPx * 0.45} y2={dPx * 0.38} stroke={detailStroke} strokeWidth={1} />
                      <line x1={0} y1={-dPx * 0.4} x2={0} y2={dPx * 0.38} stroke={detailStroke} strokeWidth={0.9} />
                    </>
                  );
                case 'Island':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={2} fill="#64748b" fillOpacity={0.45} stroke={strokeCol} strokeWidth={1.4} />
                      <rect x={-wPx * 0.44} y={-dPx * 0.38} width={wPx * 0.88} height={dPx * 0.76} rx={1} fill="none" stroke={detailStroke} strokeWidth={0.8} />
                    </>
                  );
                case 'SinkCounter':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={2} fill="#64748b" fillOpacity={0.4} stroke={strokeCol} strokeWidth={1.4} />
                      <rect x={-wPx * 0.34} y={-dPx * 0.32} width={wPx * 0.68} height={dPx * 0.64} rx={3} fill="rgba(15,23,42,0.45)" stroke={detailStroke} strokeWidth={1.1} />
                      <circle cx={0} cy={-dPx * 0.12} r={Math.max(2, zoom * 0.05)} fill={detailStroke} />
                    </>
                  );
                case 'Stove':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={2} fill="#334155" fillOpacity={0.6} stroke={strokeCol} strokeWidth={1.4} />
                      {[
                        [-0.22, -0.2],
                        [0.22, -0.2],
                        [-0.22, 0.2],
                        [0.22, 0.2],
                      ].map(([bx, by], idx) => (
                        <circle
                          key={idx}
                          cx={bx * wPx}
                          cy={by * dPx}
                          r={Math.min(wPx, dPx) * 0.14}
                          fill="rgba(15,23,42,0.5)"
                          stroke={detailStroke}
                          strokeWidth={1.2}
                        />
                      ))}
                    </>
                  );
                case 'Freezer':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={2} fill="#cbd5e1" fillOpacity={0.35} stroke={strokeCol} strokeWidth={1.4} />
                      <line x1={-wPx * 0.22} y1={0} x2={wPx * 0.22} y2={0} stroke={detailStroke} strokeWidth={1.1} />
                      <line x1={0} y1={-dPx * 0.22} x2={0} y2={dPx * 0.22} stroke={detailStroke} strokeWidth={1.1} />
                      <line x1={-wPx * 0.16} y1={-dPx * 0.16} x2={wPx * 0.16} y2={dPx * 0.16} stroke={detailStroke} strokeWidth={0.9} />
                      <line x1={-wPx * 0.16} y1={dPx * 0.16} x2={wPx * 0.16} y2={-dPx * 0.16} stroke={detailStroke} strokeWidth={0.9} />
                    </>
                  );
                case 'Toilet':
                  return (
                    <>
                      <rect x={-wPx * 0.46} y={-dPx * 0.48} width={wPx * 0.92} height={dPx * 0.26} rx={2} fill="#e2e8f0" fillOpacity={0.45} stroke={strokeCol} strokeWidth={1.3} />
                      <ellipse cx={0} cy={dPx * 0.12} rx={wPx * 0.38} ry={dPx * 0.36} fill="#e2e8f0" fillOpacity={0.35} stroke={strokeCol} strokeWidth={1.3} />
                      <ellipse cx={0} cy={dPx * 0.14} rx={wPx * 0.2} ry={dPx * 0.2} fill="rgba(15,23,42,0.35)" stroke={detailStroke} strokeWidth={0.9} />
                    </>
                  );
                case 'Vanity':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={2} fill="#a67c52" fillOpacity={0.4} stroke={strokeCol} strokeWidth={1.4} />
                      <rect x={-wPx * 0.32} y={-dPx * 0.3} width={wPx * 0.64} height={dPx * 0.6} rx={3} fill="#e2e8f0" fillOpacity={0.35} stroke={detailStroke} strokeWidth={1.1} />
                      <circle cx={0} cy={0} r={Math.max(2, zoom * 0.04)} fill={detailStroke} />
                    </>
                  );
                case 'Shower':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={2} fill="rgba(125, 211, 252, 0.16)" stroke={strokeCol} strokeWidth={1.4} />
                      <line x1={-wPx / 2} y1={-dPx / 2} x2={wPx / 2} y2={dPx / 2} stroke={detailStroke} strokeWidth={0.8} strokeDasharray="3 3" />
                      <line x1={wPx / 2} y1={-dPx / 2} x2={-wPx / 2} y2={dPx / 2} stroke={detailStroke} strokeWidth={0.8} strokeDasharray="3 3" />
                      <circle cx={0} cy={0} r={Math.max(2.5, zoom * 0.05)} fill={detailStroke} />
                    </>
                  );
                case 'Lounger':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={3} fill="#d6cbb8" fillOpacity={0.35} stroke={strokeCol} strokeWidth={1.4} />
                      <rect x={-wPx * 0.4} y={-dPx * 0.42} width={wPx * 0.8} height={dPx * 0.26} rx={2} fill={fillCol} stroke={detailStroke} strokeWidth={1} />
                      <line x1={-wPx * 0.42} y1={-dPx * 0.1} x2={wPx * 0.42} y2={-dPx * 0.1} stroke={detailStroke} strokeWidth={1} />
                    </>
                  );
                case 'FirePit': {
                  const r = Math.min(wPx, dPx) * 0.5;
                  return (
                    <>
                      <circle cx={0} cy={0} r={r} fill="#475569" fillOpacity={0.5} stroke={strokeCol} strokeWidth={1.5} />
                      <circle cx={0} cy={0} r={r * 0.65} fill="#1e293b" fillOpacity={0.75} stroke={detailStroke} strokeWidth={1} />
                      <circle cx={0} cy={0} r={r * 0.25} fill="#f97316" fillOpacity={0.7} />
                    </>
                  );
                }
                case 'Plant': {
                  const r = Math.min(wPx, dPx) * 0.48;
                  return (
                    <>
                      <circle cx={0} cy={0} r={r} fill="#22c55e" fillOpacity={0.28} stroke={isSel ? '#38bdf8' : '#4ade80'} strokeWidth={1.4} />
                      <circle cx={-r * 0.25} cy={-r * 0.2} r={r * 0.45} fill="#16a34a" fillOpacity={0.35} />
                      <circle cx={r * 0.25} cy={r * 0.18} r={r * 0.4} fill="#15803d" fillOpacity={0.35} />
                    </>
                  );
                }
                case 'LinearTruss': {
                  const segs = 8;
                  const pts: string[] = [];
                  for (let i = 0; i <= segs; i++) {
                    const px = -wPx * 0.5 + (i / segs) * wPx;
                    const py = i % 2 === 0 ? dPx * 0.35 : -dPx * 0.35;
                    pts.push(`${px},${py}`);
                  }
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={1} fill="#334155" fillOpacity={0.55} stroke={strokeCol} strokeWidth={1.3} />
                      <polyline points={pts.join(' ')} fill="none" stroke={detailStroke} strokeWidth={1} />
                    </>
                  );
                }
                case 'WoodBeam':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={1} fill="#78350f" fillOpacity={0.55} stroke={isSel ? '#38bdf8' : '#d97706'} strokeWidth={1.3} />
                      <line x1={-wPx * 0.48} y1={0} x2={wPx * 0.48} y2={0} stroke="#f59e0b" strokeOpacity={0.45} strokeWidth={0.9} />
                    </>
                  );
                case 'WoodBoard':
                  return (
                    <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={1} fill="#b45309" fillOpacity={0.42} stroke={isSel ? '#38bdf8' : '#fbbf24'} strokeWidth={1.1} />
                  );
                case 'RoofSlab':
                  return (
                    <>
                      <rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} rx={2} fill="#334155" fillOpacity={0.35} stroke={strokeCol} strokeWidth={1.5} />
                      <rect x={-wPx / 2 + 4} y={-dPx / 2 + 4} width={Math.max(4, wPx - 8)} height={Math.max(4, dPx - 8)} rx={1} fill="none" stroke={detailStroke} strokeDasharray="4 3" strokeWidth={0.9} />
                    </>
                  );
              }
            };

            const isElevated = (obj.baseElevationCm ?? 0) > 0;
            const isUnderlayInRoof = isRoofLayer && !isElevated;
            const isDimmedElevated = !isRoofLayer && isElevated;
            const isLocked = isUnderlayInRoof || isDimmedElevated;

            return (
              <g
                key={obj.id}
                transform={`translate(${s.x}, ${s.y}) rotate(${-obj.rotationDeg})`}
                opacity={isUnderlayInRoof ? 0.22 : isDimmedElevated ? 0.35 : 1}
                style={{ cursor: isLocked ? 'default' : 'grab' }}
                pointerEvents={isLocked ? 'none' : 'auto'}
                onPointerDown={(e) => {
                  if (isLocked) return;
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  onSelectItem(obj.id);
                  setDraggingObjId(obj.id);
                }}
              >
                {renderSymbol()}
      </g>
            );
          })}

          {/* Walls */}
          {project.walls.map((w) => {
            const sa = toSvg(w.a.u, w.a.v);
            const sb = toSvg(w.b.u, w.b.v);
            const lenM = wallLength(w);
            const midP = pointOnWall(w, 0.5);
            const strokeW = Math.max(3, (w.thicknessCm / 100) * zoom);
            const isSel =
              selectedItemId === w.id || selectedItemIds.includes(w.id);
            const isEqualMatch = hoverInference?.equalLengthWallId === w.id;
            return (
              <g
                key={w.id}
                opacity={isRoofLayer ? 0.25 : 1}
                pointerEvents={isRoofLayer ? 'none' : 'auto'}
                style={{
                  cursor:
                    isRoofLayer
                      ? 'crosshair'
                      : isSel && activeTool === 'select'
                      ? 'move'
                      : !wallStart
                      ? 'pointer'
                      : 'crosshair',
                }}
                onPointerDown={(e) => {
                  if (wallStart) return;
                  if (activeTool === 'door' || activeTool === 'window') return;
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  if (activeTool === 'select' && selectedItemIds.includes(w.id)) {
                    const raw = screenToRawPlane(e.clientX, e.clientY);
                    setGroupDragPt({
                      u: snapQuarter(raw.u),
                      v: snapQuarter(raw.v),
                    });
                    return;
                  }
                  onSelectItem(w.id);
                }}
              >
                <polyline
                  points={linePoints(w)}
                  fill="none"
                  strokeLinejoin="round"
                  stroke={isEqualMatch ? '#60a5fa' : isSel ? '#38bdf8' : '#e6edf3'}
                  strokeWidth={strokeW}
                  strokeLinecap="square"
                />
                {(!quietLengths || isSel || lenM * zoom > 70) && <text
                  x={midP.u * zoom}
                  y={-midP.v * zoom - strokeW * 0.7 - 6}
                  textAnchor="middle"
                  fill={isEqualMatch ? '#60a5fa' : '#9aa4b2'}
                  fontSize={11}
                  fontWeight={isEqualMatch ? 700 : 400}
                >
                  {lenM.toFixed(2)}m{isEqualMatch ? ' =' : ''}
                </text>}

                {/* Draggable End Nodes when not mid-wall-chain */}
                {!wallStart && activeTool !== 'door' && activeTool !== 'window' && (
                  <>
                    <circle
                      cx={sa.x}
                      cy={sa.y}
                      r={isSel ? 5 : 3.5}
                      fill={isSel ? '#38bdf8' : '#ffffff'}
                      stroke="#0d1117"
                      strokeWidth={1.4}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        onSelectItem(w.id);
                        setDraggingNodePt({ ...w.a });
                      }}
                    />
                    <circle
                      cx={sb.x}
                      cy={sb.y}
                      r={isSel ? 5 : 3.5}
                      fill={isSel ? '#38bdf8' : '#ffffff'}
                      stroke="#0d1117"
                      strokeWidth={1.4}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        onSelectItem(w.id);
                        setDraggingNodePt({ ...w.b });
                      }}
                    />
                  </>
                )}
      </g>
            );
          })}

          {/* Doors & Windows */}
          {project.openings.map((op) => {
            const w = project.walls.find((x) => x.id === op.wallId);
            if (!w) return null;
            const { u: cu, v: cv, du: ux, dv: uy } = pointOnWall(w, op.offsetT);
            // Perpendicular normal in plane (u, v)
            const nx = -uy;
            const ny = ux;
            const wM = op.widthCm / 100;
            const halfW = wM * 0.5;
            const p0 = toSvg(cu - ux * halfW, cv - uy * halfW);
            const p1 = toSvg(cu + ux * halfW, cv + uy * halfW);
            const pc = toSvg(cu, cv);
            const strokeW = Math.max(4, (w.thicknessCm / 100) * zoom + 2);
            const isSel = selectedItemId === op.id;

            if (op.kind === 'window') {
              return (
                <g
                  key={op.id}
                  opacity={isRoofLayer ? 0.22 : 1}
                  pointerEvents={isRoofLayer ? 'none' : 'auto'}
                  style={{ cursor: isRoofLayer ? 'default' : 'grab' }}
                  onPointerDown={(e) => {
                    if (isRoofLayer) return;
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    onSelectItem(op.id);
                    setDraggingOpeningId(op.id);
                  }}
                >
                  <line
                    x1={p0.x}
                    y1={p0.y}
                    x2={p1.x}
                    y2={p1.y}
                    stroke={isSel ? '#fbbf24' : '#38bdf8'}
                    strokeWidth={strokeW}
                  />
                  {isSel && (
                    <>
                      <circle cx={p0.x} cy={p0.y} r={5.5} fill="#38bdf8" />
                      <circle
                        cx={pc.x}
                        cy={pc.y}
                        r={6}
                        fill="#38bdf8"
                        stroke="#0d1117"
                        strokeWidth={1.5}
                        style={{ cursor: 'grab' }}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          setDraggingOpeningId(op.id);
                        }}
                      />
                      <circle cx={p1.x} cy={p1.y} r={5.5} fill="#38bdf8" />
                    </>
                  )}
        </g>
              );
            }

            // Door architectural symbols
            const style = op.doorStyle ?? 'standard';
            const sideSign = op.flipSide ? -1 : 1;
            const hingeAtP1 = !!op.flipHinge;
            const hingePt2D = hingeAtP1
              ? { u: cu + ux * halfW, v: cv + uy * halfW }
              : { u: cu - ux * halfW, v: cv - uy * halfW };
            const latchPt2D = hingeAtP1
              ? { u: cu - ux * halfW, v: cv - uy * halfW }
              : { u: cu + ux * halfW, v: cv + uy * halfW };
            const openTip2D = {
              u: hingePt2D.u + nx * sideSign * wM,
              v: hingePt2D.v + ny * sideSign * wM,
            };

            const sHinge = toSvg(hingePt2D.u, hingePt2D.v);
            const sLatch = toSvg(latchPt2D.u, latchPt2D.v);
            const sTip = toSvg(openTip2D.u, openTip2D.v);
            const rPx = wM * zoom;
            // SVG sweep flag so the quarter-circle arc bows outward between sTip and sLatch
            const crossZ =
              (sTip.x - sHinge.x) * (sLatch.y - sHinge.y) -
              (sTip.y - sHinge.y) * (sLatch.x - sHinge.x);
            const sweepFlag = crossZ >= 0 ? 1 : 0;

            return (
              <g
                key={op.id}
                opacity={isRoofLayer ? 0.22 : 1}
                pointerEvents={isRoofLayer ? 'none' : 'auto'}
                style={{ cursor: isRoofLayer ? 'default' : 'grab' }}
                onPointerDown={(e) => {
                  if (isRoofLayer) return;
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  onSelectItem(op.id);
                  setDraggingOpeningId(op.id);
                }}
              >
                {/* Clear wall gap */}
                <line
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke="#0d1117"
                  strokeWidth={strokeW + 1}
                />
                {/* Crisp white/blue frame rails */}
                <line
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke={isSel ? '#38bdf8' : '#cbd5e1'}
                  strokeWidth={strokeW}
                  strokeOpacity={0.28}
                />

                {style === 'standard' && (
                  <>
                    {/* Door leaf */}
                    <line
                      x1={sHinge.x}
                      y1={sHinge.y}
                      x2={sTip.x}
                      y2={sTip.y}
                      stroke={isSel ? '#38bdf8' : '#e6edf3'}
                      strokeWidth={2}
                    />
                    {/* 90-degree swing arc */}
                    <path
                      d={`M ${sTip.x} ${sTip.y} A ${rPx} ${rPx} 0 0 ${sweepFlag} ${sLatch.x} ${sLatch.y}`}
                      fill="none"
                      stroke={isSel ? '#38bdf8' : '#94a3b8'}
                      strokeWidth={1.3}
                    />
                  </>
                )}

                {style === 'sliding' && (
                  <>
                    {/* Two overlapping offset sliding panels */}
                    <line
                      x1={p0.x + (-ny * 2)}
                      y1={p0.y + (-nx * 2)}
                      x2={pc.x + ux * (rPx * 0.08) + (-ny * 2)}
                      y2={pc.y - uy * (rPx * 0.08) + (-nx * 2)}
                      stroke={isSel ? '#38bdf8' : '#e6edf3'}
                      strokeWidth={2}
                    />
                    <line
                      x1={pc.x - ux * (rPx * 0.08) + ny * 2}
                      y1={pc.y + uy * (rPx * 0.08) + nx * 2}
                      x2={p1.x + ny * 2}
                      y2={p1.y + nx * 2}
                      stroke={isSel ? '#38bdf8' : '#e6edf3'}
                      strokeWidth={2}
                    />
                  </>
                )}

                {style === 'doorway' && (
                  <>
                    {/* Simple doorway: subtle threshold line */}
                    <line
                      x1={p0.x}
                      y1={p0.y}
                      x2={p1.x}
                      y2={p1.y}
                      stroke={isSel ? '#38bdf8' : '#64748b'}
                      strokeWidth={1.2}
                      strokeDasharray="3 3"
                    />
                  </>
                )}

                {/* 3 blue selection handles (center slides along wall) */}
                {isSel && (
                  <>
                    <circle cx={p0.x} cy={p0.y} r={5.5} fill="#38bdf8" />
                    <circle
                      cx={pc.x}
                      cy={pc.y}
                      r={6}
                      fill="#38bdf8"
                      stroke="#0d1117"
                      strokeWidth={1.5}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        setDraggingOpeningId(op.id);
                      }}
                    />
                    <circle cx={p1.x} cy={p1.y} r={5.5} fill="#38bdf8" />
                  </>
                )}
      </g>
            );
          })}

          {/* Group Selection Dashed Bounding Box & Node-Snap Highlight */}
          {groupBox && (
            <rect
              x={groupBox.minU * zoom}
              y={-groupBox.maxV * zoom}
              width={(groupBox.maxU - groupBox.minU) * zoom}
              height={(groupBox.maxV - groupBox.minV) * zoom}
              fill="rgba(167, 139, 250, 0.08)"
              stroke="#a78bfa"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              pointerEvents="none"
            />
          )}

          {snappedGroupNode && (
            <circle
              cx={toSvg(snappedGroupNode.u, snappedGroupNode.v).x}
              cy={toSvg(snappedGroupNode.u, snappedGroupNode.v).y}
              r={8}
              fill="rgba(56, 189, 248, 0.35)"
              stroke="#38bdf8"
              strokeWidth={2}
              pointerEvents="none"
            />
          )}

          {/* Marquee Selection Box */}
          {marqueeDrag && (
            <rect
              x={Math.min(marqueeDrag.start.u, marqueeDrag.cur.u) * zoom}
              y={-Math.max(marqueeDrag.start.v, marqueeDrag.cur.v) * zoom}
              width={Math.abs(marqueeDrag.cur.u - marqueeDrag.start.u) * zoom}
              height={Math.abs(marqueeDrag.cur.v - marqueeDrag.start.v) * zoom}
              fill="rgba(56, 189, 248, 0.14)"
              stroke="#38bdf8"
              strokeWidth={1.5}
              strokeDasharray="5 3"
              pointerEvents="none"
            />
          )}

          {/* Dots that bend the selected wall */}
          {onUpdateWall && selectedWall && activeTool === 'select' &&
            selectedWall.curve?.map((p, index) => {
              const q = toSvg(p.u, p.v);
              return (
                <circle
                  key={`curve-${index}`}
                  className="ps-curve-dot"
                  cx={q.x}
                  cy={q.y}
                  r={7}
                  fill="#f59e0b"
                  stroke="#0d1117"
                  strokeWidth={2}
                  style={{ cursor: 'grab' }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    setDragCurve({ wallId: selectedWall.id, index });
                  }}
                >
                  <title>Drag to bend the wall</title>
                </circle>
              );
            })}

          {/* Hover preview for Door / Window */}
          {hoverWallHit && (
            (() => {
              const w = hoverWallHit.wall;
              const { u: cu, v: cv, du: ux, dv: uy } = pointOnWall(w, hoverWallHit.t);
              const halfW =
                (activeTool === 'door' ? doorWidthCm : windowWidthCm) / 200;
              const p0 = toSvg(cu - ux * halfW, cv - uy * halfW);
              const p1 = toSvg(cu + ux * halfW, cv + uy * halfW);
              return (
                <line
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke={activeTool === 'door' ? '#4ade80' : '#38bdf8'}
                  strokeOpacity={0.65}
                  strokeWidth={Math.max(5, (w.thicknessCm / 100) * zoom + 3)}
                />
              );
            })()
          )}

          {/* Hover Wall T-Junction Indicator (Blue dashed centerline + node) */}
          {activeTool === 'wall' && hoverWallSnap && (
            <g pointerEvents="none">
              <polyline
                points={linePoints(hoverWallSnap.wall)}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={2}
                strokeDasharray="6 5"
              />
              <circle
                cx={toSvg(hoverWallSnap.pt.u, hoverWallSnap.pt.v).x}
                cy={toSvg(hoverWallSnap.pt.u, hoverWallSnap.pt.v).y}
                r={6}
                fill="rgba(56, 189, 248, 0.28)"
                stroke="#38bdf8"
                strokeWidth={2}
              />
    </g>
          )}

          {/* Rubber-band Wall Preview + Light-Blue Inference Guides */}
          {activeTool === 'wall' && wallStart && hoverPt && (
            (() => {
              const endPt = hoverWallSnap?.pt ?? hoverInference?.pt ?? hoverPt;
              const sa = toSvg(wallStart.u, wallStart.v);
              const sb = toSvg(endPt.u, endPt.v);
              const lenM = Math.hypot(
                endPt.u - wallStart.u,
                endPt.v - wallStart.v
              );
              const strokeW = Math.max(3, (wallThicknessCm / 100) * zoom);
              const badgeParts: string[] = [`${lenM.toFixed(2)} m`];
              if (hoverInference?.isHorizontal) badgeParts.push('H');
              if (hoverInference?.isVertical) badgeParts.push('V');
              if (hoverInference?.equalLengthWallId) badgeParts.push('=');

              return (
                <g pointerEvents="none">
                  {/* Light-blue Horizontal / Vertical guide lines */}
                  {hoverInference?.isHorizontal && (
                    <line
                      x1={-gridRange * zoom}
                      y1={sa.y}
                      x2={gridRange * zoom}
                      y2={sa.y}
                      stroke="#60a5fa"
                      strokeWidth={1}
                      strokeOpacity={0.65}
                    />
                  )}
                  {hoverInference?.isVertical && (
                    <line
                      x1={sa.x}
                      y1={-gridRange * zoom}
                      x2={sa.x}
                      y2={gridRange * zoom}
                      stroke="#60a5fa"
                      strokeWidth={1}
                      strokeOpacity={0.65}
                    />
                  )}

                  {/* Light-blue corner alignment lines */}
                  {hoverInference?.alignedCorners.map((c, idx) => {
                    const sc = toSvg(c.u, c.v);
                    return (
                      <line
                        key={idx}
                        x1={sb.x}
                        y1={sb.y}
                        x2={sc.x}
                        y2={sc.y}
                        stroke="#60a5fa"
                        strokeWidth={1}
                        strokeDasharray="4 3"
                        strokeOpacity={0.75}
                      />
                    );
                  })}

                  {/* Active wall body + light-blue thickness outline */}
                  <line
                    x1={sa.x}
                    y1={sa.y}
                    x2={sb.x}
                    y2={sb.y}
                    stroke="#fbbf24"
                    strokeWidth={strokeW}
                    strokeLinecap="square"
                  />
                  <line
                    x1={sa.x}
                    y1={sa.y}
                    x2={sb.x}
                    y2={sb.y}
                    stroke="#60a5fa"
                    strokeWidth={strokeW + 4}
                    strokeOpacity={0.35}
                    strokeLinecap="square"
                  />
                  <circle cx={sb.x} cy={sb.y} r={3.5} fill="#ffffff" />

                  <text
                    x={(sa.x + sb.x) / 2}
                    y={(sa.y + sb.y) / 2 - strokeW * 0.7 - 10}
                    textAnchor="middle"
                    fill="#60a5fa"
                    fontSize={12}
                    fontWeight={600}
                  >
                    {badgeParts.join(' · ')}
                  </text>
        </g>
              );
            })()
          )}
          {/* Roof Linear Pattern Live Preview & Mate Snap Highlight */}
          {activeTool === 'roof' && previewObjects.length > 0 && (
            <g pointerEvents="none">
              {previewObjects.map((po) => {
                const spec = getObjectSpec(po.kind, customBlueprints);
                const s = toSvg(po.u, po.v);
                const wPx = (po.widthCm ? po.widthCm / 100 : spec.w) * zoom;
                const dPx = (po.depthCm ? po.depthCm / 100 : spec.d) * zoom;
                return (
                  <g
                    key={po.id}
                    transform={`translate(${s.x}, ${s.y}) rotate(${-po.rotationDeg})`}
                  >
                    <rect
                      x={-wPx / 2}
                      y={-dPx / 2}
                      width={wPx}
                      height={dPx}
                      rx={1}
                      fill="rgba(56, 189, 248, 0.18)"
                      stroke="#38bdf8"
                      strokeWidth={1.3}
                      strokeDasharray="4 2"
                    />
                  </g>
                );
              })}
            </g>
          )}
          {activeTool === 'roof' && (roofMateMode || roofSpanPickStep) && hoverPt && (() => {
            const ref = findNearestRoofRef(hoverPt, Boolean(roofSpanPickStep));
            if (!ref) return null;
            if (ref.kind === 'vertex') {
              const sv = toSvg(ref.pt.u, ref.pt.v);
              return (
                <circle
                  cx={sv.x}
                  cy={sv.y}
                  r={6}
                  fill="rgba(56, 189, 248, 0.3)"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  pointerEvents="none"
                />
              );
            }
            const sa = toSvg(ref.a.u, ref.a.v);
            const sb = toSvg(ref.b.u, ref.b.v);
            const sp = toSvg(ref.pt.u, ref.pt.v);
            return (
              <g pointerEvents="none">
                <line
                  x1={sa.x}
                  y1={sa.y}
                  x2={sb.x}
                  y2={sb.y}
                  stroke="#38bdf8"
                  strokeWidth={3}
                  strokeOpacity={0.7}
                />
                <circle cx={sp.x} cy={sp.y} r={4.5} fill="#38bdf8" />
              </g>
            );
          })()}

          {/* Roof Linear Pattern Span Line Preview */}
          {activeTool === 'roof' && roofSpanStart && (
            <g pointerEvents="none">
              {(() => {
                const s0 = toSvg(roofSpanStart.u, roofSpanStart.v);
                const endPt = roofSpanEnd ?? hoverPt;
                const s1 = endPt ? toSvg(endPt.u, endPt.v) : null;
                return (
                  <>
                    <circle cx={s0.x} cy={s0.y} r={4.5} fill="#38bdf8" stroke="#0f172a" strokeWidth={1.2} />
                    {s1 && (
                      <>
                        <line
                          x1={s0.x}
                          y1={s0.y}
                          x2={s1.x}
                          y2={s1.y}
                          stroke="#38bdf8"
                          strokeWidth={1.6}
                          strokeDasharray="5 3"
                        />
                        <circle cx={s1.x} cy={s1.y} r={4.5} fill="#38bdf8" stroke="#0f172a" strokeWidth={1.2} />
                      </>
                    )}
                  </>
                );
              })()}
            </g>
          )}
        </g>
      </svg>
    </div>
  );
};
