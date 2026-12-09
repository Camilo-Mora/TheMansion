import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Viewport3D } from './components/Viewport3D';
import { CommandManagerBar, type SketchDrawTool } from './components/CommandManagerBar';
import { BottomDock } from './components/BottomDock';
import { FeatureTreePanel } from './components/FeatureTreePanel';
import { PartStudio } from './components/PartStudio';
import { buildHeightfieldFromDxf } from './engine/dxfTerrain';
import { buildMountainSolidGeometry } from './engine/mountainSolid';
import { evaluateFeatureTree, resolvePlaneRef } from './engine/cadEvaluator';
import { applySketchRelations } from './engine/sketchConstraints';
import {
  DEFAULT_PART_PROJECTS,
  type CustomObjectBlueprint,
  type PartObject,
  type PartOpening,
  type PartProject,
  type PartWall,
} from './types/partStudio';
import {
  loadCustomBlueprints,
  saveCustomBlueprints,
} from './engine/aiObjectBuilder';
import type {
  BasePlaneId,
  CadFeature,
  ExtrudeFeature,
  InsertSolidFeature,
  PlaneFeature,
  PlaneRef,
  Point2D,
  SketchFeature,
  SketchRelation,
  SketchRole,
  StructureFolder,
  WallOpening,
} from './types/cad';
import type {
  CameraPreset,
  DisplayMode,
  HeightfieldData,
  SectionCutSettings,
  SunSettings,
  ViewLockMode,
} from './types/terrain';
import './index.css';

const STORAGE_KEY = 'strataplan-buitrera-project-v1';

interface SavedProject {
  version: 1;
  savedAt?: number;
  folders?: StructureFolder[];
  activeFolderId?: string | null;
  features: CadFeature[];
  partProjects?: PartProject[];
  activePartId?: string;
  sun?: SunSettings;
  displayMode?: DisplayMode;
  showContours?: boolean;
  sectionCut?: SectionCutSettings;
  selectedPlaneRef?: PlaneRef | null;
  selectedFeatureId?: string | null;
  viewLock?: ViewLockMode;
}

function loadSavedProject(): SavedProject | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedProject;
    if (parsed && Array.isArray(parsed.features)) {
      return parsed;
    }
  } catch {
    // Ignore corrupted storage
  }
  return null;
}

let nextIdSeq = 1;
const uid = (prefix: string) => `${prefix}-${nextIdSeq++}`;

function syncNextIdSeq(features: CadFeature[], folders: StructureFolder[] = []) {
  let maxId = 0;
  for (const item of [...features, ...folders]) {
    const m = /-(\d+)$/.exec(item.id);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxId) maxId = n;
    }
  }
  if (maxId >= nextIdSeq) {
    nextIdSeq = maxId + 1;
  }
}

