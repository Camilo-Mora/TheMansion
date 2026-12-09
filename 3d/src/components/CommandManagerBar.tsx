import React, { useState } from 'react';
import {
  Box,
  Check,
  ChevronDown,
  Layers,
  Pencil,
  Scissors,
  Square,
  X,
} from 'lucide-react';
import type {
  BasePlaneId,
  CadFeature,
  ExtrudeFeature,
  PlaneFeature,
  PlaneRef,
  SketchFeature,
} from '../types/cad';
import { planeRefKey } from '../engine/cadPlanes';

export type SketchDrawTool = 'rectangle' | 'polygon' | 'wall';

interface CommandManagerBarProps {
  features: CadFeature[];
  selectedPlaneRef: PlaneRef | null;
  selectedFeatureId: string | null;
  sketchMode: {
    active: boolean;
    drawTool: SketchDrawTool;
    wallThickness: number;
    pointsCount: number;
  };
  peakElevASL: number;
  baseElevASL: number;
  onSelectPlaneRef: (ref: PlaneRef) => void;
  onAddPlane: (base: BasePlaneId, anchorMode: 'offset' | 'peak', offset: number) => void;
  onStartSketch: (drawTool: SketchDrawTool) => void;
  onFinishSketch: () => void;
  onCancelSketch: () => void;
  onSetDrawTool: (tool: SketchDrawTool) => void;
  onSetWallThickness: (thickness: number) => void;
  onAddExtrude: (sketchId: string, operation: 'cut' | 'boss') => void;
  onOpenPartStudio: () => void;
}

