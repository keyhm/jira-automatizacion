const { getClient } = require('./jiraClient');
const { linkMediaToAttachments } = require('./description');

function throwApiError(error, action) {
  if (error.response && [401, 403].includes(error.response.status)) {
    throw new Error(`${action} falló (${error.response.status}). Revisa el scope read:jira-work.`);
  }
  const details = error.response?.data ? ` ${JSON.stringify(error.response.data)}` : '';
  throw new Error(`${action} falló.${details}`);
}

// Campos personalizados internos de Jira que no aportan nada al leer la tarea.
const HIDDEN_CUSTOM_FIELDS = ['rank', 'clasificación', 'development', 'desarrollo'];

/** Convierte el valor de un campo de Jira a texto; null si está vacío o no es legible. */
function readValue(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value.startsWith('{') ? null : value;
  if (Array.isArray(value)) return value.map(readValue).filter(Boolean).join(', ') || null;
  const text = value.displayName || value.value || value.name || null;
  return text && value.child?.value ? `${text} / ${value.child.value}` : text;
}

function kindOf(value) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return 'date';
  if (/^\d{4}-\d{2}-\d{2}T/.test(value || '')) return 'datetime';
  return 'text';
}

function hours(seconds) {
  return seconds || seconds === 0 ? `${Math.round((seconds / 3600) * 100) / 100}h` : null;
}

function relatedIssue(issue, relation) {
  return {
    relation,
    key: issue.key,
    summary: issue.fields?.summary || '',
    status: issue.fields?.status?.name || '',
  };
}

/** Detalle completo de una tarea (sin comentarios, que tienen su propia consulta). */
async function getIssueDetail(issueKey) {
  const client = await getClient();
  try {
    const { data } = await client.get(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
      // editmeta dice qué campos se pueden editar y las prioridades disponibles.
      params: { fields: '*all', expand: 'names,editmeta' },
    });
    const f = data.fields;
    const attachments = f.attachment || [];
    if (f.description) linkMediaToAttachments(f.description, attachments);

    const field = (label, value, kind) => ({ label, value: value || null, kind: kind || 'text' });
    // Estado, prioridad y etiquetas van aparte porque se editan en la app.
    const details = [
      field('Responsable', f.assignee?.displayName || 'Sin asignar'),
      field('Informador', f.reporter?.displayName),
      field('Creador', f.creator?.displayName),
      field('Proyecto / principal', f.parent ? `${f.parent.key} · ${f.parent.fields?.summary || ''}` : null),
      field('Fecha de vencimiento', f.duedate, 'date'),
      field('Estimación original', hours(f.timeoriginalestimate)),
      field('Tiempo registrado', hours(f.timespent)),
      field('Tiempo restante', hours(f.timeestimate)),
      field('Componentes', readValue(f.components)),
      field('Versiones', readValue(f.fixVersions)),
      field('Resolución', f.resolution?.name),
      field('Creada', f.created, 'datetime'),
      field('Actualizada', f.updated, 'datetime'),
      field('Resuelta', f.resolutiondate, 'datetime'),
    ];

    // Campos personalizados con valor (Sprint, fecha de inicio, puntos, etc.).
    for (const [id, raw] of Object.entries(f)) {
      const label = data.names?.[id];
      if (!id.startsWith('customfield_') || !label) continue;
      if (HIDDEN_CUSTOM_FIELDS.includes(label.toLowerCase())) continue;
      const value = readValue(raw);
      if (value) details.push(field(label, value, kindOf(value)));
    }

    return {
      key: data.key,
      summary: f.summary,
      type: f.issuetype?.name || '',
      status: { name: f.status?.name || '', category: f.status?.statusCategory?.key || '' },
      priority: f.priority ? { id: f.priority.id, name: f.priority.name } : null,
      priorityOptions: (data.editmeta?.fields?.priority?.allowedValues || []).map((p) => ({
        id: p.id,
        name: p.name,
      })),
      labels: f.labels || [],
      labelsEditable: Boolean(data.editmeta?.fields?.labels),
      details,
      description: f.description || null,
      attachments: attachments.map((a) => ({
        id: a.id,
        filename: a.filename,
        mimeType: a.mimeType,
        size: a.size,
        author: a.author?.displayName || null,
        created: a.created,
      })),
      subtasks: (f.subtasks || []).map((s) => relatedIssue(s, 'Subtarea')),
      links: (f.issuelinks || [])
        .map((l) => {
          if (l.outwardIssue) return relatedIssue(l.outwardIssue, l.type?.outward);
          if (l.inwardIssue) return relatedIssue(l.inwardIssue, l.type?.inward);
          return null;
        })
        .filter(Boolean),
    };
  } catch (error) {
    throwApiError(error, `La consulta del detalle de ${issueKey}`);
  }
}

module.exports = { getIssueDetail };
