import { useState } from 'react';

// Jira no admite espacios dentro de una etiqueta: cada palabra es una etiqueta.
function splitLabels(text) {
  return text.split(/[\s,]+/).filter(Boolean);
}

/** Agrega y quita etiquetas; los cambios se aplican en Jira al guardar. */
export default function LabelsEditor({ issueKey, labels, editable, onChanged }) {
  const [draft, setDraft] = useState(labels);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  if (!editable) return <span>{labels.join(', ') || '—'}</span>;

  const next = [...new Set([...draft, ...splitLabels(text)])];
  const dirty = next.length !== labels.length || next.some((l) => !labels.includes(l));

  function addTyped() {
    setDraft(next);
    setText('');
  }

  function cancel() {
    setDraft(labels);
    setText('');
    setError(null);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/issues/${issueKey}/labels`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ labels: next }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Error desconocido');
      }
      setDraft(next);
      setText('');
      onChanged(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2">
      {draft.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {draft.map((label) => (
            <li
              key={label}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700"
            >
              {label}
              <button
                type="button"
                onClick={() => setDraft(draft.filter((l) => l !== label))}
                aria-label={`Quitar ${label}`}
                className="hover:text-red-600"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            addTyped();
          }
        }}
        placeholder="Nueva etiqueta y Enter"
        aria-label="Nueva etiqueta"
        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-700 outline-none focus:border-indigo-400"
      />
      {dirty && (
        <div className="flex gap-2 text-xs">
          <button
            type="button"
            onClick={cancel}
            className="flex-1 rounded-lg border border-slate-200 py-1 text-slate-500 hover:bg-slate-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="flex-1 rounded-lg bg-indigo-600 py-1 text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving ? 'Guardando…' : 'Guardar etiquetas'}
          </button>
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
