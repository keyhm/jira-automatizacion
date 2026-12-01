const { getClient } = require('./jiraClient');

function throwApiError(error, action) {
  if (error.response && [401, 403].includes(error.response.status)) {
    throw new Error(
      `${action} falló (${error.response.status}). Revisa el scope read:jira-work (o write:jira-work si es una edición).`
    );
  }
  const details = error.response?.data ? ` ${JSON.stringify(error.response.data)}` : '';
  throw new Error(`${action} falló.${details}`);
}

function isEmptyAdf(adf) {
  return !adf || !Array.isArray(adf.content) || adf.content.length === 0;
}

/**
 * Las imágenes del ADF traen un UUID de Media Services, no el id del adjunto. Se
 * emparejan por nombre de archivo para poder mostrarlas dentro de la app. Si hay
 * varios adjuntos con el mismo nombre no se adivina cuál es.
 */
function linkMediaToAttachments(node, attachments) {
  if (node.type === 'media' || node.type === 'mediaInline') {
    const matches = attachments.filter((a) => a.filename === node.attrs?.alt);
    if (matches.length === 1) {
      node.attrs.attachmentId = matches[0].id;
      node.attrs.mimeType = matches[0].mimeType;
    }
  }
  (node.content || []).forEach((child) => linkMediaToAttachments(child, attachments));
}

async function getIssueDescription(issueKey) {
  const client = await getClient();
  try {
    const { data } = await client.get(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
      params: { fields: 'description,attachment' },
    });
    const description = data.fields.description || null;
    if (description) linkMediaToAttachments(description, data.fields.attachment || []);
    return { description };
  } catch (error) {
    throwApiError(error, `La consulta de la descripción de ${issueKey}`);
  }
}

/**
 * mode "replace": reemplaza toda la descripción.
 * mode "append": agrega al final sin tocar lo que ya hay (se usa cuando la
 * descripción tiene imágenes, tablas, menciones u otros elementos que el editor
 * de la app no sabe reescribir sin perderlos).
 */
async function updateDescription(issueKey, adf, mode = 'replace') {
  if (isEmptyAdf(adf)) throw new Error('La descripción no puede quedar vacía.');

  let finalDoc = adf;
  if (mode === 'append') {
    const { description: current } = await getIssueDescription(issueKey);
    if (!isEmptyAdf(current)) {
      finalDoc = { type: 'doc', version: 1, content: [...current.content, ...adf.content] };
    }
  }

  const client = await getClient();
  try {
    await client.put(`/rest/api/3/issue/${encodeURIComponent(issueKey)}`, {
      fields: { description: finalDoc },
    });
  } catch (error) {
    throwApiError(error, `El cambio de descripción de ${issueKey}`);
  }
}

module.exports = { getIssueDescription, linkMediaToAttachments, updateDescription };
