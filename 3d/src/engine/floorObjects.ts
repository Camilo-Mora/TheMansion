import type { BlueprintPart3D, BlueprintSymbol2D, CustomObjectBlueprint } from '../types/partStudio';

// Extra objects for the Floor planner, written as blueprints so that the 2D and
// 3D views draw them without any special code.
const box = (
  x: number, y: [number, number], z: number, w: number, h: [number, number], d: number,
  color: string, opacity = 1
): BlueprintPart3D => ({
  shape: 'box', x: { frac: x }, y: { frac: y[0], offset: y[1] }, z: { frac: z },
  w: { frac: w }, h: { frac: h[0], offset: h[1] }, d: { frac: d }, color, opacity,
});
const line = (x1: number, y1: number, x2: number, y2: number, stroke = '#cbd5e1'): BlueprintSymbol2D => ({
  shape: 'line', x1, y1, x2, y2, stroke,
});
const rect = (x: number, y: number, w: number, h: number, fill: string, stroke = '#cbd5e1'): BlueprintSymbol2D => ({
  shape: 'rect', x, y, w, h, fill, stroke, opacity: 0.6,
});
const make = (
  id: string, label: string, category: CustomObjectBlueprint['category'], subcategory: string,
  w: number, d: number, h: number, parts: BlueprintPart3D[], symbols2D: BlueprintSymbol2D[], resizable = true
): CustomObjectBlueprint => ({
  id, elementType: 'object', label, category, subcategory, brand: 'Floor planner',
  w, d, h, resizable, parts, symbols2D, createdAt: '2026-12-23',
});

