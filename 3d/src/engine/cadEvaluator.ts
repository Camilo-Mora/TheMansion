import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import type {
  BossSolid,
  CadFeature,
  EvaluatedCadResult,
  OpeningSolid,
  PlaneFrame,
  PlaneRef,
  Point2D,
  RoofSolid,
  SelectableFace,
  SketchFeature,
  VisibleSketch,
} from '../types/cad';
import type { HeightfieldData } from '../types/terrain';
import {
  getBasePlaneFrame,
  offsetPlaneFrame,
  planePointToWorld,
  planeRefKey,
} from './cadPlanes';
import { insetPolygon } from './sketchConstraints';

const CUT_ROCK_COLOR: [number, number, number] = [0.33, 0.34, 0.37];

function addVertexColorAttribute(
  geom: THREE.BufferGeometry,
  rgb: [number, number, number]
): void {
  const pos = geom.getAttribute('position');
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = rgb[0];
    colors[i * 3 + 1] = rgb[1];
    colors[i * 3 + 2] = rgb[2];
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function buildExtrudedPrismGeometry(
  polygon: Point2D[],
  frame: PlaneFrame,
  direction: 'normal' | 'reverse',
  depth: number,
  wallThickness?: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(polygon[0].u, polygon[0].v);
  for (let i = 1; i < polygon.length; i++) {
    shape.lineTo(polygon[i].u, polygon[i].v);
  }
  shape.closePath();

  if (wallThickness && wallThickness > 0) {
    const inner = insetPolygon(polygon, wallThickness);
    if (inner && inner.length >= 3) {
      const hole = new THREE.Path();
      hole.moveTo(inner[0].u, inner[0].v);
      for (let i = 1; i < inner.length; i++) {
        hole.lineTo(inner[i].u, inner[i].v);
      }
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 1,
  });

  if (direction === 'reverse') {
    geom.translate(0, 0, -depth);
  }

  // Transform from local (u, v, normal) to world space
  const basis = new THREE.Matrix4().makeBasis(
    frame.uAxis,
    frame.vAxis,
    frame.normal
  );
  basis.setPosition(frame.origin);
  geom.applyMatrix4(basis);

  // Ensure smooth/clean normals and matching vertex color attribute for CSG
  geom.computeVertexNormals();
  geom.deleteAttribute('uv');
  addVertexColorAttribute(geom, CUT_ROCK_COLOR);

  return geom;
}

export function resolvePlaneRef(
  ref: PlaneRef,
  hf: HeightfieldData,
  planeFrames: Map<string, PlaneFrame>
): PlaneFrame | null {
  if (ref.kind === 'base-plane') {
    return getBasePlaneFrame(ref.base, hf);
  }
  return planeFrames.get(planeRefKey(ref)) ?? null;
}

/**
 * Evaluates the SolidWorks-style parametric feature tree:
 * - Resolves Reference Planes (including Mountain Peak anchored planes)
 * - Resolves Sketches anchored to planes or prior cut/extrude flat faces
 * - Executes exact straight-walled 3D CSG Cut-Extrude operations on the mountain solid
 * - Builds Boss-Extrude architectural volumes
 */
export function evaluateFeatureTree(
  baseMountainGeo: THREE.BufferGeometry,
  hf: HeightfieldData,
  features: CadFeature[]
): EvaluatedCadResult {
  const planeFrames = new Map<string, PlaneFrame>();
  planeFrames.set('base:top', getBasePlaneFrame('top', hf));
  planeFrames.set('base:front', getBasePlaneFrame('front', hf));
  planeFrames.set('base:right', getBasePlaneFrame('right', hf));

  const sketches = new Map<string, SketchFeature>();
  const bossSolids: BossSolid[] = [];
  const openingSolids: OpeningSolid[] = [];
  const roofSolids: RoofSolid[] = [];
  const selectableFaces: SelectableFace[] = [];
  const visibleSketches: VisibleSketch[] = [];

  const evaluator = new Evaluator();
  evaluator.attributes = ['position', 'normal', 'color'];
  evaluator.useGroups = false;

  let currentBrush = new Brush(baseMountainGeo.clone());
  currentBrush.updateMatrixWorld();
  let cutCount = 0;

  for (const feat of features) {
    if (feat.suppressed) continue;

    if (feat.kind === 'plane') {
      const baseFrame = getBasePlaneFrame(feat.base, hf);
      let frame: PlaneFrame;
      if (feat.base === 'top' && feat.anchorMode === 'peak') {
        const peakY = hf.maxElev + feat.offset;
        frame = {
          ...baseFrame,
          label: feat.name,
          origin: new THREE.Vector3(0, peakY, 0),
        };
      } else {
        frame = offsetPlaneFrame(baseFrame, feat.offset, feat.name);
      }
      planeFrames.set(`plane:${feat.id}`, frame);
    } else if (feat.kind === 'sketch') {
      sketches.set(feat.id, feat);
      if (feat.visible !== false && feat.polygon.length >= 3) {
        const frame = resolvePlaneRef(feat.support, hf, planeFrames);
        if (frame) {
          visibleSketches.push({
            id: feat.id,
            frame,
            polygon: feat.polygon,
            role: feat.role,
          });
        }
      }
    } else if (feat.kind === 'extrude') {
      const sketch = sketches.get(feat.sketchId);
      if (!sketch || sketch.suppressed || sketch.polygon.length < 3) continue;

      const supportFrame = resolvePlaneRef(sketch.support, hf, planeFrames);
      if (!supportFrame) continue;

      const safeDepth = Math.max(0.1, feat.depth);
      const signedDepth = feat.direction === 'reverse' ? -safeDepth : safeDepth;

      // Register both flat cap faces so downstream sketches can anchor to them
      const startFrame: PlaneFrame = {
        label: `${feat.name} (Start Face)`,
        origin: supportFrame.origin.clone(),
        uAxis: supportFrame.uAxis.clone(),
        vAxis: supportFrame.vAxis.clone(),
        normal: supportFrame.normal.clone(),
      };
      const endFrame: PlaneFrame = offsetPlaneFrame(
        supportFrame,
        signedDepth,
        `${feat.name} (Flat Face)`
      );

      planeFrames.set(`face:${feat.id}:cap-start`, startFrame);
      planeFrames.set(`face:${feat.id}:cap-end`, endFrame);

      selectableFaces.push({
        featureId: feat.id,
        featureName: feat.name,
        faceRole: 'cap-end',
        frame: endFrame,
        polygon: sketch.polygon,
      });

      const prismGeo = buildExtrudedPrismGeometry(
        sketch.polygon,
        supportFrame,
        feat.direction,
        safeDepth,
        feat.operation === 'boss' ? sketch.wallThickness : undefined
      );

      if (feat.operation === 'cut') {
        const toolBrush = new Brush(prismGeo);
        toolBrush.updateMatrixWorld();
        const nextBrush = evaluator.evaluate(currentBrush, toolBrush, SUBTRACTION);
        currentBrush.geometry.dispose();
        toolBrush.geometry.dispose();
        currentBrush = nextBrush;
        cutCount++;
      } else {
        let finalBossGeo = prismGeo;

        // Subtract Door & Window openings from hollow walls using three-bvh-csg
        const wallThick = sketch.wallThickness ?? 0;
        const openings = sketch.openings ?? [];
        if (wallThick > 0 && openings.length > 0) {
          const n = sketch.polygon.length;
          let signedArea = 0;
          for (let i = 0; i < n; i++) {
            const p0 = sketch.polygon[i];
            const p1 = sketch.polygon[(i + 1) % n];
            signedArea += p0.u * p1.v - p1.u * p0.v;
          }
          const winding = signedArea >= 0 ? 1 : -1;
          const upDir =
            feat.direction === 'reverse'
              ? supportFrame.normal.clone().negate()
              : supportFrame.normal.clone();

          let wallBrush = new Brush(finalBossGeo);
          wallBrush.updateMatrixWorld();

          for (const op of openings) {
            if (op.segIndex < 0 || op.segIndex >= n) continue;
            const a2 = sketch.polygon[op.segIndex];
            const b2 = sketch.polygon[(op.segIndex + 1) % n];
            const segLen = Math.hypot(b2.u - a2.u, b2.v - a2.v);
            if (segLen < 0.3) continue;

            const safeW = Math.min(op.width, segLen - 0.15);
            if (safeW < 0.2) continue;
            const safeH = Math.min(op.height, safeDepth - 0.05);
            const safeSill = Math.max(0, Math.min(op.sillHeight, safeDepth - safeH));

            // 2D inward normal
            const eu = (b2.u - a2.u) / segLen;
            const ev = (b2.v - a2.v) / segLen;
            const inU = -ev * winding;
            const inV = eu * winding;

            const center2D: Point2D = {
              u: a2.u + (b2.u - a2.u) * op.offsetT + inU * (wallThick * 0.5),
              v: a2.v + (b2.v - a2.v) * op.offsetT + inV * (wallThick * 0.5),
            };
            const baseWorld = planePointToWorld(supportFrame, center2D);
            const centerWorld = baseWorld
              .clone()
              .addScaledVector(upDir, safeSill + safeH * 0.5);

            const wallDirWorld = supportFrame.uAxis
              .clone()
              .multiplyScalar(eu)
              .addScaledVector(supportFrame.vAxis, ev)
              .normalize();
            const wallPerpWorld = new THREE.Vector3()
              .crossVectors(wallDirWorld, upDir)
              .normalize();

            const opMatrix = new THREE.Matrix4().makeBasis(
              wallDirWorld,
              upDir,
              wallPerpWorld
            );
            opMatrix.setPosition(centerWorld);

            // CSG cutter box slightly thicker than wall for clean subtraction
            const cutBox = new THREE.BoxGeometry(safeW, safeH, wallThick + 0.5);
            cutBox.deleteAttribute('uv');
            addVertexColorAttribute(cutBox, CUT_ROCK_COLOR);
            cutBox.applyMatrix4(opMatrix);

            const cutterBrush = new Brush(cutBox);
            cutterBrush.updateMatrixWorld();
            const carved = evaluator.evaluate(wallBrush, cutterBrush, SUBTRACTION);
            wallBrush.geometry.dispose();
            cutterBrush.geometry.dispose();
            wallBrush = carved;

            openingSolids.push({
              id: op.id,
              kind: op.kind,
              matrix: opMatrix,
              width: safeW,
              height: safeH,
              thickness: wallThick,
            });
          }

          finalBossGeo = wallBrush.geometry;
        }

        bossSolids.push({
          featureId: feat.id,
          name: feat.name,
          geometry: finalBossGeo,
        });

        // Optional Roof on top of Boss-Extrude
        if (feat.roof?.enabled && feat.roof.visible !== false) {
          const roofPoly =
            feat.roof.overhang > 0
              ? insetPolygon(sketch.polygon, -feat.roof.overhang) ?? sketch.polygon
              : sketch.polygon;
          const roofThick = Math.max(0.1, feat.roof.thickness || 0.25);
          const roofGeo = buildExtrudedPrismGeometry(
            roofPoly,
            endFrame,
            feat.direction,
            roofThick
          );

          if (feat.roof.style === 'shed' && feat.roof.pitchDeg !== 0) {
            // Pivot around the bounding-box center along V axis
            let minV = Infinity;
            for (const p of roofPoly) {
              if (p.v < minV) minV = p.v;
            }
            const pivot = planePointToWorld(endFrame, { u: 0, v: minV });
            const rad = THREE.MathUtils.degToRad(feat.roof.pitchDeg);
            const rotMat = new THREE.Matrix4()
              .makeTranslation(pivot.x, pivot.y, pivot.z)
              .multiply(new THREE.Matrix4().makeRotationAxis(endFrame.uAxis, rad))
              .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
            roofGeo.applyMatrix4(rotMat);
          }

          roofSolids.push({
            featureId: feat.id,
            geometry: roofGeo,
          });
        }
      }
    }
  }

  return {
    mountainGeometry: currentBrush.geometry,
    bossSolids,
    openingSolids,
    roofSolids,
    planeFrames,
    selectableFaces,
    visibleSketches,
    cutCount,
  };
}
