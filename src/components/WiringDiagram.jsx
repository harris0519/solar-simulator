import { fmt } from '../lib/hooks.js';

const GY = 560; // ground bus

function Badge({ n, x, y }) {
  if (!n) return null;
  return (
    <g transform={`translate(${x},${y})`} className="w-badge">
      <circle r="10" />
      <text textAnchor="middle" y="4">{n}</text>
    </g>
  );
}

// Label with its schedule number: badge then short spec text.
function Tag({ n, x, y, text, sub, anchor = 'start' }) {
  if (!n) return null;
  const dx = anchor === 'end' ? -15 : 15;
  return (
    <g>
      <Badge n={n} x={x} y={y} />
      <text x={x + dx} y={y + (sub ? -1 : 4)} textAnchor={anchor} className="w-spec">{text}</text>
      {sub && <text x={x + dx} y={y + 12} textAnchor={anchor} className="w-sub">{sub}</text>}
    </g>
  );
}

function Box({ x, y, w, h, title, lines = [], dashed }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="8" className={`w-box${dashed ? ' dashed' : ''}`} />
      <text x={x + 10} y={y + 18} className="w-title">{title}</text>
      {lines.map((l, i) => <text key={i} x={x + 10} y={y + 36 + i * 15} className="w-line">{l}</text>)}
    </g>
  );
}

const Dc = ({ x1, x2, y }) => (<><path d={`M${x1} ${y - 5} H${x2}`} className="w-pos" /><path d={`M${x1} ${y + 5} H${x2}`} className="w-neg" /></>);
const Breaker = ({ x, y, dc, vertical }) => (
  <g transform={`translate(${x},${y})${vertical ? ' rotate(90)' : ''}`}>
    <rect x="-15" y={dc ? -14 : -11} width="30" height={dc ? 28 : 22} rx="4" className="w-dev" />
    <path d="M-9 5 L8 -6" className="w-sym" /><circle cx="-9" cy="5" r="2" className="w-dot" /><circle cx="9" cy="5" r="2" className="w-dot" />
  </g>
);
const Fuse = ({ x, y, vertical }) => (
  <g transform={`translate(${x},${y})${vertical ? ' rotate(90)' : ''}`}>
    <rect x="-15" y="-8" width="30" height="16" rx="3" className="w-dev" /><path d="M-15 0 H15" className="w-sym" />
  </g>
);
const Spd = ({ x, y }) => (
  <g transform={`translate(${x},${y})`}>
    <rect x="-17" y="0" width="34" height="26" rx="4" className="w-dev" />
    <text textAnchor="middle" y="17" className="w-devtext">SPD</text>
    <path d={`M0 26 V${GY - y}`} className="w-gnd" />
  </g>
);

