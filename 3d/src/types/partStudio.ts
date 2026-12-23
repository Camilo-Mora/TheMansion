import type { Point2D } from './cad';

export type PartTool = 'select' | 'wall' | 'door' | 'window' | 'objects' | 'roof' | 'ai';

export type BuiltInObjectKind =
  | 'Sofa'
  | 'Armchair'
  | 'CoffeeTable'
  | 'Bed'
  | 'Wardrobe'
  | 'Island'
  | 'SinkCounter'
  | 'Stove'
  | 'Freezer'
  | 'Toilet'
  | 'Vanity'
  | 'Shower'
  | 'Lounger'
  | 'FirePit'
  | 'Plant'
  | 'LinearTruss'
  | 'WoodBeam'
  | 'WoodBoard'
  | 'RoofSlab';

export type PartObjectKind = BuiltInObjectKind | (string & {});

/** Parametric dimension term: val = (frac ?? 0) * parentDim + (offset ?? 0) */
export interface DimTerm {
  frac?: number;
  offset?: number;
}

export interface BlueprintPart3D {
  shape: 'box' | 'cylinder' | 'sphere';
  x: DimTerm; // relative to center U (-w/2 .. +w/2)
  y: DimTerm; // relative to floor (0 .. h)
  z: DimTerm; // relative to center V (-d/2 .. +d/2)
  w: DimTerm; // width (along U) or diameter for cylinder/sphere
  h: DimTerm; // height (along Y)
  d: DimTerm; // depth (along V)
  color: string; // hex e.g. "#d6d3d1"
  rx?: number; // optional rotation around X in degrees
  ry?: number; // optional rotation around Y in degrees
  rz?: number; // optional rotation around Z in degrees
  roughness?: number;
  metalness?: number;
  opacity?: number;
}

export interface BlueprintSymbol2D {
  shape: 'rect' | 'circle' | 'line';
  /** Normalized coordinates in [-0.5 .. +0.5] of w x d */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  r?: number; // fraction of min(w, d)
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  fill?: string;
  stroke?: string;
  opacity?: number;
}

export interface CustomObjectBlueprint {
  id: string;
  elementType: 'object' | 'door' | 'window';
  label: string;
  category: 'Living' | 'Bedroom' | 'Kitchen' | 'Bath' | 'Outdoors' | 'Roof' | 'Custom';
  subcategory: string;
  brand: string;
  w: number; // default width in meters
  d: number; // default depth in meters
  h: number; // default height in meters
  resizable: boolean;
  parts: BlueprintPart3D[];
  symbols2D: BlueprintSymbol2D[];
  createdAt: string;
}

export interface PartWall {
  id: string;
  a: Point2D;
  b: Point2D;
  thicknessCm: number;
  heightCm: number;
  /** Points a curved wall passes through between a and b (Floor planner) */
  curve?: Point2D[];
}

export type DoorStyle = 'standard' | 'sliding' | 'doorway';

export interface PartOpening {
  id: string;
  kind: 'door' | 'window';
  doorStyle?: DoorStyle;
  customStyleId?: string;
  flipSide?: boolean;  // swing in vs out
  flipHinge?: boolean; // hinge left vs right
  wallId: string;
  offsetT: number; // 0.1 .. 0.9 along wall
  widthCm: number;
  heightCm: number;
  sillCm: number;
}

export interface PartObject {
  id: string;
  kind: PartObjectKind;
  u: number;
  v: number;
  rotationDeg: number;
  /** Resting elevation above floor (y = 0) in cm; defaults to 0 */
  baseElevationCm?: number;
  /** Optional SolidWorks-style Roof Feature Tree grouping */
  roofGroupId?: string;
  roofLabel?: string;
  widthCm?: number;
  depthCm?: number;
  heightCm?: number;
  /** Text shown for room names (Floor planner) */
  text?: string;
}

/** Fixed background shape (terrace, pool, hall outline) used by the Floor planner */
export interface PartContextShape {
  name: string;
  color: string;
  points: Point2D[];
}

export interface PartProject {
  id: string;
  name: string;
  linkedCutId?: string;
  walls: PartWall[];
  openings: PartOpening[];
  objects: PartObject[];
  context?: PartContextShape[];
}

export const DEFAULT_PART_PROJECTS: PartProject[] = [
  {
    id: 'part-main-house',
    name: 'Main House',
    walls: [],
    openings: [],
    objects: [],
  },
  {
    id: 'part-pool',
    name: 'Biodesign Pool',
    walls: [],
    openings: [],
    objects: [],
  },
  {
    id: 'part-gazebo',
    name: 'Gazebo & BBQ',
    walls: [],
    openings: [],
    objects: [],
  },
];
