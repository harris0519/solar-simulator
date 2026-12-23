import { useMemo, useState } from 'react';
import { peso } from '../lib/hooks.js';

const range = (min, max) => (min != null && max != null && min !== max ? `${peso(min)} to ${peso(max)}` : peso(min ?? max));

// Installer package prices for a system of this size, interpolated between published sizes.
export function benchmark(benchmarks, type, kw) {
  const list = [...(benchmarks?.[type] || [])].sort((a, b) => a.kw - b.kw);
  if (!list.length || !kw) return null;
  if (list[0].perKw) return { min: list[0].min * kw, max: list[0].max * kw, source: list[0].source };
  const lo = list[0];
  const hi = list[list.length - 1];
  if (kw <= lo.kw) return { min: (lo.min * kw) / lo.kw, max: (lo.max * kw) / lo.kw, source: lo.source };
  if (kw >= hi.kw) return { min: (hi.min * kw) / hi.kw, max: (hi.max * kw) / hi.kw, source: hi.source, extrapolated: kw > hi.kw };
  const i = list.findIndex((b) => b.kw >= kw);
  const a = list[i - 1];
  const b = list[i];
  const t = (kw - a.kw) / (b.kw - a.kw);
  return { min: a.min + (b.min - a.min) * t, max: a.max + (b.max - a.max) * t, source: a.source };
}

export function PriceGuide({ bos, costs }) {
  const groups = useMemo(() => [...new Set(bos.map((b) => b.group))], [bos]);
  const [group, setGroup] = useState(groups[0]);
  const [q, setQ] = useState('');
  if (!bos.length && !costs.length) return null;
  const showCosts = group === 'Fees and labour';
  const rows = (showCosts ? costs.filter((c) => c.min != null || c.max != null) : bos.filter((b) => b.group === group))
    .filter((r) => `${r.item || r.name} ${r.brand || ''} ${r.specs || ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <details className="card">
      <summary><h2>Price guide: mounting, wiring, protection and fees</h2></summary>
      <p className="hint">Philippine listings for everything besides panels, inverters and batteries. One part can appear once per seller. Prices are as listed on the date researched and vary by store.</p>
      <div className="chips" style={{ marginTop: 10 }}>
        {[...groups, 'Fees and labour'].map((g) => <button key={g} className={group === g ? 'on' : ''} onClick={() => setGroup(g)}>{g}</button>)}
      </div>
      <input placeholder="Filter this list" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="table-scroll guide">
        <table>
          <thead><tr><th>Item</th><th>Price</th><th>Per</th><th>Seller</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} title={r.note || ''}>
                <td>{r.item || r.name}{r.brand && !String(r.item).includes(r.brand) ? <span className="muted"> · {r.brand}</span> : null}{r.specs ? <small>{r.specs}</small> : null}</td>
                <td>{range(r.min, r.max)}</td>
                <td>{String(r.unit || '').replace(/^per /, '')}</td>
                <td>{r.source ? <a href={r.source} target="_blank" rel="noreferrer">{r.seller ? r.seller.slice(0, 34) : 'source'}</a> : (r.seller || '').slice(0, 34)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan="4" className="muted">Nothing matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function GoodToKnow({ notes, netMetering }) {
  if (!notes.length && !netMetering) return null;
  return (
    <details className="card">
      <summary><h2>Good to know before you buy</h2></summary>
      {netMetering && (
        <>
          <h3>Net metering</h3>
          <p className="prose">{netMetering.summary}</p>
        </>
      )}
      <h3>Common limits and risks</h3>
      <ul className="notes">
        {notes.map((n) => (
          <li key={n.id}>
            <strong>{n.title}</strong>
            <p>{n.detail}{n.source && <> <a href={n.source} target="_blank" rel="noreferrer">source</a></>}</p>
          </li>
        ))}
      </ul>
    </details>
  );
}
