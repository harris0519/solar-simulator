import { useState } from 'react';
import { fmt, hourLabel } from '../lib/hooks.js';
import { MONTHS } from '../lib/defaults.js';

const W = 720;
const PAD = { l: 44, r: 12, t: 24, b: 26 };

function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

const tick = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(Math.abs((v * 10) % 1) < 1e-9 ? 1 : 2));

function Tip({ tip }) {
  if (!tip) return null;
  return (
    <div className="tip" style={{ left: `${tip.x}%`, transform: `translateX(${tip.x > 60 ? '-105%' : '5%'})` }}>
      <strong>{tip.title}</strong>
      {tip.rows.map(([swatch, name, value]) => (
        <div key={name} className="tip-row">
          <span className="swatch" style={{ background: swatch }} />
          <span>{name}</span><b>{value}</b>
        </div>
      ))}
    </div>
  );
}

function Legend({ items }) {
  return (
    <div className="legend">
      {items.map(([c, name, kind]) => (
        <span key={name}><i className={kind === 'line' ? 'key-line' : 'key-box'} style={{ '--c': c }} />{name}</span>
      ))}
    </div>
  );
}

const SERIES = [
  ['pvToLoad', 'var(--solar)', 'Solar'],
  ['discharge', 'var(--battery)', 'Battery'],
  ['gridImport', 'var(--grid)', 'Grid'],
  ['unmet', 'url(#hatch)', 'Not powered'],
];

// Where each hour's power comes from, with solar production drawn over it.
export function DayChart({ day, hour, onHour, hasBattery, hasGrid }) {
  const [hover, setHover] = useState(null);
  const H = 250;
  const ih = H - PAD.t - PAD.b;
  const iw = W - PAD.l - PAD.r;
  const max = niceMax(Math.max(...day.map((r) => Math.max(r.load, r.potential)), 0.1));
  const y = (v) => PAD.t + ih - (v / max) * ih;
  const bw = iw / 24;
  const series = SERIES.filter(([k]) => (k !== 'discharge' || hasBattery) && (k !== 'gridImport' || hasGrid) && (k !== 'unmet' || day.some((r) => r.unmet > 0.005)));
  const line = day.map((r, i) => `${i ? 'L' : 'M'}${PAD.l + bw * (i + 0.5)},${y(r.potential)}`).join(' ');
  const r = hover != null ? day[hover] : null;
  return (
    <div className="chart">
      <Legend items={[...series.map(([, c, n]) => [c.startsWith('url') ? 'var(--crit)' : c, n, 'box']), ['var(--text)', 'Solar produced', 'line']]} />
      <div className="chart-box" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Power sources by hour of the day">
          <defs>
            <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="var(--crit)" opacity="0.35" /><rect width="2.5" height="6" fill="var(--crit)" />
            </pattern>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(max * f)} y2={y(max * f)} className={f ? 'grid-line' : 'axis-line'} />
              <text x={PAD.l - 8} y={y(max * f) + 4} textAnchor="end" className="tick">{tick(max * f)}</text>
            </g>
          ))}
          <text x={PAD.l - 8} y={10} textAnchor="end" className="tick">kW</text>
          {day.map((row, i) => {
            let acc = 0;
            const x = PAD.l + bw * i;
            return (
              <g key={i}>
                {i === hour && <rect x={x} y={PAD.t} width={bw} height={ih} className="now-band" />}
                {series.map(([k, c]) => {
                  const v = row[k];
                  if (v <= 0.001) return null;
                  const y1 = y(acc + v);
                  const hgt = Math.max(0, y(acc) - y1 - 2);
                  acc += v;
                  return <rect key={k} x={x + 3} y={y1} width={bw - 6} height={hgt} rx="2.5" fill={c} className="bar" style={{ transitionDelay: `${i * 8}ms` }} />;
                })}
                {i % 3 === 0 && <text x={x + bw / 2} y={H - 8} textAnchor="middle" className="tick">{hourLabel(i)}</text>}
              </g>
            );
          })}
          <path d={line} className="line-ink" />
          {hover != null && <line x1={PAD.l + bw * (hover + 0.5)} x2={PAD.l + bw * (hover + 0.5)} y1={PAD.t} y2={PAD.t + ih} className="crosshair" />}
          {day.map((_, i) => (
            <rect key={i} x={PAD.l + bw * i} y={PAD.t} width={bw} height={ih} fill="transparent" style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHover(i)} onClick={() => onHour(i)} />
          ))}
        </svg>
        <Tip tip={r && {
          x: ((PAD.l + bw * (hover + 0.5)) / W) * 100,
          title: `${hourLabel(hover)} – ${hourLabel((hover + 1) % 24)}`,
          rows: [
            ['var(--text)', 'Appliances', `${fmt(r.load, 2)} kW`],
            ['var(--text-2)', 'Solar produced', `${fmt(r.potential, 2)} kW`],
            ...series.map(([k, c, n]) => [c.startsWith('url') ? 'var(--crit)' : c, k === 'pvToLoad' ? 'From solar' : k === 'unmet' ? n : `From ${n.toLowerCase()}`, `${fmt(r[k], 2)} kW`]),
            ...(hasBattery && r.charge > 0.005 ? [['var(--battery)', 'To battery', `${fmt(r.charge, 2)} kW`]] : []),
            ...(r.gridExport > 0.005 ? [['var(--grid)', 'Sold to grid', `${fmt(r.gridExport, 2)} kW`]] : []),
          ],
        }} />
      </div>
    </div>
  );
}