export const CommandManagerBar: React.FC<CommandManagerBarProps> = ({
  features,
  selectedPlaneRef,
  selectedFeatureId,
  sketchMode,
  peakElevASL,
  baseElevASL,
  onSelectPlaneRef,
  onAddPlane,
  onStartSketch,
  onFinishSketch,
  onCancelSketch,
  onSetDrawTool,
  onSetWallThickness,
  onAddExtrude,
  onOpenPartStudio,
}) => {
  const [openMenu, setOpenMenu] = useState<'plane' | 'feature' | null>(null);
  const [newPlaneBase, setNewPlaneBase] = useState<BasePlaneId>('top');
  const [newPlaneAnchor, setNewPlaneAnchor] = useState<'peak' | 'offset'>('peak');
  const [newPlaneOffset, setNewPlaneOffset] = useState<number>(0);

  const selectedSketch = features.find(
    (f): f is SketchFeature => f.id === selectedFeatureId && f.kind === 'sketch'
  );
  const allSketches = features.filter(
    (f): f is SketchFeature => f.kind === 'sketch' && !f.suppressed
  );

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
        return { key: planeRefKey(ref), label: `${ex.name} (Flat Face)`, ref };
      }),
  ];

  const handleCreatePlane = () => {
    onAddPlane(
      newPlaneBase,
      newPlaneBase === 'top' ? newPlaneAnchor : 'offset',
      newPlaneOffset
    );
    setOpenMenu(null);
  };

  const handleFeatureClick = (op: 'boss' | 'cut') => {
    if (!selectedSketch) return;
    onAddExtrude(selectedSketch.id, op);
    setOpenMenu(null);
  };

  return (
    <div className="cmd-manager-wrap">
      <div className="cmd-manager-bar">
        <div className="cmd-brand">
          <span className="brand-dot" />
          <span className="brand-title">StrataPlan</span>
        </div>

        <div className="cmd-divider" />

        {/* 1. Plane Button */}
        <button
          type="button"
          className={`cmd-btn ${openMenu === 'plane' ? 'active' : ''}`}
          disabled={sketchMode.active}
          onClick={() => setOpenMenu((m) => (m === 'plane' ? null : 'plane'))}
        >
          <Layers size={15} />
          <span>Plane</span>
          <ChevronDown size={12} />
        </button>

        {/* 2. Sketch Button */}
        {!sketchMode.active ? (
          <button
            type="button"
            className="cmd-btn"
            onClick={() => {
              setOpenMenu(null);
              onStartSketch('rectangle');
            }}
          >
            <Pencil size={15} />
            <span>Sketch</span>
          </button>
        ) : (
          <div className="cmd-sketch-inline">
            <span className="cmd-sketch-badge">Sketching</span>
            <select
              className="ft-input"
              style={{ width: 170, textAlign: 'left' }}
              value={selectedPlaneRef ? planeRefKey(selectedPlaneRef) : 'base:top'}
              onChange={(e) => {
                const opt = planeOptions.find((o) => o.key === e.target.value);
                if (opt) onSelectPlaneRef(opt.ref);
              }}
              title="Select Plane or Flat Surface"
            >
              {planeOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="ft-seg">
              <button
                type="button"
                className={`ft-seg-btn ${sketchMode.drawTool === 'wall' ? 'active' : ''}`}
                onClick={() => onSetDrawTool('wall')}
                title="Draw Walls (click points, close loop to fill)"
              >
                Wall
              </button>
              <button
                type="button"
                className={`ft-seg-btn ${sketchMode.drawTool === 'rectangle' ? 'active' : ''}`}
                onClick={() => onSetDrawTool('rectangle')}
                title="Rectangle (2 corners)"
              >
                <Square size={11} style={{ marginRight: 4 }} />
                Rect
              </button>
              <button
                type="button"
                className={`ft-seg-btn ${sketchMode.drawTool === 'polygon' ? 'active' : ''}`}
                onClick={() => onSetDrawTool('polygon')}
                title="Polygon (multi-click)"
              >
                <Pencil size={11} style={{ marginRight: 4 }} />
                Poly
              </button>
            </div>

            <button
              type="button"
              className="cmd-tick-btn confirm"
              onClick={onFinishSketch}
              disabled={sketchMode.pointsCount < 3}
              title={
                sketchMode.pointsCount < 3
                  ? 'Place at least 3 points on the plane to finish'
                  : 'Close & Save Sketch'
              }
            >
              <Check size={15} />
            </button>
            <button
              type="button"
              className="cmd-tick-btn cancel"
              onClick={onCancelSketch}
              title="Cancel Sketch"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* 3. Feature Button (Boss / Cut) */}
        <button
          type="button"
          className={`cmd-btn ${openMenu === 'feature' ? 'active' : ''}`}
          disabled={sketchMode.active}
          onClick={() => setOpenMenu((m) => (m === 'feature' ? null : 'feature'))}
        >
          <Box size={15} />
          <span>Feature</span>
          <ChevronDown size={12} />
        </button>

        <div className="cmd-divider" />

        {/* 4. Part Studio Button */}
        <button
          type="button"
          className="cmd-btn"
          style={{
            background: 'rgba(56, 189, 248, 0.14)',
            borderColor: 'rgba(56, 189, 248, 0.35)',
            color: '#7dd3fc',
          }}
          disabled={sketchMode.active}
          onClick={onOpenPartStudio}
          title="Open isolated 2D/3D Part Studio"
        >
          <Square size={14} />
          <span>Part Studio</span>
        </button>
      </div>

      {/* Wall Thickness Popover when Draw Wall is active */}
      {sketchMode.active && sketchMode.drawTool === 'wall' && (
        <div className="cmd-popover" style={{ width: 250 }}>
          <div className="ft-subpanel-title">Draw Wall Settings</div>
          <div className="ft-row">
            <span className="ft-label">Wall Thickness (m)</span>
            <input
              type="number"
              min={0.05}
              max={2.0}
              step={0.05}
              className="ft-input"
              value={sketchMode.wallThickness}
              onChange={(e) =>
                onSetWallThickness(
                  Math.max(0.05, parseFloat(e.target.value) || 0.25)
                )
              }
            />
          </div>
          <div className="ft-hint">
            Click points on the plane to draw walls. Click the first point (or ✓) to close &amp; fill.
          </div>
        </div>
      )}

      {/* Plane Creation Popover */}
      {openMenu === 'plane' && (
        <div className="cmd-popover">
          <div className="ft-subpanel-title">Create Reference Plane</div>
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
              onClick={() => setOpenMenu(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="ft-btn primary"
              onClick={handleCreatePlane}
            >
              <Check size={12} />
              <span>Create Plane</span>
            </button>
          </div>
        </div>
      )}

      {/* Feature (Boss / Cut) Popover */}
      {openMenu === 'feature' && (
        <div className="cmd-popover">
          <div className="ft-subpanel-title">Extrude Feature</div>
          {!selectedSketch ? (
            <div className="ft-hint">
              {allSketches.length === 0
                ? 'Create a Sketch first, then select it to Boss or Cut.'
                : 'Select a Sketch in the Feature Tree first to enable Boss or Cut.'}
            </div>
          ) : (
            <div className="ft-hint" style={{ color: '#7dd3fc' }}>
              Active Sketch: <strong>{selectedSketch.name}</strong>
            </div>
          )}
          <div className="ft-row" style={{ gap: 8 }}>
            <button
              type="button"
              className="ft-btn"
              style={{ flex: 1, justifyContent: 'center', padding: '7px 10px' }}
              disabled={!selectedSketch}
              onClick={() => handleFeatureClick('boss')}
            >
              <Box size={14} color="#60a5fa" />
              <span>Boss</span>
            </button>
            <button
              type="button"
              className="ft-btn primary"
              style={{ flex: 1, justifyContent: 'center', padding: '7px 10px' }}
              disabled={!selectedSketch}
              onClick={() => handleFeatureClick('cut')}
            >
              <Scissors size={14} color="#fbbf24" />
              <span>Cut</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
