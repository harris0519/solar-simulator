import { useAnimatedNumber, fmt, hourLabel } from '../lib/hooks.js';

const SKY = [
  [0, '#050916', '#0c1428'], [5, '#0a1230', '#1b2248'], [6.5, '#2b3a78', '#e8926a'], [8, '#2a74b8', '#8fc4e6'],
  [12, '#1c6fbd', '#86c3ea'], [16, '#2a74b8', '#9ccbe8'], [17.8, '#34407e', '#f09a5c'], [19, '#0d1533', '#1f2450'], [24, '#050916', '#0c1428'],
];
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => `rgb(${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t)).join(',')})`;
function sky(h) {
  const x = h + 0.5;
  const i = SKY.findIndex((k) => k[0] > x);
  const a = SKY[i - 1];
  const b = SKY[i];
  const t = (x - a[0]) / (b[0] - a[0]);
  return [mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

function Num({ value, digits = 2, unit = 'kW' }) {
  const v = useAnimatedNumber(value);
  return <>{fmt(Math.abs(v) < 0.005 ? 0 : v, digits)} {unit}</>;
}

// An animated connection: dashes run in the direction energy is moving.
function Flow({ d, kw, max, color, reverse, label, lx, ly, noTag }) {
  const on = kw > 0.005;
  const k = Math.min(1, kw / (max || 1));
  return (
    <g>
      <path d={d} className="wire" />
      {on && (
        <>
          <path d={d} className="wire-glow" style={{ stroke: color, strokeWidth: 5 + k * 7 }} />
          <path d={d} className={`wire-flow${reverse ? ' rev' : ''}`} style={{ stroke: color, strokeWidth: 3 + k * 4, animationDuration: `${(1.9 - k * 1.3).toFixed(2)}s` }} />
          {!noTag && <g transform={`translate(${lx},${ly})`} className="flow-tag">
            <rect x="-36" y="-12" width="72" height="24" rx="12" />
            <text textAnchor="middle" y="4.5"><Num value={kw} /></text>
            {label && <text textAnchor="middle" y="-20" className="flow-cap">{label}</text>}
          </g>}
        </>
      )}
    </g>
  );
}

function Node({ x, y, w = 180, h = 124, title, state, tone, dim, children }) {
  return (
    <g transform={`translate(${x - w / 2},${y - h / 2})`} className={`node${dim ? ' dim' : ''}${tone ? ` ${tone}` : ''}`}>
      <rect width={w} height={h} rx="16" className="node-bg" />
      <text x="14" y="24" className="node-title">{title}</text>
      {children}
      <text x="14" y={h - 14} className="node-state">{state}</text>
    </g>
  );
}

export default function SystemDiagram({ row, sim, cfg, outage, panelLabel, inverterLabel, batteryLabel, controllerMode, controllerLabel }) {
  const { systemType, panelCount, batteryCount } = cfg;
  const h = row.h;
  const [top, bottom] = sky(h);
  const isDay = h >= 6 && h < 18;
  const t = isDay ? (h + 0.5 - 6) / 12 : ((h + 0.5 + 6) % 24) / 12;
  const orbX = 70 + t * 860;
  const orbY = 124 - Math.sin(Math.PI * t) * 84;
  const sunPower = sim.arrayKw ? Math.min(1, row.potential / (sim.arrayKw * 0.7 || 1)) : 0;
  const max = Math.max(sim.invKw, sim.arrayKw, sim.peakLoadKw, 1);
  const hasBatt = systemType !== 'grid_tied';
  const hasGrid = systemType !== 'off_grid';
  const acOut = row.pvToLoad + row.discharge + row.gridExport;
  const soc = row.soc ?? 0;
  const cells = Math.min(panelCount || 0, 18);
  const lit = row.load > 0.005 && row.unmet < row.load - 0.005;
  const pvDown = systemType === 'grid_tied' && outage;
  const invX = controllerMode ? 630 : 370;
  const homeX = controllerMode ? 890 : 630;
  const battX = controllerMode ? 500 : 370;

  return (
    <svg viewBox="0 0 1000 460" className="diagram" role="img"
      aria-label={`System at ${hourLabel(h)}: solar ${fmt(row.pv, 2)} kW, appliances ${fmt(row.load, 2)} kW, grid ${fmt(row.gridImport, 2)} kW in, ${fmt(row.gridExport, 2)} kW out${row.soc != null ? `, battery ${Math.round(soc * 100)} percent` : ''}.`}>
      <defs>
        <linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: top }} className="sky-stop" />
          <stop offset="1" style={{ stopColor: bottom }} className="sky-stop" />
        </linearGradient>
        <radialGradient id="sung">
          <stop offset="0" stopColor="#fff6c8" /><stop offset="0.45" stopColor="#ffd34d" /><stop offset="1" stopColor="#ffb300" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1220" stopOpacity="0" /><stop offset="1" stopColor="#0b1220" />
        </linearGradient>
      </defs>
      <rect width="1000" height="460" rx="20" fill="url(#skyg)" />
      <g className="stars" style={{ opacity: isDay ? 0 : 0.9 }}>
        {[[90, 60], [210, 30], [330, 90], [450, 44], [590, 80], [700, 28], [820, 66], [930, 40], [150, 120], [640, 130], [880, 120], [520, 110]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 3 ? 1.2 : 1.8} fill="#fff" style={{ animationDelay: `${i * 0.37}s` }} />
        ))}
      </g>
      <g className="orb" style={{ transform: `translate(${orbX}px, ${orbY}px)` }}>
        {isDay ? (
          <>
            <circle r="62" fill="url(#sung)" className="sun-halo" />
            <circle r="24" fill="#ffe27a" />
          </>
        ) : (
          <g>
            <circle r="18" fill="#e6ebff" />
            <circle r="16" cx="8" cy="-5" style={{ fill: top }} className="sky-stop" />
          </g>
        )}
      </g>
      <path d="M0 340 Q180 312 360 332 T720 324 T1000 336 V460 H0 Z" fill="#0b1220" opacity="0.55" />
      <rect y="240" width="1000" height="220" fill="url(#fade)" rx="20" />

      {/* connections */}
      <Flow d="M200 230 H280" kw={row.pv} max={max} color="var(--solar)" lx={240} ly={203} />
      {controllerMode ? (
        <>
          <Flow d="M460 230 H500" kw={row.pv} max={max} color="var(--solar)" noTag />
          <Flow d="M500 230 H540" kw={acOut / (sim.eff || 1)} max={max} color="var(--battery)" noTag />
          <Flow d="M720 230 H800" kw={acOut} max={max} color="var(--solar-soft)" lx={760} ly={203} />
        </>
      ) : <Flow d="M460 230 H540" kw={acOut} max={max} color="var(--solar-soft)" lx={500} ly={203} />}
      {hasGrid && <Flow d="M720 214 H800" kw={row.gridImport} max={max} color="var(--grid)" reverse lx={760} ly={188} />}
      {hasGrid && <Flow d="M720 246 H800" kw={row.gridExport} max={max} color="var(--grid)" lx={760} ly={273} />}
      {hasBatt && <Flow d={controllerMode ? 'M500 230 V332' : 'M370 292 V332'} kw={row.charge || row.discharge} max={max} color="var(--battery)" reverse={row.discharge > 0.005} lx={controllerMode ? 438 : 420} ly={312} />}

      <Node x={110} y={230} title="Solar panels" tone={row.pv > 0.005 ? 'live-solar' : ''}
        state={pvDown ? 'Shut down (no grid)' : row.pv > 0.005 ? <Num value={row.pv} /> : isDay ? 'Idle' : 'Night'}>
        <g transform="translate(14,38)">
          {Array.from({ length: Math.max(cells, 1) }).map((_, i) => (
            <rect key={i} x={(i % 9) * 16} y={Math.floor(i / 9) * 18} width="13" height="15" rx="2" className="cell"
              style={{ fill: cells ? `rgba(245,180,40,${0.14 + sunPower * 0.8})` : 'transparent', transitionDelay: `${i * 18}ms` }} />
          ))}
        </g>
        <text x="166" y="24" textAnchor="end" className="node-sub">{panelCount ? `×${panelCount}` : 'none'}</text>
        <title>{panelLabel}</title>
      </Node>

      {controllerMode && (
        <Node x={370} y={230} title="Charge controller" tone={row.pv > 0.005 ? 'live' : ''} dim={!sim.ctrlKw}
          state={!sim.ctrlKw ? 'Not ready' : <>{fmt(row.pv, 2)} / {fmt(sim.ctrlKw, 1)} kW</>}>
          <g transform="translate(14,38)">
            <rect width="152" height="10" rx="5" className="meter-bg" />
            <rect width={152 * Math.min(1, sim.ctrlKw ? row.pv / sim.ctrlKw : 0)} height="10" rx="5" className="meter-fill" style={{ fill: sim.ctrlKw && row.pv > sim.ctrlKw * 0.97 ? 'var(--warn)' : 'var(--solar)' }} />
            <text y="36" className="node-sub">{sim.ctrlKw && row.pv > sim.ctrlKw * 0.97 ? 'At its limit' : 'Charges the battery'}</text>
          </g>
          <title>{controllerLabel}</title>
        </Node>
      )}

      <Node x={invX} y={230} title="Inverter" tone={acOut > 0.005 ? 'live' : ''}
        state={sim.invKw ? <>{fmt(acOut, 2)} / {fmt(sim.invKw, 1)} kW</> : 'Not selected'}>
        <g transform="translate(14,38)">
          <rect width="152" height="10" rx="5" className="meter-bg" />
          <rect width={152 * Math.min(1, sim.invKw ? acOut / sim.invKw : 0)} height="10" rx="5" className="meter-fill" style={{ fill: acOut > sim.invKw * 0.95 ? 'var(--warn)' : 'var(--solar)' }} />
          <path d="M4 34 q9 -16 18 0 t18 0 t18 0" className="sine" />
        </g>
        <title>{inverterLabel}</title>
      </Node>

      <Node x={homeX} y={230} title="Your appliances" tone={row.unmet > 0.005 ? 'alert' : lit ? 'live' : ''}
        state={row.unmet > 0.005 ? <>{fmt(row.unmet, 2)} kW not powered</> : <Num value={row.load} />}>
        <g transform="translate(106,36)" className="house">
          <path d="M0 26 L30 2 L60 26 V54 H0 Z" className="house-wall" />
          <rect x="10" y="30" width="14" height="13" rx="2" className={`win${lit ? ' on' : ''}`} />
          <rect x="36" y="30" width="14" height="13" rx="2" className={`win${lit && row.load > sim.peakLoadKw * 0.3 ? ' on' : ''}`} />
        </g>
        <text x="14" y="58" className="node-sub">{row.active.length} running</text>
      </Node>

      {hasGrid && (
        <Node x={890} y={230} title="Utility grid" tone={outage ? 'alert' : row.gridImport > 0.005 || row.gridExport > 0.005 ? 'live-grid' : ''}
          state={outage ? 'Brownout' : row.gridExport > 0.005 ? <>Selling <Num value={row.gridExport} /></> : row.gridImport > 0.005 ? <>Buying <Num value={row.gridImport} /></> : 'Standby'}>
          <g transform="translate(122,36)" className="pylon">
            <path d="M22 0 L10 54 M22 0 L34 54 M4 14 H40 M8 28 H36 M12 40 L32 28 M12 28 L32 40 M14 14 L30 28 M30 14 L14 28" />
            {outage && <path d="M2 2 L42 52 M42 2 L2 52" className="cross" />}
          </g>
        </Node>
      )}

      {hasBatt && (
        <Node x={battX} y={384} h={104} title="Battery" dim={!sim.bankOk} tone={row.charge > 0.005 ? 'live-batt' : ''}
          state={!sim.bankOk ? (batteryCount ? 'Not compatible' : 'None') : row.charge > 0.005 ? <>Charging <Num value={row.charge} /></> : row.discharge > 0.005 ? <>Supplying <Num value={row.discharge} /></> : soc >= 0.995 ? 'Full' : soc <= 1 - sim.bank.dod + 0.005 ? 'Empty (reserve)' : 'Holding'}>
          <g transform="translate(14,36)">
            <rect width="104" height="30" rx="7" className="batt-shell" />
            <rect x="106" y="9" width="6" height="12" rx="2" className="batt-tip" />
            <rect x="3" y="3" width={98 * soc} height="24" rx="5" className={`batt-fill${row.charge > 0.005 ? ' charging' : ''}`} style={{ fill: sim.bankOk && soc <= 1 - sim.bank.dod + 0.03 ? 'var(--crit)' : 'var(--battery)' }} />
            <text x="134" y="21" className="batt-pct">{sim.bankOk ? `${Math.round(soc * 100)}%` : '—'}</text>
          </g>
          <title>{batteryLabel}</title>
        </Node>
      )}

      <text x="24" y="38" className="clock">{hourLabel(h)}</text>
      {outage && <text x="976" y="38" textAnchor="end" className="outage-flag">⚠ Brownout simulated</text>}
    </svg>
  );
}
