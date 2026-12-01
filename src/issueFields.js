const { getClient } = require('./jiraClient');

function throwApiError(error, action) {
  if (error.response && [401, 403].includes(error.response.status)) {
    throw new Error(`${action} falló (${error.response.status}). Revisa el scope write:jira-work.`);
  }
  const details = error.response?.data ? ` ${JSON.stringify(error.response.data)}` : '';
  throw new Error(`${action} falló.${details}`);
}

async function updateField(issueKey, fields, action) {
  const client = await getClient();
  try {
    await client.put(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, { fields });
  } catch (error) {
    throwApiError(error, `${action} de ${issueKey}`);
  }
}

function updateIssuePriority(issueKey, priorityId) {
  return updateField(issueKey, { priority: { id: String(priorityId) } }, 'El cambio de prioridad');
}

/** Reemplaza todas las etiquetas de la tarea. */
function updateIssueLabels(issueKey, labels) {
  return updateField(issueKey, { labels }, 'El cambio de etiquetas');
}

module.exports = { updateIssuePriority, updateIssueLabels };
