import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  CameraPreset,
  DisplayMode,
  HeightfieldData,
  SectionCutSettings,
  SunSettings,
  ViewLockMode,
} from '../types/terrain';
import type {
  EvaluatedCadResult,
  InsertSolidFeature,
  PlaneFrame,
  Point2D,
} from '../types/cad';
import type { CustomObjectBlueprint, PartProject } from '../types/partStudio';
import {
  createMountainMaterial,
  type ContourShaderUniforms,
} from '../engine/mountainSolid';
import {
  isPointInPolygon,
  planePointToWorld,
  planeRefKey,
  worldPointToPlane,
} from '../engine/cadPlanes';
import {
  buildPartProject3DGroup,
  getPartProjectBounds,
} from '../engine/partStudioBuilder';

interface Viewport3DProps {
  heightfield: HeightfieldData;
  cadResult: EvaluatedCadResult;
  insertedSolids: InsertSolidFeature[];
  draftInsertSolid: InsertSolidFeature | null;
  freezeSiteForSolid?: boolean;
  onChangeDraftInsertSolid?: (next: InsertSolidFeature) => void;
  partProjects: PartProject[];
  customBlueprints: CustomObjectBlueprint[];
  activePlaneFrame: PlaneFrame | null;
  editingSketchId: string | null;
  editingPlaneFrame: PlaneFrame | null;
  draftPolygon: Point2D[];
  selectedSegments: number[];
  sketchMode: {
    active: boolean;
    drawTool: 'rectangle' | 'polygon' | 'wall';
    points: Point2D[];
  };
  displayMode: DisplayMode;
  showContours: boolean;
  sun: SunSettings;
  sectionCut: SectionCutSettings;
  cameraRequest: { preset: CameraPreset; seq: number } | null;
  viewLock: ViewLockMode;
  rollResetSeq: number;
  onSketchPointClick: (pt: Point2D) => void;
  onUpdateDraftVertex: (index: number, pt: Point2D) => void;
  onSelectSegment: (segIdx: number, multi: boolean) => void;
  onSelectFace: (featureId: string, faceRole: 'cap-end' | 'cap-start') => void;
}

function createLengthSprite(text: string, highlight = false): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = highlight ? 'rgba(14, 116, 144, 0.92)' : 'rgba(13, 17, 23, 0.88)';
  ctx.strokeStyle = highlight ? '#38bdf8' : 'rgba(251, 191, 36, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(4, 4, 152, 40, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = highlight ? '#e0f2fe' : '#fde68a';
  ctx.font = 'bold 21px Inter, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 80, 25);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(9.5, 2.85, 1);
  return sprite;
}

function buildPolygonFillMesh(
  polygon: Point2D[],
  frame: PlaneFrame,
  colorHex: number,
  opacity: number,
  normalOffset: number
): THREE.Mesh | null {
  if (polygon.length < 3) return null;
  const shape = new THREE.Shape();
  shape.moveTo(polygon[0].u, polygon[0].v);
  for (let i = 1; i < polygon.length; i++) {
    shape.lineTo(polygon[i].u, polygon[i].v);
  }
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape);
  const basis = new THREE.Matrix4().makeBasis(
    frame.uAxis,
    frame.vAxis,
    frame.normal
  );
  basis.setPosition(
    frame.origin.clone().addScaledVector(frame.normal, normalOffset)
  );
  geo.applyMatrix4(basis);

  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

