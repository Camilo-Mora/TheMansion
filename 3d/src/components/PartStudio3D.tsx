import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Point2D } from '../types/cad';
import type {
  CustomObjectBlueprint,
  PartObject,
  PartProject,
  PartTool,
} from '../types/partStudio';
import { buildBlueprint3DGroup } from '../engine/aiObjectBuilder';
import { buildPartProject3DGroup } from '../engine/partStudioBuilder';

interface PartStudio3DProps {
  project: PartProject;
  linkedCutPolygon?: Point2D[];
  customBlueprints?: CustomObjectBlueprint[];
  aiDraftBlueprint?: CustomObjectBlueprint | null;
  activeTool?: PartTool;
  placementElevationCm?: number;
  previewObjects?: PartObject[];
  onPickElevationCm?: (elevationCm: number, label: string) => void;
  centerSeq: number;
}

export const PartStudio3D: React.FC<PartStudio3DProps> = ({
  project,
  linkedCutPolygon,
  customBlueprints = [],
  aiDraftBlueprint = null,
  activeTool,
  placementElevationCm = 0,
  previewObjects = [],
  onPickElevationCm,
  centerSeq,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const contentGroupRef = useRef<THREE.Group | null>(null);
  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;
  const onPickElevRef = useRef(onPickElevationCm);
  onPickElevRef.current = onPickElevationCm;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1117);
    sceneRef.current = scene;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.2, 500);
    camera.position.set(16, 14, 18);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0, 1.2, 0);
    controls.update();
    controlsRef.current = controls;

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1f2937, 0.7);
    scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xfff7ed, 1.9);
    dir.position.set(18, 28, 16);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.left = -25;
    dir.shadow.camera.right = 25;
    dir.shadow.camera.top = 25;
    dir.shadow.camera.bottom = -25;
    scene.add(dir);

    const grid = new THREE.GridHelper(60, 60, 0x334155, 0x1e293b);
    scene.add(grid);

    const contentGroup = new THREE.Group();
    scene.add(contentGroup);
    contentGroupRef.current = contentGroup;

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cw = entry.contentRect.width;
        const ch = entry.contentRect.height;
        if (cw > 0 && ch > 0) {
          camera.aspect = cw / ch;
          camera.updateProjectionMatrix();
          renderer.setSize(cw, ch);
        }
      }
    });
    ro.observe(container);

    // Click-a-face in Roof mode to pick resting elevation
    const raycaster = new THREE.Raycaster();
    let downX = 0;
    let downY = 0;
    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (activeToolRef.current !== 'roof' || !onPickElevRef.current) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(contentGroup.children, true);
      for (const hit of hits) {
        if (!hit.face) continue;
        const normalMat = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
        const worldNormal = hit.face.normal.clone().applyMatrix3(normalMat).normalize();
        if (worldNormal.y < 0.55) continue;
        // Walk up to find userData.topElevationCm
        let cur: THREE.Object3D | null = hit.object;
        let topCm: number | undefined;
        let label = '';
        while (cur && cur !== contentGroup) {
          if (typeof cur.userData?.topElevationCm === 'number') {
            topCm = cur.userData.topElevationCm;
            label = cur.userData.label || `${topCm} cm`;
            break;
          }
          cur = cur.parent;
        }
        if (topCm === undefined) {
          topCm = Math.max(0, Math.round(hit.point.y * 100));
          label = `Picked Face (${topCm} cm)`;
        }
        onPickElevRef.current(topCm, label);
        break;
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild isolated 3D walls, openings, and objects
  useEffect(() => {
    const group = contentGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const c = group.children[0];
      group.remove(c);
      c.traverse((node) => {
        if (node instanceof THREE.Mesh || node instanceof THREE.Line) {
          node.geometry.dispose();
          if (Array.isArray(node.material)) {
            node.material.forEach((m) => m.dispose());
          } else if (node.material) {
            (node.material as THREE.Material).dispose();
          }
        }
      });
    }

    // Linked cut boundary outline on floor (u -> x, v -> -z)
    if (linkedCutPolygon && linkedCutPolygon.length >= 3) {
      const pts = [...linkedCutPolygon, linkedCutPolygon[0]].map(
        (p) => new THREE.Vector3(p.u, 0.03, -p.v)
      );
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: 0xf59e0b });
      group.add(new THREE.Line(geo, mat));
    }

    // Build isolated 3D walls, openings, floor slabs, and placed objects (+ live pattern preview)
    const renderProject =
      previewObjects.length > 0
        ? { ...project, objects: [...project.objects, ...previewObjects] }
        : project;
    const buildingGroup = buildPartProject3DGroup(renderProject, customBlueprints);
    while (buildingGroup.children.length > 0) {
      group.add(buildingGroup.children[0]);
    }

    // Active Roof Placement Work Plane
    if (activeTool === 'roof' && placementElevationCm > 0) {
      const y = placementElevationCm / 100;
      const planeGrid = new THREE.GridHelper(32, 32, 0x38bdf8, 0x0ea5e9);
      planeGrid.position.y = y;
      const mats = Array.isArray(planeGrid.material)
        ? planeGrid.material
        : [planeGrid.material];
      for (const m of mats) {
        m.transparent = true;
        m.opacity = 0.28;
      }
      group.add(planeGrid);
    }

    // AI Draft Preview in Main 3D Viewer
    if (aiDraftBlueprint) {
      const draftGroup = buildBlueprint3DGroup(aiDraftBlueprint);
      draftGroup.position.set(0, 0, 0);
      group.add(draftGroup);

      const padGeo = new THREE.BoxGeometry(
        aiDraftBlueprint.w + 0.25,
        0.02,
        aiDraftBlueprint.d + 0.25
      );
      const padMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        roughness: 0.5,
      });
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(0, 0.01, 0);
      group.add(pad);

      if (controlsRef.current && cameraRef.current) {
        const span = Math.max(2.5, aiDraftBlueprint.w, aiDraftBlueprint.d, aiDraftBlueprint.h);
        controlsRef.current.target.set(0, aiDraftBlueprint.h * 0.45, 0);
        cameraRef.current.position.set(span * 1.4, span * 1.1, span * 1.5);
        controlsRef.current.update();
      }
    }
  }, [project, linkedCutPolygon, customBlueprints, aiDraftBlueprint, activeTool, placementElevationCm, previewObjects]);

  // Center camera on the isolated 3D object
  useEffect(() => {
    if (centerSeq === 0 || !cameraRef.current || !controlsRef.current) return;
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
      controlsRef.current.target.set(0, 1.2, 0);
      cameraRef.current.position.set(16, 14, 18);
      controlsRef.current.update();
      return;
    }
    const cx = (minU + maxU) * 0.5;
    const cz = -(minV + maxV) * 0.5;
    const span = Math.max(8, maxU - minU, maxV - minV);
    controlsRef.current.target.set(cx, 1.2, cz);
    cameraRef.current.position.set(cx + span * 0.9, span * 0.75, cz + span * 1.0);
    controlsRef.current.update();
  }, [centerSeq, project.walls, project.objects]);

  return <div ref={containerRef} className="viewport-3d" />;
};