const STEPS = 14;
export const FLOOR_BLUEPRINTS: CustomObjectBlueprint[] = [
  make('RoomLabel', 'Room name', 'Custom', 'Labels', 1.6, 0.6, 0.02, [], [], false),
  make('fp-stairs', 'Stairs', 'Custom', 'Stairs and lift', 4.2, 1.2, 3,
    Array.from({ length: STEPS }, (_, i) =>
      box(-0.5 + (i + 0.5) / STEPS, [(i + 1) / STEPS / 2, 0], 0, 1 / STEPS, [(i + 1) / STEPS, 0], 1, '#b9b2a4')),
    [rect(0, 0, 1, 1, '#14532d', '#4ade80'),
      ...Array.from({ length: STEPS - 1 }, (_, i) => line(-0.5 + (i + 1) / STEPS, -0.5, -0.5 + (i + 1) / STEPS, 0.5, '#4ade80'))]),
  make('fp-elevator', 'Elevator', 'Custom', 'Stairs and lift', 2, 2.1, 2.5,
    [box(0, [0, 0.05], 0, 1, [0, 0.1], 1, '#64748b'), box(0, [0.5, 0], 0, 0.96, [1, 0], 0.96, '#86efac', 0.35)],
    [rect(0, 0, 1, 1, '#14532d', '#4ade80'), line(-0.5, -0.5, 0.5, 0.5, '#4ade80'), line(-0.5, 0.5, 0.5, -0.5, '#4ade80')]),
  make('fp-stool', 'Stool', 'Kitchen', 'Seating', 0.4, 0.4, 0.72,
    [{ shape: 'cylinder', x: {}, y: { frac: 1, offset: -0.03 }, z: {}, w: { frac: 1 }, h: { offset: 0.06 }, d: { frac: 1 }, color: '#c79a5e' },
      { shape: 'cylinder', x: {}, y: { frac: 0.5 }, z: {}, w: { offset: 0.06 }, h: { frac: 1 }, d: { offset: 0.06 }, color: '#475569' }],
    [{ shape: 'circle', x: 0, y: 0, r: 0.5, fill: '#c79a5e', stroke: '#fde9c8' }], false),
  make('fp-table', 'Table', 'Kitchen', 'Tables', 1.5, 1.5, 0.76,
    [box(0, [1, -0.03], 0, 1, [0, 0.06], 1, '#c79a5e'), box(0, [0.5, -0.03], 0, 0.12, [1, -0.06], 0.6, '#7a5a2c')],
    [rect(0, 0, 1, 1, '#c79a5e', '#fde9c8')]),
  make('fp-bunk', 'Bunk bed', 'Bedroom', 'Beds', 1, 2.1, 1.7,
    [box(0, [0.24, 0], 0, 1, [0, 0.22], 1, '#e7e2d8'), box(0, [0.86, 0], 0, 1, [0, 0.22], 1, '#e7e2d8'),
      ...[[-0.47, -0.485], [0.47, -0.485], [-0.47, 0.485], [0.47, 0.485]].map(([x, z]) => box(x, [0.5, 0], z, 0.06, [1, 0], 0.03, '#7a5a2c'))],
    [rect(0, 0, 1, 1, '#475569'), rect(0, 0.38, 0.8, 0.16, '#cbd5e1'), line(-0.5, 0.25, 0.5, 0.25)]),
  make('fp-bench', 'Bench', 'Outdoors', 'Seating', 2, 0.5, 0.45, [box(0, [0.5, 0], 0, 1, [1, 0], 1, '#a89b84')],
    [rect(0, 0, 1, 1, '#a89b84')]),
  make('fp-counter', 'Counter', 'Kitchen', 'Counters & Sinks', 2, 0.6, 0.9, [box(0, [0.5, 0], 0, 1, [1, 0], 1, '#8b8a86')],
    [rect(0, 0, 1, 1, '#64748b'), line(-0.5, -0.35, 0.5, -0.35)]),
  make('fp-car', 'Car', 'Outdoors', 'Garage', 1.9, 4.8, 1.6,
    [box(0, [0.35, 0], 0, 1, [0.45, 0], 1, '#8f2a22'), box(0, [0.77, 0], 0.03, 0.86, [0.4, 0], 0.52, '#2b3440')],
    [rect(0, 0, 1, 1, '#7f1d1d'), rect(0, 0.05, 0.8, 0.42, '#334155')], false),
  make('fp-column', 'Column', 'Custom', 'Structure', 0.4, 0.4, 2.8, [box(0, [0.5, 0], 0, 1, [1, 0], 1, '#a8a49b')],
    [rect(0, 0, 1, 1, '#a8a49b'), line(-0.5, -0.5, 0.5, 0.5), line(-0.5, 0.5, 0.5, -0.5)]),
  make('fp-stove', 'Wood stove', 'Living', 'Heating', 0.8, 0.55, 1.2,
    [box(0, [0.5, 0], 0, 1, [1, 0], 1, '#26282b'), box(0, [0.6, 0], 0.5, 0.8, [0.5, 0], 0.06, '#ff7a20'),
      { shape: 'cylinder', x: {}, y: { offset: 2.6 }, z: {}, w: { offset: 0.18 }, h: { offset: 2.8 }, d: { offset: 0.18 }, color: '#26282b' }],
    [rect(0, 0, 1, 1, '#26282b', '#ff7a20'), { shape: 'circle', x: 0, y: 0, r: 0.15, fill: '#ff7a20', stroke: '#fde9c8' }]),
  make('fp-grill', 'BBQ grill with chimney', 'Outdoors', 'Kitchen', 1.3, 0.7, 0.9,
    [box(0, [0.5, 0], 0, 1, [1, 0], 1, '#8b8a86'), box(0, [1, 0.02], 0.04, 0.8, [0, 0.04], 0.7, '#26282b'),
      box(0, [0, 1.95], -0.05, 1, [0, 0.6], 0.9, '#a8a49b'), box(0, [0, 3.1], -0.15, 0.6, [0, 1.7], 0.7, '#a8a49b')],
    [rect(0, 0, 1, 1, '#64748b'), rect(0, 0.04, 0.8, 0.7, '#26282b', '#ff7a20'),
      ...[-0.3, -0.18, -0.06, 0.06, 0.18, 0.3].map((x) => line(x, -0.31, x, 0.39, '#ff7a20'))]),
  make('fp-hottub', 'Hot tub, round', 'Outdoors', 'Water', 2.2, 2.2, 0.5,
    [{ shape: 'cylinder', x: {}, y: { frac: 0.5 }, z: {}, w: { frac: 1 }, h: { frac: 1 }, d: { frac: 1 }, color: '#8a6a3c' },
      { shape: 'cylinder', x: {}, y: { frac: 1 }, z: {}, w: { frac: 0.8 }, h: { offset: 0.04 }, d: { frac: 0.8 }, color: '#4fb3cf' }],
    [{ shape: 'circle', x: 0, y: 0, r: 0.5, fill: '#8a6a3c', stroke: '#fde9c8' }, { shape: 'circle', x: 0, y: 0, r: 0.38, fill: '#4fb3cf', stroke: '#fde9c8' }]),
  make('fp-planter', 'Planter, long', 'Outdoors', 'Landscape', 1.9, 0.5, 1,
    [box(0, [0.35, 0], 0, 1, [0.7, 0], 1, '#a8a49b'), box(0, [0.88, 0], 0, 0.94, [0.45, 0], 0.8, '#4d7a35')],
    [rect(0, 0, 1, 1, '#a8a49b'), rect(0, 0, 0.92, 0.7, '#3f7a2c', '#4ade80')]),
];
