// Lightweight SVG charts (no chart library). Thin marks, recessive grid, hover tooltips, and a
// table view for every chart. Colors come from --series-* tokens (validated palette, light/dark).
import React, { useEffect, useRef, useState } from 'react';
import { LuTable2, LuChartColumn } from 'react-icons/lu';

function niceMax(v) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

// Measure the container so charts draw at real pixel size (fixed height, any width).
function useWidth(ref, fallback = 640) {
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

function Tooltip({ x, y, children, width }) {
  const left = Math.min(Math.max(x, 70), width - 70);
  return (
    <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs shadow-lg whitespace-nowrap" style={{ left, top: y - 8 }}>
      {children}
    </div>
  );
}

export function ChartCard({ title, description, children, table, legend, empty }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-fg">{title}</h3>
          {description && <p className="text-xs text-muted mt-0.5">{description}</p>}
        </div>
        {table && !empty && (
          <button type="button" className="btn-ghost btn-sm" onClick={() => setShowTable(!showTable)} aria-pressed={showTable}>
            {showTable ? <><LuChartColumn /> Chart</> : <><LuTable2 /> Table</>}
          </button>
        )}
      </div>
      {legend && !showTable && !empty && <div className="flex flex-wrap gap-3 mb-2 text-xs text-muted">{legend}</div>}
      {empty ? <div className="h-40 flex items-center justify-center text-sm text-subtle text-center px-4">{empty}</div> : showTable ? table : children}
    </div>
  );
}

export const LegendItem = ({ color, label }) => (
  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />{label}</span>
);

export function DataTable({ columns, rows }) {
  return (
    <div className="overflow-x-auto custom-scrollbar max-h-72">
      <table className="w-full text-xs">
        <thead><tr className="text-left text-muted border-b border-line">{columns.map((c) => <th key={c} className="py-1.5 pr-3 font-medium">{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line/60 last:border-0">{r.map((v, j) => <td key={j} className="py-1.5 pr-3 text-fg tabular-nums">{v}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

// Grouped columns over a categorical x axis (e.g. weeks). series: [{ key, label, color }]
export function ColumnChart({ data, series, height = 180, formatLabel = (l) => l }) {
  const wrap = useRef(null);
  const [hover, setHover] = useState(null);
  const W = useWidth(wrap); const H = height; const padL = 28; const padB = 22; const padT = 8;
  const max = niceMax(Math.max(1, ...data.flatMap((d) => series.map((s) => d[s.key] || 0))));
  const band = (W - padL) / data.length;
  const gap = 2;
  const barW = Math.max(3, Math.min(18, (band - 8) / series.length - gap));
  const y = (v) => padT + (H - padT - padB) * (1 - v / max);
  const ticks = [0, max / 2, max];
  return (
    <div ref={wrap} className="relative" onMouseLeave={() => setHover(null)}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label={`Column chart: ${series.map((s) => s.label).join(' and ')}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth="1" />
            <text x={padL - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="var(--text-subtle)">{t}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x0 = padL + i * band + (band - (barW + gap) * series.length + gap) / 2;
          return (
            <g key={i}>
              {hover === i && <rect x={padL + i * band} y={padT} width={band} height={H - padT - padB} fill="var(--surface-2)" />}
              {series.map((s, j) => {
                const v = d[s.key] || 0;
                const h = Math.max(0, y(0) - y(v));
                const x = x0 + j * (barW + gap);
                const r = Math.min(4, barW / 2, h);
                return v > 0 ? (
                  <g key={s.key}>
                    <rect x={x} y={y(v)} width={barW} height={h} rx={r} fill={s.color} />
                    <rect x={x} y={y(0) - r} width={barW} height={r} fill={s.color} />
                  </g>
                ) : null;
              })}
              {(i % Math.ceil(data.length / 6) === 0 || i === data.length - 1) && <text x={padL + i * band + band / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--text-subtle)">{formatLabel(d.label)}</text>}
              <rect x={padL + i * band} y={0} width={band} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      {hover != null && wrap.current && (
        <Tooltip width={W} x={padL + hover * band + band / 2} y={y(Math.max(...series.map((s) => data[hover][s.key] || 0)))}>
          <div className="font-medium text-fg mb-0.5">{formatLabel(data[hover].label)}</div>
          {series.map((s) => <div key={s.key} className="flex items-center gap-1.5 text-muted"><span className="w-2 h-2 rounded-sm" style={{ background: s.color }} />{s.label}: <span className="text-fg tabular-nums">{data[hover][s.key] || 0}</span></div>)}
        </Tooltip>
      )}
    </div>
  );
}

// Horizontal magnitude bars with direct value labels (single hue).
export function BarList({ items, color = 'var(--series-1)', max: maxProp, valueLabel = (v) => v, onSelect }) {
  const max = maxProp || Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2">
      {items.map((it) => (
        <li key={it.label} className="group">
          <button type="button" disabled={!onSelect} onClick={() => onSelect?.(it)} className="w-full text-left disabled:cursor-default" title={`${it.label}: ${valueLabel(it.value)}`}>
            <div className="flex justify-between text-xs mb-1 gap-2"><span className="text-fg truncate">{it.label}</span><span className="text-muted tabular-nums shrink-0">{valueLabel(it.value)}</span></div>
            <div className="h-2 rounded-full bg-surface-2 overflow-hidden"><div className="h-full rounded-full transition-[width] duration-500 group-hover:opacity-80" style={{ width: `${(it.value / max) * 100}%`, background: color }} /></div>
          </button>
        </li>
      ))}
    </ul>
  );
}

// Single-series line with crosshair tooltip.
export function LineChart({ points, height = 170, yMax = 100, formatX = (x) => x, color = 'var(--series-1)', label = 'Score' }) {
  const wrap = useRef(null);
  const [hover, setHover] = useState(null);
  const W = useWidth(wrap); const H = height; const padL = 28; const padB = 22; const padT = 10; const padR = 10;
  const step = points.length > 1 ? (W - padL - padR) / (points.length - 1) : 0;
  const x = (i) => (points.length > 1 ? padL + i * step : (W + padL) / 2);
  const y = (v) => padT + (H - padT - padB) * (1 - v / yMax);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.y)}`).join(' ');
  return (
    <div ref={wrap} className="relative" onMouseLeave={() => setHover(null)}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const vx = e.clientX - r.left;
        setHover(points.length > 1 ? Math.max(0, Math.min(points.length - 1, Math.round((vx - padL) / step))) : 0);
      }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label={`Line chart of ${label}`}>
        {[0, yMax / 2, yMax].map((t) => (
          <g key={t}><line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="var(--grid)" /><text x={padL - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="var(--text-subtle)">{t}</text></g>
        ))}
        <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.y)} r={hover === i ? 5 : 3.5} fill={color} stroke="var(--surface)" strokeWidth="2" />)}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke="var(--border-strong)" strokeDasharray="3 3" />}
        {points.length > 0 && [0, points.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 && points.length > 1 ? 'start' : 'end'} fontSize="10" fill="var(--text-subtle)">{formatX(points[i].x)}</text>)}
      </svg>
      {hover != null && wrap.current && points[hover] && (
        <Tooltip width={W} x={x(hover)} y={y(points[hover].y)}>
          <div className="font-medium text-fg">{label}: <span className="tabular-nums">{points[hover].y}</span></div>
          <div className="text-muted">{formatX(points[hover].x)}{points[hover].note ? ` · ${points[hover].note}` : ''}</div>
        </Tooltip>
      )}
    </div>
  );
}