export default function WiringDiagram({ design: d, cfg, runs, onRuns, panelLabel, inverterLabel, batteryLabel, inverter, bank, sim, controller }) {
  if (!d) return <p className="hint">Choose panels, an inverter{cfg.topology === 'controller' && cfg.systemType === 'off_grid' ? ', a charge controller' : ''} and a compatible battery to see the wiring diagram.</p>;
  const cm = d.controllerMode;
  const { systemType } = cfg;
  const hybrid = systemType === 'hybrid';
  const offGrid = systemType === 'off_grid';
  const acY = hybrid ? 95 : 115;
  const panels = hybrid
    ? [{ y: 60, title: 'Main panel', sub: 'Other house loads', wire: d.nGridWire, brk: d.nGridBreaker, grid: true }, { y: 170, title: 'Essential loads', sub: 'Stay on in a brownout', wire: d.nLoadWire, brk: d.nLoadBreaker }]
    : offGrid
      ? [{ y: 80, title: 'Loads panel', sub: 'Your appliances', wire: d.nLoadWire, brk: d.nLoadBreaker }]
      : [{ y: 80, title: 'Main panel', sub: 'House loads', wire: d.nGridWire, brk: d.nGridBreaker, grid: true }];
  const last = panels[panels.length - 1];
  const spdY = panels[0].y + 78;
  const acSize = d.acCable ? `${d.acCable.parallel > 1 ? `${d.acCable.parallel}×` : ''}${d.acCable.mm2.toFixed(1)} mm² THHN` : 'see schedule';
  const set = (k) => (e) => onRuns({ ...runs, [k]: Math.max(1, Math.min(200, Number(e.target.value) || 1)) });

  return (
    <div className="wiring">
      <div className="runs">
        <label>Roof to inverter (m)<input value={runs.pv} inputMode="numeric" onChange={set('pv')} /></label>
        {d.hasBatt && <label>Battery to inverter (m)<input value={runs.batt} inputMode="numeric" onChange={set('batt')} /></label>}
        <label>Inverter to panel (m)<input value={runs.ac} inputMode="numeric" onChange={set('ac')} /></label>
        <button className="btn" onClick={() => window.print()}>Print diagram</button>
      </div>
      <div className="wiring-scroll">
        <svg viewBox="0 0 1120 600" className="wiring-svg" role="img" aria-label="Single-line wiring diagram. Each numbered marker matches a row in the schedule below.">
          {/* ground bus */}
          <path d={`M60 ${GY} H1070`} className="w-gnd" />
          <path d={`M1070 ${GY - 14} V${GY + 4} M1058 ${GY + 4} H1082 M1062 ${GY + 10} H1078 M1066 ${GY + 16} H1074`} className="w-gnd solid" />
          <Tag n={d.nGround} x={835} y={GY - 16} text="Ground bar, 6 mm² bonding, ground rod" />
          <path d={`M60 160 V${GY}`} className="w-gnd" />
          <text x="68" y="182" className="w-sub">panel frames and rails</text>
          <path d={`M560 ${cm ? 150 : 250} H545 V${GY}`} className="w-gnd" />
          {cm ? <path d={`M875 484 V${GY}`} className="w-gnd" /> : <path d={`M925 ${last.y + 70} V${GY}`} className="w-gnd" />}

          {/* PV array */}
          <Box x={30} y={70} w={150} h={90} title="PV array" lines={d.micro ? [`${cfg.panelCount} panels`, `${fmt(sim.arrayKw, 2)} kWp`, 'one microinverter each'] : [`${d.strings} string${d.strings > 1 ? 's' : ''} × ${d.per} panels`, `${fmt(sim.arrayKw, 2)} kWp`, `up to ${Math.round(d.vocCold)} V DC`]} />
          {!d.micro ? (
            <>
              <Dc x1={180} x2={560} y={115} />
              <Tag n={d.nPv} x={200} y={88} text={d.pvCable ? `${d.pvCable.mm2} mm² PV cable` : 'see schedule'} sub={d.pvCable ? `${fmt(d.pvCable.drop, 1)}% drop` : null} />
              <Box x={300} y={50} w={190} h={150} title="DC protection box" dashed />
              {d.needFuses && <><Fuse x={335} y={110} /><Tag n={d.nFuse} x={322} y={140} text={`${d.fuse} A fuses`} /></>}
              <Breaker x={390} y={115} dc />
              <Tag n={d.nDcBreaker} x={372} y={84} text={`${d.dcBreaker} A, ${d.vRating} V DC`} />
              <path d="M450 120 V150" className="w-neg" /><path d="M444 110 V150" className="w-pos" />
              <Spd x={447} y={150} />
              <Tag n={d.nDcSpd} x={478} y={184} text="DC SPD" anchor="end" />
              {d.nTrunk && <Tag n={d.nTrunk} x={528} y={34} text={d.pvTrunk ? `${d.pvTrunk.mm2} mm²` : ''} />}
              <text x="300" y="222" className="w-sub">{cm ? (d.inputs > 1 ? `Repeat for each of the ${d.inputs} controllers` : 'One charge controller') : d.inputs > 1 ? `Repeat for each of the ${d.inputs} MPPT inputs` : 'One MPPT input in use'}{d.perMppt > 1 ? `, ${d.perMppt} strings each` : ''}</text>
            </>
          ) : (
            <>
              <path d="M180 115 H560" className="w-ac" />
              <text x="200" y="100" className="w-spec">AC trunk cable from microinverters</text>
            </>
          )}

          {/* charge controller layout */}
          {cm && (
            <>
              <Box x={560} y={50} w={170} h={110} title="Charge controller" lines={[`${controller.maxChargeA} A ${controller.type.toUpperCase()}${d.ctrlN > 1 ? ` × ${d.ctrlN}` : ''}`, `PV limit ${controller.maxPvV} V`]} />
              <text x="566" y="119" className="w-port">PV</text>
              <text x="645" y="154" textAnchor="middle" className="w-port">BAT</text>
              {d.hasBatt && (
                <>
                  <path d="M640 160 V400" className="w-pos" /><path d="M650 160 V400" className="w-neg" />
                  <Breaker x={645} y={270} dc vertical />
                  <Tag n={d.nCtrlCable} x={676} y={212} text={d.ctrlCable ? `${d.ctrlCable.mm2} mm² cable` : 'see schedule'} sub={`up to ${d.ctrlA} A`} />
                  <Tag n={d.nCtrlBreaker} x={676} y={270} text={`${d.ctrlOcpd} A DC breaker`} />
                  <Box x={560} y={400} w={170} h={84} title="Battery bank" lines={[`${fmt(bank.voltage, 1)} V · ${fmt(bank.kwh, 1)} kWh`, bank.series > 1 ? `${bank.series} in series × ${bank.strings}` : `${bank.strings} in parallel`]} />
                  <path d={`M645 484 V${GY}`} className="w-gnd" />
                  <Dc x1={730} x2={800} y={442} />
                  <Fuse x={765} y={437} />
                  <Tag n={d.nBattCable} x={744} y={352} text={d.battCable ? `${d.battCable.parallel > 1 ? `${d.battCable.parallel}×` : ''}${d.battCable.mm2} mm² cable` : 'see schedule'} />
                  <Tag n={d.nBattFuse} x={744} y={378} text={`${d.battOcpd} A fuse`} />
                </>
              )}
              <Box x={800} y={400} w={150} h={84} title="Inverter" lines={[`${fmt(inverter.acW / 1000, 1)} kW${d.invN > 1 ? ` × ${d.invN}` : ''}`, `${fmt(d.iAc, 1)} A at 230 V`]} />
              <path d="M935 400 V150" className="w-ac" />
              <Breaker x={935} y={290} vertical />
              <Tag n={d.nLoadWire} x={912} y={236} text={acSize} anchor="end" />
              <Tag n={d.nLoadBreaker} x={912} y={290} text={`${d.acBreaker} A`} anchor="end" />
              <Box x={870} y={80} w={110} h={70} title="Loads panel" lines={['Your appliances']} />
            </>
          )}

          {/* inverter */}
          {!cm && <>
          <Box x={560} y={50} w={170} h={210} title={d.micro ? 'AC junction' : 'Inverter'} lines={d.micro ? [`${d.invN} microinverters`, `${fmt(sim.invKw, 1)} kW AC`] : [`${fmt(inverter.acW / 1000, 1)} kW ${hybrid ? 'hybrid' : offGrid ? 'off-grid' : 'grid-tied'}${d.invN > 1 ? ` × ${d.invN}` : ''}`, `${fmt(d.iAc, 1)} A at 230 V`]} />
          {!d.micro && <text x="566" y="119" className="w-port">PV</text>}
          {hybrid ? <><text x="724" y="99" textAnchor="end" className="w-port">GRID</text><text x="724" y="209" textAnchor="end" className="w-port">LOAD</text></> : <text x="724" y="119" textAnchor="end" className="w-port">AC</text>}
          </>}

          {/* battery */}
          {d.hasBatt && !cm && (
            <>
              <path d="M640 260 V400" className="w-pos" /><path d="M650 260 V400" className="w-neg" />
              <text x="645" y="254" textAnchor="middle" className="w-port">BAT</text>
              <Fuse x={640} y={345} vertical />
              <Tag n={d.nBattCable} x={672} y={296} text={d.battCable ? `${d.battCable.parallel > 1 ? `${d.battCable.parallel}×` : ''}${d.battCable.mm2} mm² battery cable` : 'see schedule'} sub={`up to ${Math.round(d.battA)} A`} />
              <Tag n={d.nBattFuse} x={672} y={348} text={`${d.battOcpd} A fuse / DC breaker`} sub="on the positive, near the battery" />
              <Box x={560} y={400} w={170} h={84} title="Battery bank" lines={[`${fmt(bank.voltage, 1)} V · ${fmt(bank.kwh, 1)} kWh`, bank.series > 1 ? `${bank.series} in series × ${bank.strings}` : `${bank.strings} in parallel`]} />
              <path d={`M645 484 V${GY}`} className="w-gnd" />
            </>
          )}

          {/* AC side */}
          {(cm ? [] : panels).map((p, i) => {
            const y = p.y + 35;
            return (
              <g key={i}>
                <path d={`M730 ${y} H870`} className="w-ac" />
                <Breaker x={800} y={y} />
                <Tag n={p.wire} x={745} y={y - 22} text={acSize} />
                <Tag n={p.brk} x={790} y={y + 26} text={`${d.acBreaker} A`} />
                <Box x={870} y={p.y} w={110} h={70} title={p.title} lines={[p.sub]} />
                {p.grid && (
                  <>
                    <path d={`M980 ${y} H1100`} className="w-ac" />
                    <circle cx="1035" cy={y} r="17" className="w-dev" /><text x="1035" y={y + 4} textAnchor="middle" className="w-devtext">kWh</text>
                    <Tag n={d.nMeter} x={1024} y={y - 32} text={cfg.netMetering ? 'Net meter' : 'Meter + CT'} />
                    <text x="1100" y={y + 22} textAnchor="end" className="w-sub">Utility</text>
                  </>
                )}
              </g>
            );
          })}
          <path d={`M980 ${panels[0].y + 58} H1010 V${spdY}`} className="w-ac thin" />
          <Spd x={1010} y={spdY} />
          <Tag n={d.nAcSpd} x={1042} y={spdY + 14} text="AC SPD" />
        </svg>
      </div>
      <div className="legend w-legend">
        <span><i className="key-wire" style={{ '--c': 'var(--w-pos)' }} />DC positive</span>
        <span><i className="key-wire" style={{ '--c': 'var(--w-neg)' }} />DC negative</span>
        <span><i className="key-wire" style={{ '--c': 'var(--w-ac)' }} />AC line and neutral</span>
        <span><i className="key-wire dash" style={{ '--c': 'var(--w-gnd)' }} />Ground</span>
        <span><i className="key-num">1</i>Row in the schedule below</span>
      </div>

      <h3>Wiring and protection schedule</h3>
      <div className="table-scroll">
        <table className="schedule">
          <thead><tr><th>#</th><th>Item</th><th>Size or rating</th><th>Qty</th></tr></thead>
          <tbody>
            {d.items.map((it) => (
              <tr key={it.n}>
                <td><i className="key-num">{it.n}</i></td>
                <td>{it.item}</td>
                <td><b>{it.spec}</b><small>{it.basis}</small></td>
                <td>{it.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">Components: {[panelLabel, cm && controller && `${d.ctrlN} × ${controller.brand} ${controller.model}`, inverterLabel, d.hasBatt && batteryLabel].filter(Boolean).join(' · ')}.</p>
      {d.notes.length > 0 && <ul className="w-notes">{d.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      <p className="hint warn-note">Preliminary sizing for planning and quotations, not a construction drawing. It uses 125% continuous-current factors, a 3% voltage-drop limit (1.5% for battery cables) and conservative wire ratings. Before installation, a licensed electrical engineer must check it against the Philippine Electrical Code, the inverter and battery manuals, and your actual cable routes, and sign the plans your LGU and utility require.</p>
    </div>
  );
}
