import React, { useMemo, useState } from 'react';
import {
  Armchair,
  ArrowLeft,
  BrickWall,
  Check,
  ChevronRight,
  Crosshair,
  DoorOpen,
  Grid2x2,
  Layers,
  Link2,
  Mountain,
  MousePointer,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Point2D } from '../types/cad';
import type {
  CustomObjectBlueprint,
  DoorStyle,
  PartObject,
  PartObjectKind,
  PartOpening,
  PartProject,
  PartTool,
  PartWall,
} from '../types/partStudio';
import { PartStudio2D } from './PartStudio2D';
import { PartStudio3D } from './PartStudio3D';
import { ObjectPreview } from './ObjectPreview';
import { AIObjectPanel } from './AIObjectPanel';
import { getMergedCatalog, getObjectSpec } from '../engine/objectCatalog';

interface PartStudioProps {
  projects: PartProject[];
  activeProjectId: string;
  linkedCutPolygon?: Point2D[];
  onSelectProject: (id: string) => void;
  onAddProject: (name: string) => void;
  onBackToMountain: () => void;
  onAddWall: (
    wall: Omit<PartWall, 'id'>,
    splitStart?: { wallId: string; pt: Point2D },
    splitEnd?: { wallId: string; pt: Point2D }
  ) => void;
  onAddOpening: (opening: Omit<PartOpening, 'id'>) => string;
  onUpdateOpening: (id: string, patch: Partial<PartOpening>) => void;
  onDuplicateOpening: (id: string) => string | null;
  onAddObject: (obj: Omit<PartObject, 'id'>) => string;
  onMoveObject: (id: string, u: number, v: number) => void;
  onUpdateObject: (id: string, patch: Partial<PartObject>) => void;
  onRotateObject: (id: string) => void;
  customBlueprints: CustomObjectBlueprint[];
  onSaveCustomBlueprint: (bp: CustomObjectBlueprint) => void;
  onResizeWall: (id: string, lengthCm: number) => void;
  onMoveWallNode: (fromPt: Point2D, toPt: Point2D) => void;
  onMoveItems: (ids: string[], du: number, dv: number) => void;
  onDuplicateItems: (ids: string[]) => string[];
  onDeleteItem: (id: string) => void;
  onDeleteItems: (ids: string[]) => void;
  /** Used by the Floor planner page: hides the mountain and project controls */
  embedded?: boolean;
  traceWalls?: PartWall[];
  onUpdateWall?: (id: string, patch: Partial<Omit<PartWall, 'id'>>) => void;
  onDragWalls?: (walls: PartWall[], key: string) => void;
}

