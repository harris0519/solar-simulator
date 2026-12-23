// Setup checklist (what is still missing) and the tips card.

export function SetupCard({ steps, ready, onAction, presets, onPreset }) {
  const left = steps.filter((s) => !s.done);
  if (!left.length) return null;
  const next = left[0].key;
  const done = steps.length - left.length;
  return (
    <div className="card setup">
      <div className="card-head">
        <h2>{ready ? 'Finish your system' : 'Build your system'}</h2>
        <span className="setup-count">{done} of {steps.length} done</span>
      </div>
      <p className="hint">
        {ready
          ? 'The simulation is running, but it is missing something below.'
          : `${done ? 'Some required devices are still missing.' : 'Nothing is selected yet.'} Add your devices in order; the simulation, charts, wiring diagram and costs appear once the required ones are chosen.`}
      </p>
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={s.key} className={s.done ? 'done' : s.key === next ? 'next' : ''}>
            <span className="step-mark" aria-hidden="true">{s.done ? '✓' : i + 1}</span>
            <div className="step-body">
              <strong>{s.title}{!s.done && <em className={`tag${s.required ? ' weak' : ''}`}>{s.required ? 'Required' : 'Recommended'}</em>}</strong>
              <p>{s.done ? s.doneText : s.message}</p>
              {!s.done && s.key === 'appliances' && (
                <div className="chips">
                  {presets.map((p) => <button key={p} onClick={() => onPreset(p)}>Start from "{p}"</button>)}
                </div>
              )}
            </div>
            {!s.done && <button className={`btn small${s.key === next ? ' primary' : ''}`} onClick={() => onAction(s.key)}>{s.action}</button>}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function TipsCard({ tips }) {
  if (!tips.length) return null;
  return (
    <div className="card">
      <h2>Tips</h2>
      <ul className="checks tips">
        {tips.map((t) => (
          <li key={t.id}>
            <span className="check-icon" aria-hidden="true">💡</span>
            <div><strong>{t.title}</strong><p>{t.detail}</p></div>
          </li>
        ))}
      </ul>
    </div>
  );
}
