import { useState } from 'react';
import useIssueTimer, { formatClock } from '../hooks/useIssueTimer';
import { ClockBadge } from './Stopwatch';

/** Cronómetro del panel de detalle, con el botón para registrar ese tiempo en Jira. */
export default function TimerLogger({ issueKey, onLogged }) {
  const { timer, failed, running, seconds, reload } = useIssueTimer(issueKey);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  if (failed) return <p className="text-xs text-slate-400">No se pudo consultar el cronómetro.</p>;
  if (!timer) return <p className="text-xs text-slate-400">⏱ …</p>;

  const pending = Math.max(0, seconds - timer.loggedUpTo);

  // Propone todo lo pendiente (en minutos completos); se puede reducir.
  function openForm() {
    const minutes = Math.floor(pending / 60);
    setForm({ hours: String(Math.floor(minutes / 60)), minutes: String(minutes % 60) });
    setError(null);
    setNotice(null);
  }

  const chosen = form ? (Number(form.hours) || 0) * 3600 + (Number(form.minutes) || 0) * 60 : 0;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/issues/${issueKey}/timer/log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seconds: Math.round(chosen) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error desconocido');
      await reload();
      setForm(null);
      setNotice(`Se registraron ${formatClock(Math.round(chosen))} en Jira.`);
      onLogged(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <ClockBadge seconds={seconds} running={running} />
        <span className="text-xs text-slate-500">Sin registrar: {formatClock(pending)}</span>
        {!form && (
          <button
            type="button"
            onClick={openForm}
            disabled={pending < 60}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            ➕ Agregar tiempo cronometrado
          </button>
        )}
      </div>

      {form && (
        <div className="space-y-2 rounded-xl bg-slate-50 p-3 text-xs">
          <p className="text-slate-600">
            ¿Cuánto registrar en {issueKey}? El cronómetro cuenta noches y fines de semana: descuenta lo que no trabajaste.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {[
              ['hours', 'horas'],
              ['minutes', 'minutos'],
            ].map(([field, label]) => (
              <label key={field} className="flex items-center gap-1 text-slate-500">
                <input
                  type="number"
                  min="0"
                  value={form[field]}
                  onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                  className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-slate-800 outline-none focus:border-indigo-400"
                />
                {label}
              </label>
            ))}
          </div>
          <p className="text-slate-400">
            Lo que dejes fuera se da por descartado y no volverá a aparecer como pendiente.
          </p>
          {chosen > pending && <p className="text-red-600">No puede superar lo que está sin registrar.</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setForm(null)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-500 hover:bg-slate-100"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving || chosen < 60 || chosen > pending}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Registrando…' : 'Confirmar registro'}
            </button>
          </div>
        </div>
      )}

      {error && <p className="rounded-lg bg-red-50 px-2 py-1 text-xs text-red-600">{error}</p>}
      {notice && <p className="rounded-lg bg-emerald-50 px-2 py-1 text-xs text-emerald-700">{notice}</p>}
    </div>
  );
}
