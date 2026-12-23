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
function Flow({ d, kw, max, color, reverse }) {
  const on = kw > 0.005;
  const k = Math.min(1, kw / (max || 1));
  return (
    <g>
      <path d={d} className="wire" />
      {on && (
        <>
          <path d={d} className="wire-glow" style={{ stroke: color, strokeWidth: 4 + k * 6 }} />
          <path d={d} className={`wire-flow${reverse ? ' rev' : ''}`} style={{ stroke: color, strokeWidth: 2.5 + k * 3.5, animationDuration: `${(1.9 - k * 1.3).toFixed(2)}s` }} />
        </>
      )}
    </g>
  );
}

// Makes a part of the scene clickable: it opens the picker for that kind of component.
function hot(onPick, kind, name) {
  if (!onPick) return {};
  return {
    role: 'button', tabIndex: 0, className: 'hot', 'aria-label': name,
    onClick: () => onPick(kind),
    onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(kind); } },
  };
}

// A label card in the yard with the live reading for one part of the system.
function Plaque({ x, y, title, sub, state, tone, onPick, kind, children }) {
  return (
    <g transform={`translate(${x},${y})`} {...(kind ? hot(onPick, kind, title) : {})}>
      <g className={`node${tone ? ` ${tone}` : ''}`}>
        <rect width="176" height="54" rx="12" className="node-bg hot-outline" />
        <text x="12" y="19" className="node-title">{title}</text>
        {sub && <text x="164" y="19" textAnchor="end" className="node-sub">{sub}</text>}
        <text x="12" y="42" className="node-state">{state}</text>
        {children}
      </g>
    </g>
  );
}

// What an appliance looks like in the house, worked out from its category and name.
function applianceKind(a) {
  const n = a.name.toLowerCase();
  const c = (a.category || '').toLowerCase();
  if (c === 'lighting' || /\b(bulb|lamp|light|lights|fluorescent)\b/.test(n)) return 'light';
  if (c === 'aircon' || /air ?con|air conditioner/.test(n)) return 'aircon';
  if (/freezer|ice maker/.test(n)) return 'freezer';
  if (/refrigerator|fridge/.test(n)) return 'fridge';
  if (c === 'fans' || /\bfan\b|air cooler/.test(n)) return 'fan';
  if (/\btv\b|projector/.test(n)) return 'tv';
  if (/router|modem/.test(n)) return 'router';
  if (/washing|washer|dryer/.test(n) && !/hair/.test(n)) return 'washer';
  if (c === 'pumps' || /pump|compressor/.test(n)) return 'pump';
  if (/computer|laptop|\bpc\b|monitor|console/.test(n)) return 'pc';
  if (c === 'kitchen' || /cooker|oven|microwave|kettle|stove|fryer|coffee|blender/.test(n)) return 'cooker';
  return 'box';
}

