import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Lock,
  Mountain,
  Scissors,
  Sun,
  Unlock,
} from 'lucide-react';
import type {
  CameraPreset,
  DisplayMode,
  SectionCutSettings,
  SunSettings,
  ViewLockMode,
} from '../types/terrain';

type DockTab = 'mountain' | 'sun';

// La Buitrera, Cali latitude (~3.4° N) solar position calculator
const SITE_LAT_RAD = (3.4 * Math.PI) / 180;

function computeSolarPosition(
  hour: number,
  declinationDeg: number
): { azimuth: number; altitude: number } {
  const dec = (declinationDeg * Math.PI) / 180;
  const ha = ((hour - 12) * 15 * Math.PI) / 180; // solar hour angle: negative AM (East), positive PM (West)
  const sinAlt =
    Math.sin(SITE_LAT_RAD) * Math.sin(dec) +
    Math.cos(SITE_LAT_RAD) * Math.cos(dec) * Math.cos(ha);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const cosAlt = Math.max(1e-4, Math.cos(altRad));
  const cosAz =
    (Math.sin(dec) - Math.sin(SITE_LAT_RAD) * Math.sin(altRad)) /
    (Math.cos(SITE_LAT_RAD) * cosAlt);
  let azDeg =
    (Math.acos(Math.max(-1, Math.min(1, cosAz))) * 180) / Math.PI;
  if (hour > 12) {
    azDeg = 360 - azDeg; // Afternoon -> West (180°..360°)
  }
  const altDeg = Math.max(3, Math.min(89, (altRad * 180) / Math.PI));
  return { azimuth: Math.round(azDeg), altitude: Math.round(altDeg) };
}

