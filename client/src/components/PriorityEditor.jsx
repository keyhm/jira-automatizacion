import { useState } from 'react';

/** Cambia la prioridad en Jira, con confirmación. */
export default function PriorityEditor({ issueKey, priority, options, onChanged }) {
  const [pending, setPending] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  if (options.length === 0) {
    return (
      <>
        <span>{priority?.name || '—'}</span>
        <p className="mt-1 text-[11px] font-normal text-amber-700">
          Jira no permite editarla: un administrador debe agregar «Prioridad» a la pantalla de edición del proyecto.
        </p>
      </>
    );
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/issues/${issueKey}/priority`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priorityId: pending.id }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Error desconocido');
      }
      onChanged(pending);
      setPending(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2">
      <select
        aria-label="Prioridad"
        value={pending?.id ?? priority?.id ?? ''}
        onChange={(e) => {
          const next = options.find((o) => o.id === e.target.value);
          setPending(next && next.id !== priority?.id ? next : null);
          setError(null);
        }}
        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-700 outline-none focus:border-indigo-400"
      >
        {!priority && <option value="">Sin prioridad</option>}
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
      </select>

      {pending && (
        <div className="flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => setPending(null)}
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
            {saving ? '…' : 'Confirmar'}
          </button>
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