function Appliance({ kind, on }) {
  switch (kind) {
    case 'aircon':
      return (
        <>
          <rect x="-22" y="0" width="44" height="15" rx="4" className="ap-body" />
          <path d="M-16 11 H16" className="ap-line" />
          {on && <path d="M-12 20 v8 M0 20 v11 M12 20 v8" className="ap-air" />}
        </>
      );
    case 'fridge':
      return (
        <>
          <rect x="-13" y="-54" width="26" height="54" rx="3" className="ap-body" />
          <path d="M-13 -34 H13 M8 -48 v8 M8 -28 v12" className="ap-line" />
        </>
      );
    case 'freezer':
      return (
        <>
          <rect x="-17" y="-26" width="34" height="26" rx="3" className="ap-body" />
          <path d="M-17 -19 H17" className="ap-line" />
        </>
      );
    case 'tv':
      return (
        <>
          <rect x="-18" y="-44" width="36" height="24" rx="2" className={`ap-screen${on ? ' on' : ''}`} />
          <path d="M0 -20 V-12 M-14 -12 H14 M-12 -12 V0 M12 -12 V0" className="ap-line thick" />
        </>
      );
    case 'fan':
      return (
        <>
          <path d="M0 -22 V-3 M-9 -1 H9" className="ap-line thick" />
          <circle cy="-34" r="12" className="ap-ring" />
          <g transform="translate(0,-34)"><path d="M0 0 V-10 M0 0 L8.7 5 M0 0 L-8.7 5" className={`ap-line thick${on ? ' spin fast' : ''}`} /></g>
        </>
      );
    case 'cooker':
      return (
        <>
          <path d="M-16 -18 H16 M-13 -18 V0 M13 -18 V0" className="ap-line thick" />
          <rect x="-9" y="-32" width="18" height="14" rx="4" className="ap-body" />
          <path d="M-9 -27 H9" className="ap-line" />
          {on && <path d="M-3 -36 q-3 -4 0 -8 M4 -36 q-3 -4 0 -8" className="ap-air" />}
        </>
      );
    case 'pc':
      return (
        <>
          <path d="M-18 -18 H18 M-15 -18 V0 M15 -18 V0" className="ap-line thick" />
          <rect x="-11" y="-38" width="22" height="15" rx="2" className={`ap-screen${on ? ' on' : ''}`} />
          <path d="M0 -23 V-18" className="ap-line thick" />
        </>
      );
    case 'router':
      return (
        <>
          <path d="M-12 -30 H12" className="ap-line thick" />
          <rect x="-9" y="-37" width="18" height="7" rx="2" className="ap-body" />
          <path d="M-6 -37 V-46 M6 -37 V-46" className="ap-line" />
          <circle cy="-33.5" r="1.6" className={`ap-led${on ? ' on' : ''}`} />
        </>
      );
    case 'washer':
      return (
        <>
          <rect x="-15" y="-38" width="30" height="38" rx="3" className="ap-body" />
          <path d="M-15 -31 H15" className="ap-line" />
          <circle cy="-15" r="9" className="ap-ring" />
          <g transform="translate(0,-15)"><path d="M-6 0 H6" className={`ap-line thick${on ? ' spin fast' : ''}`} /></g>
        </>
      );
    case 'pump':
      return (
        <g className={on ? 'shake' : ''}>
          <rect x="-16" y="-18" width="22" height="14" rx="5" className="ap-body" />
          <circle cx="11" cy="-11" r="8" className="ap-ring" />
          <path d="M11 -19 V-30 H18 M-12 -4 V0 M2 -4 V0" className="ap-line thick" />
        </g>
      );
    default:
      return (
        <>
          <rect x="-12" y="-26" width="24" height="26" rx="4" className="ap-body" />
          <path d="M2 -22 L-5 -12 H1 L-2 -4 L6 -15 H0 Z" className={`ap-bolt${on ? ' on' : ''}`} />
        </>
      );
  }
}

const GROUND = 500;
const TAU = Math.PI * 2;

// Rooms of the cutaway house. `floor` and `high` are the spots where appliances can stand or hang.
const ROOMS = {
  bed: { x: 250, y: 250, w: 250, h: 120, tint: '#2c3554', lamp: 365, win: 268, floor: [370, 412, 454], high: 420 },
  office: { x: 510, y: 250, w: 240, h: 120, tint: '#2b3a4d', lamp: 570, win: 664, floor: [540, 582, 624, 666, 708], high: 628 },
  living: { x: 250, y: 380, w: 190, h: 120, tint: '#35334c', lamp: 400, win: 268, floor: [356, 398], high: 345 },
  kitchen: { x: 450, y: 380, w: 150, h: 120, tint: '#2a3c46', lamp: 480, floor: [472, 514, 556], high: 525 },
};
const PREFER = {
  aircon: ['bed', 'office', 'living', 'kitchen'],
  fridge: ['kitchen', 'living', 'office', 'bed'], freezer: ['kitchen', 'living', 'office', 'bed'], cooker: ['kitchen', 'living', 'office', 'bed'],
  tv: ['living', 'bed', 'office', 'kitchen'], fan: ['bed', 'living', 'office', 'kitchen'],
  pc: ['office', 'bed', 'living', 'kitchen'], router: ['office', 'living', 'bed', 'kitchen'],
  washer: ['kitchen', 'office', 'living', 'bed'], pump: ['kitchen', 'office', 'living', 'bed'], box: ['office', 'kitchen', 'living', 'bed'],
};

