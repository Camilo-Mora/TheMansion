import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CaretsToAxisDashedHorizontal,
  CaretsToAxisDashedVertical,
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
import { ContourLayer, type ContourLine } from './ContourLayer';
import { renderBlueprint2D } from './ObjectPreview';
import { findClosedWallLoops, polygonSignedArea } from '../engine/wallLoops';
import { levelWall, moveItems, moveNode, turnItems, type ItemTurn } from '../engine/partMutations';
import { NumberBox } from './NumberBox';
import { PlannerHelp } from './PlannerHelp';
import {
  addCurvePoint, isCurved, nearestOnWall, pointOnWall, shapeWall, straightenCurves, wallLength, wallPath, withEnds,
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
  /** The mountain's height lines, drawn behind everything (Floor planner) */
  contours?: ContourLine[];
  /** Hide wall lengths that would not fit at the current zoom (Floor planner) */
  quietLengths?: boolean;
  /** Replaces all walls while a corner or a wall is dragged; one key per drag (Floor planner) */
  onDragWalls?: (walls: PartWall[], key: string) => void;
  /** Replaces the plan after moving, turning or mirroring a selection; one key per drag (Floor planner) */
  onEditPlan?: (plan: PartProject, key: string) => void;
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

type View = { zoom: number; pan: { x: number; y: number } };
/** Where each plan was left, so that going to 3D and back keeps the zoom */
const lastView = new Map<string, View>();
interface WallDrag {
  key: string;
  start: Point2D;
  walls: PartWall[];
  /** a corner being moved, or null when the wall itself moves */
  node: Point2D | null;
  wall: PartWall;
}
/** Several selected things being moved, or turned around `centre`; always worked out from the plan at the start */
interface GroupDrag {
  key: string;
  start: Point2D;
  base: PartProject;
  ids: string[];
}
interface TurnDrag extends GroupDrag {
  centre: Point2D;
  box: { minU: number; maxU: number; minV: number; maxV: number };
  deg: number;
}
const samePt = (p: Point2D, q: Point2D) => Math.abs(p.u - q.u) < 0.02 && Math.abs(p.v - q.v) < 0.02;
const cm = (n: number) => Math.round(n * 100) / 100;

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
  contours,
  quietLengths = false,
  onUpdateWall,
  onDragWalls,
  onEditPlan,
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
  // The Floor planner uses the mouse like floorplanner.com; the mountain app keeps its own way
  const planner = !!onDragWalls;
  const [view, setViewState] = useState<View>({ zoom: 28, pan: { x: 80, y: 0 } });
  const { zoom, pan } = view;
  const viewRef = useRef<View>(view); // always the newest, also between two fast wheel steps
  const setView = (v: View) => {
    viewRef.current = v;
    if (planner) lastView.set(project.id, v);
    setViewState(v);
  };
  /** Zoom while the point (x, y) of the drawing area stays where it is */
  const zoomAt = (factor: number, x?: number, y?: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const v = viewRef.current;
    const next = Math.max(planner ? 4 : 8, Math.min(planner ? 300 : 90, v.zoom * factor));
    const k = next / v.zoom;
    const px = x === undefined ? (planner ? 120 : 0) : x - svg.clientWidth / 2;
    const py = y === undefined ? 0 : y - svg.clientHeight / 2;
    setView({ zoom: next, pan: { x: px - (px - v.pan.x) * k, y: py - (py - v.pan.y) * k } });
  };
  // Snapping reaches about 10 pixels, so zooming in gives finer control
  const tol = Math.min(0.6, 10 / zoom);
  const grid = zoom < 45 ? 0.25 : zoom < 100 ? 0.1 : 0.05;
  const toGrid = (n: number) => cm(Math.round(n / grid) * grid);
  const snapOff = useRef(false); // S held down
  const spaceDown = useRef(false);
  const press = useRef<{ x: number; y: number; moved: boolean; button: number; drew: boolean } | null>(null);
  const objGrab = useRef<Point2D>({ u: 0, v: 0 });
  const chainFirst = useRef<Point2D | null>(null);
  const [wallDrag, setWallDrag] = useState<WallDrag | null>(null);
  const [guides, setGuides] = useState<Array<{ from: Point2D; to: Point2D }>>([]);
  const [dragNote, setDragNote] = useState<{ at: Point2D; text: string } | null>(null);
  const [typed, setTyped] = useState('');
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
  const [groupDrag, setGroupDrag] = useState<GroupDrag | null>(null);
  const [turnDrag, setTurnDrag] = useState<TurnDrag | null>(null);
  const shiftHit = useRef<string | null>(null); // what is under a Shift + click
  const nodePress = useRef<{ wallId: string; index: number } | null>(null);
  const [nodeMenu, setNodeMenu] = useState<{ wallId: string; index: number; x: number; y: number } | null>(null);
  const [snappedGroupNode, setSnappedGroupNode] = useState<Point2D | null>(null);
  const [draggingOpeningId, setDraggingOpeningId] = useState<string | null>(null);

  const endChain = () => {
    setWallStart(null);
    setWallStartSplit(null);
    setHoverWallSnap(null);
    setHoverInference(null);
    setGuides([]);
    setTyped('');
    chainFirst.current = null;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (planner && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.code === 'Space') {
        e.preventDefault();
        spaceDown.current = true;
        return;
      }
      const k = e.key.toLowerCase();
      if (activeTool === 'wall' && wallStart) {
        if (/^[0-9.,]$/.test(k)) return setTyped((t) => t + (k === ',' ? '.' : k));
        if (k === 'backspace' && typed) return setTyped((t) => t.slice(0, -1));
        if (k === 'enter') return void placeTyped();
      }
      if (k === 's') snapOff.current = true;
      else if (k === 'f') fitView();
      else if (k === 'w') onSelectTool('wall');
    }
    if (e.key === 'Escape') {
      if (nodeMenu) return setNodeMenu(null);
      if (planner && activeTool !== 'select' && !wallStart) onSelectTool('select');
      endChain();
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
  const live = useRef({ onKey, zoomAt });
  useEffect(() => {
    live.current = { onKey, zoomAt };
  });
  useEffect(() => {
    const down = (e: KeyboardEvent) => live.current.onKey(e);
    const up = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 's') snapOff.current = false;
      if (e.code === 'Space') spaceDown.current = false;
    };
    const lost = () => {
      snapOff.current = false;
      spaceDown.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', lost);
    // React listens to the wheel passively, which lets the page scroll as well
    const svg = svgRef.current;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = svg!.getBoundingClientRect();
      const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
      const step = Math.max(-160, Math.min(160, px)) * (e.ctrlKey ? 0.008 : 0.0014);
      live.current.zoomAt(Math.exp(-step), e.clientX - box.left, e.clientY - box.top);
    };
    svg?.addEventListener('wheel', wheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', lost);
      svg?.removeEventListener('wheel', wheel);
    };
  }, []);

  // Reset chain when switching tools
  useEffect(() => {
    setWallStart(null);
    setTyped('');
    setGuides([]);
    chainFirst.current = null;
  }, [activeTool]);

  /** Show the whole plan, in the area to the right of the tool card */
  const fitView = () => {
    const pts: Point2D[] = [
      ...project.walls.flatMap(wallPath),
      ...project.objects.flatMap((o) => [{ u: o.u - 1, v: o.v - 1 }, { u: o.u + 1, v: o.v + 1 }]),
    ];
    if (!pts.length) return setView({ zoom: 28, pan: { x: 80, y: 0 } });
    const us = pts.map((p) => p.u);
    const vs = pts.map((p) => p.v);
    const [minU, maxU, minV, maxV] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const svg = svgRef.current;
    const availW = Math.max(300, (svg?.clientWidth ?? 1000) - 320);
    const availH = Math.max(300, (svg?.clientHeight ?? 700) - 100);
    const z = planner
      ? Math.min(availW / Math.max(4, maxU - minU), availH / Math.max(4, maxV - minV)) / 1.12
      : Math.min(availW, availH) / (Math.max(4, maxU - minU, maxV - minV) * 1.4);
    const next = Math.max(planner ? 4 : 10, Math.min(60, z));
    setView({ zoom: next, pan: { x: 120 - (minU + maxU) * 0.5 * next, y: (minV + maxV) * 0.5 * next } });
  };
  // Only when asked, or when another plan opens. Never because a wall changed.
  const fitted = useRef('');
  useEffect(() => {
    const now = `${project.id}:${centerSeq}`;
    if (centerSeq === 0 || fitted.current === now) return;
    const first = !fitted.current;
    fitted.current = now;
    const kept = planner && first ? lastView.get(project.id) : undefined;
    if (kept) setView(kept);
    else fitView();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerSeq, project.id]);

  /** Corners that can be seen on the screen, except the ones being moved */
  const cornersInView = (walls: PartWall[], skip: Point2D[] = []): Point2D[] => {
    const w = (svgRef.current?.clientWidth ?? 1000) / 2;
    const h = (svgRef.current?.clientHeight ?? 700) / 2;
    return walls
      .flatMap((x) => [x.a, x.b])
      .filter((p) => Math.abs(p.u * zoom + pan.x) < w && Math.abs(-p.v * zoom + pan.y) < h && !skip.some((q) => samePt(p, q)));
  };
  /** Lines a point up with others, separately left-right and up-down; what is not lined up goes to the grid */
  const alignTo = (p: Point2D, others: Point2D[]) => {
    const best = (axis: 'u' | 'v') => {
      const off = axis === 'u' ? 'v' : 'u';
      let hit: Point2D | null = null;
      let score = Infinity;
      for (const q of others) {
        const d = Math.abs(q[axis] - p[axis]);
        if (d > tol) continue;
        const sc = d + Math.abs(q[off] - p[off]) * 0.002; // of equal ones, the closest
        if (sc < score) {
          score = sc;
          hit = q;
        }
      }
      return hit;
    };
    if (snapOff.current) return { pt: { u: cm(p.u), v: cm(p.v) }, hits: [] as Point2D[] };
    const cu = best('u');
    const cv = best('v');
    return {
      pt: { u: cu ? cu.u : toGrid(p.u), v: cv ? cv.v : toGrid(p.v) },
      hits: [cu, cv].filter((q): q is Point2D => !!q),
    };
  };
  const nearestCorner = (raw: Point2D, corners: Point2D[]) => {
    let hit: Point2D | null = null;
    let d = snapOff.current ? 0 : tol * 1.2;
    for (const c of corners) {
      const e = Math.hypot(raw.u - c.u, raw.v - c.v);
      if (e < d) {
        d = e;
        hit = c;
      }
    }
    return hit;
  };
  /** Place on a wall under the pointer; keeps the wall being drawn level or plumb if it is */
  const wallUnder = (raw: Point2D, inf?: WallInference | null, walls = project.walls) => {
    if (snapOff.current) return null;
    let hit: { wall: PartWall; pt: Point2D } | null = null;
    let d = tol;
    for (const w of walls) {
      const n = nearestOnWall(raw, w);
      if (n.dist < d) {
        d = n.dist;
        hit = { wall: w, pt: { u: cm(n.u), v: cm(n.v) } };
      }
    }
    if (hit && inf && (inf.isHorizontal || inf.isVertical)) {
      const ax = inf.isHorizontal ? 'v' : 'u';
      const path = wallPath(hit.wall);
      for (let i = 1; i < path.length; i++) {
        const [p, q] = [path[i - 1], path[i]];
        const t = (inf.pt[ax] - p[ax]) / (q[ax] - p[ax] || 1e-9);
        const c = { u: p.u + (q.u - p.u) * t, v: p.v + (q.v - p.v) * t };
        if (t >= 0 && t <= 1 && Math.hypot(c.u - raw.u, c.v - raw.v) < tol * 2) hit.pt = { u: cm(c.u), v: cm(c.v), [ax]: inf.pt[ax] };
      }
    }
    return hit;
  };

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

    if (activeTool !== 'wall') return empty;
    const corners = cornersInView(project.walls);
    const level = (p: Point2D) => ({
      isHorizontal: !!wallStart && Math.abs(p.v - wallStart.v) < 1e-3,
      isVertical: !!wallStart && Math.abs(p.u - wallStart.u) < 1e-3,
    });
    // 1. An existing corner has the highest priority
    const corner = nearestCorner(raw, corners);
    if (corner) return { pt: { ...corner }, ...level(corner), alignedCorners: [corner], equalLengthWallId: null };

    // 2. Level or plumb with the start, or lined up with any corner on the screen
    const al = alignTo(raw, wallStart ? [wallStart, ...corners] : corners);
    let { u, v } = al.pt;
    const { isHorizontal, isVertical } = level(al.pt);
    const alignedCorners = al.hits.filter((c) => c !== wallStart);

    // 4. Equal-length inference to existing walls (along current direction)
    let equalLengthWallId: string | null = null;
    const curLen = wallStart ? Math.hypot(u - wallStart.u, v - wallStart.v) : 0;
    if (wallStart && !snapOff.current && curLen > 0.35 && alignedCorners.length === 0) {
      for (const w of project.walls) {
        const wLen = Math.hypot(w.b.u - w.a.u, w.b.v - w.a.v);
        if (wLen > 0.35 && Math.abs(curLen - wLen) < tol * 0.7) {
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

  const placeWall = (targetPt: Point2D, splitInfo?: { wallId: string; pt: Point2D }) => {
    setTyped('');
    if (!wallStart) {
      setWallStart(targetPt);
      setWallStartSplit(splitInfo ?? null);
      chainFirst.current = targetPt;
      return;
    }
    if (Math.hypot(targetPt.u - wallStart.u, targetPt.v - wallStart.v) < (planner ? 0.1 : 0.25)) return;
    onAddWall(
      { a: wallStart, b: targetPt, thicknessCm: wallThicknessCm, heightCm: wallHeightCm },
      wallStartSplit ?? undefined,
      splitInfo
    );
    if (planner && chainFirst.current && samePt(chainFirst.current, targetPt)) return endChain(); // the room is closed
    setWallStart(targetPt);
    setWallStartSplit(splitInfo ?? null);
    setHoverInference(null);
  };
  const placeAt = (raw: Point2D) => {
    const inf = resolveWallInference(raw);
    const onCorner = project.walls.some((w) => samePt(inf.pt, w.a) || samePt(inf.pt, w.b));
    const hit = onCorner ? null : wallUnder(raw, inf);
    placeWall(hit?.pt ?? inf.pt, hit ? { wallId: hit.wall.id, pt: hit.pt } : undefined);
  };
  /** A length typed while drawing, then Enter */
  const placeTyped = () => {
    const len = parseFloat(typed);
    const to = hoverInference?.pt ?? hoverPt;
    if (!wallStart || !to || !(len >= 0.1 && len < 200)) return setTyped('');
    const d = Math.hypot(to.u - wallStart.u, to.v - wallStart.v);
    if (d < 0.01) return;
    placeWall({ u: cm(wallStart.u + ((to.u - wallStart.u) / d) * len), v: cm(wallStart.v + ((to.v - wallStart.v) / d) * len) });
  };

  const beginPan = (e: React.PointerEvent) =>
    setPanDrag({ sx: e.clientX, sy: e.clientY, ox: viewRef.current.pan.x, oy: viewRef.current.pan.y });
  /** Runs before any wall or object sees the click */
  const handleDownCapture = (e: React.PointerEvent<SVGSVGElement>) => {
    press.current = { x: e.clientX, y: e.clientY, moved: false, button: e.button, drew: false };
    objGrab.current = { u: 0, v: 0 };
    shiftHit.current = null;
    nodePress.current = null;
    setNodeMenu(null);
    if (!planner) return;
    (document.activeElement as HTMLElement | null)?.blur?.(); // finish typing in a box first
    svgRef.current?.setPointerCapture(e.pointerId); // a drag goes on over the panels
    if (e.button === 0 && spaceDown.current) {
      e.stopPropagation();
      beginPan(e);
    }
  };
  const beginWallDrag = (e: React.PointerEvent, wall: PartWall, node: Point2D | null) =>
    setWallDrag({
      key: `drag-${Date.now()}`, start: screenToRawPlane(e.clientX, e.clientY), walls: project.walls,
      node: node && { ...node }, wall,
    });

  const beginGroupDrag = (e: React.PointerEvent) => {
    const raw = screenToRawPlane(e.clientX, e.clientY);
    if (!onEditPlan) return setGroupDragPt({ u: snapQuarter(raw.u), v: snapQuarter(raw.v) });
    svgRef.current?.setPointerCapture(e.pointerId);
    setGroupDrag({ key: `drag-${Date.now()}`, start: raw, base: project, ids: selectedItemIds });
  };
  const dragGroup = (raw: Point2D, d: GroupDrag) => {
    const free = snapOff.current;
    let du = free ? cm(raw.u - d.start.u) : toGrid(raw.u - d.start.u);
    let dv = free ? cm(raw.v - d.start.v) : toGrid(raw.v - d.start.v);
    let node: Point2D | null = null;
    if (!free) {
      // A selected corner catches a corner that stays
      const mine = new Set(d.ids);
      const targets = cornersInView(d.base.walls.filter((w) => !mine.has(w.id)));
      let near = tol * 1.2;
      for (const w of d.base.walls) {
        if (!mine.has(w.id)) continue;
        for (const p of [w.a, w.b]) {
          for (const q of targets) {
            const gap = Math.hypot(p.u + raw.u - d.start.u - q.u, p.v + raw.v - d.start.v - q.v);
            if (gap >= near) continue;
            near = gap;
            du = q.u - p.u;
            dv = q.v - p.v;
            node = q;
          }
        }
      }
    }
    setSnappedGroupNode(node);
    onEditPlan?.(moveItems(d.base, d.ids, du, dv), d.key);
  };
  const dragTurn = (raw: Point2D, d: TurnDrag) => {
    const ang = (p: Point2D) => (Math.atan2(p.v - d.centre.v, p.u - d.centre.u) * 180) / Math.PI;
    let deg = ang(raw) - ang(d.start);
    if (snapOff.current) deg = Math.round(deg * 10) / 10;
    else {
      const eighth = Math.round(deg / 45) * 45;
      deg = Math.abs(deg - eighth) < 2 ? eighth : Math.round(deg * 2) / 2;
    }
    deg = deg > 180 ? deg - 360 : deg <= -180 ? deg + 360 : deg;
    setDragNote({ at: raw, text: `${Math.abs(deg)}°` });
    if (deg === d.deg) return;
    setTurnDrag({ ...d, deg });
    onEditPlan?.(turnItems(d.base, d.ids, { centre: d.centre, deg }), d.key);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || e.button === 2 || e.altKey) {
      e.preventDefault();
      beginPan(e);
      return;
    }

    if (e.button !== 0) return;
    const raw = screenToRawPlane(e.clientX, e.clientY);
    const snappedPt = snapWithEndpoints(raw);

    if (activeTool === 'select') {
      if (planner && !e.shiftKey) beginPan(e);
      else setMarqueeDrag({ start: raw, cur: raw });
    } else if (activeTool === 'wall') {
      placeAt(raw);
      if (press.current) press.current.drew = !wallStart;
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

  const dragWall = (raw: Point2D, d: WallDrag) => {
    const base = { ...project, walls: d.walls };
    const du = raw.u - d.start.u;
    const dv = raw.v - d.start.v;
    if (d.node) {
      const from = d.node;
      const joined = d.walls.filter((w) => samePt(w.a, from) || samePt(w.b, from));
      const farEnds = joined.map((w) => (samePt(w.a, from) ? w.b : w.a));
      const want = { u: from.u + du, v: from.v + dv };
      const corner = nearestCorner(want, cornersInView(d.walls, [from, ...farEnds]));
      const al = alignTo(want, cornersInView(d.walls, [from]));
      const under = corner || al.hits.length ? null : wallUnder(want, null, d.walls.filter((w) => !joined.includes(w)));
      const to = corner ?? under?.pt ?? al.pt;
      if (farEnds.some((q) => Math.hypot(q.u - to.u, q.v - to.v) < 0.1)) return; // would leave a wall without length
      setGuides(corner ? [] : under ? [] : al.hits.map((c) => ({ from: c, to })));
      setDragNote(null);
      onDragWalls?.(moveNode(base, from, to).walls, d.key);
      return;
    }
    // The wall itself: it slides sideways and the walls joined to it stretch along.
    const { a, b } = d.wall;
    const L = Math.hypot(b.u - a.u, b.v - a.v) || 1;
    const dir = { u: (b.u - a.u) / L, v: (b.v - a.v) / L };
    const n = { u: -dir.v, v: dir.u };
    const nodes = [a, b];
    if (!isCurved(d.wall)) {
      // pieces of the same straight wall move together
      for (let grew = true; grew; ) {
        grew = false;
        for (const w of d.walls) {
          const ha = nodes.some((q) => samePt(q, w.a));
          const hb = nodes.some((q) => samePt(q, w.b));
          const l = Math.hypot(w.b.u - w.a.u, w.b.v - w.a.v) || 1;
          if (ha === hb || isCurved(w) || Math.abs(((w.b.u - w.a.u) * n.u + (w.b.v - w.a.v) * n.v) / l) > 0.02) continue;
          nodes.push(ha ? w.b : w.a);
          grew = true;
        }
      }
    }
    const loose = isCurved(d.wall) || !d.walls.some((w) => w !== d.wall && (nodes.some((q) => samePt(q, w.a)) || nodes.some((q) => samePt(q, w.b))));
    const others = cornersInView(d.walls, nodes);
    let shift = { u: du, v: dv };
    let lines: Array<{ from: Point2D; to: Point2D }> = [];
    if (loose) {
      // lines up with either end
      const ends = [a, b].map((q) => ({ q, al: alignTo({ u: q.u + du, v: q.v + dv }, others) }));
      const e = ends[0].al.hits.length >= ends[1].al.hits.length ? ends[0] : ends[1];
      shift = { u: e.al.pt.u - e.q.u, v: e.al.pt.v - e.q.v };
      lines = e.al.hits.map((from) => ({ from, to: e.al.pt }));
    } else {
      const want = du * n.u + dv * n.v;
      let to = snapOff.current ? cm(want) : toGrid(want);
      let hit: Point2D | null = null;
      let near = tol;
      if (!snapOff.current) {
        for (const c of others) {
          const k = (c.u - a.u) * n.u + (c.v - a.v) * n.v;
          if (Math.abs(k - want) < near) {
            near = Math.abs(k - want);
            to = k;
            hit = c;
          }
        }
      }
      shift = { u: n.u * to, v: n.v * to };
      if (hit) {
        const ends = [a, b].map((q) => ({ u: q.u + shift.u, v: q.v + shift.v }));
        const h = hit;
        ends.sort((p, q) => Math.hypot(q.u - h.u, q.v - h.v) - Math.hypot(p.u - h.u, p.v - h.v));
        lines = [{ from: hit, to: ends[0] }];
      }
      setDragNote({ at: raw, text: `${Math.abs(to).toFixed(2)} m` });
    }
    setGuides(lines);
    // every node is moved from its place at the start of the drag, so nothing sticks on the way
    const walls = d.walls.map((w) => {
      const ha = nodes.some((q) => samePt(q, w.a));
      const hb = nodes.some((q) => samePt(q, w.b));
      if (!ha && !hb) return w;
      const mv = (q: Point2D) => ({ u: cm(q.u + shift.u), v: cm(q.v + shift.v) });
      return withEnds(w, ha ? mv(w.a) : w.a, hb ? mv(w.b) : w.b);
    });
    if (walls.some((w) => Math.hypot(w.b.u - w.a.u, w.b.v - w.a.v) < 0.1)) return;
    onDragWalls?.(walls, d.key);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pr = press.current;
    if (pr && !pr.moved && e.buttons && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) >= 4) pr.moved = true;
    // A click with a slightly unsteady hand must not move anything
    if (planner && pr && !pr.moved && e.buttons) return;
    if (panDrag) {
      setView({
        zoom: viewRef.current.zoom,
        pan: { x: panDrag.ox + (e.clientX - panDrag.sx), y: panDrag.oy + (e.clientY - panDrag.sy) },
      });
      return;
    }
    const raw = screenToRawPlane(e.clientX, e.clientY);
    if (wallDrag) {
      dragWall(raw, wallDrag);
      return;
    }
    if (turnDrag) {
      dragTurn(raw, turnDrag);
      return;
    }
    if (groupDrag) {
      dragGroup(raw, groupDrag);
      return;
    }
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

    if (planner && draggingObjId) {
      const own = project.objects.find((o) => o.id === draggingObjId);
      const want = { u: raw.u - objGrab.current.u, v: raw.v - objGrab.current.v };
      const al = alignTo(want, project.objects.filter((o) => o !== own && o.kind !== 'RoomLabel').map((o) => ({ u: o.u, v: o.v })));
      setGuides(own?.kind === 'RoomLabel' ? [] : al.hits.map((from) => ({ from, to: al.pt })));
      onMoveObject(draggingObjId, al.pt.u, al.pt.v);
      return;
    }
    const pt = snapWithEndpoints(raw);
    if (draggingObjId) {
      onMoveObject(draggingObjId, pt.u, pt.v);
      return;
    }
    setHoverPt(pt);
    if (activeTool === 'wall') {
      const inf = resolveWallInference(raw);
      const onCorner = project.walls.some((w) => samePt(inf.pt, w.a) || samePt(inf.pt, w.b));
      const hit = onCorner ? null : wallUnder(raw, inf); // blue dashed line on the wall it will join
      setHoverInference(inf);
      setHoverWallSnap(hit);
      const to = hit?.pt ?? inf.pt;
      setGuides(inf.alignedCorners
        .filter((c) => !samePt(c, to) && (Math.abs(c.u - to.u) < 1e-3 || Math.abs(c.v - to.v) < 1e-3))
        .map((from) => ({ from, to })));
    } else {
      setHoverInference(null);
      setHoverWallSnap(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const pr = press.current;
    press.current = null;
    if (pr && !pr.moved && panDrag) {
      if (pr.button === 2) endChain();
      else if (planner && pr.button === 0 && !spaceDown.current) onSelectItems([]);
    }
    if (pr && !pr.moved && pr.button === 2 && nodePress.current && svgRef.current) {
      const box = svgRef.current.getBoundingClientRect();
      setNodeMenu({ ...nodePress.current, x: e.clientX - box.left, y: e.clientY - box.top });
    }
    // Press, drag and release also draws one wall
    if (planner && pr?.moved && pr.drew && activeTool === 'wall' && wallStart) {
      const raw = screenToRawPlane(e.clientX, e.clientY);
      if (Math.hypot(raw.u - wallStart.u, raw.v - wallStart.v) * zoom > 14) {
        placeAt(raw);
        endChain();
      }
    }
    setWallDrag(null);
    setGroupDrag(null);
    setTurnDrag(null);
    setDragNote(null);
    if (activeTool !== 'wall') setGuides([]);
    if (marqueeDrag) {
      const minU = Math.min(marqueeDrag.start.u, marqueeDrag.cur.u);
      const maxU = Math.max(marqueeDrag.start.u, marqueeDrag.cur.u);
      const minV = Math.min(marqueeDrag.start.v, marqueeDrag.cur.v);
      const maxV = Math.max(marqueeDrag.start.v, marqueeDrag.cur.v);
      const chosen = planner ? selectedItemIds.filter((id) => !project.openings.some((o) => o.id === id)) : [];
      if (planner && !pr?.moved) {
        // Shift + click adds one thing to the selection, or takes it out
        const id = shiftHit.current;
        if (id) onSelectItems(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
      } else if (planner || maxU - minU > 0.15 || maxV - minV > 0.15) {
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
        onSelectItems([...new Set([...chosen, ...hits])]);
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
  const gridRange = planner ? 60 : 40; // metres each way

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

  const turnable = !!onEditPlan && activeTool === 'select' && !wallStart;
  if ((selectedItemIds.length > 1 || (turnable && selectedWall)) && svgRef.current) {
    const selSet = new Set(selectedItemIds);
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const w of project.walls) {
      if (!selSet.has(w.id)) continue;
      for (const p of wallPath(w)) {
        minU = Math.min(minU, p.u);
        maxU = Math.max(maxU, p.u);
        minV = Math.min(minV, p.v);
        maxV = Math.max(maxV, p.v);
      }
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
  const isGroup = selectedItemIds.length > 1;
  const boxCentre = groupBox && { u: (groupBox.minU + groupBox.maxU) / 2, v: (groupBox.minV + groupBox.maxV) / 2 };
  const flipSelection = (flip: 'h' | 'v') => {
    if (!boxCentre) return;
    const turn: ItemTurn = { centre: boxCentre, flip };
    onEditPlan?.(turnItems(project, selectedItemIds, turn), '');
  };
  const flipButtons = turnable && (
    <div className="ps-shape-btns" role="group" aria-label="Flip">
      <button type="button" title="Flip horizontally (left to right)" aria-label="Flip horizontally" onClick={() => flipSelection('h')}>
        <CaretsToAxisDashedVertical size={15} />
      </button>
      <button type="button" title="Flip vertically (top to bottom)" aria-label="Flip vertically" onClick={() => flipSelection('v')}>
        <CaretsToAxisDashedHorizontal size={15} />
      </button>
    </div>
  );
  // The round handle under the selection; while it turns, it goes around with the box
  let turnHandle: { x: number; y: number } | null = null;
  if (turnable && svgRef.current && (turnDrag || (groupBox && !groupDrag && !wallDrag && !dragCurve))) {
    const { clientWidth: w, clientHeight: h } = svgRef.current;
    const cx = w * 0.5 + pan.x;
    const cy = h * 0.5 + pan.y;
    if (turnDrag) {
      const { centre: c, start, deg } = turnDrag;
      const a = Math.atan2(start.v - c.v, start.u - c.u) + (deg * Math.PI) / 180;
      const r = Math.hypot(start.u - c.u, start.v - c.v);
      turnHandle = { x: cx + (c.u + r * Math.cos(a)) * zoom, y: cy - (c.v + r * Math.sin(a)) * zoom };
    } else if (groupBox) {
      // stays reachable when the selection is larger than the screen
      turnHandle = {
        x: Math.max(Math.min(340, w / 2), Math.min(w - 24, groupBox.screenCenterX)),
        y: Math.max(90, Math.min(h - 90, cy - groupBox.minV * zoom + 30)),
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
          e.dataTransfer.types.includes('application/x-part-object')
        ) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        // Only items from the object list; dragged text (a number from a box) is not an object
        const kind = e.dataTransfer.getData('application/x-part-object') as PartObjectKind;
        if (!kind) return;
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
      {groupBox && isGroup && !turnDrag && !groupDrag && (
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
            {flipButtons}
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
              beginGroupDrag(e);
            }}
          >
            <Move size={15} />
          </button>
        </>
      )}
      {turnHandle && (
        <button
          type="button"
          className="ps-group-move-handle ps-turn-handle"
          style={{ left: turnHandle.x, top: turnHandle.y }}
          title="Drag to rotate only what is selected (hold S for no snapping)"
          aria-label="Rotate the selection"
          onPointerDown={(e) => {
            if (e.button !== 0 || !groupBox || !boxCentre) return;
            e.stopPropagation();
            svgRef.current?.setPointerCapture(e.pointerId);
            const { minU, maxU, minV, maxV } = groupBox;
            setTurnDrag({
              key: `drag-${Date.now()}`, start: screenToRawPlane(e.clientX, e.clientY), base: project,
              ids: selectedItemIds, centre: boxCentre, box: { minU, maxU, minV, maxV }, deg: 0,
            });
          }}
        >
          <RotateCw size={15} />
        </button>
      )}
      {nodeMenu && (
        <div className="ps-node-menu" style={{ left: nodeMenu.x, top: nodeMenu.y }}>
          <button
            type="button"
            onClick={() => {
              onDragWalls?.(project.walls.map((w) => {
                if (w.id !== nodeMenu.wallId) return w;
                const curve = w.curve?.filter((_, i) => i !== nodeMenu.index);
                return { ...w, curve: curve?.length ? curve : undefined };
              }), '');
              setNodeMenu(null);
            }}
          >
            <Trash2 size={13} /> Delete node
          </button>
        </div>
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
          <NumberBox
            key={selectedWall.id}
            className="ps-wall-len-input"
            title="Wall length (cm)"
            value={selectedWallScreen.lengthCm}
            min={20}
            max={10000}
            onCommit={(n) => onResizeWall(selectedWall.id, n)}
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
              <div className="ps-shape-btns" role="group" aria-label="Wall direction">
                {(['h', 'v'] as const).map((axis) => {
                  const across = axis === 'h' ? 'v' : 'u';
                  const name = axis === 'h' ? 'Make it horizontal' : 'Make it vertical';
                  return (
                    <button
                      key={axis}
                      type="button"
                      className="ps-level-btn"
                      title={name}
                      aria-label={name}
                      aria-pressed={Math.abs(selectedWall.a[across] - selectedWall.b[across]) < 1e-3}
                      onClick={() => onDragWalls?.(levelWall(project, selectedWall.id, axis).walls, '')}
                    >
                      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                        <path d={axis === 'h' ? 'M2 9H16' : 'M9 2V16'} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                      </svg>
                    </button>
                  );
                })}
              </div>
              {flipButtons}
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
                  <NumberBox
                    key={selectedWall.id}
                    className="ps-wall-len-input"
                    title={`${label === 'Thick' ? 'Thickness' : label} (cm)`}
                    value={selectedWall[field]}
                    min={min}
                    max={max}
                    onCommit={(n) => onUpdateWall(selectedWall.id, { [field]: n })}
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
          onClick={() => zoomAt(1.25)}
          title="Zoom In"
        >
          +
        </button>
        <button
          type="button"
          className="ps-zoom-btn"
          onClick={() => zoomAt(0.8)}
          title="Zoom Out"
        >
          −
        </button>
        <button
          type="button"
          className="ps-zoom-btn"
          onClick={fitView}
          title={planner ? 'Show the whole plan (F)' : 'Center View'}
        >
          ⌖
        </button>
        {planner && <PlannerHelp />}
      </div>

      <svg
        ref={svgRef}
        className="ps-svg"
        style={planner ? { touchAction: 'none', cursor: panDrag ? 'grabbing' : activeTool === 'select' ? 'grab' : 'crosshair' } : undefined}
        onPointerDownCapture={handleDownCapture}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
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

          {contours && (
            <ContourLayer
              lines={contours}
              zoom={zoom}
              view={{
                x0: -(svgRef.current?.clientWidth ?? 1000) * 0.5 - pan.x,
                y0: -(svgRef.current?.clientHeight ?? 700) * 0.5 - pan.y,
                x1: (svgRef.current?.clientWidth ?? 1000) * 0.5 - pan.x,
                y1: (svgRef.current?.clientHeight ?? 700) * 0.5 - pan.y,
              }}
            />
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
                  if (planner && e.shiftKey && activeTool === 'select') {
                    shiftHit.current = obj.id;
                    return;
                  }
                  e.stopPropagation();
                  if (planner && selectedItemIds.length > 1 && selectedItemIds.includes(obj.id)) {
                    beginGroupDrag(e);
                    return;
                  }
                  const at = screenToRawPlane(e.clientX, e.clientY);
                  objGrab.current = { u: at.u - obj.u, v: at.v - obj.v };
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
                  if (planner && e.shiftKey) shiftHit.current = w.id;
                  if (planner && (activeTool === 'wall' || e.shiftKey)) return; // a new wall or a box can start here
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  if (activeTool === 'select' && selectedItemIds.includes(w.id) && (!planner || selectedItemIds.length > 1)) {
                    beginGroupDrag(e);
                    return;
                  }
                  onSelectItem(w.id);
                  if (planner && activeTool === 'select') beginWallDrag(e, w, null);
                }}
              >
                {planner && activeTool === 'select' && (
                  <polyline points={linePoints(w)} fill="none" stroke="transparent" strokeWidth={Math.max(12, strokeW)} />
                )}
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
                      r={isSel ? (planner ? 7 : 5) : 3.5}
                      fill={isSel ? '#38bdf8' : '#ffffff'}
                      stroke="#0d1117"
                      strokeWidth={1.4}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        if (e.button !== 0 || (planner && (activeTool !== 'select' || e.shiftKey))) return;
                        e.stopPropagation();
                        onSelectItem(w.id);
                        if (planner) beginWallDrag(e, w, w.a);
                        else setDraggingNodePt({ ...w.a });
                      }}
                    />
                    <circle
                      cx={sb.x}
                      cy={sb.y}
                      r={isSel ? (planner ? 7 : 5) : 3.5}
                      fill={isSel ? '#38bdf8' : '#ffffff'}
                      stroke="#0d1117"
                      strokeWidth={1.4}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        if (e.button !== 0 || (planner && (activeTool !== 'select' || e.shiftKey))) return;
                        e.stopPropagation();
                        onSelectItem(w.id);
                        if (planner) beginWallDrag(e, w, w.b);
                        else setDraggingNodePt({ ...w.b });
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
                    if (planner && e.shiftKey) {
                      shiftHit.current = op.wallId;
                      return;
                    }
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
                          if (e.button !== 0 || (planner && e.shiftKey)) return;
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
                  if (planner && e.shiftKey) {
                    shiftHit.current = op.wallId;
                    return;
                  }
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
                        if (e.button !== 0 || (planner && e.shiftKey)) return;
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
          {turnDrag && (
            <g pointerEvents="none" stroke="#a78bfa">
              <rect
                transform={`rotate(${-turnDrag.deg} ${turnDrag.centre.u * zoom} ${-turnDrag.centre.v * zoom})`}
                x={turnDrag.box.minU * zoom}
                y={-turnDrag.box.maxV * zoom}
                width={(turnDrag.box.maxU - turnDrag.box.minU) * zoom}
                height={(turnDrag.box.maxV - turnDrag.box.minV) * zoom}
                fill="rgba(167, 139, 250, 0.08)"
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
              <circle cx={turnDrag.centre.u * zoom} cy={-turnDrag.centre.v * zoom} r={4} fill="#a78bfa" />
            </g>
          )}
          {groupBox && isGroup && !turnDrag && (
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

          {/* Alignment lines: which corner or object this one is in line with */}
          {guides.map(({ from, to }, i) => {
            const p = toSvg(from.u, from.v);
            const q = toSvg(to.u, to.v);
            const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
            const ex = ((q.x - p.x) / l) * 60;
            const ey = ((q.y - p.y) / l) * 60;
            return (
              <g key={`guide-${i}`} className="ps-guide" pointerEvents="none" stroke="#f472b6">
                <line x1={p.x - ex} y1={p.y - ey} x2={q.x + ex} y2={q.y + ey} strokeWidth={1.5} strokeDasharray="7 4" />
                <circle cx={p.x} cy={p.y} r={6} fill="none" strokeWidth={2} />
              </g>
            );
          })}
          {dragNote && (
            <text
              x={dragNote.at.u * zoom + 16} y={-dragNote.at.v * zoom - 16} pointerEvents="none"
              fill="#f9a8d4" fontSize={13} fontWeight={700} stroke="#0d1117" strokeWidth={4} paintOrder="stroke"
            >
              {dragNote.text}
            </text>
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
                    if (e.button === 2) nodePress.current = { wallId: selectedWall.id, index };
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    setDragCurve({ wallId: selectedWall.id, index });
                  }}
                >
                  <title>Drag to bend the wall. Right-click to delete this node.</title>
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
          {activeTool === 'wall' && !wallStart && hoverInference && !hoverWallSnap && (
            <circle cx={hoverInference.pt.u * zoom} cy={-hoverInference.pt.v * zoom} r={5} fill="#fbbf24" stroke="#0d1117" pointerEvents="none" />
          )}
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
              const badgeParts: string[] = [typed ? `${typed} m, then Enter` : `${lenM.toFixed(2)} m`];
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
