import React, { useMemo } from 'react';

/** One height line of the survey: z = metres above sea level, p = u,v,u,v… in centimetres */
export interface ContourLine {
  z: number;
  p: number[];
}
const COLOR = '#86c5a4';
const STATION = 12; // metres between possible height labels along a line

const pathOf = (lines: ContourLine[]) =>
  lines.map(({ p }) => {
    let d = '';
    for (let i = 0; i < p.length; i += 2) d += `${i ? 'L' : 'M'}${p[i] / 100} ${-p[i + 1] / 100}`;
    return d;
  }).join('');

/** Places along each full-metre line where its height can be written */
function stations(lines: ContourLine[]) {
  const out: Array<{ z: number; n: number; x: number; y: number; deg: number }> = [];
  for (const { z, p } of lines) {
    let next = STATION / 2;
    let run = 0;
    let n = 0;
    for (let i = 2; i < p.length; i += 2) {
      const [x0, y0, x1, y1] = [p[i - 2] / 100, -p[i - 1] / 100, p[i] / 100, -p[i + 1] / 100];
      const len = Math.hypot(x1 - x0, y1 - y0);
      while (len > 0 && next <= run + len) {
        const t = (next - run) / len;
        let deg = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
        if (deg > 90) deg -= 180;
        if (deg < -90) deg += 180;
        out.push({ z, n: n++, x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, deg });
        next += STATION;
      }
      run += len;
    }
  }
  return out;
}

const Lines = React.memo(function Lines({ d, zoom, width, opacity }: { d: string; zoom: number; width: number; opacity: number }) {
  return (
    <path
      d={d} transform={`scale(${zoom})`} fill="none" stroke={COLOR} strokeOpacity={opacity}
      strokeWidth={width} strokeLinejoin="round" vectorEffect="non-scaling-stroke"
    />
  );
});

/** The mountain's height lines, behind the plan. Quarter-metre lines appear when zoomed in. */
export const ContourLayer: React.FC<{
  lines: ContourLine[];
  zoom: number;
  /** Visible part of the drawing, in screen pixels from the plan's origin */
  view: { x0: number; y0: number; x1: number; y1: number };
}> = ({ lines, zoom, view }) => {
  const { quarter, metre, five, marks } = useMemo(() => {
    const whole = lines.filter((l) => l.z % 1 === 0);
    return {
      quarter: pathOf(lines.filter((l) => l.z % 1 !== 0)),
      metre: pathOf(whole.filter((l) => l.z % 5 !== 0)),
      five: pathOf(whole.filter((l) => l.z % 5 === 0)),
      marks: stations(whole),
    };
  }, [lines]);
  const everyZ = zoom >= 20 ? 1 : 5;
  const everyN = Math.max(1, Math.ceil(230 / (STATION * zoom)));
  return (
    <g pointerEvents="none" data-layer="contours">
      {zoom >= 22 && <Lines d={quarter} zoom={zoom} width={0.8} opacity={0.24} />}
      <Lines d={metre} zoom={zoom} width={1.1} opacity={0.5} />
      <Lines d={five} zoom={zoom} width={2} opacity={0.75} />
      {marks.map((m) => {
        const x = m.x * zoom;
        const y = m.y * zoom;
        if (m.z % everyZ || m.n % everyN || x < view.x0 || x > view.x1 || y < view.y0 || y > view.y1) return null;
        return (
          <text
            key={`${m.z}-${m.n}-${m.x}`} transform={`translate(${x},${y}) rotate(${m.deg})`}
            textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={m.z % 5 ? 400 : 700}
            fill={COLOR} stroke="#0d1117" strokeWidth={4} paintOrder="stroke"
          >
            {m.z.toLocaleString('en-US')}
          </text>
        );
      })}
    </g>
  );
};
