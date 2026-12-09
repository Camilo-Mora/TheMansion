import * as THREE from 'three';
import type {
  CustomObjectBlueprint,
  PartObjectKind,
} from '../types/partStudio';
import { buildBlueprint3DGroup } from './aiObjectBuilder';

export interface ObjectSpec {
  kind: PartObjectKind;
  label: string;
  category: 'Living' | 'Bedroom' | 'Kitchen' | 'Bath' | 'Outdoors' | 'Roof' | 'Custom';
  subcategory: string;
  brand: string;
  w: number; // meters along U (X)
  d: number; // meters along V (Z)
  h: number; // meters height (Y)
  resizable: boolean;
  blueprint?: CustomObjectBlueprint;
}

export const OBJECT_CATALOG: ObjectSpec[] = [
  // Living
  { kind: 'Sofa', label: '3-Seat Sofa', category: 'Living', subcategory: 'Seating', brand: 'Nordic Home', w: 2.3, d: 0.95, h: 0.82, resizable: true },
  { kind: 'Armchair', label: 'Armchair', category: 'Living', subcategory: 'Seating', brand: 'Nordic Home', w: 0.95, d: 0.9, h: 0.82, resizable: false },
  { kind: 'CoffeeTable', label: 'Coffee Table', category: 'Living', subcategory: 'Tables', brand: 'Atelier Wood', w: 1.4, d: 0.8, h: 0.42, resizable: true },
  // Bedroom
  { kind: 'Bed', label: 'Queen Bed', category: 'Bedroom', subcategory: 'Beds', brand: 'Nordic Home', w: 1.9, d: 2.1, h: 0.95, resizable: true },
  { kind: 'Wardrobe', label: 'Closet / Cabinet', category: 'Bedroom', subcategory: 'Storage', brand: 'Sektion Modular', w: 1.8, d: 0.65, h: 2.2, resizable: true },
  // Kitchen / BBQ
  { kind: 'Island', label: 'Kitchen Island', category: 'Kitchen', subcategory: 'Kitchen Islands', brand: 'Sektion Modular', w: 2.6, d: 1.0, h: 0.92, resizable: true },
  { kind: 'SinkCounter', label: 'Sink Counter', category: 'Kitchen', subcategory: 'Counters & Sinks', brand: 'Sektion Modular', w: 1.5, d: 0.65, h: 0.9, resizable: true },
  { kind: 'Stove', label: 'Stove / Cooktop', category: 'Kitchen', subcategory: 'Appliances', brand: 'ProChef', w: 0.9, d: 0.65, h: 0.9, resizable: false },
  { kind: 'Freezer', label: 'Fridge / Freezer', category: 'Kitchen', subcategory: 'Appliances', brand: 'ProChef', w: 0.9, d: 0.75, h: 1.9, resizable: false },
  // Bath
  { kind: 'Toilet', label: 'Toilet', category: 'Bath', subcategory: 'Fixtures', brand: 'Kohler-Style', w: 0.45, d: 0.7, h: 0.78, resizable: false },
  { kind: 'Vanity', label: 'Bath Vanity', category: 'Bath', subcategory: 'Vanities', brand: 'Atelier Wood', w: 0.9, d: 0.55, h: 0.85, resizable: true },
  { kind: 'Shower', label: 'Shower Enclosure', category: 'Bath', subcategory: 'Showers', brand: 'Kohler-Style', w: 1.1, d: 1.1, h: 2.1, resizable: true },
  // Outdoors
  { kind: 'Lounger', label: 'Sun Lounger', category: 'Outdoors', subcategory: 'Patio Seating', brand: 'Resort Outdoor', w: 0.78, d: 2.0, h: 0.48, resizable: false },
  { kind: 'FirePit', label: 'Fire Pit', category: 'Outdoors', subcategory: 'Fire & Hearth', brand: 'Resort Outdoor', w: 1.1, d: 1.1, h: 0.42, resizable: false },
  { kind: 'Plant', label: 'Planter / Shrub', category: 'Outdoors', subcategory: 'Landscape', brand: 'Resort Outdoor', w: 0.9, d: 0.9, h: 0.85, resizable: false },
  // Roof & Framing
  { kind: 'LinearTruss', label: 'Linear Steel Truss', category: 'Roof', subcategory: 'Trusses', brand: 'Strata Structural', w: 6.0, d: 0.25, h: 0.45, resizable: true },
  { kind: 'WoodBeam', label: 'Wood Beam', category: 'Roof', subcategory: 'Beams', brand: 'Atelier Wood', w: 6.0, d: 0.16, h: 0.28, resizable: true },
  { kind: 'WoodBoard', label: 'Wood Board / Plank', category: 'Roof', subcategory: 'Boards & Slats', brand: 'Atelier Wood', w: 6.0, d: 0.24, h: 0.04, resizable: true },
  { kind: 'RoofSlab', label: 'Flat Roof Slab', category: 'Roof', subcategory: 'Slabs', brand: 'Strata Structural', w: 6.0, d: 4.0, h: 0.22, resizable: true },
];

