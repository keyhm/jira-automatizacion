const { getClient } = require('./jiraClient');

function throwApiError(error, action) {
  if (error.response && [401, 403].includes(error.response.status)) {
    throw new Error(`${action} falló (${error.response.status}). Revisa el scope read:jira-work.`);
  }
  const details = error.response?.data ? ` ${JSON.stringify(error.response.data)}` : '';
  throw new Error(`${action} falló.${details}`);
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

module.exports = { getIssueDescription, linkMediaToAttachments };
