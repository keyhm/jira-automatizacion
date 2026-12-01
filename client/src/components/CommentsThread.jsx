import { useState } from 'react';
import RichTextEditor from './RichTextEditor';
import RichTextView from './RichTextView';

function formatDate(iso) {
  return new Date(iso).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Lista de comentarios. `thread` es lo que devuelve useComments. */
export function CommentList({ thread }) {
  const { comments, loading, error, deletingId, remove } = thread;
  const [expanded, setExpanded] = useState(new Set());

  function toggleExpanded(id) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-3">
      {loading && <p className="py-4 text-center text-xs text-slate-400">Cargando…</p>}
      {error && <p className="rounded-lg bg-red-50 px-2 py-1 text-xs text-red-600">{error}</p>}
      {comments?.map((c) => {
        const isLong = (c.body?.length || 0) > 320;
        const isExpanded = expanded.has(c.id);
        return (
          <div key={c.id} className="group rounded-lg bg-slate-50 px-3 py-2 text-xs">
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {c.authorAvatar && <img src={c.authorAvatar} alt="" className="h-5 w-5 rounded-full" />}
                <span className="font-medium text-slate-700">{c.author}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-400">{formatDate(c.created)}</span>
                <button
                  onClick={() => remove(c.id)}
                  disabled={deletingId === c.id}
                  className="text-slate-300 opacity-0 transition hover:text-red-500 group-hover:opacity-100"
                  title="Eliminar comentario"
                >
                  🗑
                </button>
              </div>
            </div>
            <div className={`relative ${isLong && !isExpanded ? 'max-h-56 overflow-hidden' : ''}`}>
              {c.bodyAdf ? (
                <RichTextView adf={c.bodyAdf} />
              ) : (
                <p className="whitespace-pre-wrap text-slate-700">{c.body}</p>
              )}
              {isLong && !isExpanded && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-50" />
              )}
            </div>
            {isLong && (
              <button
                onClick={() => toggleExpanded(c.id)}
                className="mt-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
              >
                {isExpanded ? 'Ver menos' : 'Ver más'}
              </button>
            )}
          </div>
        );
      })}
      {comments?.length === 0 && !loading && (
        <p className="py-4 text-center text-xs text-slate-400">Sin comentarios todavía.</p>
      )}
    </div>
  );
}

/** Editor para escribir y enviar un comentario nuevo. */
export function CommentComposer({ thread }) {
  const { comments, doc, setDoc, editorKey, hasDraft, sending, uploadImage, send } = thread;

  return (
    <div className="space-y-2">
      <RichTextEditor
        key={editorKey}
        value={doc}
        onChange={setDoc}
        minHeight={70}
        maxHeight={160}
        placeholder="Escribe un comentario…"
        onImageUpload={uploadImage}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400">Las imágenes se adjuntan al issue en Jira.</span>
        <button
          onClick={send}
          disabled={sending || !hasDraft || !comments}
          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {sending ? 'Enviando…' : 'Enviar'}
        </button>
      </div>
    </div>
  );
}
