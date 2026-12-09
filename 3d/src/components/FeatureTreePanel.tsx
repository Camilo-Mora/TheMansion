import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Folder,
  FolderPlus,
  Layers,
  MinusSquare,
  PackagePlus,
  Pause,
  Pencil,
  Play,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BasePlaneId,
  CadFeature,
  ExtrudeFeature,
  InsertSolidFeature,
  PlaneFeature,
  PlaneRef,
  Point2D,
  RoofConfig,
  SelectableFace,
  SketchFeature,
  SketchRelation,
  SketchRole,
  StructureFolder,
  WallOpening,
} from '../types/cad';
import type { PartProject } from '../types/partStudio';
import type { SketchDrawTool } from './CommandManagerBar';
import { planeRefKey } from '../engine/cadPlanes';

interface FeatureTreePanelProps {
  folders: StructureFolder[];
  activeFolderId: string | null;
  features: CadFeature[];
  selectedPlaneRef: PlaneRef | null;
  selectedFeatureId: string | null;
  editingSketchId: string | null;
  draftPolygon: Point2D[];
  draftRole: SketchRole;
  draftWallThickness: number;
  draftRelations: SketchRelation[];
  draftOpenings: WallOpening[];
  selectedSegments: number[];
  sketchMode: {
    active: boolean;
    drawTool: SketchDrawTool;
    pointsCount: number;
  };
  peakElevASL: number;
  baseElevASL: number;
  onSelectFolder: (id: string | null) => void;
  onToggleFolderCollapse: (id: string) => void;
  onAddFolder: (name: string) => void;
  onDeleteFolder: (id: string) => void;
  onSelectPlaneRef: (ref: PlaneRef) => void;
  onSelectFeature: (id: string | null) => void;
  onAddPlane: (base: BasePlaneId, anchorMode: 'offset' | 'peak', offset: number) => void;
  onStartSketch: (drawTool: SketchDrawTool) => void;
  onFinishSketch: () => void;
  onCancelSketch: () => void;
  onSetDrawTool: (tool: SketchDrawTool) => void;
  onEditSketch2D: (sketchId: string) => void;
  onChangeDraftRole: (role: SketchRole) => void;
  onChangeDraftWallThickness: (t: number) => void;
  onAddRelation: (kind: SketchRelation['kind']) => void;
  onRemoveRelation: (index: number) => void;
  onAddOpening: (kind: 'door' | 'window') => void;
  onUpdateOpening: (id: string, patch: Partial<WallOpening>) => void;
  onRemoveOpening: (id: string) => void;
  onConfirmEditSketch: () => void;
  onCancelEditSketch: () => void;
  onToggleSketchVisible: (sketchId: string) => void;
  onAddExtrude: (sketchId: string, operation: 'cut' | 'boss') => void;
  onUpdateFeature: (id: string, patch: Partial<CadFeature>) => void;
  onMoveFeature: (id: string, delta: -1 | 1) => void;
  onToggleSuppress: (id: string) => void;
  onDeleteFeature: (id: string) => void;
  onExportProject: () => void;
  onImportProject: () => void;
  partProjects: PartProject[];
  selectableFaces: SelectableFace[];
  draftInsertSolid: InsertSolidFeature | null;
  freezeSiteForSolid: boolean;
  onOpenInsertSolid: (editId?: string) => void;
  onChangeDraftInsertSolid: (next: InsertSolidFeature) => void;
  onConfirmInsertSolid: () => void;
  onCancelInsertSolid: () => void;
}

