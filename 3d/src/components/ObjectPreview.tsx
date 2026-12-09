import React from 'react';
import type {
  CustomObjectBlueprint,
  PartObjectKind,
} from '../types/partStudio';
import { evalDimTerm } from '../engine/aiObjectBuilder';

interface ObjectPreviewProps {
  kind: PartObjectKind;
  mode: '2d' | '3d';
  blueprint?: CustomObjectBlueprint;
}

export const ObjectPreview: React.FC<ObjectPreviewProps> = ({
  kind,
  mode,
  blueprint,
}) => {
  if (blueprint) {
    if (mode === '2d') {
      return (
        <svg viewBox="-32 -24 64 48" className="ps-obj-thumb">
          {renderBlueprint2D(blueprint, 46, 36)}
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 64 48" className="ps-obj-thumb">
        {renderBlueprint3DIso(blueprint)}
      </svg>
    );
  }
  if (mode === '2d') {
    return (
      <svg viewBox="-32 -24 64 48" className="ps-obj-thumb">
        {render2DSymbol(kind)}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 48" className="ps-obj-thumb">
      {render3DIso(kind)}
    </svg>
  );
};

export function renderBlueprint2D(
  bp: CustomObjectBlueprint,
  wPx: number,
  dPx: number,
  strokeOverride?: string
): React.ReactNode {
  if (!bp.symbols2D || bp.symbols2D.length === 0) {
    return (
      <rect
        x={-wPx / 2}
        y={-dPx / 2}
        width={wPx}
        height={dPx}
        rx={2}
        fill="rgba(148, 163, 184, 0.25)"
        stroke={strokeOverride ?? '#cbd5e1'}
        strokeWidth={1.3}
      />
    );
  }
  const minSide = Math.min(wPx, dPx);
  return bp.symbols2D.map((sym, idx) => {
    const stroke = strokeOverride ?? sym.stroke ?? '#cbd5e1';
    const fill = sym.fill ?? '#94a3b8';
    const op = sym.opacity ?? 0.55;
    if (sym.shape === 'circle') {
      return (
        <circle
          key={idx}
          cx={(sym.x ?? 0) * wPx}
          cy={(sym.y ?? 0) * dPx}
          r={Math.max(1.5, (sym.r ?? 0.35) * minSide)}
          fill={fill}
          fillOpacity={op}
          stroke={stroke}
          strokeWidth={1.1}
        />
      );
    }
    if (sym.shape === 'line') {
      return (
        <line
          key={idx}
          x1={(sym.x1 ?? -0.4) * wPx}
          y1={(sym.y1 ?? 0) * dPx}
          x2={(sym.x2 ?? 0.4) * wPx}
          y2={(sym.y2 ?? 0) * dPx}
          stroke={stroke}
          strokeWidth={1.1}
        />
      );
    }
    const rw = (sym.w ?? 0.9) * wPx;
    const rh = (sym.h ?? 0.9) * dPx;
    return (
      <rect
        key={idx}
        x={(sym.x ?? 0) * wPx - rw * 0.5}
        y={(sym.y ?? 0) * dPx - rh * 0.5}
        width={rw}
        height={rh}
        rx={2}
        fill={fill}
        fillOpacity={op}
        stroke={stroke}
        strokeWidth={1.1}
      />
    );
  });
}

function renderBlueprint3DIso(bp: CustomObjectBlueprint): React.ReactNode {
  const maxDim = Math.max(bp.w, bp.d, bp.h, 0.5);
  const scale = 26 / maxDim;
  const sorted = [...bp.parts].sort(
    (a, b) => evalDimTerm(a.y, bp.h) - evalDimTerm(b.y, bp.h)
  );
  return sorted.slice(0, 14).map((p, idx) => {
    const pw = Math.max(2, evalDimTerm(p.w, bp.w) * scale);
    const pd = Math.max(2, evalDimTerm(p.d, bp.d) * scale);
    const ph = Math.max(2, evalDimTerm(p.h, bp.h) * scale);
    const px = evalDimTerm(p.x, bp.w) * scale;
    const py = evalDimTerm(p.y, bp.h) * scale;
    const pz = evalDimTerm(p.z, bp.d) * scale;
    // Project center into iso screen space
    const sx = 32 + (px - pz) * 0.5;
    const sy = 40 - py + ph * 0.5 + (px + pz) * 0.25;
    return (
      <React.Fragment key={idx}>
        {isoBox(sx, sy, pw, pd, ph, p.color, p.color, p.color)}
      </React.Fragment>
    );
  });
}

function render2DSymbol(kind: PartObjectKind): React.ReactNode {
  const stroke = '#cbd5e1';
  const detail = '#94a3b8';
  switch (kind) {
    case 'Sofa':
      return (
        <>
          <rect x={-26} y={-11} width={52} height={22} rx={2.5} fill="#a67c52" fillOpacity={0.45} stroke={stroke} strokeWidth={1.2} />
          <rect x={-22} y={-9} width={44} height={5} rx={1.5} fill="#64748b" fillOpacity={0.55} stroke={detail} strokeWidth={0.8} />
          {[-14, 0, 14].map((x) => (
            <rect key={x} x={x - 6.5} y={-3} width={13} height={11} rx={1.5} fill="#64748b" fillOpacity={0.45} stroke={detail} strokeWidth={0.8} />
          ))}
        </>
      );
    case 'Armchair':
      return (
        <>
          <rect x={-12} y={-11} width={24} height={22} rx={2.5} fill="#a67c52" fillOpacity={0.45} stroke={stroke} strokeWidth={1.2} />
          <rect x={-9} y={-9} width={18} height={5} rx={1.5} fill="#64748b" fillOpacity={0.55} stroke={detail} strokeWidth={0.8} />
          <rect x={-8} y={-3} width={16} height={11} rx={1.5} fill="#64748b" fillOpacity={0.45} stroke={detail} strokeWidth={0.8} />
        </>
      );
    case 'CoffeeTable':
      return (
        <>
          <rect x={-20} y={-11} width={40} height={22} rx={2} fill="#c89d6c" fillOpacity={0.5} stroke={stroke} strokeWidth={1.2} />
          <rect x={-16} y={-8} width={32} height={16} rx={1} fill="none" stroke={detail} strokeWidth={0.8} strokeDasharray="3 2" />
        </>
      );
    case 'Bed':
      return (
        <>
          <rect x={-17} y={-19} width={34} height={38} rx={2.5} fill="#334155" fillOpacity={0.5} stroke={stroke} strokeWidth={1.2} />
          <rect x={-17} y={-19} width={34} height={3.5} fill="#78583c" />
          <rect x={-14} y={-14} width={12} height={6} rx={1.5} fill="#e2e8f0" fillOpacity={0.65} />
          <rect x={2} y={-14} width={12} height={6} rx={1.5} fill="#e2e8f0" fillOpacity={0.65} />
          <rect x={-15.5} y={-4} width={31} height={21} rx={1.5} fill="#4d7c0f" fillOpacity={0.55} stroke={detail} strokeWidth={0.8} />
        </>
      );
    case 'Wardrobe':
      return (
        <>
          <rect x={-22} y={-9} width={44} height={18} rx={1.5} fill="#8b6946" fillOpacity={0.55} stroke={stroke} strokeWidth={1.2} />
          <line x1={-20} y1={6} x2={20} y2={6} stroke={detail} strokeWidth={1} />
          <line x1={0} y1={-8} x2={0} y2={6} stroke={detail} strokeWidth={0.9} />
        </>
      );
    case 'Island':
      return (
        <>
          <rect x={-26} y={-11} width={52} height={22} rx={2} fill="#64748b" fillOpacity={0.55} stroke={stroke} strokeWidth={1.2} />
          <rect x={-23} y={-8} width={46} height={16} rx={1} fill="none" stroke={detail} strokeWidth={0.8} />
        </>
      );
    case 'SinkCounter':
      return (
        <>
          <rect x={-22} y={-10} width={44} height={20} rx={2} fill="#64748b" fillOpacity={0.5} stroke={stroke} strokeWidth={1.2} />
          <rect x={-14} y={-6} width={28} height={12} rx={2} fill="#0f172a" fillOpacity={0.55} stroke={detail} strokeWidth={1} />
          <circle cx={0} cy={-2} r={2} fill={stroke} />
        </>
      );
    case 'Stove':
      return (
        <>
          <rect x={-15} y={-11} width={30} height={22} rx={2} fill="#334155" fillOpacity={0.7} stroke={stroke} strokeWidth={1.2} />
          {[[-7, -5], [7, -5], [-7, 5], [7, 5]].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r={3.6} fill="#0f172a" stroke={detail} strokeWidth={1.1} />
          ))}
        </>
      );
    case 'Freezer':
      return (
        <>
          <rect x={-14} y={-12} width={28} height={24} rx={2} fill="#cbd5e1" fillOpacity={0.4} stroke={stroke} strokeWidth={1.2} />
          <line x1={-6} y1={0} x2={6} y2={0} stroke={stroke} strokeWidth={1} />
          <line x1={0} y1={-6} x2={0} y2={6} stroke={stroke} strokeWidth={1} />
          <line x1={-4} y1={-4} x2={4} y2={4} stroke={detail} strokeWidth={0.9} />
          <line x1={-4} y1={4} x2={4} y2={-4} stroke={detail} strokeWidth={0.9} />
        </>
      );
    case 'Toilet':
      return (
        <>
          <rect x={-9} y={-14} width={18} height={7} rx={1.5} fill="#e2e8f0" fillOpacity={0.55} stroke={stroke} strokeWidth={1.1} />
          <ellipse cx={0} cy={4} rx={8} ry={10} fill="#e2e8f0" fillOpacity={0.45} stroke={stroke} strokeWidth={1.1} />
          <ellipse cx={0} cy={4} rx={4.2} ry={5.5} fill="#0f172a" fillOpacity={0.45} stroke={detail} strokeWidth={0.8} />
        </>
      );
    case 'Vanity':
      return (
        <>
          <rect x={-16} y={-10} width={32} height={20} rx={2} fill="#a67c52" fillOpacity={0.5} stroke={stroke} strokeWidth={1.2} />
          <rect x={-10} y={-6} width={20} height={12} rx={2} fill="#e2e8f0" fillOpacity={0.45} stroke={detail} strokeWidth={1} />
          <circle cx={0} cy={0} r={1.8} fill={stroke} />
        </>
      );
    case 'Shower':
      return (
        <>
          <rect x={-15} y={-15} width={30} height={30} rx={2} fill="rgba(125,211,252,0.18)" stroke={stroke} strokeWidth={1.2} />
          <line x1={-15} y1={-15} x2={15} y2={15} stroke={detail} strokeWidth={0.8} strokeDasharray="3 2" />
          <line x1={15} y1={-15} x2={-15} y2={15} stroke={detail} strokeWidth={0.8} strokeDasharray="3 2" />
          <circle cx={0} cy={0} r={2.2} fill={stroke} />
        </>
      );
    case 'Lounger':
      return (
        <>
          <rect x={-10} y={-19} width={20} height={38} rx={2.5} fill="#d6cbb8" fillOpacity={0.45} stroke={stroke} strokeWidth={1.2} />
          <rect x={-8} y={-16} width={16} height={9} rx={1.5} fill="#94a3b8" fillOpacity={0.45} stroke={detail} strokeWidth={0.8} />
          <line x1={-8.5} y1={-4} x2={8.5} y2={-4} stroke={detail} strokeWidth={0.9} />
        </>
      );
    case 'FirePit':
      return (
        <>
          <circle cx={0} cy={0} r={16} fill="#475569" fillOpacity={0.65} stroke={stroke} strokeWidth={1.3} />
          <circle cx={0} cy={0} r={10.5} fill="#1e293b" stroke={detail} strokeWidth={0.9} />
          <circle cx={0} cy={0} r={4.5} fill="#f97316" fillOpacity={0.8} />
        </>
      );
    case 'Plant':
      return (
        <>
          <circle cx={0} cy={0} r={15} fill="#22c55e" fillOpacity={0.32} stroke="#4ade80" strokeWidth={1.2} />
          <circle cx={-4} cy={-3} r={7} fill="#16a34a" fillOpacity={0.45} />
          <circle cx={4} cy={3} r={6} fill="#15803d" fillOpacity={0.45} />
        </>
      );
    case 'LinearTruss':
      return (
        <>
          <rect x={-24} y={-5} width={48} height={10} rx={1} fill="#334155" fillOpacity={0.5} stroke="#94a3b8" strokeWidth={1.2} />
          <polyline points="-24,4 -16,-4 -8,4 0,-4 8,4 16,-4 24,4" fill="none" stroke="#cbd5e1" strokeWidth={1.1} />
        </>
      );
    case 'WoodBeam':
      return (
        <>
          <rect x={-24} y={-4} width={48} height={8} rx={1} fill="#78350f" fillOpacity={0.6} stroke="#d97706" strokeWidth={1.2} />
          <line x1={-22} y1={0} x2={22} y2={0} stroke="#f59e0b" strokeOpacity={0.5} strokeWidth={0.8} />
        </>
      );
    case 'WoodBoard':
      return (
        <>
          <rect x={-24} y={-5} width={48} height={10} rx={1} fill="#b45309" fillOpacity={0.45} stroke="#fbbf24" strokeWidth={1.1} />
        </>
      );
    case 'RoofSlab':
      return (
        <>
          <rect x={-22} y={-14} width={44} height={28} rx={2} fill="#334155" fillOpacity={0.45} stroke="#94a3b8" strokeWidth={1.4} />
          <rect x={-18} y={-10} width={36} height={20} rx={1} fill="none" stroke="#64748b" strokeDasharray="3 2" strokeWidth={0.9} />
        </>
      );
  }
}

