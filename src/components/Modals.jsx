import { useEffect, useMemo, useState } from 'react';
import { CUSTOM_FIELDS, finishCustom, validateCustom, label } from '../lib/catalog.js';
import { peso, fmt } from '../lib/hooks.js';

const KIND_NAME = { panels: 'solar panel', inverters: 'inverter', batteries: 'battery', appliances: 'appliance', controllers: 'charge controller' };
const TYPE_NAME = { grid_tied: 'Grid-tied', hybrid: 'Hybrid', off_grid: 'Off-grid', micro: 'Microinverter', lifepo4: 'LiFePO4', lead_acid: 'Lead-acid', battery_inverter: 'Battery inverter', mppt: 'MPPT', pwm: 'PWM' };

export function specLine(kind, c) {
  if (!c) return '';
  const parts = [];
  if (kind === 'panels') {
    parts.push(`${c.watts} W`, c.voc && `Voc ${c.voc} V`, c.isc && `Isc ${c.isc} A`, c.lengthMm && c.widthMm && `${c.lengthMm}×${c.widthMm} mm`);
  } else if (kind === 'controllers') {
    parts.push(`${c.maxChargeA} A ${TYPE_NAME[c.type] || ''}`, `PV up to ${c.maxPvV} V`, c.battVs?.length && `${c.battVs.join('/')} V battery`);
  } else if (kind === 'inverters' && c.type === 'battery_inverter') {
    parts.push(`${fmt(c.acW / 1000, 1)} kW battery inverter`, `${c.battV} V battery`, 'no solar input', c.effAssumed && 'efficiency assumed 90%');
  } else if (kind === 'inverters') {
    parts.push(`${fmt(c.acW / 1000, 1)} kW ${TYPE_NAME[c.type] || ''}`, c.maxPvW && `PV up to ${fmt(c.maxPvW / 1000, 1)} kW`, c.maxPvV && `${c.maxPvV} V max`, c.battV && `${c.battV} V battery`);
  } else if (kind === 'batteries') {
    parts.push(`${c.voltage} V`, c.ah && `${c.ah} Ah`, `${fmt(c.kwh, 2)} kWh`, TYPE_NAME[c.type] || c.type, c.cycles && `${fmt(c.cycles, 0)} cycles`);
  } else {
    parts.push(`${fmt(c.watts, 0)} W`, c.surgeMult > 1 && `start-up ×${c.surgeMult}`, c.duty != null && c.duty < 1 && `runs ${Math.round(c.duty * 100)}% of the time`);
  }
  return parts.filter(Boolean).join(' · ');
}

function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close">✕</button></header>
        {children}
      </div>
    </div>
  );
}

export function Picker({ kind, items, selectedId, allowedTypes, onPick, onClose, onCustom, onEdit, onDelete }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const types = useMemo(() => (kind === 'inverters' ? allowedTypes : kind === 'batteries' ? ['lifepo4', 'lead_acid'] : kind === 'controllers' ? ['mppt', 'pwm'] : []), [kind, allowedTypes]);
  const cats = useMemo(() => (kind === 'appliances' ? [...new Set(items.map((i) => i.category).filter(Boolean))] : []), [kind, items]);
  const list = items.filter((c) => {
    if (kind === 'inverters' && !allowedTypes.includes(c.type)) return false;
    if (type !== 'all' && c.type !== type && c.category !== type) return false;
    return `${c.brand || ''} ${c.model || ''} ${c.name || ''} ${c.category || ''}`.toLowerCase().includes(q.toLowerCase());
  });
  return (
    <Modal title={`Choose ${kind === 'appliances' ? 'an' : 'a'} ${KIND_NAME[kind]}`} onClose={onClose} wide>
      <div className="picker-bar">
        <input autoFocus placeholder="Search brand or model" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn primary" onClick={onCustom}>+ Custom {KIND_NAME[kind]}</button>
      </div>
      {(types.length > 1 || cats.length > 1) && (
        <div className="chips">
          <button className={type === 'all' ? 'on' : ''} onClick={() => setType('all')}>All</button>
          {[...types, ...cats].map((t) => <button key={t} className={type === t ? 'on' : ''} onClick={() => setType(t)}>{TYPE_NAME[t] || t}</button>)}
        </div>
      )}
      <ul className="pick-list">
        {list.map((c) => (
          <li key={c.id} className={c.id === selectedId ? 'sel' : ''}>
            <button className="pick-main" onClick={() => onPick(c)}>
              <span className="pick-name">
                {kind === 'appliances' ? c.name : label(c)}
                {c.custom && <em className="tag custom">Custom</em>}
                {c.generic && <em className="tag">Typical specs</em>}
                {c.priceConfidence === 'low' && <em className="tag weak">Unverified price</em>}
              </span>
              <span className="pick-spec">{specLine(kind, c)}</span>
            </button>
            {kind !== 'appliances' && (
              <span className="pick-price">
                {c.price != null ? <>{peso(c.price)}{c.priceMax && c.priceMax !== c.price ? <small> to {peso(c.priceMax)}</small> : null}</> : <small>No price</small>}
                {c.source && <a href={c.source} target="_blank" rel="noreferrer" title={c.seller || ''}>source</a>}
              </span>
            )}
            {c.custom && (
              <span className="pick-tools">
                <button className="link" onClick={() => onEdit(c)}>Edit</button>
                <button className="link danger" onClick={() => onDelete(c)}>Delete</button>
              </span>
            )}
          </li>
        ))}
        {!list.length && <li className="empty">Nothing matches. Add it as a custom {KIND_NAME[kind]}.</li>}
      </ul>
    </Modal>
  );
}

export function CustomForm({ kind, initial, onSave, onClose }) {
  const fields = CUSTOM_FIELDS[kind];
  const [raw, setRaw] = useState(() => {
    const base = Object.fromEntries(fields.map((f) => [f.key, f.type === 'select' ? f.options[0][0] : '']));
    if (initial) for (const f of fields) if (initial[f.key] != null) base[f.key] = String(initial[f.key]);
    return base;
  });
  const [tried, setTried] = useState(false);
  const errors = validateCustom(kind, raw);
  const set = (k, v) => setRaw((r) => ({ ...r, [k]: v }));
  const submit = (e) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errors).length) return;
    onSave(finishCustom(kind, raw, initial?.id));
  };
  return (
    <Modal title={`${initial ? 'Edit' : 'Add'} custom ${KIND_NAME[kind]}`} onClose={onClose}>
      <form onSubmit={submit} className="custom-form" noValidate>
        <p className="form-note">Enter the values from the product's datasheet or nameplate. Fields marked * are needed to simulate it; the rest sharpen the checks.</p>
        <div className="field-grid">
          {fields.map((f) => (
            <label key={f.key} className={tried && errors[f.key] ? 'err' : ''}>
              <span>{f.label}{f.required && ' *'}{f.unit ? <small> ({f.unit})</small> : null}</span>
              {f.type === 'select' ? (
                <select value={raw[f.key]} onChange={(e) => set(f.key, e.target.value)}>
                  {f.options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                </select>
              ) : (
                <input value={raw[f.key]} inputMode={f.type === 'text' ? 'text' : 'decimal'} placeholder={f.hint || ''} onChange={(e) => set(f.key, e.target.value)} />
              )}
              {tried && errors[f.key] && <small className="err-text">{errors[f.key]}</small>}
            </label>
          ))}
        </div>
        <footer>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary">{initial ? 'Save changes' : 'Add and use it'}</button>
        </footer>
      </form>
    </Modal>
  );
}