export function blueprintToSpec(bp: CustomObjectBlueprint): ObjectSpec {
  return {
    kind: bp.id,
    label: bp.label,
    category: bp.category,
    subcategory: bp.subcategory,
    brand: bp.brand,
    w: bp.w,
    d: bp.d,
    h: bp.h,
    resizable: bp.resizable,
    blueprint: bp,
  };
}

export function getMergedCatalog(
  customBlueprints: CustomObjectBlueprint[] = []
): ObjectSpec[] {
  const customObjects = customBlueprints
    .filter((b) => b.elementType === 'object')
    .map(blueprintToSpec);
  return [...OBJECT_CATALOG, ...customObjects];
}

export function getObjectSpec(
  kind: PartObjectKind,
  customBlueprints: CustomObjectBlueprint[] = []
): ObjectSpec {
  const custom = customBlueprints.find((b) => b.id === kind);
  if (custom) return blueprintToSpec(custom);
  return OBJECT_CATALOG.find((o) => o.kind === kind) ?? OBJECT_CATALOG[0];
}

/**
 * Builds a detailed multi-part Three.js Group for any object in the catalog
 * at true 1:1 meter scale, resting on y = 0.
 */
export function buildObject3DGroup(
  kind: PartObjectKind,
  customBlueprints: CustomObjectBlueprint[] = [],
  overrideDims?: { w?: number; d?: number; h?: number }
): THREE.Group {
  const custom = customBlueprints.find((b) => b.id === kind);
  if (custom) {
    return buildBlueprint3DGroup(
      custom,
      overrideDims?.w ?? custom.w,
      overrideDims?.d ?? custom.d,
      overrideDims?.h ?? custom.h
    );
  }

  const group = new THREE.Group();
  const spec = getObjectSpec(kind, customBlueprints);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x9c7349, roughness: 0.68 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.72 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.88 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xe5e0d5, roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.82 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.65 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
  const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.35,
    roughness: 0.08,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rx = 0
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx !== 0) m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  };

  if (kind === 'Sofa' || kind === 'Armchair') {
    const w = spec.w;
    const d = spec.d;
    // Wood base & arms
    addBox(w, 0.14, d, 0, 0.18, 0, woodMat);
    addBox(0.12, 0.48, d, -w * 0.5 + 0.06, 0.36, 0, woodMat);
    addBox(0.12, 0.48, d, w * 0.5 - 0.06, 0.36, 0, woodMat);
    addBox(w, 0.52, 0.12, 0, 0.44, -d * 0.5 + 0.06, woodMat);
    // Seat & back cushions
    addBox(w - 0.26, 0.16, d - 0.16, 0, 0.33, 0.04, cushionMat);
    const numBack = kind === 'Sofa' ? 3 : 1;
    const cw = (w - 0.32) / numBack;
    for (let i = 0; i < numBack; i++) {
      const cx = -((numBack - 1) * cw) * 0.5 + i * cw;
      addBox(cw - 0.03, 0.38, 0.14, cx, 0.56, -d * 0.5 + 0.2, cushionMat);
    }
  } else if (kind === 'CoffeeTable') {
    addBox(spec.w, 0.06, spec.d, 0, spec.h - 0.03, 0, woodMat);
    const lx = spec.w * 0.5 - 0.08;
    const lz = spec.d * 0.5 - 0.08;
    addBox(0.06, spec.h - 0.06, 0.06, -lx, (spec.h - 0.06) * 0.5, -lz, darkWoodMat);
    addBox(0.06, spec.h - 0.06, 0.06, lx, (spec.h - 0.06) * 0.5, -lz, darkWoodMat);
    addBox(0.06, spec.h - 0.06, 0.06, -lx, (spec.h - 0.06) * 0.5, lz, darkWoodMat);
    addBox(0.06, spec.h - 0.06, 0.06, lx, (spec.h - 0.06) * 0.5, lz, darkWoodMat);
  } else if (kind === 'Bed') {
    // Frame + headboard
    addBox(spec.w, 0.24, spec.d, 0, 0.14, 0, creamMat);
    addBox(spec.w + 0.1, spec.h, 0.12, 0, spec.h * 0.5, -spec.d * 0.5 + 0.06, creamMat);
    // Mattress + duvet
    addBox(spec.w - 0.12, 0.22, spec.d - 0.18, 0, 0.36, 0.04, porcelainMat);
    addBox(spec.w - 0.08, 0.06, spec.d * 0.62, 0, 0.48, 0.28, new THREE.MeshStandardMaterial({ color: 0x4d7c3f, roughness: 0.85 }));
    // Two pillows
    addBox(0.65, 0.12, 0.4, -0.42, 0.52, -spec.d * 0.5 + 0.4, porcelainMat);
    addBox(0.65, 0.12, 0.4, 0.42, 0.52, -spec.d * 0.5 + 0.4, porcelainMat);
  } else if (kind === 'Wardrobe') {
    addBox(spec.w, spec.h, spec.d, 0, spec.h * 0.5, 0, woodMat);
    addBox(spec.w - 0.04, spec.h - 0.08, 0.02, 0, spec.h * 0.5, spec.d * 0.5 + 0.01, darkWoodMat);
  } else if (kind === 'Island') {
    addBox(spec.w - 0.12, spec.h - 0.06, spec.d - 0.12, 0, (spec.h - 0.06) * 0.5, 0, darkWoodMat);
    addBox(spec.w, 0.06, spec.d, 0, spec.h - 0.03, 0, stoneMat);
  } else if (kind === 'SinkCounter') {
    addBox(spec.w, spec.h - 0.05, spec.d, 0, (spec.h - 0.05) * 0.5, 0, creamMat);
    addBox(spec.w, 0.05, spec.d, 0, spec.h - 0.025, 0, stoneMat);
    addBox(0.55, 0.04, 0.42, 0, spec.h + 0.005, 0, metalMat);
  } else if (kind === 'Stove') {
    addBox(spec.w, spec.h - 0.04, spec.d, 0, (spec.h - 0.04) * 0.5, 0, darkMetalMat);
    addBox(spec.w, 0.04, spec.d, 0, spec.h - 0.02, 0, metalMat);
    for (const bx of [-0.2, 0.2]) {
      for (const bz of [-0.14, 0.14]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 16), darkMetalMat);
        ring.position.set(bx, spec.h + 0.01, bz);
        group.add(ring);
      }
    }
  } else if (kind === 'Freezer') {
    addBox(spec.w, spec.h, spec.d, 0, spec.h * 0.5, 0, metalMat);
    addBox(0.03, 0.55, 0.04, spec.w * 0.5 - 0.12, 1.25, spec.d * 0.5 + 0.02, darkMetalMat);
  } else if (kind === 'Toilet') {
    addBox(0.4, 0.42, 0.18, 0, 0.55, -0.22, porcelainMat);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.38, 16), porcelainMat);
    bowl.position.set(0, 0.19, 0.08);
    bowl.castShadow = true;
    group.add(bowl);
  } else if (kind === 'Vanity') {
    addBox(spec.w, spec.h - 0.06, spec.d, 0, (spec.h - 0.06) * 0.5, 0, woodMat);
    addBox(spec.w + 0.02, 0.05, spec.d + 0.02, 0, spec.h - 0.025, 0, porcelainMat);
  } else if (kind === 'Shower') {
    addBox(spec.w, 0.06, spec.d, 0, 0.03, 0, porcelainMat);
    addBox(0.03, spec.h, spec.d, -spec.w * 0.5 + 0.015, spec.h * 0.5, 0, glassMat);
    addBox(spec.w, spec.h, 0.03, 0, spec.h * 0.5, spec.d * 0.5 - 0.015, glassMat);
  } else if (kind === 'Lounger') {
    addBox(spec.w, 0.08, spec.d, 0, 0.2, 0, woodMat);
    addBox(spec.w - 0.06, 0.08, spec.d * 0.65, 0, 0.28, 0.32, creamMat);
    addBox(spec.w - 0.06, 0.08, spec.d * 0.32, 0, 0.42, -0.6, creamMat, 0.42);
  } else if (kind === 'FirePit') {
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.58, 0.38, 24), stoneMat);
    outer.position.y = 0.19;
    outer.castShadow = true;
    outer.receiveShadow = true;
    group.add(outer);
    const ember = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.08, 20),
      new THREE.MeshStandardMaterial({ color: 0xea580c, emissive: 0x9a3412, roughness: 0.9 })
    );
    ember.position.y = 0.36;
    group.add(ember);
  } else if (kind === 'Plant') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.35, 16), stoneMat);
    pot.position.y = 0.175;
    pot.castShadow = true;
    group.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6b32, roughness: 0.85 });
    for (const [ox, oy, oz, r] of [
      [0, 0.58, 0, 0.34],
      [-0.18, 0.48, 0.14, 0.24],
      [0.18, 0.5, -0.12, 0.24],
    ]) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
      bush.position.set(ox, oy, oz);
      bush.castShadow = true;
      group.add(bush);
    }
  } else if (kind === 'LinearTruss') {
    const chordH = 0.055;
    const webThick = 0.035;
    // Top & bottom chords
    addBox(spec.w, chordH, spec.d, 0, spec.h - chordH * 0.5, 0, darkMetalMat);
    addBox(spec.w, chordH, spec.d, 0, chordH * 0.5, 0, darkMetalMat);
    // End vertical posts
    addBox(0.06, spec.h, spec.d * 0.9, -spec.w * 0.5 + 0.03, spec.h * 0.5, 0, darkMetalMat);
    addBox(0.06, spec.h, spec.d * 0.9, spec.w * 0.5 - 0.03, spec.h * 0.5, 0, darkMetalMat);
    // Diagonal Warren web members
    const bays = 10;
    const bayW = (spec.w - 0.08) / bays;
    const spanY = spec.h - chordH;
    const diagLen = Math.hypot(bayW, spanY);
    const diagAngle = Math.atan2(spanY, bayW);
    for (let i = 0; i < bays; i++) {
      const cx = -spec.w * 0.5 + 0.04 + (i + 0.5) * bayW;
      const sign = i % 2 === 0 ? 1 : -1;
      const web = new THREE.Mesh(
        new THREE.BoxGeometry(diagLen, webThick, spec.d * 0.55),
        darkMetalMat
      );
      web.position.set(cx, spec.h * 0.5, 0);
      web.rotation.z = sign * diagAngle;
      web.castShadow = true;
      web.receiveShadow = true;
      group.add(web);
    }
  } else if (kind === 'WoodBeam') {
    addBox(spec.w, spec.h, spec.d, 0, spec.h * 0.5, 0, darkWoodMat);
  } else if (kind === 'WoodBoard') {
    addBox(spec.w, spec.h, spec.d, 0, spec.h * 0.5, 0, woodMat);
  } else if (kind === 'RoofSlab') {
    // Dark steel fascia rim + warm wood soffit underside
    const fasciaH = spec.h;
    addBox(spec.w, fasciaH * 0.75, spec.d, 0, fasciaH * 0.625, 0, darkMetalMat);
    addBox(spec.w - 0.12, fasciaH * 0.25, spec.d - 0.12, 0, fasciaH * 0.125, 0, woodMat);
  }

  if (overrideDims) {
    const sx = overrideDims.w ? overrideDims.w / spec.w : 1;
    const sy = overrideDims.h ? overrideDims.h / spec.h : 1;
    const sz = overrideDims.d ? overrideDims.d / spec.d : 1;
    group.scale.set(sx, sy, sz);
  }

  return group;
}