function isoBox(
  cx: number,
  cy: number,
  w: number,
  d: number,
  h: number,
  topCol: string,
  leftCol: string,
  rightCol: string,
  stroke = 'rgba(255,255,255,0.22)'
): React.ReactNode {
  const dx = w * 0.5;
  const dy = w * 0.28;
  const ex = d * 0.5;
  const ey = d * 0.28;
  // Top face center at (cx, cy - h)
  const t0 = `${cx},${cy - h - dy - ey}`;
  const t1 = `${cx + dx},${cy - h - dy + ey}`;
  const t2 = `${cx + dx - ex},${cy - h + dy + ey}`;
  const t3 = `${cx - ex},${cy - h + dy - ey}`;

  const b1 = `${cx + dx},${cy - dy + ey}`;
  const b2 = `${cx + dx - ex},${cy + dy + ey}`;
  const b3 = `${cx - ex},${cy + dy - ey}`;

  return (
    <>
      <polygon points={`${t0} ${t1} ${t2} ${t3}`} fill={topCol} stroke={stroke} strokeWidth={0.7} />
      <polygon points={`${t3} ${t2} ${b2} ${b3}`} fill={leftCol} stroke={stroke} strokeWidth={0.7} />
      <polygon points={`${t2} ${t1} ${b1} ${b2}`} fill={rightCol} stroke={stroke} strokeWidth={0.7} />
    </>
  );
}

