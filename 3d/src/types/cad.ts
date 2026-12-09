import * as THREE from 'three';

export type BasePlaneId = 'top' | 'front' | 'right';

export type PlaneRef =
  | { kind: 'base-plane'; base: BasePlaneId }
  | { kind: 'plane-feature'; planeId: string }
  | { kind: 'feature-face'; featureId: string; faceRole: 'cap-end' | 'cap-start' };

export interface PlaneFrame {
  label: string;
  origin: THREE.Vector3;
  uAxis: THREE.Vector3;
  vAxis: THREE.Vector3;
  normal: THREE.Vector3;
}

export type SketchRole = 'cut' | 'room' | 'terrace' | 'pool' | 'wall';

export type SketchRelation =
  | { kind: 'horizontal'; segIndex: number }
  | { kind: 'vertical'; segIndex: number }
  | { kind: 'perpendicular'; segA: number; segB: number }
  | { kind: 'parallel'; segA: number; segB: number };

export interface StructureFolder {
  id: string;
  name: string;
  collapsed?: boolean;
  order?: number;
}

export interface PlaneFeature {
  id: string;
  kind: 'plane';
  name: string;
  folderId?: string;
  order?: number;
  visible?: boolean;
  suppressed?: boolean;
  base: BasePlaneId;
  /** 'peak' anchors Top Plane to heightfield.maxElev + offset; 'offset' is relative to base plane origin */
  anchorMode: 'offset' | 'peak';
  offset: number; // meters along base normal
}

export interface Point2D {
  u: number;
  v: number;
}

export interface WallOpening {
  id: string;
  kind: 'door' | 'window';
  segIndex: number;
  /** Normalized center along the wall segment (0.1 .. 0.9) */
  offsetT: number;
  width: number;      // meters
  height: number;     // meters
  sillHeight: number; // meters from floor (0 for doors)
}

export interface RoofConfig {
  enabled: boolean;
  visible?: boolean;
  style: 'flat' | 'shed';
  overhang: number;  // meters
  thickness: number; // meters
  pitchDeg: number;  // degrees for shed roof
}

export interface SketchFeature {
  id: string;
  kind: 'sketch';
  name: string;
  folderId?: string;
  order?: number;
  role?: SketchRole;
  /** Wall thickness in meters (> 0 creates hollow walls on Boss-Extrude) */
  wallThickness?: number;
  relations?: SketchRelation[];
  openings?: WallOpening[];
  /** Show/Hide sketch lines in 3D viewport (does not suppress downstream extrudes) */
  visible?: boolean;
  suppressed?: boolean;
  support: PlaneRef;
  polygon: Point2D[];
}

export interface ExtrudeFeature {
  id: string;
  kind: 'extrude';
  name: string;
  folderId?: string;
  order?: number;
  suppressed?: boolean;
  operation: 'cut' | 'boss';
  sketchId: string;
  direction: 'normal' | 'reverse';
  depth: number; // meters (> 0)
  roof?: RoofConfig;
}

export interface InsertSolidFeature {
  id: string;
  kind: 'insert-solid';
  name: string;
  folderId?: string;
  order?: number;
  suppressed?: boolean;
  partProjectId: string;
  support: PlaneRef;
  alignLine?: { sketchId: string; segIndex: number };
  offsetU: number;
  offsetV: number;
  elevationOffset: number;
  rotationDeg: number;
}

export type CadFeature =
  | PlaneFeature
  | SketchFeature
  | ExtrudeFeature
  | InsertSolidFeature;

export interface SelectableFace {
  featureId: string;
  featureName: string;
  faceRole: 'cap-end' | 'cap-start';
  frame: PlaneFrame;
  polygon: Point2D[];
}

export interface BossSolid {
  featureId: string;
  name: string;
  geometry: THREE.BufferGeometry;
}

export interface OpeningSolid {
  id: string;
  kind: 'door' | 'window';
  matrix: THREE.Matrix4;
  width: number;
  height: number;
  thickness: number;
}

export interface RoofSolid {
  featureId: string;
  geometry: THREE.BufferGeometry;
}

export interface VisibleSketch {
  id: string;
  frame: PlaneFrame;
  polygon: Point2D[];
  role?: SketchRole;
}

export interface EvaluatedCadResult {
  mountainGeometry: THREE.BufferGeometry;
  bossSolids: BossSolid[];
  openingSolids: OpeningSolid[];
  roofSolids: RoofSolid[];
  planeFrames: Map<string, PlaneFrame>;
  selectableFaces: SelectableFace[];
  visibleSketches: VisibleSketch[];
  /** Number of active CSG cuts applied */
  cutCount: number;
}