// Give every appliance a spot in a sensible room; lights use the ceiling lamps instead.
function placeLoads(loads) {
  const free = Object.fromEntries(Object.entries(ROOMS).map(([k, r]) => [k, { floor: [...r.floor], high: [r.high] }]));
  const placed = [];
  let extra = 0;
  for (const l of loads) {
    const kind = applianceKind(l);
    if (kind === 'light') continue;
    const mount = kind === 'aircon' ? 'high' : 'floor';
    const room = PREFER[kind].find((r) => free[r][mount].length);
    if (!room) { extra++; continue; }
    const x = free[room][mount].shift();
    placed.push({ ...l, kind, x, y: mount === 'high' ? ROOMS[room].y + 10 : ROOMS[room].y + ROOMS[room].h - 4 });
  }
  return { placed, extra };
}

// Fit the array on the roof: more panels means more rows of smaller panels.
function roofGrid(n) {
  const W = 350; const H = 100; const gap = 3;
  let best = null;
  for (let rows = 1; rows <= 5; rows++) {
    const cols = Math.ceil(n / rows);
    const h = Math.min(46, (H - gap * (rows - 1)) / rows);
    const w = Math.min(h * 0.68, (W - gap * (cols - 1)) / cols);
    if (!best || w > best.w + 0.01) best = { cols, w, h: Math.min(h, w / 0.55) };
  }
  const { cols, w, h } = best;
  const rows = Math.ceil(n / cols);
  return { cols, w, h, gap, x: 500 - (cols * (w + gap) - gap) / 2, y: 191 - (rows * (h + gap) - gap) / 2 };
}