function getSunPosition(azimuthDeg: number, altitudeDeg: number, radius = 95): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const alt = THREE.MathUtils.degToRad(altitudeDeg);
  const cosAlt = Math.cos(alt);
  // 0° = North (-Z), 90° = East (+X), 180° = South (+Z), 270° = West (-X)
  return new THREE.Vector3(
    Math.sin(az) * cosAlt * radius,
    Math.sin(alt) * radius,
    -Math.cos(az) * cosAlt * radius
  );
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  heightfield,
  cadResult,
  insertedSolids,
  draftInsertSolid,
  freezeSiteForSolid = false,
  onChangeDraftInsertSolid,
  partProjects,
  customBlueprints,
  activePlaneFrame,
  editingSketchId,
  editingPlaneFrame,
  draftPolygon,
  selectedSegments,
  sketchMode,
  displayMode,
  showContours,
  sun,
  sectionCut,
  cameraRequest,
  viewLock,
  rollResetSeq,
  onSketchPointClick,
  onUpdateDraftVertex,
  onSelectSegment,
  onSelectFace,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const mountainMeshRef = useRef<THREE.Mesh | null>(null);
  const bossGroupRef = useRef<THREE.Group | null>(null);
  const insertedSolidsGroupRef = useRef<THREE.Group | null>(null);
  const plinthGroupRef = useRef<THREE.Group | null>(null);
  const planeVisualRef = useRef<THREE.Group | null>(null);
  const sketchVisualRef = useRef<THREE.Group | null>(null);
  const savedSketchesVisualRef = useRef<THREE.Group | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const sunOrbRef = useRef<THREE.Mesh | null>(null);
  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0));
  const sectionGuideRef = useRef<THREE.LineSegments | null>(null);
  const uniformsRef = useRef<ContourShaderUniforms | null>(null);

  // Latest props in refs for pointer event handlers
  const activePlaneRef = useRef<PlaneFrame | null>(activePlaneFrame);
  activePlaneRef.current = activePlaneFrame;
  const editingPlaneRef = useRef<PlaneFrame | null>(editingPlaneFrame);
  editingPlaneRef.current = editingPlaneFrame;
  const editingSketchIdRef = useRef<string | null>(editingSketchId);
  editingSketchIdRef.current = editingSketchId;
  const draftPolygonRef = useRef<Point2D[]>(draftPolygon);
  draftPolygonRef.current = draftPolygon;
  const onUpdateDraftVertexRef = useRef(onUpdateDraftVertex);
  onUpdateDraftVertexRef.current = onUpdateDraftVertex;
  const onSelectSegmentRef = useRef(onSelectSegment);
  onSelectSegmentRef.current = onSelectSegment;
  const editHandlesGroupRef = useRef<THREE.Group | null>(null);
  const sketchModeRef = useRef(sketchMode);
  sketchModeRef.current = sketchMode;
  const selectableFacesRef = useRef(cadResult.selectableFaces);
  selectableFacesRef.current = cadResult.selectableFaces;
  const onSketchClickRef = useRef(onSketchPointClick);
  onSketchClickRef.current = onSketchPointClick;
  const onSelectFaceRef = useRef(onSelectFace);
  onSelectFaceRef.current = onSelectFace;
  const viewLockRef = useRef<ViewLockMode>(viewLock);
  viewLockRef.current = viewLock;
  const rollAngleRef = useRef<number>(0);

  const freezeSiteRef = useRef<boolean>(freezeSiteForSolid);
  freezeSiteRef.current = freezeSiteForSolid;
  const draftInsertSolidRef = useRef<InsertSolidFeature | null>(draftInsertSolid);
  draftInsertSolidRef.current = draftInsertSolid;
  const onChangeDraftInsertSolidRef = useRef(onChangeDraftInsertSolid);
  onChangeDraftInsertSolidRef.current = onChangeDraftInsertSolid;
  const draftSupportFrameRef = useRef<PlaneFrame | null>(null);
  draftSupportFrameRef.current = draftInsertSolid
    ? cadResult.planeFrames.get(planeRefKey(draftInsertSolid.support)) ?? null
    : null;
  const lastFramedDraftKeyRef = useRef<string | null>(null);

  const hoverPtRef = useRef<Point2D | null>(null);
  const updateSketchPreviewRef = useRef<() => void>(() => {});

  const camAnimRef = useRef<{
    active: boolean;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    progress: number;
  } | null>(null);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1117);
    sceneRef.current = scene;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 1600);
    camera.position.set(175, 130, 185);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.localClippingEnabled = true;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 20;
    controls.maxDistance = 650;
    controls.target.set(0, 15, 0);
    controls.update();
    controlsRef.current = controls;

    const onControlStart = () => {
      if (camAnimRef.current) camAnimRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0xc8d8f0, 0x2a2e35, 0.55);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 650;
    const d = 170;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
    scene.add(sunLight);
    sunLightRef.current = sunLight;

    const fillLight = new THREE.DirectionalLight(0x7ca2d6, 0.35);
    fillLight.position.set(-60, 30, -55);
    scene.add(fillLight);

    const orbGeo = new THREE.SphereGeometry(2.6, 16, 16);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xf6c453 });
    const sunOrb = new THREE.Mesh(orbGeo, orbMat);
    scene.add(sunOrb);
    sunOrbRef.current = sunOrb;

    const guideGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1));
    guideGeo.rotateY(Math.PI / 2);
    const guideMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
    });
    const sectionGuide = new THREE.LineSegments(guideGeo, guideMat);
    sectionGuide.visible = false;
    scene.add(sectionGuide);
    sectionGuideRef.current = sectionGuide;

    const bossGroup = new THREE.Group();
    scene.add(bossGroup);
    bossGroupRef.current = bossGroup;

    const planeVisual = new THREE.Group();
    scene.add(planeVisual);
    planeVisualRef.current = planeVisual;

    const sketchVisual = new THREE.Group();
    scene.add(sketchVisual);
    sketchVisualRef.current = sketchVisual;

    const savedSketchesVisual = new THREE.Group();
    scene.add(savedSketchesVisual);
    savedSketchesVisualRef.current = savedSketchesVisual;

    const editHandlesGroup = new THREE.Group();
    scene.add(editHandlesGroup);
    editHandlesGroupRef.current = editHandlesGroup;

    // Pointer raycasting for Sketching, Vertex Dragging & Flat-Face Selection
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let isRolling2D = false;
    let rollLastX = 0;
    let draggingVertexIdx: number | null = null;

    const applyFrozenRoll = (angle: number) => {
      const lock = viewLockRef.current;
      if (lock === 'free') return;
      if (lock === 'top') {
        // Keep camera.up = (0, 1, 0) so OrbitControls never desyncs;
        // rotating the tiny polar offset around Y spins the 2D top view cleanly.
        const dy = Math.max(20, camera.position.y - controls.target.y);
        const r = 0.25;
        camera.position.set(
          controls.target.x + Math.sin(angle) * r,
          controls.target.y + dy,
          controls.target.z + Math.cos(angle) * r
        );
        controls.update();
      }
    };

    const getNDC = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const raycastPlane = (ev: PointerEvent, frame: PlaneFrame | null): Point2D | null => {
      if (!frame) return null;
      getNDC(ev);
      raycaster.setFromCamera(ndc, camera);
      const mathPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        frame.normal,
        frame.origin
      );
      const hit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(mathPlane, hit)) {
        const pt = worldPointToPlane(frame, hit);
        return {
          u: Math.round(pt.u * 2) / 2,
          v: Math.round(pt.v * 2) / 2,
        };
      }
      return null;
    };

    let draggingSolid: {
      startPt: Point2D;
      startOffsetU: number;
      startOffsetV: number;
    } | null = null;

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;

      // Freeze-Site solid dragging in Insert Solid mode (hold Ctrl to orbit)
      if (
        ev.button === 0 &&
        !ev.ctrlKey &&
        !ev.altKey &&
        freezeSiteRef.current &&
        draftInsertSolidRef.current &&
        draftSupportFrameRef.current
      ) {
        const pt = raycastPlane(ev, draftSupportFrameRef.current);
        if (pt) {
          draggingSolid = {
            startPt: pt,
            startOffsetU: draftInsertSolidRef.current.offsetU,
            startOffsetV: draftInsertSolidRef.current.offsetV,
          };
          controls.enabled = false;
          ev.stopPropagation();
          return;
        }
      }

      // Direct-on-plane vertex dragging in Edit Mode
      if (
        ev.button === 0 &&
        !ev.altKey &&
        editingSketchIdRef.current &&
        editHandlesGroupRef.current
      ) {
        getNDC(ev);
        raycaster.setFromCamera(ndc, camera);
        const handleHits = raycaster.intersectObjects(
          editHandlesGroupRef.current.children,
          false
        );
        const sphereHit = handleHits.find(
          (h) => typeof h.object.userData?.vertexIndex === 'number'
        );
        if (sphereHit) {
          draggingVertexIdx = sphereHit.object.userData.vertexIndex as number;
          controls.enabled = false;
          ev.stopPropagation();
          return;
        }
      }

      // In frozen 2D mode: Right-drag or Alt+Left-drag spins the view in-plane (SolidWorks style)
      if (
        viewLockRef.current !== 'free' &&
        (ev.button === 2 || (ev.button === 0 && ev.altKey))
      ) {
        isRolling2D = true;
        rollLastX = ev.clientX;
        ev.preventDefault();
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (
        draggingSolid &&
        draftInsertSolidRef.current &&
        draftSupportFrameRef.current &&
        onChangeDraftInsertSolidRef.current
      ) {
        const pt = raycastPlane(ev, draftSupportFrameRef.current);
        if (pt) {
          const rawU =
            draggingSolid.startOffsetU + (pt.u - draggingSolid.startPt.u);
          const rawV =
            draggingSolid.startOffsetV + (pt.v - draggingSolid.startPt.v);
          const snap = ev.shiftKey
            ? (v: number) => Math.round(v * 100) / 100
            : (v: number) => Math.round(v * 4) / 4;
          onChangeDraftInsertSolidRef.current({
            ...draftInsertSolidRef.current,
            offsetU: snap(rawU),
            offsetV: snap(rawV),
          });
        }
        return;
      }
      if (draggingVertexIdx !== null) {
        const pt = raycastPlane(ev, editingPlaneRef.current);
        if (pt) {
          onUpdateDraftVertexRef.current(draggingVertexIdx, pt);
        }
        return;
      }
      if (isRolling2D) {
        const dx = ev.clientX - rollLastX;
        rollLastX = ev.clientX;
        rollAngleRef.current -= dx * 0.0065;
        applyFrozenRoll(rollAngleRef.current);
        return;
      }
      if (!sketchModeRef.current.active) return;
      const pt = raycastPlane(ev, activePlaneRef.current);
      hoverPtRef.current = pt;
      updateSketchPreviewRef.current();
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (draggingSolid) {
        draggingSolid = null;
        controls.enabled = true;
        return;
      }
      if (draggingVertexIdx !== null) {
        draggingVertexIdx = null;
        controls.enabled = true;
        return;
      }
      if (isRolling2D) {
        isRolling2D = false;
        return;
      }
      if (ev.button !== 0) return;
      const moved = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (moved > 5) return; // Ignore orbit drags

      if (sketchModeRef.current.active) {
        const pt = raycastPlane(ev, activePlaneRef.current);
        if (pt) {
          onSketchClickRef.current(pt);
        }
        return;
      }

      // Segment selection in Edit Mode
      if (editingSketchIdRef.current && editHandlesGroupRef.current) {
        getNDC(ev);
        raycaster.setFromCamera(ndc, camera);
        const segHits = raycaster.intersectObjects(
          editHandlesGroupRef.current.children,
          false
        );
        const segHit = segHits.find(
          (h) => typeof h.object.userData?.segmentIndex === 'number'
        );
        if (segHit) {
          onSelectSegmentRef.current(
            segHit.object.userData.segmentIndex as number,
            ev.shiftKey
          );
          return;
        }
      }

      // Face picking when not in Sketch Mode
      const targets: THREE.Object3D[] = [];
      if (mountainMeshRef.current) targets.push(mountainMeshRef.current);
      if (bossGroupRef.current) targets.push(...bossGroupRef.current.children);
      if (targets.length === 0) return;

      getNDC(ev);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length === 0) return;

      const hitPt = hits[0].point;
      for (const face of selectableFacesRef.current) {
        const dist = Math.abs(
          hitPt.clone().sub(face.frame.origin).dot(face.frame.normal)
        );
        if (dist < 0.4) {
          const p2d = worldPointToPlane(face.frame, hitPt);
          if (isPointInPolygon(p2d, face.polygon)) {
            onSelectFaceRef.current(face.featureId, face.faceRole);
            break;
          }
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Animation loop
    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);

      if (camAnimRef.current && camAnimRef.current.active) {
        const anim = camAnimRef.current;
        anim.progress = Math.min(1, anim.progress + dt * 2.4);
        const t = 1 - Math.pow(1 - anim.progress, 3);
        camera.position.lerpVectors(anim.startPos, anim.endPos, t);
        controls.target.lerpVectors(anim.startTarget, anim.endTarget, t);
        if (anim.progress >= 1) {
          anim.active = false;
        }
      }

      controls.update();
      if (
        (viewLockRef.current === 'front' || viewLockRef.current === 'right') &&
        rollAngleRef.current !== 0
      ) {
        camera.rotateZ(rollAngleRef.current);
      }
      renderer.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Build Architectural Plinth when heightfield changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (plinthGroupRef.current) {
      scene.remove(plinthGroupRef.current);
      plinthGroupRef.current.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
    }

    const activeClip = sectionCut.enabled ? clipPlaneRef.current : null;
    const plinthClip = activeClip ? [activeClip] : [];
    const plinthGroup = new THREE.Group();

    const trimHeight = 0.6;
    const trimGeo = new THREE.BoxGeometry(
      heightfield.width + 0.8,
      trimHeight,
      heightfield.depth + 0.8
    );
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x8f7456,
      roughness: 0.72,
      metalness: 0.08,
      clippingPlanes: plinthClip,
    });
    const trimMesh = new THREE.Mesh(trimGeo, trimMat);
    trimMesh.position.y = heightfield.baseY - trimHeight / 2;
    trimMesh.receiveShadow = true;
    plinthGroup.add(trimMesh);

    const baseHeight = 2.2;
    const baseGeo = new THREE.BoxGeometry(
      heightfield.width + 2.4,
      baseHeight,
      heightfield.depth + 2.4
    );
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x161a22,
      roughness: 0.85,
      metalness: 0.12,
      clippingPlanes: plinthClip,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = heightfield.baseY - trimHeight - baseHeight / 2;
    baseMesh.receiveShadow = true;
    plinthGroup.add(baseMesh);

    scene.add(plinthGroup);
    plinthGroupRef.current = plinthGroup;

    // Auto-frame camera on heightfield load
    if (cameraRef.current && controlsRef.current) {
      const span = Math.max(heightfield.width, heightfield.depth);
      const centerY = (heightfield.minElev + heightfield.maxElev) * 0.42;
      cameraRef.current.position.set(span * 0.68, span * 0.48, span * 0.72);
      controlsRef.current.target.set(0, centerY, 0);
      controlsRef.current.update();
    }
  }, [heightfield]);

  // Update CSG Mountain Solid + Boss-Extrude Architectural Solids
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (mountainMeshRef.current) {
      scene.remove(mountainMeshRef.current);
      mountainMeshRef.current.geometry.dispose();
      (mountainMeshRef.current.material as THREE.Material).dispose();
    }

    const activeClip = sectionCut.enabled ? clipPlaneRef.current : null;
    const { material, uniforms } = createMountainMaterial(
      displayMode,
      showContours,
      activeClip
    );
    uniformsRef.current = uniforms;

    const mountainMesh = new THREE.Mesh(cadResult.mountainGeometry, material);
    mountainMesh.castShadow = true;
    mountainMesh.receiveShadow = true;
    scene.add(mountainMesh);
    mountainMeshRef.current = mountainMesh;

    // Boss-Extrude architectural solids
    if (bossGroupRef.current) {
      while (bossGroupRef.current.children.length > 0) {
        const child = bossGroupRef.current.children[0] as THREE.Mesh;
        bossGroupRef.current.remove(child);
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }

      const bossClip = activeClip ? [activeClip] : [];
      const isEditingBackground = editingSketchId !== null;
      for (const boss of cadResult.bossSolids) {
        const mat = new THREE.MeshStandardMaterial({
          color: 0xd8d3c8,
          roughness: 0.75,
          metalness: 0.05,
          transparent: isEditingBackground,
          opacity: isEditingBackground ? 0.25 : 1.0,
          depthWrite: !isEditingBackground,
          clippingPlanes: bossClip,
          clipShadows: true,
        });
        const mesh = new THREE.Mesh(boss.geometry, mat);
        mesh.castShadow = !isEditingBackground;
        mesh.receiveShadow = true;
        bossGroupRef.current.add(mesh);
      }

      // Render Windows (glass + dark mullions) & Doors (timber leaf + frame)
      for (const op of cadResult.openingSolids) {
        const frameThick = 0.06;
        const frameMat = new THREE.MeshStandardMaterial({
          color: 0x1e242d,
          roughness: 0.45,
          metalness: 0.5,
          transparent: isEditingBackground,
          opacity: isEditingBackground ? 0.25 : 1.0,
          clippingPlanes: bossClip,
        });

        // Top & bottom frame rails
        const railGeo = new THREE.BoxGeometry(
          op.width,
          frameThick,
          op.thickness + 0.04
        );
        const topRail = new THREE.Mesh(railGeo, frameMat);
        topRail.position.set(0, op.height * 0.5 - frameThick * 0.5, 0);
        topRail.applyMatrix4(op.matrix);
        bossGroupRef.current.add(topRail);

        const botRail = new THREE.Mesh(railGeo.clone(), frameMat.clone());
        botRail.position.set(0, -op.height * 0.5 + frameThick * 0.5, 0);
        botRail.applyMatrix4(op.matrix);
        bossGroupRef.current.add(botRail);

        // Left & right jambs
        const jambGeo = new THREE.BoxGeometry(
          frameThick,
          op.height,
          op.thickness + 0.04
        );
        const leftJamb = new THREE.Mesh(jambGeo, frameMat.clone());
        leftJamb.position.set(-op.width * 0.5 + frameThick * 0.5, 0, 0);
        leftJamb.applyMatrix4(op.matrix);
        bossGroupRef.current.add(leftJamb);

        const rightJamb = new THREE.Mesh(jambGeo.clone(), frameMat.clone());
        rightJamb.position.set(op.width * 0.5 - frameThick * 0.5, 0, 0);
        rightJamb.applyMatrix4(op.matrix);
        bossGroupRef.current.add(rightJamb);

        if (op.kind === 'window') {
          const glassGeo = new THREE.BoxGeometry(
            Math.max(0.1, op.width - frameThick * 2),
            Math.max(0.1, op.height - frameThick * 2),
            0.03
          );
          const glassMat = new THREE.MeshStandardMaterial({
            color: 0x88c9e8,
            roughness: 0.08,
            metalness: 0.15,
            transparent: true,
            opacity: isEditingBackground ? 0.15 : 0.36,
            depthWrite: false,
            clippingPlanes: bossClip,
          });
          const glass = new THREE.Mesh(glassGeo, glassMat);
          glass.applyMatrix4(op.matrix);
          bossGroupRef.current.add(glass);

          // Center mullion for wide windows
          if (op.width >= 1.4) {
            const mullGeo = new THREE.BoxGeometry(0.05, op.height - frameThick * 2, 0.08);
            const mull = new THREE.Mesh(mullGeo, frameMat.clone());
            mull.applyMatrix4(op.matrix);
            bossGroupRef.current.add(mull);
          }
        } else {
          // Timber door leaf
          const leafGeo = new THREE.BoxGeometry(
            Math.max(0.1, op.width - frameThick * 2),
            Math.max(0.1, op.height - frameThick),
            0.06
          );
          const leafMat = new THREE.MeshStandardMaterial({
            color: 0x8b5e3c,
            roughness: 0.68,
            metalness: 0.05,
            transparent: isEditingBackground,
            opacity: isEditingBackground ? 0.25 : 1.0,
            clippingPlanes: bossClip,
          });
          const leaf = new THREE.Mesh(leafGeo, leafMat);
          leaf.castShadow = !isEditingBackground;
          leaf.applyMatrix4(op.matrix);
          bossGroupRef.current.add(leaf);
        }
      }

      // Render Roofs on Boss-Extrudes
      for (const roof of cadResult.roofSolids) {
        const roofMat = new THREE.MeshStandardMaterial({
          color: 0x2b303a,
          roughness: 0.78,
          metalness: 0.18,
          transparent: isEditingBackground,
          opacity: isEditingBackground ? 0.22 : 1.0,
          depthWrite: !isEditingBackground,
          clippingPlanes: bossClip,
          clipShadows: true,
        });
        const roofMesh = new THREE.Mesh(roof.geometry, roofMat);
        roofMesh.castShadow = !isEditingBackground;
        roofMesh.receiveShadow = true;
        bossGroupRef.current.add(roofMesh);
      }
    }
  }, [cadResult, displayMode, showContours, sectionCut.enabled, editingSketchId]);

    // Rebuild Inserted Solids (cached per PartProject so moves/rotations are instant)
    const cachedPartGroups = useMemo(() => {
      const map = new Map<
        string,
        { group: THREE.Group; bounds: ReturnType<typeof getPartProjectBounds> }
      >();
      for (const proj of partProjects) {
        map.set(proj.id, {
          group: buildPartProject3DGroup(proj, customBlueprints),
          bounds: getPartProjectBounds(proj),
        });
      }
      return map;
    }, [partProjects, customBlueprints]);

    useEffect(() => {
      const scene = sceneRef.current;
      if (!scene) return;
      if (
        !insertedSolidsGroupRef.current ||
        insertedSolidsGroupRef.current.parent !== scene
      ) {
        const g = new THREE.Group();
        scene.add(g);
        insertedSolidsGroupRef.current = g;
      }
      const container = insertedSolidsGroupRef.current;
      while (container.children.length > 0) {
        container.remove(container.children[0]);
      }

      const items: InsertSolidFeature[] = [
        ...insertedSolids.filter(
          (f) => !f.suppressed && f.id !== draftInsertSolid?.id
        ),
        ...(draftInsertSolid ? [draftInsertSolid] : []),
      ];

      for (const item of items) {
        const cached = cachedPartGroups.get(item.partProjectId);
        if (!cached) continue;
        const frame = cadResult.planeFrames.get(planeRefKey(item.support));
        if (!frame) continue;

        let baseU = 0;
        let baseV = 0;
        const sup = item.support;
        if (sup.kind === 'feature-face') {
          const face = cadResult.selectableFaces.find(
            (f) => f.featureId === sup.featureId && f.faceRole === sup.faceRole
          );
          if (face && face.polygon.length > 0) {
            const halfW = heightfield.width * 0.45;
            const halfD = heightfield.depth * 0.45;
            let su = 0;
            let sv = 0;
            for (const p of face.polygon) {
              su += Math.max(-halfW, Math.min(halfW, p.u));
              sv += Math.max(-halfD, Math.min(halfD, p.v));
            }
            baseU = su / face.polygon.length;
            baseV = sv / face.polygon.length;
          }
        }

        const worldPos = planePointToWorld(frame, {
          u: baseU + item.offsetU,
          v: baseV + item.offsetV,
        }).addScaledVector(frame.normal, item.elevationOffset);

        const wrapper = new THREE.Group();
        wrapper.position.copy(worldPos);
        wrapper.rotation.y = THREE.MathUtils.degToRad(item.rotationDeg);

        const clone = cached.group.clone(true);
        // Center the building's 2D footprint on the anchor point
        clone.position.set(
          -cached.bounds.centerU,
          0,
          cached.bounds.centerV
        );
        wrapper.add(clone);

        // If this is the active draft being positioned, highlight its footprint + compass ring
        if (draftInsertSolid && item.id === draftInsertSolid.id) {
          const bw = Math.max(2, cached.bounds.width + 0.6);
          const bd = Math.max(2, cached.bounds.depth + 0.6);
          const pad = new THREE.Mesh(
            new THREE.BoxGeometry(bw, 0.08, bd),
            new THREE.MeshStandardMaterial({
              color: freezeSiteForSolid ? 0x22c55e : 0x38bdf8,
              transparent: true,
              opacity: 0.35,
              roughness: 0.4,
            })
          );
          pad.position.set(0, 0.04, 0);
          wrapper.add(pad);

          // Rotation ring + front direction indicator
          const ringR = Math.max(bw, bd) * 0.62;
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(ringR - 0.12, ringR, 48),
            new THREE.MeshBasicMaterial({
              color: freezeSiteForSolid ? 0x4ade80 : 0x38bdf8,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.65,
            })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.06;
          wrapper.add(ring);

          const arrow = new THREE.Mesh(
            new THREE.ConeGeometry(0.35, 0.9, 12),
            new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
          );
          arrow.rotation.x = -Math.PI / 2;
          arrow.position.set(0, 0.12, -ringR - 0.45);
          wrapper.add(arrow);

          const frameKey = `${item.id}:${item.partProjectId}:${planeRefKey(
            item.support
          )}`;
          if (
            lastFramedDraftKeyRef.current !== frameKey &&
            cameraRef.current &&
            controlsRef.current
          ) {
            lastFramedDraftKeyRef.current = frameKey;
            const span = Math.max(18, bw * 1.8, bd * 1.8);
            controlsRef.current.target.set(
              worldPos.x,
              worldPos.y + 1.5,
              worldPos.z
            );
            cameraRef.current.position.set(
              worldPos.x + span * 0.85,
              worldPos.y + span * 0.65,
              worldPos.z + span * 0.95
            );
            controlsRef.current.update();
          }
        }

        container.add(wrapper);
      }
      if (!draftInsertSolid) {
        lastFramedDraftKeyRef.current = null;
      }
    }, [cadResult, heightfield.width, heightfield.depth, insertedSolids, draftInsertSolid, freezeSiteForSolid, cachedPartGroups]);

    // Freeze Site left-drag orbit when Move Solid mode is active
    useEffect(() => {
      const controls = controlsRef.current;
      if (!controls) return;
      if (freezeSiteForSolid && draftInsertSolid) {
        controls.mouseButtons.LEFT = null as unknown as THREE.MOUSE;
      } else {
        controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      }
    }, [freezeSiteForSolid, draftInsertSolid]);

    // Update clipping plane & section guide
  useEffect(() => {
    const activeClip = sectionCut.enabled ? clipPlaneRef.current : null;
    clipPlaneRef.current.constant = sectionCut.xOffset;

    const planes = activeClip ? [activeClip] : [];
    if (mountainMeshRef.current) {
      const mat = mountainMeshRef.current.material as THREE.MeshStandardMaterial;
      mat.clippingPlanes = planes;
      mat.needsUpdate = true;
    }
    if (bossGroupRef.current) {
      bossGroupRef.current.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mat = obj.material as THREE.MeshStandardMaterial;
          mat.clippingPlanes = planes;
          mat.needsUpdate = true;
        }
      });
    }
    if (plinthGroupRef.current) {
      plinthGroupRef.current.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mat = obj.material as THREE.MeshStandardMaterial;
          mat.clippingPlanes = planes;
          mat.needsUpdate = true;
        }
      });
    }

    if (sectionGuideRef.current) {
      sectionGuideRef.current.visible = sectionCut.enabled;
      const heightSpan = Math.max(12, heightfield.maxElev - heightfield.baseY + 8);
      sectionGuideRef.current.scale.set(1, heightSpan, heightfield.depth + 4);
      sectionGuideRef.current.position.set(
        sectionCut.xOffset,
        (heightfield.baseY + heightfield.maxElev) * 0.5,
        0
      );
    }
  }, [sectionCut.enabled, sectionCut.xOffset, heightfield]);

  // Visualize active Reference Plane or Selected Flat Face
  useEffect(() => {
    const group = planeVisualRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const c = group.children[0];
      group.remove(c);
      if (c instanceof THREE.Mesh || c instanceof THREE.LineSegments) {
        c.geometry.dispose();
        (c.material as THREE.Material).dispose();
      }
    }

    if (!activePlaneFrame) return;

    const w = Math.max(heightfield.width, heightfield.depth) * 0.9;
    const planeGeo = new THREE.PlaneGeometry(w, w);
    const planeMat = new THREE.MeshBasicMaterial({
      color: sketchMode.active ? 0xf59e0b : 0x38bdf8,
      transparent: true,
      opacity: sketchMode.active ? 0.14 : 0.09,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const planeMesh = new THREE.Mesh(planeGeo, planeMat);

    const edgesGeo = new THREE.EdgesGeometry(planeGeo);
    const edgesMat = new THREE.LineBasicMaterial({
      color: sketchMode.active ? 0xfbbf24 : 0x38bdf8,
      transparent: true,
      opacity: 0.75,
    });
    const edges = new THREE.LineSegments(edgesGeo, edgesMat);

    const basis = new THREE.Matrix4().makeBasis(
      activePlaneFrame.uAxis,
      activePlaneFrame.vAxis,
      activePlaneFrame.normal
    );
    basis.setPosition(activePlaneFrame.origin);

    planeMesh.applyMatrix4(basis);
    edges.applyMatrix4(basis);

    group.add(planeMesh);
    group.add(edges);
  }, [activePlaneFrame, sketchMode.active, heightfield.width, heightfield.depth]);

  // Render all Show/Hide visible sketches on their 3D planes
  useEffect(() => {
    const group = savedSketchesVisualRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const c = group.children[0];
      group.remove(c);
      if (c instanceof THREE.Line) {
        c.geometry.dispose();
        (c.material as THREE.Material).dispose();
      }
    }

    for (const sk of cadResult.visibleSketches) {
      if (sk.polygon.length < 3) continue;
      if (sk.id === editingSketchId) continue; // Rendered by editHandlesGroup
      const worldPts = [...sk.polygon, sk.polygon[0]].map((p) =>
        planePointToWorld(sk.frame, p).addScaledVector(sk.frame.normal, 0.12)
      );
      const geo = new THREE.BufferGeometry().setFromPoints(worldPts);
      const mat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
      });
      group.add(new THREE.Line(geo, mat));
    }
  }, [cadResult.visibleSketches, editingSketchId]);

  // Render active Edit Mode polygon fill, segments, length labels & draggable 3D vertex handles
  useEffect(() => {
    const group = editHandlesGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const c = group.children[0];
      group.remove(c);
      if (c instanceof THREE.Mesh || c instanceof THREE.Line) {
        c.geometry.dispose();
        (c.material as THREE.Material).dispose();
      } else if (c instanceof THREE.Sprite) {
        c.material.map?.dispose();
        c.material.dispose();
      }
    }

    if (!editingSketchId || !editingPlaneFrame || draftPolygon.length < 3) return;

    // Warm interior fill
    const fillMesh = buildPolygonFillMesh(
      draftPolygon,
      editingPlaneFrame,
      0xe8c593,
      0.26,
      0.14
    );
    if (fillMesh) group.add(fillMesh);

    const n = draftPolygon.length;
    for (let i = 0; i < n; i++) {
      const a = draftPolygon[i];
      const b = draftPolygon[(i + 1) % n];
      const wa = planePointToWorld(editingPlaneFrame, a).addScaledVector(
        editingPlaneFrame.normal,
        0.2
      );
      const wb = planePointToWorld(editingPlaneFrame, b).addScaledVector(
        editingPlaneFrame.normal,
        0.2
      );
      const isSegSelected = selectedSegments.includes(i);

      // Visible segment line
      const segGeo = new THREE.BufferGeometry().setFromPoints([wa, wb]);
      const segMat = new THREE.LineBasicMaterial({
        color: isSegSelected ? 0x38bdf8 : 0xfbbf24,
      });
      group.add(new THREE.Line(segGeo, segMat));

      // Clickable hit tube for segment selection
      const len = wa.distanceTo(wb);
      if (len > 0.2) {
        const hitGeo = new THREE.CylinderGeometry(0.65, 0.65, len, 6);
        const hitMat = new THREE.MeshBasicMaterial({
          color: isSegSelected ? 0x38bdf8 : 0xfbbf24,
          transparent: true,
          opacity: isSegSelected ? 0.55 : 0.01,
          depthWrite: false,
        });
        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.position.copy(wa).add(wb).multiplyScalar(0.5);
        hitMesh.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          wb.clone().sub(wa).normalize()
        );
        hitMesh.userData = { segmentIndex: i };
        group.add(hitMesh);
      }

      // Live wall length sprite
      const segLenM = Math.hypot(b.u - a.u, b.v - a.v);
      const sprite = createLengthSprite(`${segLenM.toFixed(1)} m`, isSegSelected);
      sprite.position
        .copy(wa)
        .add(wb)
        .multiplyScalar(0.5)
        .addScaledVector(editingPlaneFrame.normal, 1.4);
      group.add(sprite);
    }

    for (let i = 0; i < n; i++) {
      const wp = planePointToWorld(editingPlaneFrame, draftPolygon[i]).addScaledVector(
        editingPlaneFrame.normal,
        0.24
      );
      const sphereGeo = new THREE.SphereGeometry(1.15, 14, 14);
      const sphereMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
      const sphere = new THREE.Mesh(sphereGeo, sphereMat);
      sphere.position.copy(wp);
      sphere.userData = { vertexIndex: i };
      group.add(sphere);
    }
  }, [editingSketchId, editingPlaneFrame, draftPolygon, selectedSegments]);

  // Visualize live 2D Sketch points, closed fill, length labels & rubber-band preview
  useEffect(() => {
    const rebuildPreview = () => {
      const group = sketchVisualRef.current;
      if (!group) return;

      while (group.children.length > 0) {
        const c = group.children[0];
        group.remove(c);
        if (c instanceof THREE.Mesh || c instanceof THREE.Line) {
          c.geometry.dispose();
          (c.material as THREE.Material).dispose();
        } else if (c instanceof THREE.Sprite) {
          c.material.map?.dispose();
          c.material.dispose();
        }
      }

      if (!sketchMode.active || !activePlaneFrame) return;

      const pts = [...sketchMode.points];
      const hover = hoverPtRef.current;
      let previewPts: Point2D[] = [];
      let closedPoly: Point2D[] | null = null;

      if (sketchMode.drawTool === 'rectangle' && pts.length === 1 && hover) {
        const a = pts[0];
        const b = hover;
        closedPoly = [
          { u: a.u, v: a.v },
          { u: b.u, v: a.v },
          { u: b.u, v: b.v },
          { u: a.u, v: b.v },
        ];
        previewPts = [...closedPoly, closedPoly[0]];
      } else if (pts.length > 0) {
        previewPts = hover ? [...pts, hover] : [...pts];
        if (pts.length >= 3) {
          closedPoly = pts;
        }
      }

      if (closedPoly) {
        const fill = buildPolygonFillMesh(
          closedPoly,
          activePlaneFrame,
          0xe8c593,
          0.24,
          0.06
        );
        if (fill) group.add(fill);
      }

      if (previewPts.length >= 2) {
        const worldPts = previewPts.map((p) =>
          planePointToWorld(activePlaneFrame, p).addScaledVector(
            activePlaneFrame.normal,
            0.08
          )
        );
        const lineGeo = new THREE.BufferGeometry().setFromPoints(worldPts);
        const lineMat = new THREE.LineBasicMaterial({ color: 0xfbbf24 });
        group.add(new THREE.Line(lineGeo, lineMat));

        // Show live length label on active/placed segments
        for (let i = 0; i < previewPts.length - 1; i++) {
          const p0 = previewPts[i];
          const p1 = previewPts[i + 1];
          const d = Math.hypot(p1.u - p0.u, p1.v - p0.v);
          if (d < 0.3) continue;
          const mid = planePointToWorld(activePlaneFrame, {
            u: (p0.u + p1.u) * 0.5,
            v: (p0.v + p1.v) * 0.5,
          }).addScaledVector(activePlaneFrame.normal, 1.3);
          const sp = createLengthSprite(`${d.toFixed(1)} m`);
          sp.position.copy(mid);
          group.add(sp);
        }
      }

      for (let i = 0; i < pts.length; i++) {
        const wp = planePointToWorld(activePlaneFrame, pts[i]).addScaledVector(
          activePlaneFrame.normal,
          0.12
        );
        const dotGeo = new THREE.SphereGeometry(i === 0 && pts.length >= 3 ? 0.95 : 0.65, 10, 10);
        const dotMat = new THREE.MeshBasicMaterial({
          color: i === 0 && pts.length >= 3 ? 0x4ade80 : 0xfbbf24,
        });
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.copy(wp);
        group.add(dot);
      }
    };

    updateSketchPreviewRef.current = rebuildPreview;
    rebuildPreview();
  }, [sketchMode.active, sketchMode.drawTool, sketchMode.points, activePlaneFrame]);

  // Update Sun Azimuth & Altitude
  useEffect(() => {
    const span = Math.max(heightfield.width, heightfield.depth);
    const radius = Math.max(95, span * 0.95);
    const pos = getSunPosition(sun.azimuth, sun.altitude, radius);
    if (sunLightRef.current) {
      sunLightRef.current.position.copy(pos);
      const tAlt = Math.max(0, Math.min(1, (sun.altitude - 5) / 55));
      const color = new THREE.Color().lerpColors(
        new THREE.Color(0xffb870),
        new THREE.Color(0xfff6e8),
        tAlt
      );
      sunLightRef.current.color.copy(color);
      sunLightRef.current.intensity = 1.4 + tAlt * 1.1;
    }
    if (sunOrbRef.current) {
      sunOrbRef.current.position.copy(pos).multiplyScalar(0.82);
    }
  }, [sun.azimuth, sun.altitude, heightfield.width, heightfield.depth]);

  // Handle Camera View presets
  useEffect(() => {
    if (!cameraRequest || !cameraRef.current || !controlsRef.current) return;

    const span = Math.max(heightfield.width, heightfield.depth);
    const centerY = (heightfield.minElev + heightfield.maxElev) * 0.42;
    const endTarget = new THREE.Vector3(0, centerY, 0);
    const endPos = new THREE.Vector3();

    switch (cameraRequest.preset) {
      case 'isometric':
        endPos.set(span * 0.68, span * 0.48, span * 0.72);
        break;
      case 'top':
        endPos.set(0.01, span * 1.18, 0.01);
        endTarget.set(0, 0, 0);
        break;
      case 'front':
        endPos.set(0, centerY + span * 0.16, span * 0.96);
        break;
      case 'side':
        endPos.set(span * 0.96, centerY + span * 0.14, 0.01);
        break;
    }

    camAnimRef.current = {
      active: true,
      startPos: cameraRef.current.position.clone(),
      endPos,
      startTarget: controlsRef.current.target.clone(),
      endTarget,
      progress: 0,
    };
  }, [cameraRequest, heightfield]);

  // Handle Freeze Axis View (2D Draw Lock)
  useEffect(() => {
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!controls || !camera) return;

    if (viewLock === 'free') {
      rollAngleRef.current = 0;
      camera.up.set(0, 1, 0);
      controls.enabled = true;
      controls.enableRotate = true;
      controls.enablePan = true;
      controls.enableZoom = true;
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
      controls.screenSpacePanning = false;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.update();
      return;
    }

    rollAngleRef.current = 0;
    camera.up.set(0, 1, 0);
    controls.enabled = true;
    controls.enableRotate = false;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE, // enableRotate=false so OrbitControls ignores right-drag; our 2D roll handles it
    };
    controls.screenSpacePanning = true;
    controls.maxPolarAngle = Math.PI;
    controls.update();

    const span = Math.max(heightfield.width, heightfield.depth);
    const centerY = (heightfield.minElev + heightfield.maxElev) * 0.42;
    const endTarget = new THREE.Vector3(0, centerY, 0);
    const endPos = new THREE.Vector3();

    if (viewLock === 'top') {
      endPos.set(0.01, span * 1.18, 0.01);
      endTarget.set(0, 0, 0);
    } else if (viewLock === 'front') {
      endPos.set(0, centerY, span * 1.05);
    } else {
      endPos.set(span * 1.05, centerY, 0.01);
    }

    camAnimRef.current = {
      active: true,
      startPos: camera.position.clone(),
      endPos,
      startTarget: controls.target.clone(),
      endTarget,
      progress: 0,
    };
  }, [viewLock, heightfield, rollResetSeq]);

  return (
    <div
      ref={containerRef}
      className={`viewport-3d ${sketchMode.active ? 'cursor-crosshair' : ''}`}
    />
  );
};