function formatHour(h: number): string {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mm.toString().padStart(2, '0')} ${suffix}`;
}

interface BottomDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  displayMode: DisplayMode;
  onChangeDisplayMode: (m: DisplayMode) => void;
  showContours: boolean;
  onToggleContours: () => void;
  sectionCut: SectionCutSettings;
  onChangeSectionCut: (s: SectionCutSettings) => void;
  siteWidth: number;
  sun: SunSettings;
  onChangeSun: (s: SunSettings) => void;
  onSelectCamera: (c: CameraPreset) => void;
  viewLock: ViewLockMode;
  onChangeViewLock: (mode: ViewLockMode) => void;
  onResetRoll: () => void;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  collapsed,
  onToggleCollapse,
  displayMode,
  onChangeDisplayMode,
  showContours,
  onToggleContours,
  sectionCut,
  onChangeSectionCut,
  siteWidth,
  sun,
  onChangeSun,
  onSelectCamera,
  viewLock,
  onChangeViewLock,
  onResetRoll,
}) => {
  const [activeTab, setActiveTab] = useState<DockTab>('mountain');
  const [solarHour, setSolarHour] = useState<number>(15.5); // 3:30 PM afternoon sun by default
  const [seasonDeclination, setSeasonDeclination] = useState<number>(0); // 0° Equinox, +23.4° Jun, -23.4° Dec

  const applySolarTime = (hour: number, decDeg: number) => {
    setSolarHour(hour);
    setSeasonDeclination(decDeg);
    onChangeSun(computeSolarPosition(hour, decDeg));
  };

  return (
    <div className="dock-wrapper">
      <button
        type="button"
        className="dock-collapse-pill"
        onClick={onToggleCollapse}
        title="Toggle Controls (H)"
      >
        {collapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        <span>{collapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}</span>
      </button>

      {!collapsed && (
        <div className="bottom-dock">
          {/* Tab Bar */}
          <div className="dock-tabs">
            <button
              type="button"
              className={`dock-tab ${activeTab === 'mountain' ? 'active' : ''}`}
              onClick={() => setActiveTab('mountain')}
            >
              <Mountain size={14} />
              <span>Mountain Solid</span>
            </button>

            <button
              type="button"
              className={`dock-tab ${activeTab === 'sun' ? 'active' : ''}`}
              onClick={() => setActiveTab('sun')}
            >
              <Sun size={14} />
              <span>Sun &amp; Camera</span>
            </button>

            <div className="dock-tabs-spacer" />

            <span className="dock-step-pill">Phase 1 · Walls, Openings &amp; Roofs</span>
          </div>

          {/* Tab Body */}
          {activeTab === 'mountain' ? (
            <div className="dock-body dock-grid-mountain">
              {/* Display Mode & Contours */}
              <div className="dock-section">
                <div className="dock-section-label">Display &amp; Contours</div>
                <div className="btn-group-wrap">
                  {(
                    [
                      ['solid', 'Solid Rock'],
                      ['xray', 'X-Ray Embed'],
                      ['maquette', 'Maquette'],
                    ] as Array<[DisplayMode, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`ctrl-btn ${displayMode === id ? 'active' : ''}`}
                      onClick={() => onChangeDisplayMode(id)}
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`ctrl-btn ${showContours ? 'active' : ''}`}
                    onClick={onToggleContours}
                  >
                    1m / 4m Contours
                  </button>
                </div>
              </div>

              {/* X-Axis Section Cut */}
              <div className="dock-section">
                <div className="dock-section-header">
                  <span className="dock-section-label">
                    <Scissors size={12} style={{ marginRight: 5 }} />
                    Section Cut (X-Axis)
                  </span>
                  <button
                    type="button"
                    className={`mini-toggle ${sectionCut.enabled ? 'on' : ''}`}
                    onClick={() =>
                      onChangeSectionCut({
                        ...sectionCut,
                        enabled: !sectionCut.enabled,
                      })
                    }
                  >
                    {sectionCut.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="slider-row">
                  <span className="slider-name">Slice X</span>
                  <input
                    type="range"
                    min={-Math.floor(siteWidth / 2)}
                    max={Math.floor(siteWidth / 2)}
                    step={0.5}
                    disabled={!sectionCut.enabled}
                    value={sectionCut.xOffset}
                    onChange={(e) =>
                      onChangeSectionCut({
                        ...sectionCut,
                        xOffset: parseFloat(e.target.value),
                      })
                    }
                  />
                  <span className="slider-val">{sectionCut.xOffset.toFixed(1)}m</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="dock-body dock-grid-sun">
              {/* Camera Views & Axis Freeze */}
              <div className="dock-section">
                <div className="dock-section-label">Camera Views</div>
                <div className="btn-group-wrap">
                  {(
                    [
                      ['isometric', 'Isometric'],
                      ['top', 'Top Plan'],
                      ['front', 'Cliff Front'],
                      ['side', 'Side Section'],
                    ] as Array<[CameraPreset, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className="ctrl-btn"
                      onClick={() => onSelectCamera(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="dock-section-label" style={{ marginTop: 4 }}>
                  {viewLock === 'free' ? (
                    <Unlock size={11} style={{ marginRight: 5 }} />
                  ) : (
                    <Lock size={11} style={{ marginRight: 5, color: '#fbbf24' }} />
                  )}
                  Freeze Axis View (2D Draw Lock)
                </div>
                <div className="btn-group-wrap">
                  {(
                    [
                      ['free', 'Free 3D'],
                      ['top', 'Freeze Top (Y)'],
                      ['front', 'Freeze Front (Z)'],
                      ['right', 'Freeze Right (X)'],
                    ] as Array<[ViewLockMode, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`ctrl-btn ${viewLock === id ? 'active' : ''}`}
                      onClick={() => onChangeViewLock(id)}
                    >
                      {label}
                    </button>
                  ))}
                  {viewLock !== 'free' && (
                    <button
                      type="button"
                      className="ctrl-btn"
                      onClick={onResetRoll}
                      title="Reset 2D spin back to 0°"
                    >
                      Reset 0°
                    </button>
                  )}
                </div>
                {viewLock !== 'free' && (
                  <div style={{ fontSize: 11, color: '#8b949e' }}>
                    Left-drag: 2D Pan · Right-drag (or Alt+Drag): 2D Spin · Scroll: Zoom
                  </div>
                )}
              </div>

              {/* Real Solar Path (East -> West for La Buitrera 3.4° N) */}
              <div className="dock-section">
                <div className="dock-section-label">
                  Solar Path (East → West · 3.4° N)
                </div>
                <div className="slider-row">
                  <span className="slider-name">Time of Day</span>
                  <input
                    type="range"
                    min={6.25}
                    max={17.75}
                    step={0.25}
                    value={solarHour}
                    onChange={(e) =>
                      applySolarTime(
                        parseFloat(e.target.value),
                        seasonDeclination
                      )
                    }
                  />
                  <span className="slider-val" style={{ minWidth: 64 }}>
                    {formatHour(solarHour)}
                  </span>
                </div>
                <div className="slider-row">
                  <span className="slider-name">Season</span>
                  <div className="cam-grid" style={{ flex: 1 }}>
                    {(
                      [
                        ['Jun (N)', 23.4],
                        ['Equinox', 0],
                        ['Dec (S)', -23.4],
                      ] as Array<[string, number]>
                    ).map(([label, dec]) => (
                      <button
                        key={label}
                        type="button"
                        className={`cam-btn ${
                          seasonDeclination === dec ? 'active' : ''
                        }`}
                        onClick={() => applySolarTime(solarHour, dec)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: '#94a3b8',
                    marginTop: 2,
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>
                    Azimuth: {Math.round(sun.azimuth)}°{' '}
                    {sun.azimuth < 180 ? '(East)' : '(West)'}
                  </span>
                  <span>Altitude: {Math.round(sun.altitude)}°</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