export default function SystemDiagram({ row, sim, cfg, outage, live = true, have = {}, loads = [], onPick, panelLabel, inverterLabel, batteryLabel, controllerMode, controllerLabel }) {
  const { systemType, panelCount, batteryCount, inverterCount = 1, controllerCount = 1 } = cfg;
  const h = row.h;
  const [top, bottom] = sky(h);
  const isDay = h >= 6 && h < 18;
  // The sun rises in the east (left), peaks over the roof and sets in the west (right).
  // The moon rides the opposite side of the same orbit, so each one is under the ground while the other is up.
  const th = ((h + 0.5 - 6) / 24) * TAU;
  const sunX = 500 - 450 * Math.cos(th);
  const sunY = GROUND - 420 * Math.sin(th);
  const sunPower = live && sim.arrayKw ? Math.min(1, row.potential / (sim.arrayKw * 0.7 || 1)) : 0;
  const max = Math.max(sim.invKw, sim.arrayKw, sim.peakLoadKw, 1);
  const hasBatt = systemType !== 'grid_tied';
  const hasGrid = systemType !== 'off_grid';
  const acOut = row.pvToLoad + row.discharge + row.gridExport;
  const served = Math.max(0, row.load - row.unmet);
  const soc = row.soc ?? 0;
  const powered = live && row.load > 0.005 && row.unmet < row.load - 0.005;
  const short = live && row.unmet > 0.005;
  const pvDown = systemType === 'grid_tied' && outage;
  const gridKw = row.gridImport > 0.005 ? row.gridImport : row.gridExport;
  const f = (kw) => (live ? kw : 0);

  const activeIds = new Set(live ? row.active.map((a) => a.id) : []);
  const lightsOn = powered && loads.some((l) => applianceKind(l) === 'light' && activeIds.has(l.id));
  const { placed, extra } = placeLoads(loads);
  const shown = Math.min(panelCount || 0, 60);
  const grid = shown ? roofGrid(shown) : null;
  const battShown = Math.min(have.battery ? batteryCount : 0, 6);
  const bCols = Math.min(3, battShown);
  const bRows = Math.ceil(battShown / 3) || 1;
  const bW = bCols ? (120 - 3 * (bCols - 1)) / bCols : 0;
  const bH = (47 - 3 * (bRows - 1)) / bRows;
  const battLow = sim.bankOk && soc <= 1 - sim.bank.dod + 0.03;
  const status = (ok, running) => (!ok ? 'Not added' : live ? running : 'Added');

  return (
    <svg viewBox="0 0 1000 560" className="diagram" role="group"
      aria-label={live
        ? `House at ${hourLabel(h)}: solar ${fmt(row.pv, 2)} kW, appliances ${fmt(row.load, 2)} kW, grid ${fmt(row.gridImport, 2)} kW in, ${fmt(row.gridExport, 2)} kW out${row.soc != null ? `, battery ${Math.round(soc * 100)} percent` : ''}.`
        : 'House under construction. Select the roof, the equipment room or the rooms to add components.'}>
      <defs>
        <linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: top }} className="sky-stop" />
          <stop offset="1" style={{ stopColor: bottom }} className="sky-stop" />
        </linearGradient>
        <radialGradient id="sung">
          <stop offset="0" stopColor="#fff6c8" /><stop offset="0.45" stopColor="#ffd34d" /><stop offset="1" stopColor="#ffb300" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="dawng">
          <stop offset="0" stopColor="#ffb36b" stopOpacity="0.75" /><stop offset="1" stopColor="#ffb36b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="roofg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a3a36" /><stop offset="1" stopColor="#3b2526" />
        </linearGradient>
        <linearGradient id="lawng" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f6b3a" /><stop offset="1" stopColor="#173a22" />
        </linearGradient>
        <pattern id="brick" width="14" height="8" patternUnits="userSpaceOnUse">
          <rect width="14" height="8" fill="#8a5242" />
          <path d="M0 0 H14 M0 4 H14 M7 0 V4 M0 4 V8" stroke="#5e3429" strokeWidth="1" />
        </pattern>
        <pattern id="shingle" width="22" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 12 H22 M0 0 V12" stroke="rgba(0,0,0,0.28)" strokeWidth="1.2" fill="none" />
          <path d="M11 6 V12" stroke="rgba(0,0,0,0.16)" strokeWidth="1" />
        </pattern>
        <pattern id="planks" width="26" height="6" patternUnits="userSpaceOnUse">
          <rect width="26" height="6" fill="#7a5a3c" /><path d="M0 0 V6" stroke="#5a4029" strokeWidth="1" />
        </pattern>
        <clipPath id="scene"><rect width="1000" height="560" rx="20" /></clipPath>
      </defs>
      <g clipPath="url(#scene)">
        {/* sky */}
        <rect width="1000" height="560" fill="url(#skyg)" />
        <g className="stars" style={{ opacity: isDay ? 0 : 0.9 }}>
          {[[90, 60], [210, 30], [330, 90], [450, 44], [590, 80], [700, 28], [820, 66], [930, 40], [150, 130], [640, 104], [880, 130], [60, 210], [800, 200], [940, 240], [190, 250]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 ? 1.2 : 1.8} fill="#fff" style={{ animationDelay: `${i * 0.37}s` }} />
          ))}
        </g>
        <ellipse cx="40" cy={GROUND} rx="280" ry="140" fill="url(#dawng)" className="horizon-glow" style={{ opacity: h >= 5 && h <= 7 ? 1 : 0 }} />
        <ellipse cx="960" cy={GROUND} rx="280" ry="140" fill="url(#dawng)" className="horizon-glow" style={{ opacity: h >= 17 && h <= 18 ? 1 : 0 }} />
        <g className="orb" style={{ transform: `translate(${sunX.toFixed(1)}px, ${sunY.toFixed(1)}px)` }}>
          <circle r="62" fill="url(#sung)" className="sun-halo" />
          <g className="sun-rays" style={{ opacity: 0.25 + sunPower * 0.75 }}>
            {Array.from({ length: 8 }).map((_, i) => <line key={i} x1="0" y1="-34" x2="0" y2="-46" transform={`rotate(${i * 45})`} />)}
          </g>
          <circle r="24" fill="#ffe27a" />
        </g>
        <g className="orb" style={{ transform: `translate(${(1000 - sunX).toFixed(1)}px, ${(2 * GROUND - sunY).toFixed(1)}px)` }}>
          <circle r="18" fill="#e6ebff" />
          <circle r="16" cx="8" cy="-5" style={{ fill: top }} className="sky-stop" />
        </g>
        <g className="clouds" style={{ opacity: isDay ? 0.85 : 0.12 }}>
          <path d="M120 96 q8 -22 32 -16 q14 -20 38 -6 q26 -4 26 18 q0 12 -16 12 h-76 q-18 0 -4 -8 Z" className="cloud a" />
          <path d="M760 150 q6 -16 24 -12 q10 -15 28 -4 q20 -3 20 13 q0 9 -12 9 h-57 q-13 0 -3 -6 Z" className="cloud b" />
        </g>

        {/* land */}
        <path d={`M0 470 Q170 428 350 462 T720 452 T1000 468 V${GROUND} H0 Z`} className="hills" />
        <rect y={GROUND} width="1000" height="60" fill="url(#lawng)" />
        <rect y={GROUND} width="1000" height="60" className="night-shade" style={{ opacity: isDay ? 0 : 0.6 }} />
        <text x="16" y="544" className="compass">E · sunrise</text>
        <text x="984" y="544" textAnchor="end" className="compass">sunset · W</text>

        {/* utility pole and service line */}
        {hasGrid && (
          <g className={`pole${outage ? ' out' : ''}`}>
            <path d={`M796 286 V${GROUND + 4}`} className="pole-post" />
            <path d="M778 304 H814 M783 304 v-7 M809 304 v-7" className="pole-arm" />
            <path d="M796 304 Q900 322 1000 300" className="wire" />
          </g>
        )}

        {/* house shell */}
        <rect x="318" y="96" width="34" height="62" fill="url(#brick)" className="edge" />
        <rect x="313" y="90" width="44" height="9" rx="2" className="cap" />
        <rect x="240" y="250" width="520" height={GROUND - 250} fill="url(#brick)" className="edge" />
        <rect x="232" y={GROUND - 2} width="536" height="12" rx="2" className="footing" />
        {Object.entries(ROOMS).map(([k, r]) => <rect key={k} x={r.x} y={r.y} width={r.w} height={r.h} style={{ fill: r.tint }} />)}
        <rect x="610" y="380" width="140" height="120" className="garage" />
        {[[250, 366, 250], [510, 366, 240], [250, 496, 190], [450, 496, 150]].map(([x, y, w], i) => <rect key={i} x={x} y={y} width={w} height="4" fill="url(#planks)" />)}
        <rect x="610" y="496" width="140" height="4" className="slab" />

        {/* rooms: furniture, windows, lamps and the appliances that have been added */}
        <g {...hot(onPick, 'appliances', 'Add an appliance')}>
          {Object.entries(ROOMS).map(([k, r]) => (
            <g key={k}>
              {r.win && (
                <g transform={`translate(${r.win},${r.y + 22})`}>
                  <rect width="58" height="46" rx="2" style={{ fill: bottom }} className="sky-stop" />
                  <path d="M0 0 H58 V46 H0 Z M29 0 V46 M0 23 H58" className="win-frame" />
                  <path d="M-4 48 H62" className="win-sill" />
                </g>
              )}
              <path d={`M${r.lamp} ${r.y} v12`} className="cord" />
              <path d={`M${r.lamp - 9} ${r.y + 22} l4 -10 h10 l4 10 Z`} className={`shade${lightsOn ? ' on' : ''}`} />
              <circle cx={r.lamp} cy={r.y + 26} r="30" className={`lamp-glow${lightsOn ? ' on' : ''}`} />
            </g>
          ))}
          <path d="M258 366 v-22 h6 v8 h74 q6 0 6 6 v8 Z" className="furn" />
          <rect x="266" y="343" width="22" height="9" rx="4" className="pillow" />
          <path d="M258 496 v-24 q0 -6 6 -6 h62 q6 0 6 6 v24 Z" className="furn" />
          {placed.map((l) => {
            const on = powered && activeIds.has(l.id);
            return (
              <g key={l.id} transform={`translate(${l.x},${l.y})`} className={`ap${on ? ' on' : ''}`}>
                <Appliance kind={l.kind} on={on} />
                {l.qty > 1 && <text y={l.kind === 'aircon' ? 27 : -58} textAnchor="middle" className="ap-qty">×{l.qty}</text>}
                <title>{`${l.name}${l.qty > 1 ? ` ×${l.qty}` : ''}`}</title>
              </g>
            );
          })}
          {!loads.length && (
            <g>
              <rect x="520" y="284" width="134" height="60" rx="10" className="slot hot-outline" />
              <text x="587" y="319" textAnchor="middle" className="slot-text mid">+ Add appliances</text>
            </g>
          )}
          {extra > 0 && <text x="594" y="394" textAnchor="end" className="ap-qty">+{extra} more not drawn</text>}
          {Object.entries(ROOMS).map(([k, r]) => <rect key={k} x={r.x} y={r.y} width={r.w} height={r.h} className="room-hit hot-outline" />)}
        </g>
        {Object.entries(ROOMS).map(([k, r]) => (
          <rect key={k} x={r.x} y={r.y} width={r.w} height={r.h} className="room-dark" style={{ opacity: isDay ? 0 : lightsOn ? 0.05 : 0.5 }} />
        ))}
        {short && <path d="M252 252 H748 V368 H252 Z M252 382 H598 V498 H252 Z" className="alarm-room" />}

        {/* structure in front of the rooms */}
        <rect x="250" y="370" width="500" height="10" className="slab" />
        <rect x="500" y="250" width="10" height="120" className="partition" />
        <rect x="440" y="380" width="10" height="120" className="partition" />
        <rect x="600" y="380" width="10" height="120" className="partition" />

        {/* roof and the array */}
        <polygon points="215,250 300,130 700,130 785,250" fill="url(#roofg)" />
        <polygon points="215,250 300,130 700,130 785,250" fill="url(#shingle)" className="edge" />
        <rect x="209" y="248" width="582" height="8" rx="2" className="fascia" />
        <g {...hot(onPick, 'panels', shown ? 'Change the solar panels' : 'Add solar panels')}>
          <rect x="318" y="136" width="364" height="110" rx="6" className={shown ? 'roof-hit hot-outline' : 'slot hot-outline'} />
          {grid && Array.from({ length: shown }).map((_, i) => (
            <g key={i} transform={`translate(${(grid.x + (i % grid.cols) * (grid.w + grid.gap)).toFixed(1)},${(grid.y + Math.floor(i / grid.cols) * (grid.h + grid.gap)).toFixed(1)})`}>
              <rect width={grid.w.toFixed(1)} height={grid.h.toFixed(1)} rx="1.5" className={`pcell${sunPower > 0.05 ? ' live' : ''}`}
                style={{ fill: `rgb(${Math.round(16 + sunPower * 36)},${Math.round(30 + sunPower * 92)},${Math.round(66 + sunPower * 150)})`, transitionDelay: `${i * 12}ms` }} />
              {grid.w > 12 && <path d={`M${(grid.w / 2).toFixed(1)} 0 V${grid.h.toFixed(1)} M0 ${(grid.h / 3).toFixed(1)} H${grid.w.toFixed(1)} M0 ${((grid.h * 2) / 3).toFixed(1)} H${grid.w.toFixed(1)}`} className="pcell-grid" />}
            </g>
          ))}
          {!shown && <text x="500" y="196" textAnchor="middle" className="slot-text">+ Add solar panels</text>}
          {panelCount > shown && <text x="676" y="150" textAnchor="end" className="ap-qty">+{panelCount - shown} more</text>}
          <title>{panelLabel || 'Solar panels'}</title>
        </g>

        {/* wiring */}
        {controllerMode ? (
          <>
            <Flow d="M690 246 H746 V385 H649 V390" kw={f(row.pv)} max={max} color="var(--solar)" />
            <Flow d="M649 434 V448" kw={f(row.pv)} max={max} color="var(--solar)" />
            <Flow d="M713 434 V448" kw={f(acOut / (sim.eff || 1))} max={max} color="var(--battery)" reverse />
          </>
        ) : (
          <>
            <Flow d="M690 246 H746 V412 H742" kw={f(row.pv)} max={max} color="var(--solar)" />
            {hasBatt && <Flow d="M713 434 V448" kw={f(row.charge || row.discharge)} max={max} color="var(--battery)" reverse={row.discharge > 0.005} />}
          </>
        )}
        <Flow d="M684 404 H612 V375 H262" kw={f(served)} max={max} color="var(--solar-soft)" />
        {hasGrid && <Flow d="M742 398 H764 L796 304" kw={outage ? 0 : f(gridKw)} max={max} color="var(--grid)" reverse={row.gridImport > 0.005} />}
        {hasGrid && outage && <path d="M772 338 l16 16 m0 -16 l-16 16" className="cut" />}

        {/* equipment room */}
        <g {...hot(onPick, 'inverters', have.inverter ? 'Change the inverter' : 'Add an inverter')}>
          {have.inverter ? (
            <>
              <rect x="684" y="390" width="58" height="44" rx="5" className="inv-body hot-outline" />
              <rect x="692" y="398" width="24" height="12" rx="2" className="inv-screen" />
              <circle cx="732" cy="404" r="3" className={`ap-led${live && acOut > 0.005 ? ' on' : ''}`} />
              <path d="M692 422 H734 M692 427 H734" className="inv-vent" />
              {inverterCount > 1 && <text x="738" y="388" textAnchor="end" className="ap-qty">×{inverterCount}</text>}
            </>
          ) : (
            <>
              <rect x="684" y="390" width="58" height="44" rx="5" className="slot hot-outline" />
              <text x="713" y="416" textAnchor="middle" className="slot-text small">+ Inverter</text>
            </>
          )}
          <title>{inverterLabel || 'Inverter'}</title>
        </g>
        {controllerMode && (
          <g {...hot(onPick, 'controllers', have.controller ? 'Change the charge controller' : 'Add a charge controller')}>
            {have.controller ? (
              <>
                <rect x="620" y="390" width="58" height="44" rx="5" className="ctrl-body hot-outline" />
                <rect x="628" y="398" width="42" height="12" rx="2" className="inv-screen" />
                <circle cx="634" cy="424" r="3" className={`ap-led${live && row.pv > 0.005 ? ' on' : ''}`} />
                {controllerCount > 1 && <text x="674" y="388" textAnchor="end" className="ap-qty">×{controllerCount}</text>}
              </>
            ) : (
              <>
                <rect x="620" y="390" width="58" height="44" rx="5" className="slot hot-outline" />
                <text x="649" y="416" textAnchor="middle" className="slot-text small">+ Controller</text>
              </>
            )}
            <title>{controllerLabel || 'Charge controller'}</title>
          </g>
        )}
        {hasBatt && (
          <g {...hot(onPick, 'batteries', battShown ? 'Change the battery' : 'Add a battery')}>
            {battShown ? (
              <>
                {Array.from({ length: battShown }).map((_, i) => (
                  <g key={i} transform={`translate(${(620 + (i % 3) * (bW + 3)).toFixed(1)},${(448 + Math.floor(i / 3) * (bH + 3)).toFixed(1)})`}>
                    <rect width={bW.toFixed(1)} height={bH.toFixed(1)} rx="3" className="batt-mod hot-outline" />
                    <rect x="3" y={(bH - 9).toFixed(1)} width={(bW - 6).toFixed(1)} height="6" rx="3" className="batt-track" />
                    {live && sim.bankOk && <rect x="3" y={(bH - 9).toFixed(1)} width={((bW - 6) * soc).toFixed(1)} height="6" rx="3" className={`batt-fill${row.charge > 0.005 ? ' charging' : ''}`} style={{ fill: battLow ? 'var(--crit)' : 'var(--battery)' }} />}
                    <circle cx="6" cy="6" r="1.8" className={`ap-led${live && sim.bankOk ? ' on' : ''}`} />
                  </g>
                ))}
                {batteryCount > battShown && <text x="742" y="446" textAnchor="end" className="ap-qty">+{batteryCount - battShown}</text>}
              </>
            ) : (
              <>
                <rect x="620" y="448" width="122" height="47" rx="5" className="slot hot-outline" />
                <text x="681" y="475" textAnchor="middle" className="slot-text small">+ Battery</text>
              </>
            )}
            <title>{batteryLabel || 'Battery'}</title>
          </g>
        )}

        {/* garden */}
        <ellipse cx="222" cy={GROUND + 2} rx="26" ry="14" className="bush" />
        <ellipse cx="198" cy={GROUND + 5} rx="16" ry="9" className="bush b" />
        <ellipse cx="776" cy={GROUND + 4} rx="18" ry="10" className="bush b" />

        {/* readings */}
        <Plaque x={14} y={312} title="Solar panels" sub={panelCount ? `×${panelCount}` : ''} kind="panels" onPick={onPick} tone={live && row.pv > 0.005 ? 'live-solar' : ''}
          state={status(panelCount > 0, pvDown ? 'Off (no grid)' : row.pv > 0.005 ? <Num value={row.pv} /> : isDay ? 'Idle' : 'Night')} />
        <Plaque x={14} y={372} title="Appliances" sub={live && loads.length ? `${row.active.length} of ${loads.length} on` : ''} kind="appliances" onPick={onPick} tone={short ? 'alert' : powered ? 'live' : ''}
          state={status(loads.length > 0, short ? <>{fmt(row.unmet, 2)} kW short</> : <Num value={row.load} />)} />
        {controllerMode && (
          <Plaque x={14} y={432} title="Controller" sub={have.controller && controllerCount > 1 ? `×${controllerCount}` : ''} kind="controllers" onPick={onPick} tone={live && row.pv > 0.005 ? 'live' : ''}
            state={status(have.controller, sim.ctrlKw ? <>{fmt(row.pv, 2)} / {fmt(sim.ctrlKw, 1)} kW</> : 'Not ready')} />
        )}
        <Plaque x={812} y={312} title="Inverter" sub={have.inverter && inverterCount > 1 ? `×${inverterCount}` : ''} kind="inverters" onPick={onPick} tone={live && acOut > 0.005 ? 'live' : ''}
          state={status(have.inverter, <>{fmt(acOut, 2)} / {fmt(sim.invKw, 1)} kW</>)} />
        {hasBatt && (
          <Plaque x={812} y={372} title="Battery" sub={live && sim.bankOk ? `${Math.round(soc * 100)}%` : battShown ? `×${batteryCount}` : ''} kind="batteries" onPick={onPick} tone={live && row.charge > 0.005 ? 'live-batt' : ''}
            state={status(battShown > 0, !sim.bankOk ? 'Not compatible' : row.charge > 0.005 ? <>Charging <Num value={row.charge} /></> : row.discharge > 0.005 ? <>Supplying <Num value={row.discharge} /></> : soc >= 0.995 ? 'Full' : battLow ? 'Empty (reserve)' : 'Holding')}>
            {battShown > 0 && (
              <g transform="translate(84,8)">
                <rect width="42" height="14" rx="4" className="gauge-shell" />
                <rect x="43" y="4" width="3" height="6" rx="1" className="gauge-tip" />
                {live && sim.bankOk && <rect x="2" y="2" width={(38 * soc).toFixed(1)} height="10" rx="2.5" className={`batt-fill${row.charge > 0.005 ? ' charging' : ''}`} style={{ fill: battLow ? 'var(--crit)' : 'var(--battery)' }} />}
              </g>
            )}
          </Plaque>
        )}
        {hasGrid && (
          <Plaque x={812} y={432} title="Utility grid" tone={outage ? 'alert' : live && gridKw > 0.005 ? 'live-grid' : ''}
            state={outage ? 'Brownout' : !live ? 'Connected' : row.gridExport > 0.005 ? <>Selling <Num value={row.gridExport} /></> : row.gridImport > 0.005 ? <>Buying <Num value={row.gridImport} /></> : 'Standby'} />
        )}

        <text x="24" y="40" className="clock">{live ? hourLabel(h) : 'Build your house'}</text>
        {outage && <text x="976" y="40" textAnchor="end" className="outage-flag">⚠ Brownout simulated</text>}
      </g>
    </svg>
  );
}
