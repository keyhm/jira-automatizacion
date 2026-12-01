import { useCallback, useEffect, useState } from 'react';

export function formatClock(totalSeconds) {
  const pad = (n) => String(n).padStart(2, '0');
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${pad(hours)}:${pad(minutes)}:${pad(totalSeconds % 60)}`;
}

/**
 * Tiempo que una tarea ha estado En progreso según el historial de Jira. `seconds`
 * avanza en vivo mientras sigue en ese estado. Para volver a consultar tras un
 * cambio de estado, usa el estado como `key` del componente.
 */
export default function useIssueTimer(issueKey) {
  const [timer, setTimer] = useState(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/issues/${issueKey}/timer`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const fetchedAt = Date.now();
      setTimer({ ...data, fetchedAt });
      setNow(fetchedAt);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [issueKey]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const running = Boolean(timer?.running);
  useEffect(() => {
    if (!running) return undefined;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [running]);

  const seconds = timer
    ? timer.totalSeconds + (running ? Math.max(0, Math.floor((now - timer.fetchedAt) / 1000)) : 0)
    : 0;

  return { timer, failed, running, seconds, reload: load };
}