export function SocChart({ day, hour, reserve }) {
  const [hover, setHover] = useState(null);
  const H = 130;
  const ih = H - PAD.t - PAD.b;
  const iw = W - PAD.l - PAD.r;
  const bw = iw / 24;
  const y = (v) => PAD.t + ih - v * ih;
  const pts = day.map((r, i) => [PAD.l + bw * (i + 0.5), y(r.soc ?? 0)]);
  const path = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px},${py}`).join(' ');
  return (
    <div className="chart">
      <div className="chart-box" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Battery charge level by hour">
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(f)} y2={y(f)} className={f ? 'grid-line' : 'axis-line'} />
              <text x={PAD.l - 8} y={y(f) + 4} textAnchor="end" className="tick">{f * 100}%</text>
            </g>
          ))}
          <line x1={PAD.l} x2={W - PAD.r} y1={y(reserve)} y2={y(reserve)} className="ref-line" />
          <text x={W - PAD.r} y={y(reserve) - 5} textAnchor="end" className="tick">Reserve {Math.round(reserve * 100)}%</text>
          <path d={`${path} L${pts[23][0]},${y(0)} L${pts[0][0]},${y(0)} Z`} fill="var(--battery)" opacity="0.14" />
          <path d={path} className="line-series" style={{ stroke: 'var(--battery)' }} />
          <circle cx={pts[hour][0]} cy={pts[hour][1]} r="5" fill="var(--battery)" stroke="var(--surface)" strokeWidth="2" className="now-dot" />
          {day.map((_, i) => i % 3 === 0 && <text key={i} x={PAD.l + bw * (i + 0.5)} y={H - 8} textAnchor="middle" className="tick">{hourLabel(i)}</text>)}
          {hover != null && <line x1={pts[hover][0]} x2={pts[hover][0]} y1={PAD.t} y2={PAD.t + ih} className="crosshair" />}
          {day.map((_, i) => <rect key={i} x={PAD.l + bw * i} y={PAD.t} width={bw} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} />)}
        </svg>
        <Tip tip={hover != null && { x: (pts[hover][0] / W) * 100, title: hourLabel(hover), rows: [['var(--battery)', 'Battery level', `${Math.round((day[hover].soc ?? 0) * 100)}%`]] }} />
      </div>
    </div>
  );
}

// Daily solar production for each month against daily use.
export function YearChart({ months, month, onMonth, loadKwh }) {
  const [hover, setHover] = useState(null);
  const H = 200;
  const ih = H - PAD.t - PAD.b;
  const iw = W - PAD.l - PAD.r;
  const bw = iw / 12;
  const max = niceMax(Math.max(...months.map((m) => m.potential), loadKwh, 0.1));
  const y = (v) => PAD.t + ih - (v / max) * ih;
  return (
    <div className="chart">
      <Legend items={[['var(--solar)', 'Solar produced per day', 'box'], ['var(--text)', 'Your daily use', 'line']]} />
      <div className="chart-box" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily solar production by month">
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(max * f)} y2={y(max * f)} className={f ? 'grid-line' : 'axis-line'} />
              <text x={PAD.l - 8} y={y(max * f) + 4} textAnchor="end" className="tick">{tick(max * f)}</text>
            </g>
          ))}
          <text x={PAD.l - 8} y={10} textAnchor="end" className="tick">kWh</text>
          {months.map((m, i) => (
            <g key={i}>
              <rect x={PAD.l + bw * i + 8} y={y(m.potential)} width={bw - 16} height={Math.max(0, y(0) - y(m.potential))} rx="4"
                fill="var(--solar)" opacity={month === 'avg' || month === i ? 1 : 0.45} className="bar" style={{ transitionDelay: `${i * 20}ms` }} />
              {m.unmet > 0.05 && <text x={PAD.l + bw * (i + 0.5)} y={y(m.potential) - 6} textAnchor="middle" className="tick short">▲ short</text>}
              <text x={PAD.l + bw * (i + 0.5)} y={H - 8} textAnchor="middle" className={`tick${month === i ? ' sel' : ''}`}>{MONTHS[i]}</text>
              <rect x={PAD.l + bw * i} y={PAD.t} width={bw} height={ih + PAD.b} fill="transparent" style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHover(i)} onClick={() => onMonth(month === i ? 'avg' : i)} />
            </g>
          ))}
          {loadKwh > 0 && <line x1={PAD.l} x2={W - PAD.r} y1={y(loadKwh)} y2={y(loadKwh)} className="line-ink" />}
        </svg>
        <Tip tip={hover != null && {
          x: ((PAD.l + bw * (hover + 0.5)) / W) * 100, title: `${MONTHS[hover]} · ${fmt(months[hover].psh, 2)} sun hours`,
          rows: [
            ['var(--solar)', 'Solar produced', `${fmt(months[hover].potential, 1)} kWh/day`],
            ['var(--text)', 'Your use', `${fmt(loadKwh, 1)} kWh/day`],
            ...(months[hover].unmet > 0.05 ? [['var(--crit)', 'Not powered', `${fmt(months[hover].unmet, 1)} kWh/day`]] : []),
          ],
        }} />
      </div>
    </div>
  );
}

export function HourTable({ day, hasBattery }) {
  return (
    <details className="table-view">
      <summary>Show hourly table</summary>
      <div className="table-scroll">
        <table>
          <thead><tr><th>Hour</th><th>Appliances</th><th>Solar produced</th><th>From solar</th>{hasBattery && <><th>From battery</th><th>Battery</th></>}<th>From grid</th><th>Sold</th><th>Not powered</th></tr></thead>
          <tbody>
            {day.map((r) => (
              <tr key={r.h}><td>{hourLabel(r.h)}</td><td>{fmt(r.load, 2)}</td><td>{fmt(r.potential, 2)}</td><td>{fmt(r.pvToLoad, 2)}</td>
                {hasBattery && <><td>{fmt(r.discharge, 2)}</td><td>{r.soc == null ? '—' : `${Math.round(r.soc * 100)}%`}</td></>}
                <td>{fmt(r.gridImport, 2)}</td><td>{fmt(r.gridExport, 2)}</td><td>{fmt(r.unmet, 2)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