export const PartStudio: React.FC<PartStudioProps> = ({
  projects,
  activeProjectId,
  linkedCutPolygon,
  onSelectProject,
  onAddProject,
  onBackToMountain,
  onAddWall,
  onAddOpening,
  onUpdateOpening,
  onDuplicateOpening,
  onAddObject,
  onMoveObject,
  onUpdateObject,
  onRotateObject,
  customBlueprints,
  onSaveCustomBlueprint,
  onResizeWall,
  onMoveWallNode,
  onMoveItems,
  onDuplicateItems,
  onDeleteItem,
  onDeleteItems,
  embedded = false,
  traceWalls,
  onUpdateWall,
  onDragWalls,
}) => {
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [activeTool, setActiveTool] = useState<PartTool>(embedded ? 'select' : 'wall');
  const [wallThicknessCm, setWallThicknessCm] = useState<number>(20);
  const [wallHeightCm, setWallHeightCm] = useState<number>(300);
  const [doorStyle, setDoorStyle] = useState<DoorStyle>('standard');
  const [doorWidthCm, setDoorWidthCm] = useState<number>(98);
  const [windowWidthCm, setWindowWidthCm] = useState<number>(180);
  const [selectedObjectKind, setSelectedObjectKind] =
    useState<PartObjectKind>('Sofa');
  const [objCategory, setObjCategory] = useState<string>('All');
  const [objSubcategory, setObjSubcategory] = useState<string>('All');
  const [objBrand, setObjBrand] = useState<string>('All');
  const [objSearch, setObjSearch] = useState<string>('');
  const [objPreviewMode, setObjPreviewMode] = useState<'2d' | '3d'>('3d');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [centerSeq, setCenterSeq] = useState<number>(embedded ? 1 : 0);
  const [aiDefaultType, setAiDefaultType] = useState<
    'object' | 'door' | 'window'
  >('object');
  const [aiDraftBlueprint, setAiDraftBlueprint] =
    useState<CustomObjectBlueprint | null>(null);
  const [editLayer, setEditLayer] = useState<'floor' | 'roof'>('floor');

  // Roof Builder (SolidWorks-style PropertyManager + Feature Tree)
  const [roofBgSelected, setRoofBgSelected] = useState<boolean>(false);
  const [roofDraftId, setRoofDraftId] = useState<string | null>(null);
  const [roofDraftSnapshot, setRoofDraftSnapshot] = useState<PartObject | null>(null);
  const [roofMateMode, setRoofMateMode] = useState<boolean>(false);
  const [roofPatternOpen, setRoofPatternOpen] = useState<boolean>(false);
  const [placementElevationCm, setPlacementElevationCm] = useState<number>(300);
  const [placementFaceLabel, setPlacementFaceLabel] = useState<string>('Wall Top (300 cm)');
  const [patternMode, setPatternMode] = useState<'spacing' | 'equal'>('spacing');
  const [patternCount, setPatternCount] = useState<number>(6);
  const [patternSpacingCm, setPatternSpacingCm] = useState<number>(80);
  const [patternSpanCm, setPatternSpanCm] = useState<number>(400);
  const [patternAngleDeg, setPatternAngleDeg] = useState<number>(90);
  const [roofSpanPickStep, setRoofSpanPickStep] = useState<'start' | 'end' | null>(null);
  const [roofSpanStart, setRoofSpanStart] = useState<Point2D | null>(null);
  const [roofSpanEnd, setRoofSpanEnd] = useState<Point2D | null>(null);

  const mergedCatalog = useMemo(
    () => getMergedCatalog(customBlueprints),
    [customBlueprints]
  );

  const objCategories = useMemo(
    () => ['All', ...Array.from(new Set(mergedCatalog.map((o) => o.category)))],
    [mergedCatalog]
  );
  const objSubcategories = useMemo(() => {
    const base =
      objCategory === 'All'
        ? mergedCatalog
        : mergedCatalog.filter((o) => o.category === objCategory);
    return ['All', ...Array.from(new Set(base.map((o) => o.subcategory)))];
  }, [mergedCatalog, objCategory]);
  const objBrands = useMemo(() => {
    const base = mergedCatalog.filter(
      (o) =>
        (objCategory === 'All' || o.category === objCategory) &&
        (objSubcategory === 'All' || o.subcategory === objSubcategory)
    );
    return ['All', ...Array.from(new Set(base.map((o) => o.brand)))];
  }, [mergedCatalog, objCategory, objSubcategory]);

  const filteredObjects = useMemo(() => {
    const q = objSearch.trim().toLowerCase();
    return mergedCatalog.filter((o) => {
      if (objCategory !== 'All' && o.category !== objCategory) return false;
      if (objSubcategory !== 'All' && o.subcategory !== objSubcategory) return false;
      if (objBrand !== 'All' && o.brand !== objBrand) return false;
      if (
        q &&
        !o.label.toLowerCase().includes(q) &&
        !o.brand.toLowerCase().includes(q) &&
        !o.subcategory.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [mergedCatalog, objCategory, objSubcategory, objBrand, objSearch]);

  const project =
    projects.find((p) => p.id === activeProjectId) ?? projects[0];

  const selectedObj = project.objects.find((o) => o.id === selectedItemId);
  const selectedOpening = project.openings.find(
    (o) => o.id === selectedItemId
  );

  const defaultWallHeightCm = project.walls[0]?.heightCm ?? wallHeightCm;
  const roofCatalogItems = useMemo(
    () =>
      mergedCatalog.filter(
        (o) => o.category === 'Roof' || o.category === 'Custom' || Boolean(o.blueprint)
      ),
    [mergedCatalog]
  );

  const roofDraftObj = roofDraftId
    ? project.objects.find((o) => o.id === roofDraftId) ?? null
    : null;

  const roofPatternPreviewObjects = useMemo<PartObject[]>(() => {
    if (activeTool !== 'roof' || !roofDraftObj || !roofPatternOpen || patternCount < 2) {
      return [];
    }
    const rad = (patternAngleDeg * Math.PI) / 180;
    const stepM =
      patternMode === 'equal'
        ? patternSpanCm / 100 / Math.max(1, patternCount - 1)
        : patternSpacingCm / 100;
    const dx = Math.cos(rad) * stepM;
    const dv = Math.sin(rad) * stepM;
    const list: PartObject[] = [];
    for (let i = 1; i < patternCount; i++) {
      list.push({
        id: `preview-${i}`,
        kind: roofDraftObj.kind,
        u: Number((roofDraftObj.u + dx * i).toFixed(3)),
        v: Number((roofDraftObj.v + dv * i).toFixed(3)),
        rotationDeg: roofDraftObj.rotationDeg,
        baseElevationCm: roofDraftObj.baseElevationCm ?? placementElevationCm,
        widthCm: roofDraftObj.widthCm,
        depthCm: roofDraftObj.depthCm,
        heightCm: roofDraftObj.heightCm,
      });
    }
    return list;
  }, [
    activeTool,
    roofDraftObj,
    roofPatternOpen,
    patternCount,
    patternMode,
    patternSpanCm,
    patternSpacingCm,
    patternAngleDeg,
    placementElevationCm,
  ]);

  const roofTreeGroups = useMemo(() => {
    const elevated = project.objects.filter((o) => (o.baseElevationCm ?? 0) > 0);
    const map = new Map<string, { groupId: string; label: string; items: PartObject[] }>();
    for (const o of elevated) {
      const gid = o.roofGroupId ?? o.id;
      const existing = map.get(gid);
      if (existing) {
        existing.items.push(o);
      } else {
        const spec = getObjectSpec(o.kind, customBlueprints);
        map.set(gid, {
          groupId: gid,
          label: o.roofLabel ?? spec.label,
          items: [o],
        });
      }
    }
    return Array.from(map.values());
  }, [project.objects, customBlueprints]);

  const handlePickRoofSpanPoint = (pt: Point2D) => {
    if (roofSpanPickStep === 'start') {
      setRoofSpanStart(pt);
      setRoofSpanEnd(null);
      setRoofSpanPickStep('end');
    } else if (roofSpanPickStep === 'end' && roofSpanStart) {
      setRoofSpanEnd(pt);
      setRoofSpanPickStep(null);
      const du = pt.u - roofSpanStart.u;
      const dv = pt.v - roofSpanStart.v;
      const distCm = Math.round(Math.hypot(du, dv) * 100);
      if (distCm >= 10) {
        setPatternSpanCm(distCm);
        setPatternAngleDeg(Math.round((Math.atan2(dv, du) * 180) / Math.PI));
      }
    }
  };

  const handleMatePick = (
    target:
      | { kind: 'vertex'; pt: Point2D }
      | { kind: 'line'; a: Point2D; b: Point2D; pt: Point2D }
  ) => {
    if (!roofDraftObj) return;
    if (target.kind === 'vertex') {
      onMoveObject(roofDraftObj.id, target.pt.u, target.pt.v);
    } else {
      const angleDeg = Math.round(
        (Math.atan2(target.b.v - target.a.v, target.b.u - target.a.u) * 180) /
          Math.PI
      );
      onUpdateObject(roofDraftObj.id, {
        u: target.pt.u,
        v: target.pt.v,
        rotationDeg: angleDeg,
      });
    }
    setRoofMateMode(false);
  };

  const resetRoofDraftState = () => {
    setRoofDraftId(null);
    setRoofDraftSnapshot(null);
    setRoofMateMode(false);
    setRoofPatternOpen(false);
    setRoofSpanPickStep(null);
    setRoofSpanStart(null);
    setRoofSpanEnd(null);
    setSelectedItemId(null);
    setSelectedItemIds([]);
  };

  const handleAcceptRoofDraft = () => {
    if (!roofDraftObj) return;
    const spec = getObjectSpec(roofDraftObj.kind, customBlueprints);
    const gid = roofDraftObj.roofGroupId ?? `rg-${Date.now()}`;
    const count = roofPatternOpen ? Math.max(1, patternCount) : 1;
    const label = count > 1 ? `${spec.label} (×${count})` : spec.label;
    onUpdateObject(roofDraftObj.id, {
      roofGroupId: gid,
      roofLabel: label,
      baseElevationCm: roofDraftObj.baseElevationCm ?? placementElevationCm,
    });
    for (const po of roofPatternPreviewObjects) {
      onAddObject({
        kind: po.kind,
        u: po.u,
        v: po.v,
        rotationDeg: po.rotationDeg,
        baseElevationCm: po.baseElevationCm,
        widthCm: po.widthCm,
        depthCm: po.depthCm,
        heightCm: po.heightCm,
        roofGroupId: gid,
        roofLabel: label,
      });
    }
    resetRoofDraftState();
  };

  const handleCancelRoofDraft = () => {
    if (roofDraftObj) {
      if (roofDraftSnapshot) {
        onUpdateObject(roofDraftObj.id, roofDraftSnapshot);
      } else {
        onDeleteItem(roofDraftObj.id);
      }
    }
    resetRoofDraftState();
  };

  const handleNewProject = () => {
    const name = window.prompt('New Part / Structure name:');
    if (name && name.trim()) {
      onAddProject(name.trim());
    }
  };

  return (
    <div className="app-root">
      {/* Clean Full-Screen Working Area */}
      {viewMode === '2d' ? (
        <PartStudio2D
          project={project}
          linkedCutPolygon={linkedCutPolygon}
          activeTool={activeTool}
          wallThicknessCm={wallThicknessCm}
          wallHeightCm={wallHeightCm}
          doorStyle={doorStyle}
          doorWidthCm={doorWidthCm}
          windowWidthCm={windowWidthCm}
          selectedObjectKind={selectedObjectKind}
          editLayer={editLayer}
          placementElevationCm={placementElevationCm}
          roofCanPlace={activeTool === 'roof' && roofBgSelected && !roofDraftId}
          roofMateMode={activeTool === 'roof' && roofMateMode}
          onMatePick={handleMatePick}
          previewObjects={roofPatternPreviewObjects}
          roofSpanPickStep={roofSpanPickStep}
          roofSpanStart={roofSpanStart}
          roofSpanEnd={roofSpanEnd}
          onPickRoofSpanPoint={handlePickRoofSpanPoint}
          customBlueprints={customBlueprints}
          aiDraftBlueprint={activeTool === 'ai' ? aiDraftBlueprint : null}
          selectedItemId={selectedItemId}
          selectedItemIds={selectedItemIds}
          centerSeq={centerSeq}
          onSelectItem={(id) => {
            setSelectedItemId(id);
            setSelectedItemIds(id ? [id] : []);
            if (activeTool === 'roof' && id && !roofDraftId) {
              const found = project.objects.find((o) => o.id === id);
              if (found && (found.baseElevationCm ?? 0) > 0) {
                setRoofDraftId(id);
                setRoofDraftSnapshot({ ...found });
              }
            }
          }}
          onSelectItems={(ids) => {
            setSelectedItemIds(ids);
            setSelectedItemId(ids.length === 1 ? ids[0] : null);
          }}
          onSelectTool={setActiveTool}
          onAddWall={onAddWall}
          onAddOpening={onAddOpening}
          onUpdateOpening={onUpdateOpening}
          onDuplicateOpening={onDuplicateOpening}
          onAddObject={(obj) => {
            const newId = onAddObject(obj);
            if (activeTool === 'roof') {
              setRoofDraftId(newId);
              setRoofDraftSnapshot(null);
            }
            return newId;
          }}
          onMoveObject={onMoveObject}
          onRotateObject={onRotateObject}
          onResizeWall={onResizeWall}
          onMoveWallNode={onMoveWallNode}
          onMoveItems={onMoveItems}
          onDuplicateItems={onDuplicateItems}
          onDeleteItem={onDeleteItem}
          onDeleteItems={onDeleteItems}
          traceWalls={traceWalls}
          quietLengths={embedded}
          onUpdateWall={onUpdateWall}
          onDragWalls={onDragWalls}
        />
      ) : (
        <PartStudio3D
          project={project}
          linkedCutPolygon={linkedCutPolygon}
          customBlueprints={customBlueprints}
          aiDraftBlueprint={activeTool === 'ai' ? aiDraftBlueprint : null}
          activeTool={activeTool}
          placementElevationCm={
            roofDraftObj?.baseElevationCm ?? placementElevationCm
          }
          previewObjects={roofPatternPreviewObjects}
          onPickElevationCm={(elevCm, label) => {
            setPlacementElevationCm(elevCm);
            setPlacementFaceLabel(label);
            if (roofDraftObj) {
              onUpdateObject(roofDraftObj.id, { baseElevationCm: elevCm });
            }
          }}
          centerSeq={centerSeq}
        />
      )}

      {/* Single Compact Left Control Card */}
      <aside className="ps-card">
        {/* Top Row: Site + Select Icon + Center Icon + 2D | 3D Toggle */}
        <div className="ps-top-row">
          {embedded ? (
            <span className="ps-sub-title" style={{ margin: 0 }}>Tools</span>
          ) : (
          <button
            type="button"
            className="ps-site-btn"
            onClick={onBackToMountain}
            title="Return to Buitrera Mountain Assembly"
          >
            <Mountain size={13} />
            <span>Site</span>
          </button>
          )}

          <div className="ps-top-right-group">
            <button
              type="button"
              className={`ps-top-icon-btn ${activeTool === 'select' ? 'active' : ''}`}
              onClick={() => setActiveTool('select')}
              title={embedded ? 'Select and move (Esc)' : 'Select & Move (Drag box to select)'}
            >
              <MousePointer size={13} />
            </button>
            <button
              type="button"
              className="ps-top-icon-btn"
              onClick={() => setCenterSeq((n) => n + 1)}
              title="Center object in working space"
            >
              <Crosshair size={13} />
            </button>
            <button
              type="button"
              className={`ps-top-icon-btn ${activeTool === 'ai' ? 'active' : ''}`}
              onClick={() => {
                setAiDefaultType(
                  activeTool === 'door'
                    ? 'door'
                    : activeTool === 'window'
                    ? 'window'
                    : 'object'
                );
                setActiveTool('ai');
              }}
              title="AI Element Builder"
            >
              <Sparkles size={13} />
            </button>

            <div className="ps-view-toggle">
              <button
                type="button"
                className={`ps-view-btn ${viewMode === '2d' ? 'active' : ''}`}
                onClick={() => setViewMode('2d')}
              >
                2D
              </button>
              <button
                type="button"
                className={`ps-view-btn ${viewMode === '3d' ? 'active' : ''}`}
                onClick={() => setViewMode('3d')}
              >
                3D
              </button>
            </div>
          </div>
        </div>

        {activeTool === 'roof' ? (
          <div className="ps-project-row">
            <button
              type="button"
              className="ps-mini-btn"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => {
                if (roofDraftObj) handleCancelRoofDraft();
                setEditLayer('floor');
                setActiveTool('wall');
              }}
            >
              <ArrowLeft size={13} />
              <span>Back to Floor Plan</span>
            </button>
          </div>
        ) : (
          <>
            {/* Project Dropdown */}
            {!embedded && (
            <div className="ps-project-row">
              <select
                className="ps-select"
                value={project.id}
                onChange={(e) => {
                  setSelectedItemId(null);
                  onSelectProject(e.target.value);
                }}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="ps-add-btn"
                onClick={handleNewProject}
                title="New Part / Structure"
              >
                <Plus size={14} />
              </button>
            </div>
            )}

            {/* Core Tools */}
            <div className="ps-tools">
          <button
            type="button"
            className={`ps-tool-btn ${activeTool === 'wall' ? 'active' : ''}`}
            onClick={() => {
              if (editLayer !== 'floor') {
                setSelectedItemId(null);
                setSelectedItemIds([]);
              }
              setEditLayer('floor');
              setActiveTool('wall');
            }}
          >
            <span className="ps-tool-left">
              <BrickWall size={14} />
              <span>Draw Wall</span>
            </span>
            <ChevronRight size={13} />
          </button>

          <button
            type="button"
            className={`ps-tool-btn ${activeTool === 'door' ? 'active' : ''}`}
            onClick={() => {
              if (editLayer !== 'floor') {
                setSelectedItemId(null);
                setSelectedItemIds([]);
              }
              setEditLayer('floor');
              setActiveTool('door');
            }}
          >
            <span className="ps-tool-left">
              <DoorOpen size={14} />
              <span>Place Doors</span>
            </span>
            <ChevronRight size={13} />
          </button>

          <button
            type="button"
            className={`ps-tool-btn ${activeTool === 'window' ? 'active' : ''}`}
            onClick={() => {
              if (editLayer !== 'floor') {
                setSelectedItemId(null);
                setSelectedItemIds([]);
              }
              setEditLayer('floor');
              setActiveTool('window');
            }}
          >
            <span className="ps-tool-left">
              <Grid2x2 size={14} />
              <span>Place Windows</span>
            </span>
            <ChevronRight size={13} />
          </button>

          <button
            type="button"
            className={`ps-tool-btn ${activeTool === 'objects' ? 'active' : ''}`}
            onClick={() => {
              if (editLayer !== 'floor') {
                setSelectedItemId(null);
                setSelectedItemIds([]);
              }
              setEditLayer('floor');
              setActiveTool('objects');
            }}
          >
            <span className="ps-tool-left">
              <Armchair size={14} />
              <span>Place Objects</span>
            </span>
            <ChevronRight size={13} />
          </button>

          <button
            type="button"
            className="ps-tool-btn"
            onClick={() => {
              if (editLayer !== 'roof') {
                setSelectedItemId(null);
                setSelectedItemIds([]);
              }
              setEditLayer('roof');
              setActiveTool('roof');
              setPlacementElevationCm((prev) =>
                prev === 0 ? defaultWallHeightCm : prev
              );
              if (
                selectedObjectKind !== 'LinearTruss' &&
                selectedObjectKind !== 'WoodBeam' &&
                selectedObjectKind !== 'WoodBoard' &&
                selectedObjectKind !== 'RoofSlab'
              ) {
                setSelectedObjectKind('LinearTruss');
              }
            }}
          >
            <span className="ps-tool-left">
              <Layers size={14} />
              <span>Roof &amp; Framing</span>
            </span>
            <ChevronRight size={13} />
          </button>
        </div>
          </>
        )}

        {/* Active Tool Subwindow */}
        <div className="ps-subwindow">
          {activeTool === 'select' && (
            <>
              <div className="ps-sub-title">Select &amp; Move</div>
              <div className="ps-selected-actions" style={{ marginBottom: 6 }}>
                <button
                  type="button"
                  className={`ps-mini-btn ${editLayer === 'floor' ? 'active' : ''}`}
                  onClick={() => {
                    setEditLayer('floor');
                    setSelectedItemId(null);
                    setSelectedItemIds([]);
                  }}
                >
                  Floor Plan
                </button>
                <button
                  type="button"
                  className={`ps-mini-btn ${editLayer === 'roof' ? 'active' : ''}`}
                  onClick={() => {
                    setEditLayer('roof');
                    setSelectedItemId(null);
                    setSelectedItemIds([]);
                  }}
                >
                  Roof Only
                </button>
              </div>
              <div className="ps-stepper-label">
                {editLayer === 'roof'
                  ? 'Roof Mode: Background floor plan is locked as reference. Drag a box to select roof elements only.'
                  : embedded
                  ? 'Drag a wall, corner or object to move it. Drag an empty area to move the plan. Shift + drag selects several.'
                  : 'Floor Mode: Drag a box to select walls/objects, or click any element to edit it.'}
              </div>
            </>
          )}

          {activeTool === 'wall' && (
            <>
              <div className="ps-sub-title">Wall Settings</div>
              <div className="ps-stepper-group">
                <span className="ps-stepper-label">Thickness (cm)</span>
                <div className="ps-stepper">
                  <button
                    type="button"
                    onClick={() => setWallThicknessCm((v) => Math.max(5, v - 5))}
                  >
                    −
                  </button>
                  <div className="ps-stepper-val">
                    <input
                      type="number"
                      min={5}
                      max={100}
                      className="ps-stepper-input"
                      value={wallThicknessCm}
                      onChange={(e) => {
                        const n = parseFloat(e.target.value);
                        if (Number.isFinite(n)) {
                          setWallThicknessCm(Math.max(5, Math.min(100, n)));
                        }
                      }}
                    />
                    <span>cm</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWallThicknessCm((v) => Math.min(100, v + 5))}
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="ps-stepper-group">
                <span className="ps-stepper-label">Wall Height (cm)</span>
                <div className="ps-stepper">
                  <button
                    type="button"
                    onClick={() => setWallHeightCm((v) => Math.max(50, v - 10))}
                  >
                    −
                  </button>
                  <div className="ps-stepper-val">
                    <input
                      type="number"
                      min={50}
                      max={600}
                      className="ps-stepper-input"
                      value={wallHeightCm}
                      onChange={(e) => {
                        const n = parseFloat(e.target.value);
                        if (Number.isFinite(n)) {
                          setWallHeightCm(Math.max(50, Math.min(600, n)));
                        }
                      }}
                    />
                    <span>cm</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWallHeightCm((v) => Math.min(600, v + 10))}
                  >
                    +
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTool === 'door' && (
            <>
              <div className="ps-sub-title">Door Settings</div>
              <div className="ps-door-options">
                {(
                  [
                    ['standard', 'Standard Door', 98],
                    ['sliding', 'Sliding Door', 180],
                    ['doorway', 'Simple Doorway', 100],
                  ] as Array<[DoorStyle, string, number]>
                ).map(([st, label, defW]) => (
                  <button
                    key={st}
                    type="button"
                    className={`ps-door-opt-btn ${doorStyle === st ? 'active' : ''}`}
                    onClick={() => {
                      setDoorStyle(st);
                      setDoorWidthCm(defW);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="ps-stepper-group">
                <span className="ps-stepper-label">Width (cm)</span>
                <div className="ps-stepper">
                  <button
                    type="button"
                    onClick={() => setDoorWidthCm((v) => Math.max(40, v - 5))}
                  >
                    −
                  </button>
                  <div className="ps-stepper-val">
                    <input
                      type="number"
                      min={40}
                      max={400}
                      className="ps-stepper-input"
                      value={doorWidthCm}
                      onChange={(e) => {
                        const n = parseFloat(e.target.value);
                        if (Number.isFinite(n)) {
                          setDoorWidthCm(Math.max(40, Math.min(400, n)));
                        }
                      }}
                    />
                    <span>cm</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDoorWidthCm((v) => Math.min(400, v + 5))}
                  >
                    +
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTool === 'window' && (
            <>
              <div className="ps-sub-title">Window Settings</div>
              <div className="ps-option-pill">Standard Window</div>
              <div className="ps-stepper-group">
                <span className="ps-stepper-label">Width (cm)</span>
                <div className="ps-stepper">
                  <button
                    type="button"
                    onClick={() => setWindowWidthCm((v) => Math.max(40, v - 10))}
                  >
                    −
                  </button>
                  <div className="ps-stepper-val">
                    <input
                      type="number"
                      min={40}
                      max={600}
                      className="ps-stepper-input"
                      value={windowWidthCm}
                      onChange={(e) => {
                        const n = parseFloat(e.target.value);
                        if (Number.isFinite(n)) {
                          setWindowWidthCm(Math.max(40, Math.min(600, n)));
                        }
                      }}
                    />
                    <span>cm</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWindowWidthCm((v) => Math.min(600, v + 10))}
                  >
                    +
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTool === 'objects' && (
            <>
              <div className="ps-sub-title">Object Catalog</div>
              <div className="ps-obj-filters">
                <select
                  className="ps-obj-select"
                  value={objCategory}
                  onChange={(e) => {
                    setObjCategory(e.target.value);
                    setObjSubcategory('All');
                    setObjBrand('All');
                  }}
                  aria-label="Category filter"
                >
                  {objCategories.map((c) => (
                    <option key={c} value={c}>
                      {c === 'All' ? 'All Categories' : c}
                    </option>
                  ))}
                </select>
                <select
                  className="ps-obj-select"
                  value={objSubcategory}
                  onChange={(e) => {
                    setObjSubcategory(e.target.value);
                    setObjBrand('All');
                  }}
                  aria-label="Subcategory filter"
                >
                  {objSubcategories.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc === 'All' ? 'All Types' : sc}
                    </option>
                  ))}
                </select>
                <select
                  className="ps-obj-select"
                  value={objBrand}
                  onChange={(e) => setObjBrand(e.target.value)}
                  aria-label="Brand filter"
                >
                  {objBrands.map((b) => (
                    <option key={b} value={b}>
                      {b === 'All' ? 'All Brands / Styles' : b}
                    </option>
                  ))}
                </select>
                <div className="ps-obj-search-wrap">
                  <Search size={12} className="ps-obj-search-icon" />
                  <input
                    type="text"
                    className="ps-obj-search"
                    placeholder="Search objects..."
                    value={objSearch}
                    onChange={(e) => setObjSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="ps-obj-meta-row">
                <span className="ps-obj-count">
                  {filteredObjects.length}{' '}
                  {filteredObjects.length === 1 ? 'result' : 'results'}
                </span>
                <div className="ps-obj-preview-toggle">
                  <button
                    type="button"
                    className={objPreviewMode === '2d' ? 'active' : ''}
                    onClick={() => setObjPreviewMode('2d')}
                  >
                    2D
                  </button>
                  <button
                    type="button"
                    className={objPreviewMode === '3d' ? 'active' : ''}
                    onClick={() => setObjPreviewMode('3d')}
                  >
                    3D
                  </button>
                </div>
              </div>

              <div className="ps-obj-catalog-grid">
                {filteredObjects.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      setSelectedObjectKind(item.kind);
                      e.dataTransfer.setData(
                        'application/x-part-object',
                        item.kind
                      );
                      e.dataTransfer.setData('text/plain', item.kind);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    className={`ps-obj-card ${
                      selectedObjectKind === item.kind ? 'active' : ''
                    }`}
                    onClick={() => setSelectedObjectKind(item.kind)}
                    title={`${item.brand} · ${item.subcategory} · ${item.w}×${item.d}m (Click or drag onto canvas)`}
                  >
                    <ObjectPreview
                      kind={item.kind}
                      mode={objPreviewMode}
                      blueprint={item.blueprint}
                    />
                    <span className="ps-obj-card-label">{item.label}</span>
                    <span className="ps-obj-card-dims">
                      {item.w}×{item.d}m
                    </span>
                  </button>
                ))}
                {filteredObjects.length === 0 && (
                  <div className="ps-obj-empty">No matching objects</div>
                )}
              </div>
            </>
          )}

          {activeTool === 'roof' && (
            <>
              {!roofDraftObj ? (
                <>
                  <div className="ps-sub-title">Roof Builder</div>
                  <div className="ps-stepper-group">
                    <span className="ps-stepper-label">Background Structure</span>
                    <select
                      className="ps-select"
                      value={roofBgSelected ? project.id : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          setRoofBgSelected(false);
                          return;
                        }
                        if (val !== project.id) {
                          onSelectProject(val);
                        }
                        setRoofBgSelected(true);
                        setSelectedItemId(null);
                        setSelectedItemIds([]);
                      }}
                    >
                      <option value="">-- Select Background --</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {roofBgSelected && (
                    <>
                      <div className="ps-sub-title" style={{ marginTop: 10 }}>
                        Add Roof Element
                      </div>
                      <div className="ps-stepper-label" style={{ opacity: 0.75 }}>
                        Click or drag an element onto the 2D plan to place it.
                      </div>
                      <div className="ps-obj-catalog-grid" style={{ marginTop: 6 }}>
                        {roofCatalogItems.map((item) => (
                          <button
                            key={item.kind}
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              setSelectedObjectKind(item.kind);
                              e.dataTransfer.setData('application/x-part-object', item.kind);
                              e.dataTransfer.setData('text/plain', item.kind);
                              e.dataTransfer.effectAllowed = 'copy';
                            }}
                            className={`ps-obj-card ${selectedObjectKind === item.kind ? 'active' : ''}`}
                            onClick={() => setSelectedObjectKind(item.kind)}
                            title={`${item.label} (${item.w}×${item.d}m)`}
                          >
                            <ObjectPreview kind={item.kind} mode={objPreviewMode} blueprint={item.blueprint} />
                            <span className="ps-obj-card-label">{item.label}</span>
                            <span className="ps-obj-card-dims">
                              {item.w}×{item.d}m
                            </span>
                          </button>
                        ))}
                      </div>

                      {roofTreeGroups.length > 0 && (
                        <div className="ps-selected-inspector" style={{ marginTop: 10 }}>
                          <div className="ps-sub-title">Roof Feature Tree</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {roofTreeGroups.map((grp, idx) => (
                              <div
                                key={grp.groupId}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 6,
                                  padding: '4px 6px',
                                  borderRadius: 6,
                                  background: 'rgba(30, 41, 59, 0.55)',
                                  fontSize: 12,
                                }}
                              >
                                <button
                                  type="button"
                                  style={{
                                    flex: 1,
                                    textAlign: 'left',
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#e2e8f0',
                                    cursor: 'pointer',
                                    padding: 0,
                                    fontSize: 12,
                                  }}
                                  onClick={() => {
                                    const seed = grp.items[0];
                                    if (!seed) return;
                                    setSelectedItemId(seed.id);
                                    setSelectedItemIds([seed.id]);
                                    setRoofDraftId(seed.id);
                                    setRoofDraftSnapshot({ ...seed });
                                  }}
                                  title="Click to edit element"
                                >
                                  {idx + 1}. {grp.label}
                                </button>
                                <button
                                  type="button"
                                  className="ps-mini-btn"
                                  style={{ padding: '2px 5px' }}
                                  onClick={() => {
                                    onDeleteItems(grp.items.map((x) => x.id));
                                  }}
                                  title="Delete feature"
                                >
                                  <Trash2 size={11} />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              ) : (
                (() => {
                  const spec = getObjectSpec(roofDraftObj.kind, customBlueprints);
                  const curW = roofDraftObj.widthCm ?? Math.round(spec.w * 100);
                  const curD = roofDraftObj.depthCm ?? Math.round(spec.d * 100);
                  const curH = roofDraftObj.heightCm ?? Math.round(spec.h * 100);
                  const curElev = roofDraftObj.baseElevationCm ?? placementElevationCm;

                  return (
                    <>
                      {/* SolidWorks PropertyManager Accept / Cancel Header */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 8,
                        }}
                      >
                        <div className="ps-sub-title" style={{ margin: 0 }}>
                          {spec.label}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="ps-mini-btn active"
                            style={{
                              background: 'rgba(34, 197, 94, 0.22)',
                              borderColor: '#22c55e',
                              color: '#86efac',
                            }}
                            onClick={handleAcceptRoofDraft}
                            title="Accept & Commit to Roof Tree"
                          >
                            <Check size={13} />
                          </button>
                          <button
                            type="button"
                            className="ps-mini-btn"
                            onClick={handleCancelRoofDraft}
                            title="Cancel"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </div>

                      {/* Resting Face / Elevation */}
                      <div className="ps-stepper-group">
                        <span className="ps-stepper-label">
                          Resting Face ({placementFaceLabel})
                        </span>
                        <div className="ps-selected-actions" style={{ marginBottom: 4 }}>
                          <button
                            type="button"
                            className={`ps-mini-btn ${curElev === 0 ? 'active' : ''}`}
                            onClick={() => {
                              setPlacementElevationCm(0);
                              setPlacementFaceLabel('Floor (0 cm)');
                              onUpdateObject(roofDraftObj.id, { baseElevationCm: 0 });
                            }}
                          >
                            Floor (0)
                          </button>
                          <button
                            type="button"
                            className={`ps-mini-btn ${curElev === defaultWallHeightCm ? 'active' : ''}`}
                            onClick={() => {
                              setPlacementElevationCm(defaultWallHeightCm);
                              setPlacementFaceLabel(`Wall Top (${defaultWallHeightCm} cm)`);
                              onUpdateObject(roofDraftObj.id, {
                                baseElevationCm: defaultWallHeightCm,
                              });
                            }}
                          >
                            Wall Top ({defaultWallHeightCm})
                          </button>
                        </div>
                        <div className="ps-stepper">
                          <button
                            type="button"
                            onClick={() => {
                              const next = Math.max(0, curElev - 10);
                              setPlacementElevationCm(next);
                              setPlacementFaceLabel(`Custom (${next} cm)`);
                              onUpdateObject(roofDraftObj.id, { baseElevationCm: next });
                            }}
                          >
                            −
                          </button>
                          <div className="ps-stepper-val">
                            <input
                              type="number"
                              min={0}
                              max={1000}
                              className="ps-stepper-input"
                              value={curElev}
                              onChange={(e) => {
                                const n = parseFloat(e.target.value);
                                if (Number.isFinite(n)) {
                                  const clamped = Math.max(0, Math.min(1000, Math.round(n)));
                                  setPlacementElevationCm(clamped);
                                  setPlacementFaceLabel(`Custom (${clamped} cm)`);
                                  onUpdateObject(roofDraftObj.id, { baseElevationCm: clamped });
                                }
                              }}
                            />
                            <span>cm</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const next = Math.min(1000, curElev + 10);
                              setPlacementElevationCm(next);
                              setPlacementFaceLabel(`Custom (${next} cm)`);
                              onUpdateObject(roofDraftObj.id, { baseElevationCm: next });
                            }}
                          >
                            +
                          </button>
                        </div>
                      </div>

                      {/* Dimensions */}
                      {spec.resizable &&
                        (
                          [
                            ['Length (cm)', 'widthCm', curW, 20, 2000, 10],
                            ['Width (cm)', 'depthCm', curD, 5, 1200, 5],
                            ['Height (cm)', 'heightCm', curH, 2, 500, 5],
                          ] as const
                        ).map(([label, field, currentVal, minVal, maxVal, step]) => {
                          const clamp = (n: number) =>
                            Math.max(minVal, Math.min(maxVal, Math.round(n)));
                          return (
                            <div key={field} className="ps-stepper-group">
                              <span className="ps-stepper-label">{label}</span>
                              <div className="ps-stepper">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateObject(roofDraftObj.id, {
                                      [field]: clamp(currentVal - step),
                                    })
                                  }
                                >
                                  −
                                </button>
                                <div className="ps-stepper-val">
                                  <input
                                    type="number"
                                    min={minVal}
                                    max={maxVal}
                                    className="ps-stepper-input"
                                    value={currentVal}
                                    onChange={(e) => {
                                      const n = parseFloat(e.target.value);
                                      if (Number.isFinite(n)) {
                                        onUpdateObject(roofDraftObj.id, {
                                          [field]: clamp(n),
                                        });
                                      }
                                    }}
                                  />
                                  <span>cm</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateObject(roofDraftObj.id, {
                                      [field]: clamp(currentVal + step),
                                    })
                                  }
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}

                      {/* Mate & Rotate Actions */}
                      <div className="ps-selected-actions" style={{ marginTop: 6 }}>
                        <button
                          type="button"
                          className={`ps-mini-btn ${roofMateMode ? 'active' : ''}`}
                          onClick={() => {
                            setRoofSpanPickStep(null);
                            setRoofMateMode((m) => !m);
                          }}
                          title="Click a vertex or edge on the background/existing elements to mate"
                        >
                          <Link2 size={12} />
                          <span>{roofMateMode ? 'Click Vertex / Line...' : 'Mate'}</span>
                        </button>
                        <button
                          type="button"
                          className="ps-mini-btn"
                          onClick={() => onRotateObject(roofDraftObj.id)}
                        >
                          <RotateCw size={12} />
                          <span>Rotate 45°</span>
                        </button>
                      </div>

                      {/* Linear Pattern Icon Button */}
                      <div className="ps-selected-actions" style={{ marginTop: 6 }}>
                        <button
                          type="button"
                          className={`ps-mini-btn ${roofPatternOpen ? 'active' : ''}`}
                          style={{ width: '100%', justifyContent: 'center' }}
                          onClick={() => {
                            setRoofMateMode(false);
                            setRoofPatternOpen((p) => !p);
                          }}
                          title="SolidWorks-style Linear Pattern along 2 nodes"
                        >
                          <Grid2x2 size={12} />
                          <span>Linear Pattern</span>
                        </button>
                      </div>

                      {roofPatternOpen && (
                        <div className="ps-selected-inspector" style={{ marginTop: 8 }}>
                          <div className="ps-selected-actions" style={{ marginBottom: 6 }}>
                            <button
                              type="button"
                              className={`ps-mini-btn ${patternMode === 'spacing' ? 'active' : ''}`}
                              onClick={() => setPatternMode('spacing')}
                            >
                              By Spacing
                            </button>
                            <button
                              type="button"
                              className={`ps-mini-btn ${patternMode === 'equal' ? 'active' : ''}`}
                              onClick={() => setPatternMode('equal')}
                            >
                              Equally Spaced
                            </button>
                          </div>

                          <div className="ps-selected-actions" style={{ marginBottom: 6 }}>
                            <button
                              type="button"
                              className={`ps-mini-btn ${roofSpanPickStep ? 'active' : ''}`}
                              style={{ width: '100%', justifyContent: 'center' }}
                              onClick={() => {
                                setRoofMateMode(false);
                                if (roofSpanPickStep) {
                                  setRoofSpanPickStep(null);
                                } else {
                                  setRoofSpanStart(null);
                                  setRoofSpanEnd(null);
                                  setRoofSpanPickStep('start');
                                }
                              }}
                            >
                              {roofSpanPickStep === 'start'
                                ? 'Click Node 1 in 2D...'
                                : roofSpanPickStep === 'end'
                                ? 'Click Node 2 in 2D...'
                                : 'Pick 2 Nodes (Direction Line)'}
                            </button>
                          </div>

                          <div className="ps-stepper-group">
                            <span className="ps-stepper-label">Count</span>
                            <div className="ps-stepper">
                              <button
                                type="button"
                                onClick={() => setPatternCount((c) => Math.max(2, c - 1))}
                              >
                                −
                              </button>
                              <div className="ps-stepper-val">
                                <input
                                  type="number"
                                  min={2}
                                  max={60}
                                  className="ps-stepper-input"
                                  value={patternCount}
                                  onChange={(e) => {
                                    const n = parseInt(e.target.value, 10);
                                    if (Number.isFinite(n)) {
                                      setPatternCount(Math.max(2, Math.min(60, n)));
                                    }
                                  }}
                                />
                                <span>pcs</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setPatternCount((c) => Math.min(60, c + 1))}
                              >
                                +
                              </button>
                            </div>
                          </div>

                          {patternMode === 'spacing' ? (
                            <div className="ps-stepper-group">
                              <span className="ps-stepper-label">Spacing (cm)</span>
                              <div className="ps-stepper">
                                <button
                                  type="button"
                                  onClick={() => setPatternSpacingCm((s) => Math.max(10, s - 10))}
                                >
                                  −
                                </button>
                                <div className="ps-stepper-val">
                                  <input
                                    type="number"
                                    min={10}
                                    max={500}
                                    className="ps-stepper-input"
                                    value={patternSpacingCm}
                                    onChange={(e) => {
                                      const n = parseFloat(e.target.value);
                                      if (Number.isFinite(n)) {
                                        setPatternSpacingCm(Math.max(10, Math.min(500, n)));
                                      }
                                    }}
                                  />
                                  <span>cm</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setPatternSpacingCm((s) => Math.min(500, s + 10))}
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="ps-stepper-label" style={{ opacity: 0.8 }}>
                              Span: {patternSpanCm} cm · Dir: {patternAngleDeg}°
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()
              )}
            </>
          )}

          {activeTool === 'ai' && (
            <AIObjectPanel
              defaultElementType={aiDefaultType}
              draftBp={aiDraftBlueprint}
              onDraftChange={setAiDraftBlueprint}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onSaveBlueprint={(bp) => {
                onSaveCustomBlueprint(bp);
                setAiDraftBlueprint(null);
                if (bp.elementType === 'object') {
                  setSelectedObjectKind(bp.id);
                  setActiveTool('objects');
                }
              }}
            />
          )}

          {selectedOpening && (
            <div className="ps-selected-inspector">
              <div className="ps-sub-title">
                Selected {selectedOpening.kind === 'door' ? 'Door' : 'Window'}
              </div>
              {(
                [
                  ['Width (cm)', 'widthCm', 40, 600, 5],
                  ['Height (cm)', 'heightCm', 40, 400, 5],
                  ['From Ground (cm)', 'sillCm', 0, 300, 5],
                ] as const
              ).map(([label, field, minVal, maxVal, step]) => {
                const currentVal = selectedOpening[field];
                const clamp = (n: number) =>
                  Math.max(minVal, Math.min(maxVal, Math.round(n)));
                return (
                  <div key={field} className="ps-stepper-group">
                    <span className="ps-stepper-label">{label}</span>
                    <div className="ps-stepper">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateOpening(selectedOpening.id, {
                            [field]: clamp(currentVal - step),
                          })
                        }
                      >
                        −
                      </button>
                      <div className="ps-stepper-val">
                        <input
                          type="number"
                          min={minVal}
                          max={maxVal}
                          className="ps-stepper-input"
                          value={currentVal}
                          onChange={(e) => {
                            const n = parseFloat(e.target.value);
                            if (Number.isFinite(n)) {
                              onUpdateOpening(selectedOpening.id, {
                                [field]: clamp(n),
                              });
                            }
                          }}
                        />
                        <span>cm</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateOpening(selectedOpening.id, {
                            [field]: clamp(currentVal + step),
                          })
                        }
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTool !== 'roof' && selectedObj && (() => {
            const spec = getObjectSpec(selectedObj.kind, customBlueprints);
            const curW = selectedObj.widthCm ?? Math.round(spec.w * 100);
            const curD = selectedObj.depthCm ?? Math.round(spec.d * 100);
            const curH = selectedObj.heightCm ?? Math.round(spec.h * 100);
            return (
              <div className="ps-selected-inspector">
                <div className="ps-sub-title">{spec.label}</div>
                {selectedObj.kind === 'RoomLabel' && (
                  <textarea
                    className="ps-label-input"
                    rows={2}
                    value={selectedObj.text ?? ''}
                    placeholder="Room name"
                    aria-label="Room name"
                    onChange={(e) => onUpdateObject(selectedObj.id, { text: e.target.value })}
                  />
                )}
                {selectedObj.kind === 'RoomLabel' ? null : spec.resizable ? (
                  (
                    [
                      ['Width (cm)', 'widthCm', curW, 20, 800, 10],
                      ['Length (cm)', 'depthCm', curD, 20, 800, 10],
                      ['Height (cm)', 'heightCm', curH, 20, 500, 5],
                    ] as const
                  ).map(([label, field, currentVal, minVal, maxVal, step]) => {
                    const clamp = (n: number) =>
                      Math.max(minVal, Math.min(maxVal, Math.round(n)));
                    return (
                      <div key={field} className="ps-stepper-group">
                        <span className="ps-stepper-label">{label}</span>
                        <div className="ps-stepper">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateObject(selectedObj.id, {
                                [field]: clamp(currentVal - step),
                              })
                            }
                          >
                            −
                          </button>
                          <div className="ps-stepper-val">
                            <input
                              type="number"
                              min={minVal}
                              max={maxVal}
                              className="ps-stepper-input"
                              value={currentVal}
                              onChange={(e) => {
                                const n = parseFloat(e.target.value);
                                if (Number.isFinite(n)) {
                                  onUpdateObject(selectedObj.id, {
                                    [field]: clamp(n),
                                  });
                                }
                              }}
                            />
                            <span>cm</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateObject(selectedObj.id, {
                                [field]: clamp(currentVal + step),
                              })
                            }
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="ps-stepper-label">
                    Fixed size: {curW} × {curD} × {curH} cm
                  </div>
                )}
                <div className="ps-stepper-group">
                  <span className="ps-stepper-label">Resting Elevation (cm)</span>
                  <div className="ps-stepper">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateObject(selectedObj.id, {
                          baseElevationCm: Math.max(0, (selectedObj.baseElevationCm ?? 0) - 10),
                        })
                      }
                    >
                      −
                    </button>
                    <div className="ps-stepper-val">
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        className="ps-stepper-input"
                        value={selectedObj.baseElevationCm ?? 0}
                        onChange={(e) => {
                          const n = parseFloat(e.target.value);
                          if (Number.isFinite(n)) {
                            onUpdateObject(selectedObj.id, {
                              baseElevationCm: Math.max(0, Math.min(1000, Math.round(n))),
                            });
                          }
                        }}
                      />
                      <span>cm</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateObject(selectedObj.id, {
                          baseElevationCm: Math.min(1000, (selectedObj.baseElevationCm ?? 0) + 10),
                        })
                      }
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="ps-selected-actions">
                  <button
                    type="button"
                    className="ps-mini-btn"
                    onClick={() => onRotateObject(selectedObj.id)}
                  >
                    <RotateCw size={12} />
                    <span>Rotate 45°</span>
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      </aside>
    </div>
  );
};