// Radar (spider) chart for a handful of 1–max ratings, e.g. self-assessed soft skills.
export function RadarChart({ items, max = 5, size = 260, color = 'var(--series-1)', label = 'Rating' }) {
  if (items.length < 3) return null;
  const c = size / 2; const r = c - 46;
  const angle = (i) => (Math.PI * 2 * i) / items.length - Math.PI / 2;
  const pt = (i, v) => [c + Math.cos(angle(i)) * r * (v / max), c + Math.sin(angle(i)) * r * (v / max)];
  const ring = (v) => items.map((_, i) => pt(i, v).join(',')).join(' ');
  return (
    <svg width="100%" viewBox={`0 0 ${size} ${size}`} className="block max-w-[320px] mx-auto" role="img" aria-label={`${label}: ${items.map((x) => `${x.name} ${x.value} of ${max}`).join(', ')}`}>
      {Array.from({ length: max }, (_, k) => <polygon key={k} points={ring(k + 1)} fill="none" stroke="var(--grid)" strokeWidth="1" />)}
      {items.map((_, i) => { const [x, y] = pt(i, max); return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="var(--grid)" strokeWidth="1" />; })}
      <polygon points={items.map((x, i) => pt(i, x.value).join(',')).join(' ')} fill={color} fillOpacity="0.22" stroke={color} strokeWidth="2" />
      {items.map((x, i) => { const [px, py] = pt(i, x.value); return <circle key={i} cx={px} cy={py} r="3" fill={color} />; })}
      {items.map((x, i) => {
        const [lx, ly] = pt(i, max + 0.9);
        return <text key={i} x={lx} y={ly} fontSize="10" textAnchor={Math.abs(lx - c) < 4 ? 'middle' : lx > c ? 'start' : 'end'} dominantBaseline="middle" fill="var(--text-muted)">{x.name.length > 16 ? `${x.name.slice(0, 15)}…` : x.name}</text>;
      })}
    </svg>
  );
}
