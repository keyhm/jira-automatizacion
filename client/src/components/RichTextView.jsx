/**
 * Render de solo lectura del ADF de Jira. Se hace a mano (en vez de montar un
 * editor por cada comentario) porque en el Tablero puede haber decenas visibles
 * a la vez y montar un TipTap por cada uno sería innecesariamente pesado.
 */

const MARK_WRAPPERS = {
  strong: (child, i) => <strong key={i}>{child}</strong>,
  em: (child, i) => <em key={i}>{child}</em>,
  underline: (child, i) => <u key={i}>{child}</u>,
  strike: (child, i) => <s key={i}>{child}</s>,
  code: (child, i) => <code key={i}>{child}</code>,
};

function renderText(node, key) {
  let el = node.text;

  for (const mark of node.marks || []) {
    if (mark.type === 'textColor') {
      el = <span key={key} className="adf-color" style={{ '--adf-color': mark.attrs?.color }}>{el}</span>;
    } else if (mark.type === 'link') {
      el = (
        <a key={key} href={mark.attrs?.href} target="_blank" rel="noreferrer">
          {el}
        </a>
      );
    } else if (MARK_WRAPPERS[mark.type]) {
      el = MARK_WRAPPERS[mark.type](el, key);
    }
  }

  return <span key={key}>{el}</span>;
}

function renderMedia(node, key) {
  const { type, url, id, attachmentId, mimeType, alt } = node.attrs || {};
  // Solo se puede pedir al servidor un id numérico de adjunto (no el UUID de Jira).
  const fileId = attachmentId || (/^\d+$/.test(id || '') ? id : null);
  const src = type === 'external' ? url : fileId ? `/api/attachments/${fileId}/content` : null;

  if (src && (!mimeType || mimeType.startsWith('image/'))) {
    return <img key={key} src={src} alt={alt || 'Imagen adjunta'} />;
  }
  if (src) {
    return <a key={key} href={src} target="_blank" rel="noreferrer">📎 {alt || 'Archivo adjunto'}</a>;
  }
  return <span key={key}>📎 {alt || 'Archivo adjunto'} (ver en Jira)</span>;
}

function renderNode(node, key) {
  const children = (node.content || []).map((child, i) => renderNode(child, `${key}-${i}`));

  switch (node.type) {
    case 'text':
      return renderText(node, key);
    case 'paragraph':
      return <p key={key}>{children}</p>;
    case 'heading': {
      const Tag = `h${Math.min(node.attrs?.level || 1, 3)}`;
      return <Tag key={key}>{children}</Tag>;
    }
    case 'bulletList':
      return <ul key={key}>{children}</ul>;
    case 'orderedList':
      return <ol key={key}>{children}</ol>;
    case 'listItem':
      return <li key={key}>{children}</li>;
    case 'codeBlock':
      return <pre key={key}><code>{children}</code></pre>;
    case 'blockquote':
      return <blockquote key={key}>{children}</blockquote>;
    case 'hardBreak':
      return <br key={key} />;
    case 'rule':
      return <hr key={key} />;
    case 'mediaSingle':
    case 'mediaGroup':
      return <div key={key}>{children}</div>;
    case 'media':
    case 'mediaInline':
      return renderMedia(node, key);
    // Elementos propios de Jira: sin esto, menciones, enlaces y tablas se perderían.
    case 'mention':
      return <span key={key} className="adf-mention">{node.attrs?.text || '@usuario'}</span>;
    case 'emoji':
      return <span key={key}>{node.attrs?.text || node.attrs?.shortName}</span>;
    case 'status':
      return <span key={key} className="adf-status">{node.attrs?.text}</span>;
    case 'date':
      return (
        <span key={key}>
          {new Date(Number(node.attrs?.timestamp)).toLocaleDateString('es-CO', { timeZone: 'UTC' })}
        </span>
      );
    case 'inlineCard':
    case 'blockCard':
    case 'embedCard':
      return node.attrs?.url ? (
        <a key={key} href={node.attrs.url} target="_blank" rel="noreferrer">{node.attrs.url}</a>
      ) : null;
    case 'table':
      return (
        <div key={key} className="adf-table">
          <table><tbody>{children}</tbody></table>
        </div>
      );
    case 'tableRow':
      return <tr key={key}>{children}</tr>;
    case 'tableHeader':
    case 'tableCell': {
      const Cell = node.type === 'tableHeader' ? 'th' : 'td';
      return (
        <Cell key={key} colSpan={node.attrs?.colspan} rowSpan={node.attrs?.rowspan}>{children}</Cell>
      );
    }
    case 'panel':
      return <div key={key} className="adf-panel">{children}</div>;
    case 'expand':
    case 'nestedExpand':
      return (
        <details key={key}>
          <summary>{node.attrs?.title || 'Ver más'}</summary>
          {children}
        </details>
      );
    case 'taskList':
    case 'decisionList':
      return <div key={key}>{children}</div>;
    case 'taskItem':
      return <div key={key}>{node.attrs?.state === 'DONE' ? '☑' : '☐'} {children}</div>;
    case 'decisionItem':
      return <div key={key}>◆ {children}</div>;
    default:
      return children.length ? <div key={key}>{children}</div> : null;
  }
}

export default function RichTextView({ adf, className = '' }) {
  if (!adf?.content?.length) return null;

  return (
    <div className={`rich-text-view ${className}`}>
      {adf.content.map((node, i) => renderNode(node, `n${i}`))}
    </div>
  );
}