function render3DIso(kind: PartObjectKind): React.ReactNode {
  switch (kind) {
    case 'Sofa':
      return (
        <>
          {isoBox(32, 37, 34, 18, 8, '#a67c52', '#8a6541', '#6e4f32')}
          {isoBox(30, 31, 30, 6, 10, '#94a3b8', '#78889c', '#5b6b7f')}
          {isoBox(33, 33, 28, 12, 4, '#cbd5e1', '#94a3b8', '#78889c')}
        </>
      );
    case 'Armchair':
      return (
        <>
          {isoBox(32, 37, 20, 18, 8, '#a67c52', '#8a6541', '#6e4f32')}
          {isoBox(30, 31, 18, 6, 10, '#94a3b8', '#78889c', '#5b6b7f')}
          {isoBox(33, 33, 14, 11, 4, '#cbd5e1', '#94a3b8', '#78889c')}
        </>
      );
    case 'CoffeeTable':
      return (
        <>
          {isoBox(32, 35, 30, 18, 5, '#d4a373', '#a67c52', '#8a6541')}
          {isoBox(32, 30, 32, 20, 3, '#e2b887', '#b5895e', '#946d48')}
        </>
      );
    case 'Bed':
      return (
        <>
          {isoBox(32, 38, 28, 30, 6, '#e2e8f0', '#94a3b8', '#64748b')}
          {isoBox(25, 30, 26, 4, 14, '#8b6f4e', '#6e563b', '#54402b')}
          {isoBox(34, 34, 24, 18, 4, '#65a30d', '#4d7c0f', '#3f6212')}
        </>
      );
    case 'Wardrobe':
      return (
        <>
          {isoBox(32, 42, 26, 12, 26, '#a67c52', '#8b6946', '#6e5033')}
          <line x1={32} y1={24} x2={32} y2={42} stroke="rgba(15,23,42,0.55)" strokeWidth={1} />
        </>
      );
    case 'Island':
      return (
        <>
          {isoBox(32, 38, 34, 16, 14, '#475569', '#3b82f6', '#2563eb')}
          {isoBox(32, 25, 36, 18, 3, '#f1f5f9', '#cbd5e1', '#94a3b8')}
        </>
      );
    case 'SinkCounter':
      return (
        <>
          {isoBox(32, 38, 30, 14, 13, '#475569', '#334155', '#1e293b')}
          {isoBox(32, 25, 32, 16, 2.5, '#e2e8f0', '#cbd5e1', '#94a3b8')}
          {isoBox(32, 23, 14, 9, 1, '#64748b', '#475569', '#334155')}
        </>
      );
    case 'Stove':
      return (
        <>
          {isoBox(32, 39, 22, 16, 16, '#94a3b8', '#475569', '#334155')}
          {isoBox(32, 23, 22, 16, 1.5, '#1e293b', '#0f172a', '#0f172a')}
          <ellipse cx={28} cy={20} rx={3} ry={1.6} fill="#38bdf8" fillOpacity={0.7} />
          <ellipse cx={36} cy={22} rx={3} ry={1.6} fill="#38bdf8" fillOpacity={0.7} />
        </>
      );
    case 'Freezer':
      return (
        <>
          {isoBox(32, 43, 18, 15, 28, '#e2e8f0', '#cbd5e1', '#94a3b8')}
          <line x1={27} y1={28} x2={38} y2={24} stroke="rgba(15,23,42,0.35)" strokeWidth={1} />
        </>
      );
    case 'Toilet':
      return (
        <>
          {isoBox(32, 38, 12, 16, 9, '#f8fafc', '#e2e8f0', '#cbd5e1')}
          {isoBox(28, 33, 12, 6, 14, '#ffffff', '#e2e8f0', '#cbd5e1')}
        </>
      );
    case 'Vanity':
      return (
        <>
          {isoBox(32, 38, 22, 13, 13, '#a67c52', '#8b6946', '#6e5033')}
          {isoBox(32, 25, 24, 15, 2, '#f8fafc', '#e2e8f0', '#cbd5e1')}
        </>
      );
    case 'Shower':
      return (
        <>
          {isoBox(32, 41, 22, 22, 2, '#e2e8f0', '#cbd5e1', '#94a3b8')}
          {isoBox(32, 39, 21, 21, 22, 'rgba(125,211,252,0.22)', 'rgba(56,189,248,0.16)', 'rgba(56,189,248,0.28)', 'rgba(125,211,252,0.6)')}
        </>
      );
    case 'Lounger':
      return (
        <>
          {isoBox(32, 37, 16, 32, 5, '#e2e8f0', '#cbd5e1', '#94a3b8')}
          {isoBox(25, 31, 15, 10, 7, '#f8fafc', '#cbd5e1', '#94a3b8')}
        </>
      );
    case 'FirePit':
      return (
        <>
          <ellipse cx={32} cy={34} rx={17} ry={9} fill="#334155" stroke="rgba(255,255,255,0.22)" strokeWidth={0.8} />
          <ellipse cx={32} cy={27} rx={17} ry={9} fill="#64748b" stroke="rgba(255,255,255,0.25)" strokeWidth={0.8} />
          <ellipse cx={32} cy={27} rx={11} ry={5.5} fill="#1e293b" />
          <ellipse cx={32} cy={26.5} rx={5.5} ry={2.8} fill="#f97316" />
        </>
      );
    case 'Plant':
      return (
        <>
          {isoBox(32, 40, 14, 14, 10, '#78716c', '#57534e', '#44403c')}
          <circle cx={32} cy={22} r={10} fill="#16a34a" />
          <circle cx={27} cy={20} r={7} fill="#22c55e" />
          <circle cx={36} cy={21} r={6.5} fill="#15803d" />
        </>
      );
    case 'LinearTruss':
      return (
        <>
          {isoBox(32, 34, 34, 6, 3, '#475569', '#334155', '#1e293b')}
          {isoBox(32, 24, 34, 6, 3, '#64748b', '#475569', '#334155')}
          <polyline points="18,32 23,24 28,32 33,24 38,32 43,24 47,30" fill="none" stroke="#cbd5e1" strokeWidth={1.3} />
        </>
      );
    case 'WoodBeam':
      return (
        <>
          {isoBox(32, 34, 36, 8, 8, '#b45309', '#92400e', '#78350f')}
        </>
      );
    case 'WoodBoard':
      return (
        <>
          {isoBox(32, 32, 36, 10, 3, '#d97706', '#b45309', '#92400e')}
        </>
      );
    case 'RoofSlab':
      return (
        <>
          {isoBox(32, 34, 32, 22, 6, '#475569', '#334155', '#1e293b')}
        </>
      );
  }
}