export function App() {
  const initialSaved = useMemo(() => {
    const saved = loadSavedProject();
    if (saved) syncNextIdSeq(saved.features, saved.folders ?? []);
    return saved;
  }, []);

  const [heightfield, setHeightfield] = useState<HeightfieldData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [customBlueprints, setCustomBlueprints] = useState<
    CustomObjectBlueprint[]
  >([]);
  const [draftInsertSolid, setDraftInsertSolid] =
    useState<InsertSolidFeature | null>(null);
  const [isCtrlHeld, setIsCtrlHeld] = useState<boolean>(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control') setIsCtrlHeld(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control') setIsCtrlHeld(false);
    };
    const onBlur = () => setIsCtrlHeld(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const freezeSiteForSolid = Boolean(draftInsertSolid) && !isCtrlHeld;

  useEffect(() => {
    loadCustomBlueprints().then(setCustomBlueprints);
  }, []);
  const [displayMode, setDisplayMode] = useState<DisplayMode>(
    initialSaved?.displayMode ?? 'solid'
  );
  const [showContours, setShowContours] = useState<boolean>(
    initialSaved?.showContours ?? true
  );
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  const [sun, setSun] = useState<SunSettings>(
    initialSaved?.sun ?? {
      azimuth: 52,
      altitude: 38,
    }
  );

  const [sectionCut, setSectionCut] = useState<SectionCutSettings>(
    initialSaved?.sectionCut ?? {
      enabled: false,
      xOffset: 0,
    }
  );

  const [cameraRequest, setCameraRequest] = useState<{
    preset: CameraPreset;
    seq: number;
  } | null>(null);
  const [viewLock, setViewLock] = useState<ViewLockMode>(
    initialSaved?.viewLock ?? 'free'
  );
  const [rollResetSeq, setRollResetSeq] = useState<number>(0);

  // Parametric CAD Feature Tree state
  const [folders, setFolders] = useState<StructureFolder[]>(
    initialSaved?.folders ?? []
  );
  const [activeFolderId, setActiveFolderId] = useState<string | null>(
    initialSaved?.activeFolderId ?? null
  );
  const [features, setFeatures] = useState<CadFeature[]>(
    initialSaved?.features ?? []
  );
  const [workspaceHydrated, setWorkspaceHydrated] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedPlaneRef, setSelectedPlaneRef] = useState<PlaneRef | null>(
    initialSaved?.selectedPlaneRef ?? {
      kind: 'base-plane',
      base: 'top',
    }
  );
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(
    initialSaved?.selectedFeatureId ?? null
  );
  const [sketchMode, setSketchMode] = useState<{
    active: boolean;
    drawTool: SketchDrawTool;
    wallThickness: number;
    points: Point2D[];
  }>({
    active: false,
    drawTool: 'rectangle',
    wallThickness: 0.25,
    points: [],
  });

  // Direct-on-Solid Edit Mode state (Auto X-Ray)
  const [editingSketchId, setEditingSketchId] = useState<string | null>(null);
  const [draftPolygon, setDraftPolygon] = useState<Point2D[]>([]);
  const [draftRole, setDraftRole] = useState<SketchRole>('cut');
  const [draftWallThickness, setDraftWallThickness] = useState<number>(0);
  const [draftRelations, setDraftRelations] = useState<SketchRelation[]>([]);
  const [draftOpenings, setDraftOpenings] = useState<WallOpening[]>([]);
  const [selectedSegments, setSelectedSegments] = useState<number[]>([]);

  // Isolated Part Studio state
  const [studioMode, setStudioMode] = useState<'mountain' | 'part'>('mountain');
  const [partProjects, setPartProjects] = useState<PartProject[]>(
    initialSaved?.partProjects && initialSaved.partProjects.length > 0
      ? initialSaved.partProjects
      : DEFAULT_PART_PROJECTS
  );
  const [activePartId, setActivePartId] = useState<string>(
    initialSaved?.activePartId ?? DEFAULT_PART_PROJECTS[0].id
  );

  const applySavedProject = useCallback((parsed: SavedProject) => {
    syncNextIdSeq(parsed.features, parsed.folders ?? []);
    if (parsed.folders) setFolders(parsed.folders);
    if (parsed.activeFolderId !== undefined) {
      setActiveFolderId(parsed.activeFolderId);
    }
    setFeatures(parsed.features);
    if (parsed.sun) setSun(parsed.sun);
    if (parsed.displayMode) setDisplayMode(parsed.displayMode);
    if (typeof parsed.showContours === 'boolean') {
      setShowContours(parsed.showContours);
    }
    if (parsed.sectionCut) setSectionCut(parsed.sectionCut);
    if (parsed.selectedPlaneRef !== undefined) {
      setSelectedPlaneRef(parsed.selectedPlaneRef);
    }
    if (parsed.selectedFeatureId !== undefined) {
      setSelectedFeatureId(parsed.selectedFeatureId);
    }
    if (parsed.viewLock) setViewLock(parsed.viewLock);
    if (parsed.partProjects && parsed.partProjects.length > 0) {
      setPartProjects(parsed.partProjects);
    }
    if (parsed.activePartId) setActivePartId(parsed.activePartId);
  }, []);

  // Load saved project from working folder (3d/buitrera-project.json) on launch
  useEffect(() => {
    let cancelled = false;
    fetch(
      import.meta.env.DEV
        ? '/api/project'
        : `${import.meta.env.BASE_URL}buitrera-project.json`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((parsed: SavedProject | null) => {
        if (cancelled || !parsed || !Array.isArray(parsed.features)) return;
        const localTime = initialSaved?.savedAt ?? 0;
        const diskTime = parsed.savedAt ?? 0;
        const localCount = initialSaved?.features?.length ?? 0;
        const diskCount = parsed.features.length;
        if (diskTime > localTime || (localCount === 0 && diskCount > 0)) {
          applySavedProject(parsed);
        }
      })
      .catch(() => {
        // Fallback to localStorage already loaded in initialSaved
      })
      .finally(() => {
        if (!cancelled) setWorkspaceHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [applySavedProject, initialSaved]);

  // Auto-save parametric feature tree & studio settings to localStorage + working folder
  useEffect(() => {
    if (!workspaceHydrated) return;

    const payload: SavedProject = {
      version: 1,
      savedAt: Date.now(),
      folders,
      activeFolderId,
      features,
      partProjects,
      activePartId,
      sun,
      displayMode,
      showContours,
      sectionCut,
      selectedPlaneRef,
      selectedFeatureId,
      viewLock,
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }

    if (!import.meta.env.DEV) return;

    const timer = window.setTimeout(() => {
      fetch('/api/project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {
        // Ignore if running static build without dev server
      });
    }, 50);

    return () => window.clearTimeout(timer);
  }, [
    workspaceHydrated,
    folders,
    activeFolderId,
    features,
    sun,
    displayMode,
    showContours,
    sectionCut,
    selectedPlaneRef,
    selectedFeatureId,
    viewLock,
    partProjects,
    activePartId,
  ]);

  const handleExportProject = () => {
    const payload: SavedProject = {
      version: 1,
      savedAt: Date.now(),
      folders,
      activeFolderId,
      features,
      partProjects,
      activePartId,
      sun,
      displayMode,
      showContours,
      sectionCut,
      selectedPlaneRef,
      selectedFeatureId,
      viewLock,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'buitrera-strataplan.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportProjectFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SavedProject;
        if (parsed && Array.isArray(parsed.features)) {
          applySavedProject(parsed);
        }
      } catch (err) {
        console.error('Invalid StrataPlan project file:', err);
      }
    };
    reader.readAsText(file);
  };

  // Load default site topography from 3DModel/Buitrera_21Sept2026.dxf
  useEffect(() => {
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}Buitrera_21Sept2026.dxf`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (cancelled) return;
        setHeightfield(buildHeightfieldFromDxf(text));
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : String(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const baseMountainGeo = useMemo(() => {
    if (!heightfield) return null;
    return buildMountainSolidGeometry(heightfield);
  }, [heightfield]);

  const cadResult = useMemo(() => {
    if (!baseMountainGeo || !heightfield) return null;
    return evaluateFeatureTree(baseMountainGeo, heightfield, features);
  }, [baseMountainGeo, heightfield, features]);

  const activePlaneFrame = useMemo(() => {
    if (!heightfield || !cadResult || !selectedPlaneRef) return null;
    if (
      selectedPlaneRef.kind === 'plane-feature' &&
      !sketchMode.active &&
      !editingSketchId
    ) {
      const pf = features.find(
        (f): f is PlaneFeature =>
          f.kind === 'plane' && f.id === selectedPlaneRef.planeId
      );
      if (pf && pf.visible === false) return null;
    }
    return resolvePlaneRef(selectedPlaneRef, heightfield, cadResult.planeFrames);
  }, [
    heightfield,
    cadResult,
    selectedPlaneRef,
    features,
    sketchMode.active,
    editingSketchId,
  ]);

  const editingSketch = useMemo(() => {
    if (!editingSketchId) return null;
    return (
      (features.find(
        (f) => f.id === editingSketchId && f.kind === 'sketch'
      ) as SketchFeature | undefined) ?? null
    );
  }, [editingSketchId, features]);

  const editingPlaneFrame = useMemo(() => {
    if (!editingSketch || !heightfield || !cadResult) return null;
    return resolvePlaneRef(editingSketch.support, heightfield, cadResult.planeFrames);
  }, [editingSketch, heightfield, cadResult]);

  // Keyboard shortcut: 'H' toggles bottom dock, 'Escape' cancels sketch
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape' && sketchMode.active) {
        setSketchMode((s) => ({ ...s, active: false, points: [] }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sketchMode.active]);

  const handleSelectCamera = (cam: CameraPreset) => {
    setViewLock('free');
    setCameraRequest((prev) => ({ preset: cam, seq: (prev?.seq ?? 0) + 1 }));
  };

  const nextOrder = useCallback(() => {
    let maxOrder = -1;
    for (const f of features) {
      if ((f.order ?? 0) > maxOrder) maxOrder = f.order ?? 0;
    }
    for (const fl of folders) {
      if ((fl.order ?? 0) > maxOrder) maxOrder = fl.order ?? 0;
    }
    return Math.max(maxOrder + 1, features.length + folders.length);
  }, [features, folders]);

  const handleAddFolder = (name: string) => {
    const folder: StructureFolder = {
      id: uid('folder'),
      name,
      collapsed: false,
      order: nextOrder(),
    };
    setFolders((prev) => [...prev, folder]);
    setActiveFolderId(folder.id);
  };

  const handleToggleFolderCollapse = (id: string) => {
    setFolders((prev) =>
      prev.map((f) => (f.id === id ? { ...f, collapsed: !f.collapsed } : f))
    );
  };

  const handleDeleteFolder = (id: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== id));
    setFeatures((prev) =>
      prev.map((f) => (f.folderId === id ? { ...f, folderId: undefined } : f))
    );
    if (activeFolderId === id) setActiveFolderId(null);
  };

  const handleAddPlane = (
    base: BasePlaneId,
    anchorMode: 'offset' | 'peak',
    offset: number
  ) => {
    const count = features.filter((f) => f.kind === 'plane').length + 1;
    const newPlane: PlaneFeature = {
      id: uid('plane'),
      kind: 'plane',
      name: `Plane ${count}`,
      folderId: activeFolderId ?? undefined,
      order: nextOrder(),
      base,
      anchorMode,
      offset,
    };
    setFeatures((prev) => [...prev, newPlane]);
    setSelectedFeatureId(newPlane.id);
    setSelectedPlaneRef({ kind: 'plane-feature', planeId: newPlane.id });
  };

  const commitSketchPolygon = useCallback(
    (poly: Point2D[]) => {
      if (!selectedPlaneRef || poly.length < 3) return;
      const count = features.filter((f) => f.kind === 'sketch').length + 1;
      const isWall = sketchMode.drawTool === 'wall';
      const newSketch: SketchFeature = {
        id: uid('sketch'),
        kind: 'sketch',
        name: isWall ? `Wall Sketch ${count}` : `Sketch ${count}`,
        folderId: activeFolderId ?? undefined,
        order: nextOrder(),
        role: isWall ? 'wall' : 'cut',
        wallThickness: isWall ? sketchMode.wallThickness : undefined,
        visible: true,
        support: selectedPlaneRef,
        polygon: poly,
      };
      setFeatures((prev) => [...prev, newSketch]);
      setSelectedFeatureId(newSketch.id);
      setSketchMode((s) => ({ ...s, active: false, points: [] }));
    },
    [
      features,
      selectedPlaneRef,
      activeFolderId,
      nextOrder,
      sketchMode.drawTool,
      sketchMode.wallThickness,
    ]
  );

  const handleSketchPointClick = useCallback(
    (pt: Point2D) => {
      if (!sketchMode.active) return;

      if (sketchMode.drawTool === 'rectangle') {
        if (sketchMode.points.length === 0) {
          setSketchMode((s) => ({ ...s, points: [pt] }));
        } else {
          const a = sketchMode.points[0];
          const b = pt;
          if (Math.abs(a.u - b.u) < 0.25 || Math.abs(a.v - b.v) < 0.25) return;
          const rect: Point2D[] = [
            { u: a.u, v: a.v },
            { u: b.u, v: a.v },
            { u: b.u, v: b.v },
            { u: a.u, v: b.v },
          ];
          commitSketchPolygon(rect);
        }
      } else {
        // Polygon or Wall mode: clicking near the first point closes the loop!
        if (sketchMode.points.length >= 3) {
          const first = sketchMode.points[0];
          if (Math.hypot(pt.u - first.u, pt.v - first.v) <= 1.5) {
            commitSketchPolygon(sketchMode.points);
            return;
          }
        }
        setSketchMode((s) => ({ ...s, points: [...s.points, pt] }));
      }
    },
    [sketchMode, commitSketchPolygon]
  );

  const handleOpenEditSketch2D = (sketchId: string) => {
    const sk = features.find(
      (f) => f.id === sketchId && f.kind === 'sketch'
    ) as SketchFeature | undefined;
    if (!sk) return;
    setEditingSketchId(sk.id);
    setDraftPolygon(sk.polygon.map((p) => ({ ...p })));
    setDraftRole(sk.role ?? 'cut');
    setDraftWallThickness(sk.wallThickness ?? 0);
    setDraftRelations(sk.relations ? [...sk.relations] : []);
    setDraftOpenings(sk.openings ? sk.openings.map((o) => ({ ...o })) : []);
    setSelectedSegments([]);
    setSelectedFeatureId(sk.id);
    setSelectedPlaneRef(sk.support);
  };

  const handleConfirmEditSketch2D = () => {
    if (!editingSketchId || draftPolygon.length < 3) return;
    setFeatures((prev) =>
      prev.map((f) =>
        f.id === editingSketchId && f.kind === 'sketch'
          ? {
              ...f,
              polygon: draftPolygon,
              role: draftRole,
              wallThickness: draftWallThickness > 0 ? draftWallThickness : undefined,
              relations: draftRelations.length > 0 ? draftRelations : undefined,
              openings: draftOpenings.length > 0 ? draftOpenings : undefined,
            }
          : f
      )
    );
    setEditingSketchId(null);
    setSelectedSegments([]);
  };

  const handleAddOpening = (kind: 'door' | 'window') => {
    if (selectedSegments.length !== 1) return;
    const segIndex = selectedSegments[0];
    const newOp: WallOpening = {
      id: uid(kind),
      kind,
      segIndex,
      offsetT: 0.5,
      width: kind === 'door' ? 1.0 : 1.8,
      height: kind === 'door' ? 2.1 : 1.4,
      sillHeight: kind === 'door' ? 0 : 0.9,
    };
    setDraftOpenings((prev) => [...prev, newOp]);
  };

  const handleUpdateOpening = (id: string, patch: Partial<WallOpening>) => {
    setDraftOpenings((prev) =>
      prev.map((o) => (o.id === id ? { ...o, ...patch } : o))
    );
  };

  const handleRemoveOpening = (id: string) => {
    setDraftOpenings((prev) => prev.filter((o) => o.id !== id));
  };

  const handleToggleSketchVisible = (sketchId: string) => {
    setFeatures((prev) =>
      prev.map((f) =>
        f.id === sketchId && f.kind === 'sketch'
          ? { ...f, visible: f.visible === false ? true : false }
          : f
      )
    );
  };

  const handleAddExtrude = (sketchId: string, operation: 'cut' | 'boss') => {
    const parentSketch = features.find(
      (f) => f.id === sketchId && f.kind === 'sketch'
    );
    const count =
      features.filter((f) => f.kind === 'extrude' && f.operation === operation)
        .length + 1;
    const newExtrude: ExtrudeFeature = {
      id: uid(operation),
      kind: 'extrude',
      name: operation === 'cut' ? `Cut-Extrude ${count}` : `Boss-Extrude ${count}`,
      folderId: parentSketch?.folderId ?? activeFolderId ?? undefined,
      order: nextOrder(),
      operation,
      sketchId,
      direction: operation === 'cut' ? 'reverse' : 'normal',
      depth: operation === 'cut' ? 2.0 : 3.5,
    };
    setFeatures((prev) => [...prev, newExtrude]);
    setSelectedFeatureId(newExtrude.id);
    setSelectedPlaneRef({
      kind: 'feature-face',
      featureId: newExtrude.id,
      faceRole: 'cap-end',
    });
  };

  const handleUpdateFeature = (id: string, patch: Partial<CadFeature>) => {
    setFeatures((prev) => {
      const target = prev.find((f) => f.id === id);
      const hasFolderChange = 'folderId' in patch;
      return prev.map((f) => {
        if (f.id === id) {
          return { ...f, ...patch } as CadFeature;
        }
        // Keep absorbed sketch & its extrude together when moving folders
        if (hasFolderChange && target) {
          if (target.kind === 'sketch' && f.kind === 'extrude' && f.sketchId === id) {
            return { ...f, folderId: patch.folderId };
          }
          if (target.kind === 'extrude' && f.id === target.sketchId) {
            return { ...f, folderId: patch.folderId };
          }
        }
        return f;
      });
    });
  };

  const handleMoveFeature = (id: string, delta: -1 | 1) => {
    setFeatures((prev) => {
      const idx = prev.findIndex((f) => f.id === id);
      if (idx === -1) return prev;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const a = next[idx];
      const b = next[targetIdx];
      const aOrder = a.order ?? idx;
      const bOrder = b.order ?? targetIdx;
      next[idx] = { ...b, order: aOrder };
      next[targetIdx] = { ...a, order: bOrder };
      return next;
    });
  };

  const handleToggleSuppress = (id: string) => {
    setFeatures((prev) =>
      prev.map((f) => (f.id === id ? { ...f, suppressed: !f.suppressed } : f))
    );
  };

  const handleDeleteFeature = (id: string) => {
    setFeatures((prev) => prev.filter((f) => f.id !== id));
    if (selectedFeatureId === id) setSelectedFeatureId(null);
    if (editingSketchId === id) setEditingSketchId(null);
    if (
      selectedPlaneRef &&
      ((selectedPlaneRef.kind === 'plane-feature' &&
        selectedPlaneRef.planeId === id) ||
        (selectedPlaneRef.kind === 'feature-face' &&
          selectedPlaneRef.featureId === id))
    ) {
      setSelectedPlaneRef({ kind: 'base-plane', base: 'top' });
    }
  };

  const handleSelectFace = useCallback(
    (featureId: string, faceRole: 'cap-end' | 'cap-start') => {
      const ref: PlaneRef = { kind: 'feature-face', featureId, faceRole };
      setSelectedFeatureId(featureId);
      setSelectedPlaneRef(ref);
      setDraftInsertSolid((prev) =>
        prev ? { ...prev, support: ref } : prev
      );
    },
    []
  );

  const handleOpenInsertSolid = (editId?: string) => {
    if (editId) {
      const existing = features.find(
        (f): f is InsertSolidFeature =>
          f.id === editId && f.kind === 'insert-solid'
      );
      if (existing) {
        setDraftInsertSolid({ ...existing });
        return;
      }
    }
    const defaultProj =
      partProjects.find((p) => p.id === activePartId) ?? partProjects[0];
    if (!defaultProj) return;
    const firstFace = cadResult?.selectableFaces[0];
    const defaultSupport: PlaneRef =
      selectedPlaneRef ??
      (firstFace
        ? {
            kind: 'feature-face',
            featureId: firstFace.featureId,
            faceRole: firstFace.faceRole,
          }
        : { kind: 'base-plane', base: 'top' });
    setDraftInsertSolid({
      id: uid('ins'),
      kind: 'insert-solid',
      name: `Solid: ${defaultProj.name}`,
      folderId: activeFolderId ?? undefined,
      partProjectId: defaultProj.id,
      support: defaultSupport,
      offsetU: 0,
      offsetV: 0,
      elevationOffset: 0,
      rotationDeg: 0,
    });
  };

  const handleConfirmInsertSolid = () => {
    if (!draftInsertSolid) return;
    setFeatures((prev) => {
      const exists = prev.some((f) => f.id === draftInsertSolid.id);
      if (exists) {
        return prev.map((f) =>
          f.id === draftInsertSolid.id ? draftInsertSolid : f
        );
      }
      return [...prev, draftInsertSolid];
    });
    setSelectedFeatureId(draftInsertSolid.id);
    setDraftInsertSolid(null);
  };

  const handleUpdateDraftVertex = useCallback(
    (index: number, pt: Point2D) => {
      setDraftPolygon((prev) => {
        const next = prev.map((p, i) => (i === index ? pt : p));
        return applySketchRelations(next, draftRelations, index);
      });
    },
    [draftRelations]
  );

  const handleSelectSegment = useCallback((segIdx: number, multi: boolean) => {
    setSelectedSegments((prev) => {
      if (!multi) {
        return prev.length === 1 && prev[0] === segIdx ? [] : [segIdx];
      }
      if (prev.includes(segIdx)) {
        return prev.filter((s) => s !== segIdx);
      }
      return [...prev.slice(-1), segIdx];
    });
  }, []);

  const handleAddRelation = (kind: SketchRelation['kind']) => {
    let newRel: SketchRelation | null = null;
    if ((kind === 'horizontal' || kind === 'vertical') && selectedSegments.length === 1) {
      newRel = { kind, segIndex: selectedSegments[0] };
    } else if (
      (kind === 'perpendicular' || kind === 'parallel') &&
      selectedSegments.length === 2
    ) {
      newRel = { kind, segA: selectedSegments[0], segB: selectedSegments[1] };
    }
    if (!newRel) return;
    const nextRels = [...draftRelations, newRel];
    setDraftRelations(nextRels);
    setDraftPolygon((prev) => applySketchRelations(prev, nextRels));
  };

  const handleRemoveRelation = (index: number) => {
    setDraftRelations((prev) => prev.filter((_, i) => i !== index));
  };

  // Part Studio mutation handlers
  const updateActivePart = (fn: (p: PartProject) => PartProject) => {
    setPartProjects((prev) =>
      prev.map((p) => (p.id === activePartId ? fn(p) : p))
    );
  };

  const handleAddPartProject = (name: string) => {
    const newProj: PartProject = {
      id: uid('part'),
      name,
      walls: [],
      openings: [],
      objects: [],
    };
    setPartProjects((prev) => [...prev, newProj]);
    setActivePartId(newProj.id);
  };

  const handleAddPartWall = (
    wall: Omit<PartWall, 'id'>,
    splitStart?: { wallId: string; pt: Point2D },
    splitEnd?: { wallId: string; pt: Point2D }
  ) => {
    updateActivePart((p) => {
      let nextWalls = [...p.walls];
      let nextOpenings = [...p.openings];

      const applySplit = (wallId: string, splitPt: Point2D) => {
        const idx = nextWalls.findIndex((w) => w.id === wallId);
        if (idx === -1) return;
        const orig = nextWalls[idx];
        const dx = orig.b.u - orig.a.u;
        const dv = orig.b.v - orig.a.v;
        const lenSq = dx * dx + dv * dv;
        if (lenSq < 1e-6) return;
        const t = ((splitPt.u - orig.a.u) * dx + (splitPt.v - orig.a.v) * dv) / lenSq;
        if (t <= 0.02 || t >= 0.98) return;

        const w1Id = uid('pw');
        const w2Id = uid('pw');
        const w1: PartWall = { ...orig, id: w1Id, b: { ...splitPt } };
        const w2: PartWall = { ...orig, id: w2Id, a: { ...splitPt } };
        nextWalls.splice(idx, 1, w1, w2);

        nextOpenings = nextOpenings.map((op) => {
          if (op.wallId !== orig.id) return op;
          if (op.offsetT < t) {
            return {
              ...op,
              wallId: w1Id,
              offsetT: Math.max(0.08, Math.min(0.92, op.offsetT / t)),
            };
          }
          return {
            ...op,
            wallId: w2Id,
            offsetT: Math.max(0.08, Math.min(0.92, (op.offsetT - t) / (1 - t))),
          };
        });
      };

      if (splitStart) applySplit(splitStart.wallId, splitStart.pt);
      if (splitEnd && splitEnd.wallId !== splitStart?.wallId) {
        applySplit(splitEnd.wallId, splitEnd.pt);
      } else if (splitEnd && splitEnd.wallId === splitStart?.wallId) {
        // Re-find which sub-wall contains splitEnd if both are on the same wall
        const candidate = nextWalls.find((w) => {
          const dx = w.b.u - w.a.u;
          const dv = w.b.v - w.a.v;
          const lenSq = dx * dx + dv * dv;
          if (lenSq < 1e-6) return false;
          const t =
            ((splitEnd.pt.u - w.a.u) * dx + (splitEnd.pt.v - w.a.v) * dv) / lenSq;
          const pu = w.a.u + dx * t;
          const pv = w.a.v + dv * t;
          return (
            t > 0.02 &&
            t < 0.98 &&
            Math.hypot(splitEnd.pt.u - pu, splitEnd.pt.v - pv) < 0.05
          );
        });
        if (candidate) applySplit(candidate.id, splitEnd.pt);
      }

      return {
        ...p,
        walls: [...nextWalls, { ...wall, id: uid('pw') }],
        openings: nextOpenings,
      };
    });
  };

  const handleAddPartOpening = (opening: Omit<PartOpening, 'id'>): string => {
    const newId = uid('po');
    updateActivePart((p) => ({
      ...p,
      openings: [...p.openings, { ...opening, id: newId }],
    }));
    return newId;
  };

  const handleUpdatePartOpening = (id: string, patch: Partial<PartOpening>) => {
    updateActivePart((p) => ({
      ...p,
      openings: p.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)),
    }));
  };

  const handleDuplicatePartOpening = (id: string): string | null => {
    const activePart =
      partProjects.find((p) => p.id === activePartId) ?? partProjects[0];
    const orig = activePart.openings.find((o) => o.id === id);
    if (!orig) return null;
    const newId = uid('po');
    const nextT = orig.offsetT + 0.15 <= 0.9 ? orig.offsetT + 0.15 : Math.max(0.1, orig.offsetT - 0.15);
    updateActivePart((p) => ({
      ...p,
      openings: [...p.openings, { ...orig, id: newId, offsetT: nextT }],
    }));
    return newId;
  };

  const handleAddPartObject = (obj: Omit<PartObject, 'id'>): string => {
    const newId = uid('pobj');
    updateActivePart((p) => ({
      ...p,
      objects: [...p.objects, { ...obj, id: newId }],
    }));
    return newId;
  };

  const handleMovePartObject = (id: string, u: number, v: number) => {
    updateActivePart((p) => ({
      ...p,
      objects: p.objects.map((o) => (o.id === id ? { ...o, u, v } : o)),
    }));
  };

  const handleRotatePartObject = (id: string) => {
    updateActivePart((p) => ({
      ...p,
      objects: p.objects.map((o) =>
        o.id === id ? { ...o, rotationDeg: (o.rotationDeg + 45) % 360 } : o
      ),
    }));
  };

  const handleUpdatePartObject = (id: string, patch: Partial<PartObject>) => {
    updateActivePart((p) => ({
      ...p,
      objects: p.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
    }));
  };

  const handleSaveCustomBlueprint = (bp: CustomObjectBlueprint) => {
    setCustomBlueprints((prev) => {
      const idx = prev.findIndex((x) => x.id === bp.id);
      const next =
        idx >= 0 ? prev.map((x, i) => (i === idx ? bp : x)) : [...prev, bp];
      saveCustomBlueprints(next);
      return next;
    });
  };

  const handleDeletePartItem = (id: string) => {
    updateActivePart((p) => ({
      ...p,
      walls: p.walls.filter((w) => w.id !== id),
      openings: p.openings.filter((o) => o.id !== id && o.wallId !== id),
      objects: p.objects.filter((o) => o.id !== id),
    }));
  };

  const handleDeletePartItems = (ids: string[]) => {
    const idSet = new Set(ids);
    updateActivePart((p) => ({
      ...p,
      walls: p.walls.filter((w) => !idSet.has(w.id)),
      openings: p.openings.filter(
        (o) => !idSet.has(o.id) && !idSet.has(o.wallId)
      ),
      objects: p.objects.filter((o) => !idSet.has(o.id)),
    }));
  };

  const handleMovePartItems = (ids: string[], du: number, dv: number) => {
    const idSet = new Set(ids);
    updateActivePart((p) => ({
      ...p,
      walls: p.walls.map((w) =>
        idSet.has(w.id)
          ? {
              ...w,
              a: { u: w.a.u + du, v: w.a.v + dv },
              b: { u: w.b.u + du, v: w.b.v + dv },
            }
          : w
      ),
      objects: p.objects.map((o) =>
        idSet.has(o.id) ? { ...o, u: o.u + du, v: o.v + dv } : o
      ),
    }));
  };

  const handleDuplicatePartItems = (ids: string[]): string[] => {
    const activePart =
      partProjects.find((p) => p.id === activePartId) ?? partProjects[0];
    const idSet = new Set(ids);
    const offsetU = 1.5;
    const offsetV = -1.5;

    const wallIdMap = new Map<string, string>();
    const newWalls: PartWall[] = [];
    for (const w of activePart.walls) {
      if (!idSet.has(w.id)) continue;
      const newId = uid('pw');
      wallIdMap.set(w.id, newId);
      newWalls.push({
        ...w,
        id: newId,
        a: { u: w.a.u + offsetU, v: w.a.v + offsetV },
        b: { u: w.b.u + offsetU, v: w.b.v + offsetV },
      });
    }

    const newOpenings: PartOpening[] = activePart.openings
      .filter((o) => wallIdMap.has(o.wallId))
      .map((o) => ({
        ...o,
        id: uid('po'),
        wallId: wallIdMap.get(o.wallId)!,
      }));

    const newObjects: PartObject[] = activePart.objects
      .filter((o) => idSet.has(o.id))
      .map((o) => ({
        ...o,
        id: uid('pobj'),
        u: o.u + offsetU,
        v: o.v + offsetV,
      }));

    updateActivePart((p) => ({
      ...p,
      walls: [...p.walls, ...newWalls],
      openings: [...p.openings, ...newOpenings],
      objects: [...p.objects, ...newObjects],
    }));

    return [...newWalls.map((w) => w.id), ...newObjects.map((o) => o.id)];
  };

  const handleResizePartWall = (id: string, lengthCm: number) => {
    const targetLenM = Math.max(0.2, lengthCm / 100);
    updateActivePart((p) => ({
      ...p,
      walls: p.walls.map((w) => {
        if (w.id !== id) return w;
        const dx = w.b.u - w.a.u;
        const dv = w.b.v - w.a.v;
        const curLen = Math.hypot(dx, dv) || 1;
        return {
          ...w,
          b: {
            u: Math.round((w.a.u + (dx / curLen) * targetLenM) * 100) / 100,
            v: Math.round((w.a.v + (dv / curLen) * targetLenM) * 100) / 100,
          },
        };
      }),
    }));
  };

  const handleMovePartWallNode = (fromPt: Point2D, toPt: Point2D) => {
    const match = (p: Point2D) =>
      Math.abs(p.u - fromPt.u) < 0.02 && Math.abs(p.v - fromPt.v) < 0.02;
    updateActivePart((p) => ({
      ...p,
      walls: p.walls.map((w) => ({
        ...w,
        a: match(w.a) ? { ...toPt } : w.a,
        b: match(w.b) ? { ...toPt } : w.b,
      })),
    }));
  };

  if (studioMode === 'part') {
    const activePart =
      partProjects.find((p) => p.id === activePartId) ?? partProjects[0];
    const linkedCut = activePart.linkedCutId
      ? (features.find(
          (f) => f.id === activePart.linkedCutId && f.kind === 'extrude'
        ) as ExtrudeFeature | undefined)
      : undefined;
    const linkedSketch = linkedCut
      ? (features.find(
          (f) => f.id === linkedCut.sketchId && f.kind === 'sketch'
        ) as SketchFeature | undefined)
      : undefined;

    return (
      <PartStudio
        projects={partProjects}
        activeProjectId={activePartId}
        linkedCutPolygon={linkedSketch?.polygon}
        onSelectProject={setActivePartId}
        onAddProject={handleAddPartProject}
        onBackToMountain={() => setStudioMode('mountain')}
        onAddWall={handleAddPartWall}
        onAddOpening={handleAddPartOpening}
        onUpdateOpening={handleUpdatePartOpening}
        onDuplicateOpening={handleDuplicatePartOpening}
        onAddObject={handleAddPartObject}
        onMoveObject={handleMovePartObject}
        onUpdateObject={handleUpdatePartObject}
        onRotateObject={handleRotatePartObject}
        customBlueprints={customBlueprints}
        onSaveCustomBlueprint={handleSaveCustomBlueprint}
        onResizeWall={handleResizePartWall}
        onMoveWallNode={handleMovePartWallNode}
        onMoveItems={handleMovePartItems}
        onDuplicateItems={handleDuplicatePartItems}
        onDeleteItem={handleDeletePartItem}
        onDeleteItems={handleDeletePartItems}
      />
    );
  }

  if (loadError) {
    return (
      <div className="app-root" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ color: '#f87171', fontSize: 14 }}>
          Failed to load Buitrera_21Sept2026.dxf: {loadError}
        </div>
      </div>
    );
  }

  if (!heightfield || !cadResult) {
    return (
      <div className="app-root" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ color: '#8b949e', fontSize: 13 }}>
          Loading Buitrera 3D site topography…
        </div>
      </div>
    );
  }

  const peakElevASL = heightfield.maxElev + heightfield.elevOffset;
  const baseElevASL = heightfield.minElev + heightfield.elevOffset;

  // Auto X-Ray semi-transparent background when editing a sketch
  const effectiveDisplayMode: DisplayMode =
    editingSketchId !== null ? 'xray' : displayMode;

  return (
    <div className="app-root">
      <div className="workspace-split">
        <div className="viewport-stage">
          <Viewport3D
            heightfield={heightfield}
            cadResult={cadResult}
            insertedSolids={features.filter(
              (f): f is InsertSolidFeature => f.kind === 'insert-solid'
            )}
            draftInsertSolid={draftInsertSolid}
            freezeSiteForSolid={freezeSiteForSolid}
            onChangeDraftInsertSolid={setDraftInsertSolid}
            partProjects={partProjects}
            customBlueprints={customBlueprints}
            activePlaneFrame={activePlaneFrame}
            editingSketchId={editingSketchId}
            editingPlaneFrame={editingPlaneFrame}
            draftPolygon={draftPolygon}
            selectedSegments={selectedSegments}
            sketchMode={sketchMode}
            displayMode={effectiveDisplayMode}
            showContours={showContours}
            sun={sun}
            sectionCut={sectionCut}
            cameraRequest={cameraRequest}
            viewLock={viewLock}
            rollResetSeq={rollResetSeq}
            onSketchPointClick={handleSketchPointClick}
            onUpdateDraftVertex={handleUpdateDraftVertex}
            onSelectSegment={handleSelectSegment}
            onSelectFace={handleSelectFace}
          />

          <CommandManagerBar
            features={features}
            selectedPlaneRef={selectedPlaneRef}
            selectedFeatureId={selectedFeatureId}
            sketchMode={{
              active: sketchMode.active,
              drawTool: sketchMode.drawTool,
              wallThickness: sketchMode.wallThickness,
              pointsCount: sketchMode.points.length,
            }}
            peakElevASL={peakElevASL}
            baseElevASL={baseElevASL}
            onSelectPlaneRef={setSelectedPlaneRef}
            onAddPlane={handleAddPlane}
            onStartSketch={(drawTool) =>
              setSketchMode((s) => ({ ...s, active: true, drawTool, points: [] }))
            }
            onFinishSketch={() => commitSketchPolygon(sketchMode.points)}
            onCancelSketch={() =>
              setSketchMode((s) => ({ ...s, active: false, points: [] }))
            }
            onSetDrawTool={(drawTool) =>
              setSketchMode((s) => ({ ...s, drawTool, points: [] }))
            }
            onSetWallThickness={(wallThickness) =>
              setSketchMode((s) => ({ ...s, wallThickness }))
            }
            onAddExtrude={handleAddExtrude}
            onOpenPartStudio={() => setStudioMode('part')}
          />

          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportProjectFile(file);
              e.target.value = '';
            }}
          />

          <FeatureTreePanel
            folders={folders}
            activeFolderId={activeFolderId}
            features={features}
            selectedPlaneRef={selectedPlaneRef}
            selectedFeatureId={selectedFeatureId}
            editingSketchId={editingSketchId}
            draftPolygon={draftPolygon}
            draftRole={draftRole}
            draftWallThickness={draftWallThickness}
            draftRelations={draftRelations}
            draftOpenings={draftOpenings}
            selectedSegments={selectedSegments}
            sketchMode={{
              active: sketchMode.active,
              drawTool: sketchMode.drawTool,
              pointsCount: sketchMode.points.length,
            }}
            peakElevASL={peakElevASL}
            baseElevASL={baseElevASL}
            onSelectFolder={setActiveFolderId}
            onToggleFolderCollapse={handleToggleFolderCollapse}
            onAddFolder={handleAddFolder}
            onDeleteFolder={handleDeleteFolder}
            onSelectPlaneRef={setSelectedPlaneRef}
            onSelectFeature={setSelectedFeatureId}
            onAddPlane={handleAddPlane}
            onStartSketch={(drawTool) =>
              setSketchMode((s) => ({ ...s, active: true, drawTool, points: [] }))
            }
            onFinishSketch={() => commitSketchPolygon(sketchMode.points)}
            onCancelSketch={() =>
              setSketchMode((s) => ({ ...s, active: false, points: [] }))
            }
            onSetDrawTool={(drawTool) =>
              setSketchMode((s) => ({ ...s, drawTool, points: [] }))
            }
            onEditSketch2D={handleOpenEditSketch2D}
            onChangeDraftRole={setDraftRole}
            onChangeDraftWallThickness={setDraftWallThickness}
            onAddRelation={handleAddRelation}
            onRemoveRelation={handleRemoveRelation}
            onAddOpening={handleAddOpening}
            onUpdateOpening={handleUpdateOpening}
            onRemoveOpening={handleRemoveOpening}
            onConfirmEditSketch={handleConfirmEditSketch2D}
            onCancelEditSketch={() => {
              setEditingSketchId(null);
              setSelectedSegments([]);
            }}
            onToggleSketchVisible={handleToggleSketchVisible}
            onAddExtrude={handleAddExtrude}
            onUpdateFeature={handleUpdateFeature}
            onMoveFeature={handleMoveFeature}
            onToggleSuppress={handleToggleSuppress}
            onDeleteFeature={handleDeleteFeature}
            onExportProject={handleExportProject}
            onImportProject={() => fileInputRef.current?.click()}
            partProjects={partProjects}
            selectableFaces={cadResult.selectableFaces}
            draftInsertSolid={draftInsertSolid}
            freezeSiteForSolid={freezeSiteForSolid}
            onOpenInsertSolid={handleOpenInsertSolid}
            onChangeDraftInsertSolid={setDraftInsertSolid}
            onConfirmInsertSolid={handleConfirmInsertSolid}
            onCancelInsertSolid={() => setDraftInsertSolid(null)}
          />

          <BottomDock
            collapsed={dockCollapsed}
            onToggleCollapse={() => setDockCollapsed((c) => !c)}
            displayMode={displayMode}
            onChangeDisplayMode={setDisplayMode}
            showContours={showContours}
            onToggleContours={() => setShowContours((c) => !c)}
            sectionCut={sectionCut}
            onChangeSectionCut={setSectionCut}
            siteWidth={heightfield.width}
            sun={sun}
            onChangeSun={setSun}
            onSelectCamera={handleSelectCamera}
            viewLock={viewLock}
            onChangeViewLock={setViewLock}
            onResetRoll={() => setRollResetSeq((n) => n + 1)}
          />
        </div>
      </div>
    </div>
  );
}

export default App;