export const FeatureTreePanel: React.FC<FeatureTreePanelProps> = ({
  folders,
  activeFolderId,
  features,
  selectedPlaneRef,
  selectedFeatureId,
  editingSketchId,
  draftPolygon,
  draftRole,
  draftWallThickness,
  draftRelations,
  draftOpenings,
  selectedSegments,
  sketchMode,
  peakElevASL,
  baseElevASL,
  onSelectFolder,
  onToggleFolderCollapse,
  onAddFolder,
  onDeleteFolder,
  onSelectPlaneRef,
  onSelectFeature,
  onAddPlane,
  onStartSketch,
  onFinishSketch,
  onCancelSketch,
  onSetDrawTool,
  onEditSketch2D,
  onChangeDraftRole,
  onChangeDraftWallThickness,
  onAddRelation,
  onRemoveRelation,
  onAddOpening,
  onUpdateOpening,
  onRemoveOpening,
  onConfirmEditSketch,
  onCancelEditSketch,
  onToggleSketchVisible,
  onAddExtrude,
  onUpdateFeature,
  onMoveFeature,
  onToggleSuppress,
  onDeleteFeature,
  onExportProject,
  onImportProject,
  partProjects,
  selectableFaces,
  draftInsertSolid,
  freezeSiteForSolid,
  onOpenInsertSolid,
  onChangeDraftInsertSolid,
  onConfirmInsertSolid,
  onCancelInsertSolid,
}) => {
  const [showNewPlane, setShowNewPlane] = useState(false);
  const [newPlaneBase, setNewPlaneBase] = useState<BasePlaneId>('top');
  const [newPlaneAnchor, setNewPlaneAnchor] = useState<'peak' | 'offset'>('peak');
  const [newPlaneOffset, setNewPlaneOffset] = useState<number>(0);

  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('Main House');
  const [collapsedExtrudes, setCollapsedExtrudes] = useState<Record<string, boolean>>({});

  const selectedFeature = features.find((f) => f.id === selectedFeatureId) ?? null;

  // SolidWorks-style: sketches consumed by an Extrude nest underneath that Extrude
  const consumedSketchIds = new Set<string>();
  for (const f of features) {
    if (f.kind === 'extrude') {
      consumedSketchIds.add(f.sketchId);
    }
  }

  const isPlaneSelected = (ref: PlaneRef) =>
    selectedPlaneRef !== null && planeRefKey(selectedPlaneRef) === planeRefKey(ref);

  const handleCreatePlane = () => {
    onAddPlane(
      newPlaneBase,
      newPlaneBase === 'top' ? newPlaneAnchor : 'offset',
      newPlaneOffset
    );
    setShowNewPlane(false);
  };

  const handleCreateFolder = () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    onAddFolder(trimmed);
    setNewFolderName('');
    setShowNewFolder(false);
  };

  const renderFeatureRow = (feat: CadFeature, indentLevel = 0) => {
    const isSelected = selectedFeatureId === feat.id;
    const isEditing = editingSketchId === feat.id;
    const planeRef: PlaneRef | null =
      feat.kind === 'plane'
        ? { kind: 'plane-feature', planeId: feat.id }
        : feat.kind === 'extrude'
        ? { kind: 'feature-face', featureId: feat.id, faceRole: 'cap-end' }
        : null;
    const planeActive = planeRef ? isPlaneSelected(planeRef) : false;

    const childSketch =
      feat.kind === 'extrude'
        ? (features.find(
            (f) => f.id === feat.sketchId && f.kind === 'sketch'
          ) as SketchFeature | undefined)
        : undefined;
    const isExtrudeCollapsed =
      feat.kind === 'extrude' ? !!collapsedExtrudes[feat.id] : false;

    let meta = '';
    if (feat.kind === 'plane') {
      meta =
        feat.base === 'top' && feat.anchorMode === 'peak'
          ? `Peak ${feat.offset >= 0 ? '+' : ''}${feat.offset.toFixed(1)}m`
          : `${feat.base} ${feat.offset >= 0 ? '+' : ''}${feat.offset.toFixed(1)}m`;
    } else if (feat.kind === 'sketch') {
      meta = `${feat.polygon.length} pts`;
    } else if (feat.kind === 'insert-solid') {
      meta = `${feat.rotationDeg.toFixed(0)}°`;
    } else {
      const dir = feat.direction === 'reverse' ? '↓' : '↑';
      meta = `${feat.depth.toFixed(1)}m ${dir}`;
    }

    const sketchVisible = feat.kind === 'sketch' ? feat.visible !== false : false;
    const planeVisible = feat.kind === 'plane' ? feat.visible !== false : false;

    return (
      <React.Fragment key={feat.id}>
        <div
          className={`ft-item ${
            isSelected || planeActive || isEditing ? 'selected' : ''
          } ${feat.suppressed ? 'suppressed' : ''}`}
          style={{ marginLeft: indentLevel * 14 }}
          onClick={() => {
            onSelectFeature(feat.id);
            if (planeRef) onSelectPlaneRef(planeRef);
          }}
        >
          {childSketch && (
            <button
              type="button"
              className="ft-icon-btn"
              onClick={(e) => {
                e.stopPropagation();
                setCollapsedExtrudes((prev) => ({
                  ...prev,
                  [feat.id]: !prev[feat.id],
                }));
              }}
              title={isExtrudeCollapsed ? 'Show absorbed sketch' : 'Hide absorbed sketch'}
            >
              {isExtrudeCollapsed ? (
                <ChevronRight size={11} />
              ) : (
                <ChevronDown size={11} />
              )}
            </button>
          )}
          <span className="ft-item-icon">
            {feat.kind === 'plane' && <ChevronRight size={13} />}
            {feat.kind === 'sketch' && (
              <Pencil size={12} color={sketchVisible ? '#38bdf8' : '#6e7681'} />
            )}
            {feat.kind === 'extrude' &&
              (feat.operation === 'cut' ? (
                <Scissors size={12} color="#fbbf24" />
              ) : (
                <Box size={12} color="#60a5fa" />
              ))}
            {feat.kind === 'insert-solid' && (
              <PackagePlus size={12} color="#38bdf8" />
            )}
          </span>
          <span className="ft-item-name">{feat.name}</span>
          <span className="ft-item-meta">{meta}</span>

          {feat.kind === 'insert-solid' && (
            <button
              type="button"
              className="ft-icon-btn"
              title="Edit Anchor & Placement"
              onClick={(e) => {
                e.stopPropagation();
                onOpenInsertSolid(feat.id);
              }}
            >
              <Pencil size={12} color="#38bdf8" />
            </button>
          )}

          {/* Show/Hide Eye on Planes */}
          {feat.kind === 'plane' && (
            <button
              type="button"
              className="ft-icon-btn"
              title={planeVisible ? 'Hide Plane in 3D' : 'Show Plane in 3D'}
              onClick={(e) => {
                e.stopPropagation();
                onUpdateFeature(feat.id, { visible: !planeVisible });
                if (!planeVisible) {
                  onSelectPlaneRef({ kind: 'plane-feature', planeId: feat.id });
                }
              }}
            >
              {planeVisible ? (
                <Eye size={12} color="#38bdf8" />
              ) : (
                <EyeOff size={12} />
              )}
            </button>
          )}

          {/* SolidWorks Show/Hide Eye + Edit 2D on Sketches */}
          {feat.kind === 'sketch' && (
            <>
              <button
                type="button"
                className="ft-icon-btn"
                title={sketchVisible ? 'Hide Sketch in 3D' : 'Show Sketch in 3D'}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSketchVisible(feat.id);
                }}
              >
                {sketchVisible ? (
                  <Eye size={12} color="#38bdf8" />
                ) : (
                  <EyeOff size={12} />
                )}
              </button>
              <button
                type="button"
                className={`ft-icon-btn ${isEditing ? 'active-amber' : ''}`}
                title="Edit Sketch Directly on Solid (Auto X-Ray)"
                onClick={(e) => {
                  e.stopPropagation();
                  onEditSketch2D(feat.id);
                }}
              >
                <Pencil size={12} color={isEditing ? '#fbbf24' : undefined} />
              </button>
            </>
          )}

          {/* SolidWorks Suppress / Unsuppress */}
          <button
            type="button"
            className="ft-icon-btn"
            title={feat.suppressed ? 'Unsuppress feature' : 'Suppress feature'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSuppress(feat.id);
            }}
          >
            {feat.suppressed ? (
              <Play size={11} color="#4ade80" />
            ) : (
              <Pause size={11} />
            )}
          </button>

          <button
            type="button"
            className="ft-icon-btn danger"
            title="Delete feature"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteFeature(feat.id);
            }}
          >
            <Trash2 size={12} />
          </button>
        </div>

        {/* Absorbed Sketch nested under its Extrude (SolidWorks style) */}
        {childSketch && !isExtrudeCollapsed && renderFeatureRow(childSketch, indentLevel + 1)}
      </React.Fragment>
    );
  };

  const isTopLevelFeature = (f: CadFeature) =>
    !(f.kind === 'sketch' && consumedSketchIds.has(f.id));

  const getEffectiveFolderId = (f: CadFeature): string | undefined => {
    if (f.folderId) return f.folderId;
    if (f.kind === 'extrude') {
      const sk = features.find((s) => s.id === f.sketchId && s.kind === 'sketch');
      if (sk?.folderId) return sk.folderId;
    }
    return undefined;
  };

  const unfolderedFeatures = features.filter((f) => {
    if (!isTopLevelFeature(f)) return false;
    const fid = getEffectiveFolderId(f);
    return !fid || !folders.some((fl) => fl.id === fid);
  });

  type RootNode =
    | { kind: 'feature'; order: number; feature: CadFeature }
    | { kind: 'folder'; order: number; folder: StructureFolder };

  const rootNodes: RootNode[] = [
    ...unfolderedFeatures.map((f, idx) => ({
      kind: 'feature' as const,
      order: f.order ?? idx,
      feature: f,
    })),
    ...folders.map((fl, idx) => ({
      kind: 'folder' as const,
      order: fl.order ?? 10000 + idx,
      folder: fl,
    })),
  ].sort((a, b) => a.order - b.order);

  const activeFolder = folders.find((fl) => fl.id === activeFolderId) ?? null;

  // All selectable planes and flat cut/boss faces for anchoring sketches
  const planeOptions: Array<{ key: string; label: string; ref: PlaneRef }> = [
    { key: 'base:top', label: 'Top Plane (Base)', ref: { kind: 'base-plane', base: 'top' } },
    { key: 'base:front', label: 'Front Plane (Base)', ref: { kind: 'base-plane', base: 'front' } },
    { key: 'base:right', label: 'Right Plane (Base)', ref: { kind: 'base-plane', base: 'right' } },
    ...features
      .filter((f): f is PlaneFeature => f.kind === 'plane' && !f.suppressed)
      .map((p) => {
        const ref: PlaneRef = { kind: 'plane-feature', planeId: p.id };
        const desc =
          p.base === 'top' && p.anchorMode === 'peak'
            ? `Peak ${p.offset >= 0 ? '+' : ''}${p.offset.toFixed(1)}m`
            : `${p.base} ${p.offset >= 0 ? '+' : ''}${p.offset.toFixed(1)}m`;
        return { key: planeRefKey(ref), label: `${p.name} (${desc})`, ref };
      }),
    ...features
      .filter((f): f is ExtrudeFeature => f.kind === 'extrude' && !f.suppressed)
      .map((ex) => {
        const ref: PlaneRef = {
          kind: 'feature-face',
          featureId: ex.id,
          faceRole: 'cap-end',
        };
        return {
          key: planeRefKey(ref),
          label: `${ex.name} (Flat Face)`,
          ref,
        };
      }),
  ];

  const handleSelectPlaneKey = (key: string) => {
    const opt = planeOptions.find((o) => o.key === key);
    if (opt) onSelectPlaneRef(opt.ref);
  };

  // Compute draft footprint & area when editing directly on the 3D plane
  let draftW = 0;
  let draftD = 0;
  let draftArea = 0;
  if (editingSketchId && draftPolygon.length >= 3) {
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    let sum = 0;
    for (let i = 0; i < draftPolygon.length; i++) {
      const a = draftPolygon[i];
      const b = draftPolygon[(i + 1) % draftPolygon.length];
      if (a.u < minU) minU = a.u;
      if (a.u > maxU) maxU = a.u;
      if (a.v < minV) minV = a.v;
      if (a.v > maxV) maxV = a.v;
      sum += a.u * b.v - b.u * a.v;
    }
    draftW = maxU - minU;
    draftD = maxV - minV;
    draftArea = Math.abs(sum) * 0.5;
  }

  return (
    <aside className="feature-tree-panel">
      <div className="ft-header">
        <div className="ft-title">
          <Layers size={14} />
          <span>Feature Tree</span>
        </div>
        <div className="ft-actions">
          <button
            type="button"
            className="ft-icon-btn"
            onClick={onExportProject}
            title="Export project (.json)"
          >
            <Download size={13} />
          </button>
          <button
            type="button"
            className="ft-icon-btn"
            onClick={onImportProject}
            title="Load project (.json)"
          >
            <Upload size={13} />
          </button>
          <button
            type="button"
            className={`ft-icon-btn ${draftInsertSolid ? 'active' : ''}`}
            onClick={() =>
              draftInsertSolid ? onCancelInsertSolid() : onOpenInsertSolid()
            }
            disabled={sketchMode.active || partProjects.length === 0}
            title="Insert Solid from 2D Floor Planner"
          >
            <PackagePlus size={13} color="#38bdf8" />
          </button>
          <button
            type="button"
            className="ft-icon-btn"
            onClick={() => setShowNewFolder((s) => !s)}
            disabled={sketchMode.active}
            title="Create Structure Folder"
          >
            <FolderPlus size={13} />
          </button>
        </div>
      </div>

      {/* Inline New Folder Creator */}
      {showNewFolder && (
        <div className="ft-subpanel">
          <div className="ft-subpanel-title">New Structure Folder</div>
          <div className="ft-row">
            <input
              type="text"
              className="ft-input"
              style={{ flex: 1, textAlign: 'left', width: 'auto' }}
              placeholder="e.g. Main House, Pool, Gazebo"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateFolder();
              }}
            />
            <button
              type="button"
              className="ft-btn primary"
              onClick={handleCreateFolder}
            >
              Add
            </button>
          </div>
        </div>
      )}

      {/* Inline New Plane Creator */}
      {showNewPlane && (
        <div className="ft-subpanel">
          <div className="ft-subpanel-title">New Reference Plane</div>
          <div className="ft-row">
            <span className="ft-label">Base</span>
            <div className="ft-seg">
              {(['top', 'front', 'right'] as BasePlaneId[]).map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`ft-seg-btn ${newPlaneBase === b ? 'active' : ''}`}
                  onClick={() => setNewPlaneBase(b)}
                >
                  {b.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {newPlaneBase === 'top' && (
            <div className="ft-row">
              <span className="ft-label">Anchor</span>
              <div className="ft-seg">
                <button
                  type="button"
                  className={`ft-seg-btn ${newPlaneAnchor === 'peak' ? 'active' : ''}`}
                  onClick={() => setNewPlaneAnchor('peak')}
                >
                  Peak ({peakElevASL.toFixed(1)}m)
                </button>
                <button
                  type="button"
                  className={`ft-seg-btn ${newPlaneAnchor === 'offset' ? 'active' : ''}`}
                  onClick={() => setNewPlaneAnchor('offset')}
                >
                  Base ({baseElevASL.toFixed(1)}m)
                </button>
              </div>
            </div>
          )}

          <div className="ft-row">
            <span className="ft-label">Offset (m)</span>
            <input
              type="number"
              step={0.5}
              className="ft-input"
              value={newPlaneOffset}
              onChange={(e) => setNewPlaneOffset(parseFloat(e.target.value) || 0)}
            />
          </div>

          <div className="ft-row end">
            <button
              type="button"
              className="ft-btn"
              onClick={() => setShowNewPlane(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="ft-btn primary"
              onClick={handleCreatePlane}
            >
              Create Plane
            </button>
          </div>
        </div>
      )}

      {/* Active 3D Sketch Toolbar */}
      {sketchMode.active && (
        <div className="ft-subpanel sketch-active">
          <div className="ft-subpanel-title">New Sketch Placement</div>
          <div className="ft-row">
            <span className="ft-label">Plane / Face</span>
            <select
              className="ft-input"
              style={{ width: 155, textAlign: 'left' }}
              value={selectedPlaneRef ? planeRefKey(selectedPlaneRef) : 'base:top'}
              onChange={(e) => handleSelectPlaneKey(e.target.value)}
            >
              {planeOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="ft-row">
            <span className="ft-label">Tool</span>
            <div className="ft-seg">
              <button
                type="button"
                className={`ft-seg-btn ${sketchMode.drawTool === 'rectangle' ? 'active' : ''}`}
                onClick={() => onSetDrawTool('rectangle')}
              >
                Rectangle
              </button>
              <button
                type="button"
                className={`ft-seg-btn ${sketchMode.drawTool === 'polygon' ? 'active' : ''}`}
                onClick={() => onSetDrawTool('polygon')}
              >
                Polygon
              </button>
            </div>
          </div>
          <div className="ft-hint">
            {sketchMode.drawTool === 'rectangle'
              ? 'Click 2 opposite corners on the highlighted plane.'
              : 'Click points on the plane, then click Finish.'}
          </div>
          <div className="ft-row end">
            <button type="button" className="ft-btn" onClick={onCancelSketch}>
              Cancel
            </button>
            <button
              type="button"
              className="ft-btn success"
              onClick={onFinishSketch}
              disabled={sketchMode.pointsCount < 3}
            >
              Finish Sketch
            </button>
          </div>
        </div>
      )}

      {/* Direct-on-Solid Edit Mode Toolbar (Auto X-Ray Background) */}
      {editingSketchId && !sketchMode.active && (
        <div className="ft-subpanel sketch-active">
          <div className="ft-subpanel-title">Editing Sketch · Auto X-Ray</div>
          <div className="ft-row">
            <span className="ft-label">Role</span>
            <div className="ft-seg">
              {(['wall', 'cut', 'room', 'terrace', 'pool'] as SketchRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`ft-seg-btn ${draftRole === r ? 'active' : ''}`}
                  onClick={() => onChangeDraftRole(r)}
                >
                  {r.charAt(0).toUpperCase() + r.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="ft-row">
            <span className="ft-label">Wall Thick (m)</span>
            <input
              type="number"
              min={0}
              max={2.0}
              step={0.05}
              className="ft-input"
              value={draftWallThickness}
              onChange={(e) =>
                onChangeDraftWallThickness(
                  Math.max(0, parseFloat(e.target.value) || 0)
                )
              }
            />
          </div>

          {/* SolidWorks Add Relations */}
          <div className="ft-row">
            <span className="ft-label">
              Relations ({selectedSegments.length} seg)
            </span>
            <div className="ft-seg">
              <button
                type="button"
                className="ft-seg-btn"
                disabled={selectedSegments.length !== 1}
                title="Select 1 segment to make Horizontal"
                onClick={() => onAddRelation('horizontal')}
              >
                — Horiz
              </button>
              <button
                type="button"
                className="ft-seg-btn"
                disabled={selectedSegments.length !== 1}
                title="Select 1 segment to make Vertical"
                onClick={() => onAddRelation('vertical')}
              >
                | Vert
              </button>
              <button
                type="button"
                className="ft-seg-btn"
                disabled={selectedSegments.length !== 2}
                title="Shift+Click 2 segments to make Perpendicular"
                onClick={() => onAddRelation('perpendicular')}
              >
                ⊥ Perp
              </button>
              <button
                type="button"
                className="ft-seg-btn"
                disabled={selectedSegments.length !== 2}
                title="Shift+Click 2 segments to make Parallel"
                onClick={() => onAddRelation('parallel')}
              >
                ∥ Par
              </button>
            </div>
          </div>

          {draftRelations.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {draftRelations.map((rel, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="ft-seg-btn active"
                  title="Click to remove relation"
                  onClick={() => onRemoveRelation(idx)}
                >
                  {rel.kind === 'horizontal' && `— S${rel.segIndex + 1}`}
                  {rel.kind === 'vertical' && `| S${rel.segIndex + 1}`}
                  {rel.kind === 'perpendicular' &&
                    `⊥ S${rel.segA + 1}·S${rel.segB + 1}`}
                  {rel.kind === 'parallel' && `∥ S${rel.segA + 1}·S${rel.segB + 1}`}{' '}
                  ×
                </button>
              ))}
            </div>
          )}

          {/* Doors & Windows on selected wall segment */}
          {draftWallThickness > 0 && (
            <>
              <div className="ft-row">
                <span className="ft-label">Openings</span>
                <div className="ft-seg">
                  <button
                    type="button"
                    className="ft-seg-btn"
                    disabled={selectedSegments.length !== 1}
                    title="Select 1 wall segment to place a Door"
                    onClick={() => onAddOpening('door')}
                  >
                    + Door
                  </button>
                  <button
                    type="button"
                    className="ft-seg-btn"
                    disabled={selectedSegments.length !== 1}
                    title="Select 1 wall segment to place a Window"
                    onClick={() => onAddOpening('window')}
                  >
                    + Window
                  </button>
                </div>
              </div>
              {draftOpenings.map((op) => (
                <div
                  key={op.id}
                  style={{
                    padding: '5px 7px',
                    borderRadius: 6,
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div className="ft-row">
                    <span style={{ fontSize: 11, color: '#e6edf3', fontWeight: 500 }}>
                      {op.kind === 'door' ? '🚪 Door' : '🪟 Window'} · S{op.segIndex + 1}
                    </span>
                    <button
                      type="button"
                      className="ft-icon-btn danger"
                      onClick={() => onRemoveOpening(op.id)}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                  <div className="ft-row" style={{ gap: 4 }}>
                    <label className="ft-label" style={{ fontSize: 10 }}>
                      W
                      <input
                        type="number"
                        min={0.4}
                        step={0.1}
                        className="ft-input"
                        style={{ width: 46, marginLeft: 3, padding: '2px 4px' }}
                        value={op.width}
                        onChange={(e) =>
                          onUpdateOpening(op.id, {
                            width: Math.max(0.4, parseFloat(e.target.value) || 0.8),
                          })
                        }
                      />
                    </label>
                    <label className="ft-label" style={{ fontSize: 10 }}>
                      H
                      <input
                        type="number"
                        min={0.4}
                        step={0.1}
                        className="ft-input"
                        style={{ width: 46, marginLeft: 3, padding: '2px 4px' }}
                        value={op.height}
                        onChange={(e) =>
                          onUpdateOpening(op.id, {
                            height: Math.max(0.4, parseFloat(e.target.value) || 1.2),
                          })
                        }
                      />
                    </label>
                    <label className="ft-label" style={{ fontSize: 10 }}>
                      Sill
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        className="ft-input"
                        style={{ width: 46, marginLeft: 3, padding: '2px 4px' }}
                        value={op.sillHeight}
                        onChange={(e) =>
                          onUpdateOpening(op.id, {
                            sillHeight: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                      />
                    </label>
                  </div>
                </div>
              ))}
            </>
          )}

          <div className="ft-row" style={{ fontSize: 11, color: '#c9d1d9' }}>
            <span>
              {draftW.toFixed(1)}m × {draftD.toFixed(1)}m
            </span>
            <span style={{ color: '#fbbf24' }}>{draftArea.toFixed(1)} m²</span>
          </div>
          <div className="ft-hint">
            Drag amber spheres to resize · Click / Shift+Click edges to add relations.
          </div>
          <div className="ft-row end">
            <button type="button" className="ft-btn" onClick={onCancelEditSketch}>
              Cancel
            </button>
            <button
              type="button"
              className="ft-btn success"
              onClick={onConfirmEditSketch}
              disabled={draftPolygon.length < 3}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Insert Solid Panel (replaces tree body when active) */}
      {draftInsertSolid ? (
        <div className="ft-list">
          <div className="ft-subpanel" style={{ margin: 0 }}>
            <div className="ft-row" style={{ marginBottom: 4 }}>
              <div className="ft-subpanel-title" style={{ margin: 0 }}>
                <PackagePlus size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
                Insert Solid
              </div>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: draftInsertSolid.alignLine
                    ? 'rgba(34, 197, 94, 0.16)'
                    : draftInsertSolid.rotationDeg !== 0
                    ? 'rgba(59, 130, 246, 0.18)'
                    : 'rgba(245, 158, 11, 0.16)',
                  color: draftInsertSolid.alignLine
                    ? '#4ade80'
                    : draftInsertSolid.rotationDeg !== 0
                    ? '#93c5fd'
                    : '#fbbf24',
                }}
              >
                {draftInsertSolid.alignLine
                  ? 'Oriented & Seated'
                  : draftInsertSolid.rotationDeg !== 0
                  ? 'Partially Defined'
                  : 'Under Defined'}
              </span>
            </div>

            {/* Live Freeze-Site / Ctrl-to-Orbit Indicator */}
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 600,
                padding: '5px 8px',
                borderRadius: 6,
                marginBottom: 6,
                textAlign: 'center',
                border: freezeSiteForSolid
                  ? '1px solid rgba(34, 197, 94, 0.4)'
                  : '1px solid rgba(59, 130, 246, 0.45)',
                background: freezeSiteForSolid
                  ? 'rgba(34, 197, 94, 0.14)'
                  : 'rgba(59, 130, 246, 0.18)',
                color: freezeSiteForSolid ? '#4ade80' : '#93c5fd',
              }}
            >
              {freezeSiteForSolid
                ? 'Site Frozen — Drag to Move (Hold Ctrl to Orbit)'
                : 'Site Unlocked (Ctrl) — Drag to Orbit Site'}
            </div>

            <div className="ft-row">
              <span className="ft-label">Structure</span>
              <select
                className="ft-input"
                style={{ width: 150, textAlign: 'left' }}
                value={draftInsertSolid.partProjectId}
                onChange={(e) => {
                  const proj = partProjects.find((p) => p.id === e.target.value);
                  onChangeDraftInsertSolid({
                    ...draftInsertSolid,
                    partProjectId: e.target.value,
                    name: proj ? `Solid: ${proj.name}` : draftInsertSolid.name,
                  });
                }}
              >
                {partProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="ft-row">
              <span className="ft-label">Flat Surface</span>
              <select
                className="ft-input"
                style={{ width: 150, textAlign: 'left' }}
                value={planeRefKey(draftInsertSolid.support)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'base:top') {
                    onChangeDraftInsertSolid({
                      ...draftInsertSolid,
                      support: { kind: 'base-plane', base: 'top' },
                    });
                  } else if (val.startsWith('plane:')) {
                    onChangeDraftInsertSolid({
                      ...draftInsertSolid,
                      support: {
                        kind: 'plane-feature',
                        planeId: val.slice('plane:'.length),
                      },
                    });
                  } else if (val.startsWith('face:')) {
                    const [, featureId, faceRole] = val.split(':');
                    onChangeDraftInsertSolid({
                      ...draftInsertSolid,
                      support: {
                        kind: 'feature-face',
                        featureId,
                        faceRole: faceRole as 'cap-end' | 'cap-start',
                      },
                    });
                  }
                }}
              >
                <option value="base:top">Top Plane (Base)</option>
                {features
                  .filter((f): f is PlaneFeature => f.kind === 'plane' && !f.suppressed)
                  .map((pf) => (
                    <option key={pf.id} value={`plane:${pf.id}`}>
                      {pf.name}
                    </option>
                  ))}
                {selectableFaces.map((face) => (
                  <option
                    key={`${face.featureId}:${face.faceRole}`}
                    value={`face:${face.featureId}:${face.faceRole}`}
                  >
                    {face.featureName} ({face.faceRole === 'cap-end' ? 'Pad' : 'Base'})
                  </option>
                ))}
              </select>
            </div>
            <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: -2 }}>
              1. Click any flat cut pad in 3D or pick above to lock elevation.
            </div>

            {/* Control 2: Compass / Sun Orientation */}
            <div className="ft-row">
              <span className="ft-label">Sun / Compass</span>
              <div className="ft-seg">
                {(
                  [
                    ['N', 0],
                    ['E', 90],
                    ['S', 180],
                    ['W', -90],
                  ] as Array<[string, number]>
                ).map(([lbl, deg]) => (
                  <button
                    key={lbl}
                    type="button"
                    className={`ft-seg-btn ${
                      Math.round(draftInsertSolid.rotationDeg) === deg ? 'active' : ''
                    }`}
                    onClick={() =>
                      onChangeDraftInsertSolid({
                        ...draftInsertSolid,
                        alignLine: undefined,
                        rotationDeg: deg,
                      })
                    }
                    title={`Orient North/Front toward ${lbl} (${deg}°)`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="ft-row">
              <span className="ft-label">Align Line</span>
              <select
                className="ft-input"
                style={{ width: 150, textAlign: 'left' }}
                value={
                  draftInsertSolid.alignLine
                    ? `${draftInsertSolid.alignLine.sketchId}:${draftInsertSolid.alignLine.segIndex}`
                    : ''
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) {
                    onChangeDraftInsertSolid({
                      ...draftInsertSolid,
                      alignLine: undefined,
                    });
                    return;
                  }
                  const [sketchId, segStr] = val.split(':');
                  const segIndex = parseInt(segStr, 10);
                  const sk = features.find(
                    (f): f is SketchFeature => f.id === sketchId && f.kind === 'sketch'
                  );
                  if (sk && sk.polygon.length >= 2) {
                    const a = sk.polygon[segIndex];
                    const b = sk.polygon[(segIndex + 1) % sk.polygon.length];
                    const deg = Math.round(
                      (Math.atan2(b.v - a.v, b.u - a.u) * 180) / Math.PI
                    );
                    onChangeDraftInsertSolid({
                      ...draftInsertSolid,
                      alignLine: { sketchId, segIndex },
                      rotationDeg: deg,
                    });
                  }
                }}
              >
                <option value="">Free Rotation</option>
                {features
                  .filter(
                    (f): f is SketchFeature =>
                      f.kind === 'sketch' && !f.suppressed && f.polygon.length >= 2
                  )
                  .flatMap((sk) =>
                    sk.polygon.map((p, idx) => {
                      const q = sk.polygon[(idx + 1) % sk.polygon.length];
                      const len = Math.hypot(q.u - p.u, q.v - p.v).toFixed(1);
                      return (
                        <option key={`${sk.id}:${idx}`} value={`${sk.id}:${idx}`}>
                          {sk.name} · Edge {idx + 1} ({len}m)
                        </option>
                      );
                    })
                  )}
              </select>
            </div>

            <div className="ft-row">
              <span className="ft-label">Rotation (°)</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  style={{ width: 85 }}
                  value={draftInsertSolid.rotationDeg}
                  onChange={(e) =>
                    onChangeDraftInsertSolid({
                      ...draftInsertSolid,
                      rotationDeg: parseFloat(e.target.value) || 0,
                    })
                  }
                />
                <input
                  type="number"
                  min={-180}
                  max={180}
                  step={1}
                  className="ft-input"
                  style={{ width: 52 }}
                  value={draftInsertSolid.rotationDeg}
                  onChange={(e) =>
                    onChangeDraftInsertSolid({
                      ...draftInsertSolid,
                      rotationDeg: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>
            </div>

            <div className="ft-row">
              <span className="ft-label">Offset U / V</span>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <input
                  type="number"
                  step={0.25}
                  className="ft-input"
                  style={{ width: 52 }}
                  value={draftInsertSolid.offsetU}
                  onChange={(e) =>
                    onChangeDraftInsertSolid({
                      ...draftInsertSolid,
                      offsetU: parseFloat(e.target.value) || 0,
                    })
                  }
                  title="Offset U (m)"
                />
                <input
                  type="number"
                  step={0.25}
                  className="ft-input"
                  style={{ width: 52 }}
                  value={draftInsertSolid.offsetV}
                  onChange={(e) =>
                    onChangeDraftInsertSolid({
                      ...draftInsertSolid,
                      offsetV: parseFloat(e.target.value) || 0,
                    })
                  }
                  title="Offset V (m)"
                />
                <button
                  type="button"
                  className="ft-icon-btn"
                  title="Center on Flat Surface (0, 0)"
                  onClick={() =>
                    onChangeDraftInsertSolid({
                      ...draftInsertSolid,
                      offsetU: 0,
                      offsetV: 0,
                    })
                  }
                >
                  ⌖
                </button>
              </div>
            </div>

            <div className="ft-row">
              <span className="ft-label">Elevation (m)</span>
              <input
                type="number"
                step={0.1}
                className="ft-input"
                style={{ width: 70 }}
                value={draftInsertSolid.elevationOffset}
                onChange={(e) =>
                  onChangeDraftInsertSolid({
                    ...draftInsertSolid,
                    elevationOffset: parseFloat(e.target.value) || 0,
                  })
                }
              />
            </div>

            <div className="ft-row" style={{ marginTop: 6 }}>
              <button
                type="button"
                className="ft-btn"
                onClick={onCancelInsertSolid}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ft-btn primary"
                onClick={onConfirmInsertSolid}
              >
                {features.some((f) => f.id === draftInsertSolid.id)
                  ? 'Update Solid'
                  : 'Insert Solid'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Scrollable Tree */}
          <div className="ft-list">
        <div className="ft-group-label">Base Reference Planes</div>
        {(['top', 'front', 'right'] as BasePlaneId[]).map((base) => {
          const ref: PlaneRef = { kind: 'base-plane', base };
          const active = isPlaneSelected(ref);
          return (
            <div
              key={base}
              className={`ft-item ${active ? 'selected' : ''}`}
              onClick={() => {
                onSelectFeature(null);
                onSelectPlaneRef(ref);
              }}
            >
              <span className="ft-item-icon plane">▭</span>
              <span className="ft-item-name">
                {base.charAt(0).toUpperCase() + base.slice(1)} Plane
              </span>
              <span className="ft-item-meta">Base</span>
            </div>
          );
        })}

        <div className="ft-group-label" style={{ marginTop: 8 }}>
          History Chain ({features.length})
          {activeFolder && (
            <span style={{ color: '#fbbf24', marginLeft: 6, textTransform: 'none' }}>
              · Target: {activeFolder.name}
            </span>
          )}
        </div>

        {features.length === 0 && folders.length === 0 ? (
          <div className="ft-empty">
            Create a <strong>Folder</strong> or <strong>Plane</strong> (e.g. Top @ Peak)
            and click <strong>Sketch</strong> to start cutting.
          </div>
        ) : (
          rootNodes.map((node) => {
            if (node.kind === 'feature') {
              return renderFeatureRow(node.feature, 0);
            }
            const folder = node.folder;
            const folderFeatures = features.filter(
              (f) => isTopLevelFeature(f) && getEffectiveFolderId(f) === folder.id
            );
            const isActiveFolder = activeFolderId === folder.id;
            return (
              <div key={folder.id} className="ft-folder-block">
                <div
                  className={`ft-item ft-folder-row ${isActiveFolder ? 'active-folder' : ''}`}
                  onClick={() => onSelectFolder(isActiveFolder ? null : folder.id)}
                  title="Click to set as active folder for new Planes/Sketches"
                >
                  <button
                    type="button"
                    className="ft-icon-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFolderCollapse(folder.id);
                    }}
                  >
                    {folder.collapsed ? (
                      <ChevronRight size={12} />
                    ) : (
                      <ChevronDown size={12} />
                    )}
                  </button>
                  <Folder size={13} color={isActiveFolder ? '#fbbf24' : '#9aa4b2'} />
                  <span className="ft-item-name">{folder.name}</span>
                  <span className="ft-item-meta">{folderFeatures.length}</span>
                  <button
                    type="button"
                    className="ft-icon-btn"
                    title="New Sketch inside this folder"
                    disabled={!selectedPlaneRef || sketchMode.active}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectFolder(folder.id);
                      onStartSketch('rectangle');
                    }}
                  >
                    <Pencil size={11} color="#fbbf24" />
                  </button>
                  <button
                    type="button"
                    className="ft-icon-btn danger"
                    title="Delete folder (keeps features)"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteFolder(folder.id);
                    }}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
                {!folder.collapsed &&
                  folderFeatures.map((f) => renderFeatureRow(f, 1))}
              </div>
            );
          })
        )}
      </div>

      {/* Selected Feature Inspector */}
      {selectedFeature && !sketchMode.active && (
        <div className="ft-inspector">
          <div className="ft-row">
            <div className="ft-subpanel-title">{selectedFeature.name}</div>
            <div className="ft-seg">
              <button
                type="button"
                className="ft-icon-btn"
                title="Move Up in History Chain"
                onClick={() => onMoveFeature(selectedFeature.id, -1)}
              >
                <ArrowUp size={12} />
              </button>
              <button
                type="button"
                className="ft-icon-btn"
                title="Move Down in History Chain"
                onClick={() => onMoveFeature(selectedFeature.id, 1)}
              >
                <ArrowDown size={12} />
              </button>
            </div>
          </div>

          {folders.length > 0 && (
            <div className="ft-row">
              <span className="ft-label">Folder</span>
              <select
                className="ft-input"
                style={{ width: 140, textAlign: 'left' }}
                value={selectedFeature.folderId ?? ''}
                onChange={(e) =>
                  onUpdateFeature(selectedFeature.id, {
                    folderId: e.target.value || undefined,
                  })
                }
              >
                <option value="">None (Root)</option>
                {folders.map((fl) => (
                  <option key={fl.id} value={fl.id}>
                    {fl.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {selectedFeature.kind === 'plane' && (
            <>
              {selectedFeature.base === 'top' && (
                <div className="ft-row">
                  <span className="ft-label">Anchor</span>
                  <div className="ft-seg">
                    <button
                      type="button"
                      className={`ft-seg-btn ${
                        selectedFeature.anchorMode === 'peak' ? 'active' : ''
                      }`}
                      onClick={() =>
                        onUpdateFeature(selectedFeature.id, {
                          anchorMode: 'peak',
                        } as Partial<PlaneFeature>)
                      }
                    >
                      Peak
                    </button>
                    <button
                      type="button"
                      className={`ft-seg-btn ${
                        selectedFeature.anchorMode === 'offset' ? 'active' : ''
                      }`}
                      onClick={() =>
                        onUpdateFeature(selectedFeature.id, {
                          anchorMode: 'offset',
                        } as Partial<PlaneFeature>)
                      }
                    >
                      Base
                    </button>
                  </div>
                </div>
              )}
              <div className="ft-row">
                <span className="ft-label">Offset (m)</span>
                <input
                  type="number"
                  step={0.5}
                  className="ft-input"
                  value={selectedFeature.offset}
                  onChange={(e) =>
                    onUpdateFeature(selectedFeature.id, {
                      offset: parseFloat(e.target.value) || 0,
                    } as Partial<PlaneFeature>)
                  }
                />
              </div>
            </>
          )}

          {selectedFeature.kind === 'sketch' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="ft-row">
                <span className="ft-label">Anchor</span>
                <select
                  className="ft-input"
                  style={{ width: 155, textAlign: 'left' }}
                  value={planeRefKey(selectedFeature.support)}
                  onChange={(e) => {
                    const opt = planeOptions.find((o) => o.key === e.target.value);
                    if (opt) {
                      onUpdateFeature(selectedFeature.id, {
                        support: opt.ref,
                      } as Partial<SketchFeature>);
                      onSelectPlaneRef(opt.ref);
                    }
                  }}
                >
                  {planeOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="ft-btn"
                style={{ justifyContent: 'center' }}
                onClick={() => onEditSketch2D(selectedFeature.id)}
              >
                <Pencil size={12} />
                <span>Edit Directly on Solid (Auto X-Ray)</span>
              </button>
              <div className="ft-row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="ft-btn primary"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => onAddExtrude((selectedFeature as SketchFeature).id, 'cut')}
                >
                  <MinusSquare size={12} />
                  <span>Cut-Extrude</span>
                </button>
                <button
                  type="button"
                  className="ft-btn"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => onAddExtrude((selectedFeature as SketchFeature).id, 'boss')}
                >
                  <Box size={12} />
                  <span>Boss-Extrude</span>
                </button>
              </div>
            </div>
          )}

          {selectedFeature.kind === 'extrude' && (
            <>
              <div className="ft-row">
                <span className="ft-label">Type</span>
                <div className="ft-seg">
                  <button
                    type="button"
                    className={`ft-seg-btn ${
                      selectedFeature.operation === 'cut' ? 'active' : ''
                    }`}
                    onClick={() =>
                      onUpdateFeature(selectedFeature.id, {
                        operation: 'cut',
                      } as Partial<ExtrudeFeature>)
                    }
                  >
                    Cut
                  </button>
                  <button
                    type="button"
                    className={`ft-seg-btn ${
                      selectedFeature.operation === 'boss' ? 'active' : ''
                    }`}
                    onClick={() =>
                      onUpdateFeature(selectedFeature.id, {
                        operation: 'boss',
                      } as Partial<ExtrudeFeature>)
                    }
                  >
                    Boss
                  </button>
                </div>
              </div>
              <div className="ft-row">
                <span className="ft-label">Direction</span>
                <div className="ft-seg">
                  <button
                    type="button"
                    className={`ft-seg-btn ${
                      selectedFeature.direction === 'reverse' ? 'active' : ''
                    }`}
                    onClick={() =>
                      onUpdateFeature(selectedFeature.id, {
                        direction: 'reverse',
                      } as Partial<ExtrudeFeature>)
                    }
                  >
                    Reverse (↓)
                  </button>
                  <button
                    type="button"
                    className={`ft-seg-btn ${
                      selectedFeature.direction === 'normal' ? 'active' : ''
                    }`}
                    onClick={() =>
                      onUpdateFeature(selectedFeature.id, {
                        direction: 'normal',
                      } as Partial<ExtrudeFeature>)
                    }
                  >
                    Normal (↑)
                  </button>
                </div>
              </div>
              <div className="ft-row">
                <span className="ft-label">Depth (m)</span>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  className="ft-input"
                  value={selectedFeature.depth}
                  onChange={(e) =>
                    onUpdateFeature(selectedFeature.id, {
                      depth: Math.max(0.2, parseFloat(e.target.value) || 0.5),
                    } as Partial<ExtrudeFeature>)
                  }
                />
              </div>

              {selectedFeature.operation === 'boss' && (
                <>
                  <div className="ft-row">
                    <span className="ft-label">Roof</span>
                    <div className="ft-seg">
                      <button
                        type="button"
                        className={`ft-seg-btn ${
                          selectedFeature.roof?.enabled ? 'active' : ''
                        }`}
                        onClick={() => {
                          const cur: RoofConfig = selectedFeature.roof ?? {
                            enabled: false,
                            visible: true,
                            style: 'flat',
                            overhang: 0.6,
                            thickness: 0.25,
                            pitchDeg: 10,
                          };
                          onUpdateFeature(selectedFeature.id, {
                            roof: { ...cur, enabled: !cur.enabled },
                          } as Partial<ExtrudeFeature>);
                        }}
                      >
                        {selectedFeature.roof?.enabled ? 'ON' : 'OFF'}
                      </button>
                      {selectedFeature.roof?.enabled && (
                        <button
                          type="button"
                          className="ft-icon-btn"
                          title="Show/Hide Roof"
                          onClick={() =>
                            onUpdateFeature(selectedFeature.id, {
                              roof: {
                                ...selectedFeature.roof!,
                                visible:
                                  selectedFeature.roof?.visible === false
                                    ? true
                                    : false,
                              },
                            } as Partial<ExtrudeFeature>)
                          }
                        >
                          {selectedFeature.roof?.visible === false ? (
                            <EyeOff size={12} />
                          ) : (
                            <Eye size={12} color="#38bdf8" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  {selectedFeature.roof?.enabled && (
                    <>
                      <div className="ft-row">
                        <span className="ft-label">Roof Style</span>
                        <div className="ft-seg">
                          {(['flat', 'shed'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              className={`ft-seg-btn ${
                                selectedFeature.roof?.style === st ? 'active' : ''
                              }`}
                              onClick={() =>
                                onUpdateFeature(selectedFeature.id, {
                                  roof: { ...selectedFeature.roof!, style: st },
                                } as Partial<ExtrudeFeature>)
                              }
                            >
                              {st === 'flat' ? 'Flat' : 'Shed'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="ft-row">
                        <span className="ft-label">Overhang (m)</span>
                        <input
                          type="number"
                          min={0}
                          max={3}
                          step={0.1}
                          className="ft-input"
                          value={selectedFeature.roof.overhang}
                          onChange={(e) =>
                            onUpdateFeature(selectedFeature.id, {
                              roof: {
                                ...selectedFeature.roof!,
                                overhang: Math.max(
                                  0,
                                  parseFloat(e.target.value) || 0
                                ),
                              },
                            } as Partial<ExtrudeFeature>)
                          }
                        />
                      </div>
                      {selectedFeature.roof.style === 'shed' && (
                        <div className="ft-row">
                          <span className="ft-label">Pitch (°)</span>
                          <input
                            type="number"
                            min={1}
                            max={45}
                            step={1}
                            className="ft-input"
                            value={selectedFeature.roof.pitchDeg}
                            onChange={(e) =>
                              onUpdateFeature(selectedFeature.id, {
                                roof: {
                                  ...selectedFeature.roof!,
                                  pitchDeg: parseFloat(e.target.value) || 10,
                                },
                              } as Partial<ExtrudeFeature>)
                            }
                          />
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
        </>
      )}
    </aside>
  );
};
