import * as THREE from 'three';
import type { BasePlaneId, PlaneFrame, PlaneRef, Point2D } from '../types/cad';
import type { HeightfieldData } from '../types/terrain';

export function getBasePlaneFrame(
  base: BasePlaneId,
  hf: HeightfieldData
): PlaneFrame {
  const midY = (hf.minElev + hf.maxElev) * 0.5;
  switch (base) {
    case 'top':
      return {
        label: 'Top Plane',
        origin: new THREE.Vector3(0, hf.minElev, 0),
        uAxis: new THREE.Vector3(1, 0, 0),
        vAxis: new THREE.Vector3(0, 0, -1),
        normal: new THREE.Vector3(0, 1, 0),
      };
    case 'front':
      return {
        label: 'Front Plane',
        origin: new THREE.Vector3(0, midY, 0),
        uAxis: new THREE.Vector3(1, 0, 0),
        vAxis: new THREE.Vector3(0, 1, 0),
        normal: new THREE.Vector3(0, 0, 1),
      };
    case 'right':
      return {
        label: 'Right Plane',
        origin: new THREE.Vector3(0, midY, 0),
        uAxis: new THREE.Vector3(0, 0, -1),
        vAxis: new THREE.Vector3(0, 1, 0),
        normal: new THREE.Vector3(1, 0, 0),
      };
  }
}

export function offsetPlaneFrame(
  frame: PlaneFrame,
  distance: number,
  label?: string
): PlaneFrame {
  return {
    label: label ?? frame.label,
    origin: frame.origin.clone().addScaledVector(frame.normal, distance),
    uAxis: frame.uAxis.clone(),
    vAxis: frame.vAxis.clone(),
    normal: frame.normal.clone(),
  };
}

export function planePointToWorld(frame: PlaneFrame, pt: Point2D): THREE.Vector3 {
  return frame.origin
    .clone()
    .addScaledVector(frame.uAxis, pt.u)
    .addScaledVector(frame.vAxis, pt.v);
}

export function worldPointToPlane(frame: PlaneFrame, world: THREE.Vector3): Point2D {
  const delta = world.clone().sub(frame.origin);
  return {
    u: delta.dot(frame.uAxis),
    v: delta.dot(frame.vAxis),
  };
}

export function planeRefKey(ref: PlaneRef): string {
  if (ref.kind === 'base-plane') return `base:${ref.base}`;
  if (ref.kind === 'plane-feature') return `plane:${ref.planeId}`;
  return `face:${ref.featureId}:${ref.faceRole}`;
}

export function isPointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].u;
    const yi = poly[i].v;
    const xj = poly[j].u;
    const yj = poly[j].v;
    const intersect =
      yi > pt.v !== yj > pt.v &&
      pt.u < ((xj - xi) * (pt.v - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
