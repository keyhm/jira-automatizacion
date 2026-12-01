import useIssueTimer, { formatClock } from '../hooks/useIssueTimer';

export function ClockBadge({ seconds, running }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums ${
        running ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'
      }`}
      title={`Tiempo total en «En progreso» (reloj corrido, incluye noches y fines de semana)${running ? '. Corriendo.' : '. Detenido.'}`}
    >
      ⏱ {formatClock(seconds)}
    </span>
  );
}

/** Cronómetro compacto para las tablas. */
export default function Stopwatch({ issueKey }) {
  const { timer, failed, running, seconds } = useIssueTimer(issueKey);

  if (failed) {
    return (
      <span
        className="mt-1 block text-xs text-slate-400"
        title="No se pudo consultar el cronómetro. Si acabas de actualizar la app, reiníciala con Iniciar-App.bat."
      >
        ⏱ no disponible
      </span>
    );
  }
  if (!timer) return <span className="mt-1 block text-xs text-slate-400">⏱ …</span>;

  return (
    <span className="mt-1 inline-block">
      <ClockBadge seconds={seconds} running={running} />
    </span>
  );
}
