import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import type { CustomObjectBlueprint, PartProject } from '../types/partStudio';
import { buildObject3DGroup, getObjectSpec } from './objectCatalog';
import { buildBlueprint3DGroup } from './aiObjectBuilder';
import { findClosedWallLoops } from './wallLoops';
import { straightenCurves } from './wallCurve';

export function getPartProjectBounds(project: PartProject): {
  centerU: number;
  centerV: number;
  width: number;
  depth: number;
} {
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
    minU = Math.min(minU, o.u - 0.5);
    maxU = Math.max(maxU, o.u + 0.5);
    minV = Math.min(minV, o.v - 0.5);
    maxV = Math.max(maxV, o.v + 0.5);
  }
  if (!Number.isFinite(minU)) {
    return { centerU: 0, centerV: 0, width: 0, depth: 0 };
  }
  return {
    centerU: (minU + maxU) * 0.5,
    centerV: (minV + maxV) * 0.5,
    width: maxU - minU,
    depth: maxV - minV,
  };
}

/**
 * Builds the complete 3D THREE.Group (floor slabs, CSG-cut walls, doors/windows,
 * and furniture/objects) for a PartProject, resting at y = 0.
 * Used by both PartStudio3D (isolated) and Viewport3D (inserted on Site).
 */
export function buildPartProject3DGroup(
  source: PartProject,
  customBlueprints: CustomObjectBlueprint[] = []
): THREE.Group {
  const project = straightenCurves(source);
  const group = new THREE.Group();

  // Floor slabs for closed wall loops
  const closedLoops = findClosedWallLoops(project.walls);
  for (const loop of closedLoops) {
    const shape = new THREE.Shape();
    shape.moveTo(loop[0].u, loop[0].v);
    for (let i = 1; i < loop.length; i++) {
      shape.lineTo(loop[i].u, loop[i].v);
    }
    shape.closePath();
    const slabGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.12,
      bevelEnabled: false,
    });
    slabGeo.rotateX(-Math.PI / 2);
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0xc8b89e,
      roughness: 0.85,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.receiveShadow = true;
    group.add(slab);
  }

  // Fixed background shapes from the Floor planner (terrace, pool, hall floor)
  (project.context ?? []).forEach((c, i) => {
    if (c.points.length < 3) return;
    const shape = new THREE.Shape(c.points.map((p) => new THREE.Vector2(p.u, p.v)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -0.03 + i * 0.01, 0);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: new THREE.Color(c.color), roughness: 0.9 })
    );
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  const evaluator = new Evaluator();
  evaluator.attributes = ['position', 'normal'];
  evaluator.useGroups = false;

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3cb,
    roughness: 0.78,
    metalness: 0.04,
  });

  for (const w of project.walls) {
    const dx = w.b.u - w.a.u;
    const dv = w.b.v - w.a.v;
    const len = Math.hypot(dx, dv);
    if (len < 0.05) continue;

    const thick = Math.max(0.05, w.thicknessCm / 100);
    const height = Math.max(0.3, w.heightCm / 100);
    const midX = (w.a.u + w.b.u) * 0.5;
    const midZ = -(w.a.v + w.b.v) * 0.5;
    const angle = Math.atan2(dv, dx); // +V = -Z

    const wallGeo = new THREE.BoxGeometry(len + thick, height, thick);
    wallGeo.deleteAttribute('uv');
    const wallMat4 = new THREE.Matrix4()
      .makeTranslation(midX, height * 0.5, midZ)
      .multiply(new THREE.Matrix4().makeRotationY(angle));
    wallGeo.applyMatrix4(wallMat4);

    const wallOpenings = project.openings.filter((o) => o.wallId === w.id);
    let finalGeo: THREE.BufferGeometry = wallGeo;

    if (wallOpenings.length > 0) {
      let wallBrush = new Brush(wallGeo);
      wallBrush.updateMatrixWorld();

      for (const op of wallOpenings) {
        const opW = Math.min(op.widthCm / 100, len - 0.1);
        const opH = Math.min(op.heightCm / 100, height - 0.05);
        const sill = Math.max(0, Math.min(op.sillCm / 100, height - opH));
        if (opW < 0.2 || opH < 0.2) continue;

        const cx = w.a.u + dx * op.offsetT;
        const cz = -(w.a.v + dv * op.offsetT);
        const cy = sill + opH * 0.5;

        const opMatrix = new THREE.Matrix4()
          .makeTranslation(cx, cy, cz)
          .multiply(new THREE.Matrix4().makeRotationY(angle));

        const cutGeo = new THREE.BoxGeometry(opW, opH, thick + 0.35);
        cutGeo.deleteAttribute('uv');
        cutGeo.applyMatrix4(opMatrix);
        const cutBrush = new Brush(cutGeo);
        cutBrush.updateMatrixWorld();

        const nextBrush = evaluator.evaluate(wallBrush, cutBrush, SUBTRACTION);
        wallBrush.geometry.dispose();
        cutBrush.geometry.dispose();
        wallBrush = nextBrush;

        const customBp = op.customStyleId
          ? customBlueprints.find((b) => b.id === op.customStyleId)
          : undefined;
        if (customBp) {
          const customGroup = buildBlueprint3DGroup(customBp, opW, thick, opH);
          customGroup.position.set(cx, sill, cz);
          customGroup.rotation.y = angle;
          group.add(customGroup);
        } else if (op.kind === 'window') {
          const glassGeo = new THREE.BoxGeometry(opW - 0.06, opH - 0.06, 0.03);
          glassGeo.applyMatrix4(opMatrix);
          const glassMat = new THREE.MeshStandardMaterial({
            color: 0x7dd3fc,
            transparent: true,
            opacity: 0.38,
            roughness: 0.08,
          });
          group.add(new THREE.Mesh(glassGeo, glassMat));
        } else if (op.doorStyle === 'sliding') {
          const panelW = opW * 0.54;
          const glassMat = new THREE.MeshStandardMaterial({
            color: 0x7dd3fc,
            transparent: true,
            opacity: 0.42,
            roughness: 0.08,
          });
          const p1 = new THREE.BoxGeometry(panelW, opH - 0.06, 0.03);
          p1.translate(-opW * 0.22, 0, -0.025);
          p1.applyMatrix4(opMatrix);
          group.add(new THREE.Mesh(p1, glassMat));

          const p2 = new THREE.BoxGeometry(panelW, opH - 0.06, 0.03);
          p2.translate(opW * 0.22, 0, 0.025);
          p2.applyMatrix4(opMatrix);
          group.add(new THREE.Mesh(p2, glassMat.clone()));
        } else if (op.doorStyle !== 'doorway') {
          const doorGeo = new THREE.BoxGeometry(opW - 0.06, opH - 0.04, 0.05);
          doorGeo.applyMatrix4(opMatrix);
          const doorMat = new THREE.MeshStandardMaterial({
            color: 0x8b5e3c,
            roughness: 0.65,
          });
          const doorMesh = new THREE.Mesh(doorGeo, doorMat);
          doorMesh.castShadow = true;
          group.add(doorMesh);
        }
      }
      finalGeo = wallBrush.geometry;
    }

    const mesh = new THREE.Mesh(finalGeo, wallMat.clone());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = {
      partKind: 'wall',
      partId: w.id.split('~')[0],
      topElevationCm: w.heightCm,
      label: `Top of Wall (${w.heightCm} cm)`,
    };
    group.add(mesh);
  }

  // Placed Objects
  for (const obj of project.objects) {
    const spec = getObjectSpec(obj.kind, customBlueprints);
    const overrideDims =
      obj.widthCm || obj.depthCm || obj.heightCm
        ? {
            w: obj.widthCm ? obj.widthCm / 100 : undefined,
            d: obj.depthCm ? obj.depthCm / 100 : undefined,
            h: obj.heightCm ? obj.heightCm / 100 : undefined,
          }
        : undefined;
    const objGroup = buildObject3DGroup(
      obj.kind,
      customBlueprints,
      overrideDims
    );
    const baseElevCm = obj.baseElevationCm ?? 0;
    const objHeightCm = obj.heightCm ?? Math.round(spec.h * 100);
    objGroup.position.set(obj.u, baseElevCm / 100, -obj.v);
    objGroup.rotation.y = THREE.MathUtils.degToRad(obj.rotationDeg);
    objGroup.userData = {
      partKind: 'object',
      partId: obj.id,
      topElevationCm: Math.round(baseElevCm + objHeightCm),
      label: `On ${spec.label} (${Math.round(baseElevCm + objHeightCm)} cm)`,
    };
    group.add(objGroup);
  }

  return group;
}
