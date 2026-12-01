const { getClient } = require('./jiraClient');

// Solo "En progreso" corre el cronómetro. Se compara por nombre: "En revisión",
// "Bloqueada" y "En Pausa" comparten la misma categoría de Jira y no deben contar.
const IN_PROGRESS_NAMES = ['en progreso', 'en proceso', 'en curso', 'in progress'];

function isInProgress(statusName) {
  return IN_PROGRESS_NAMES.includes((statusName || '').trim().toLowerCase());
}

function throwApiError(error, action) {
  if (error.response && [401, 403].includes(error.response.status)) {
    throw new Error(`${action} falló (${error.response.status}). Revisa el scope read:jira-work.`);
  }
  const details = error.response?.data ? ` ${JSON.stringify(error.response.data)}` : '';
  throw new Error(`${action} falló.${details}`);
}

/**
 * Suma el tiempo que la tarea ha pasado En progreso, a partir de sus cambios de
 * estado. `changes` = [{ at, from, to }] en cualquier orden.
 */
function computeTimeInProgress({ created, currentStatus, changes, now = Date.now() }) {
  const ordered = [...changes].sort((a, b) => new Date(a.at) - new Date(b.at));
  const initialStatus = ordered.length ? ordered[0].from : currentStatus;
  let startedAt = isInProgress(initialStatus) ? new Date(created).getTime() : null;
  let totalMs = 0;

  for (const change of ordered) {
    const at = new Date(change.at).getTime();
    if (isInProgress(change.to)) {
      if (startedAt === null) startedAt = at;
    } else if (startedAt !== null) {
      totalMs += at - startedAt;
      startedAt = null;
    }
  }

  const running = startedAt !== null;
  if (running) totalMs += Math.max(0, now - startedAt);
  return { totalSeconds: Math.floor(totalMs / 1000), running };
}

// El comentario de cada registro guarda hasta dónde del cronómetro quedó cubierto,
// para no registrar dos veces el mismo tiempo. Si se borra el registro, vuelve a
// aparecer como pendiente.
const LOG_PREFIX = 'Cronómetro: tiempo medido hasta';
const LOG_PATTERN = /Cronómetro: tiempo medido hasta (\d+):(\d{2}):(\d{2})/;

function formatClock(totalSeconds) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(totalSeconds / 3600))}:${pad(Math.floor((totalSeconds % 3600) / 60))}:${pad(totalSeconds % 60)}`;
}

function adfText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  return (node.text || '') + (node.content || []).map(adfText).join('');
}

/** Mayor tiempo del cronómetro ya cubierto por algún registro de trabajo. */
function loggedUpTo(worklogs) {
  return worklogs.reduce((max, w) => {
    const match = adfText(w.comment).match(LOG_PATTERN);
    if (!match) return max;
    return Math.max(max, Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]));
  }, 0);
}

async function getIssueTimer(issueKey) {
  const client = await getClient();
  const path = `/rest/api/3/issue/${encodeURIComponent(issueKey)}`;
  try {
    const { data: issue } = await client.get(path, { params: { fields: 'status,created' } });

    const changes = [];
    let startAt = 0;
    while (true) {
      const { data } = await client.get(`${path}/changelog`, { params: { startAt, maxResults: 100 } });
      for (const history of data.values) {
        for (const item of history.items) {
          if (item.fieldId === 'status' || item.field === 'status') {
            changes.push({ at: history.created, from: item.fromString, to: item.toString });
          }
        }
      }
      startAt += data.values.length;
      if (data.isLast || data.values.length === 0) break;
    }

    const timer = computeTimeInProgress({
      created: issue.fields.created,
      currentStatus: issue.fields.status.name,
      changes,
    });
    const { data: log } = await client.get(`${path}/worklog`, { params: { maxResults: 5000 } });
    return { ...timer, loggedUpTo: loggedUpTo(log.worklogs) };
  } catch (error) {
    throwApiError(error, `La consulta del cronómetro de ${issueKey}`);
  }
}

/**
 * Registra en Jira tiempo medido por el cronómetro. `seconds` puede ser menor que
 * lo pendiente (para descontar horas no trabajadas), pero no mayor.
 */
async function logTimerTime(issueKey, seconds) {
  const timer = await getIssueTimer(issueKey);
  const pending = timer.totalSeconds - timer.loggedUpTo;
  if (!Number.isInteger(seconds) || seconds < 60) {
    throw new Error('El tiempo a registrar debe ser de al menos 1 minuto.');
  }
  if (seconds > pending) {
    throw new Error(`Solo quedan ${formatClock(Math.max(0, pending))} del cronómetro sin registrar.`);
  }

  const client = await getClient();
  const path = `/rest/api/3/issue/${encodeURIComponent(issueKey)}`;
  try {
    await client.post(`${path}/worklog`, {
      timeSpentSeconds: seconds,
      comment: {
        type: 'doc',
        version: 1,
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: `${LOG_PREFIX} ${formatClock(timer.totalSeconds)}` }] },
        ],
      },
    });
  } catch (error) {
    throwApiError(error, `El registro de tiempo en ${issueKey}`);
  }

  // El tiempo ya quedó registrado: si falla esta relectura, no se reporta como error.
  try {
    const { data } = await client.get(path, { params: { fields: 'timespent,timeestimate' } });
    return {
      secondsLogged: data.fields.timespent || 0,
      remainingSeconds: data.fields.timeestimate || 0,
    };
  } catch {
    return {};
  }
}

module.exports = { getIssueTimer, logTimerTime, computeTimeInProgress, loggedUpTo };
