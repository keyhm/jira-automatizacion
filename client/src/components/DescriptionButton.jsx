import { useState } from 'react';
import Modal from './Modal';
import RichTextView from './RichTextView';
import RichTextEditor from './RichTextEditor';
import { tiptapToAdf, isEmptyDoc } from '../lib/adf';
import { jiraIssueUrl } from '../lib/workflow';

const OLD_SERVER_MESSAGE =
  'El servidor local no reconoce esta acción: tiene una versión vieja. Cierra la terminal de la app y ábrela de nuevo con Iniciar-App.bat.';

/** Botón "Ver descripción": abre una ventana con la descripción en Jira, con opción de editarla. */
export default function DescriptionButton({ issueKey, summary, hasDescription, onChanged }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [description, setDescription] = useState(null);
  const [error, setError] = useState(null);

  const [mode, setMode] = useState(null); // null | 'append' | 'replace'
  const [draft, setDraft] = useState(null);
  const [editorKey, setEditorKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const hasRichContent = (description?.content || []).some((n) => n.type !== 'paragraph' || (n.content || []).some((c) => c.type !== 'text'));

  // Se pide cada vez que se abre, para mostrar siempre la versión actual de Jira.
  async function openDescription() {
    setOpen(true);
    setLoading(true);
    setError(null);
    setMode(null);
    try {
      const res = await fetch(`/api/issues/${issueKey}/description`);
      const data = await res.json().catch(() => {
        throw new Error(OLD_SERVER_MESSAGE);
      });
      if (!res.ok) throw new Error(data.error || 'Error desconocido');
      setDescription(data.description);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function startEdit(nextMode) {
    setMode(nextMode);
    setDraft(null);
    setEditorKey((k) => k + 1);
    setSaveError(null);
  }

  async function saveEdit() {
    if (!draft || isEmptyDoc(draft)) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/issues/${issueKey}/description`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adf: tiptapToAdf(draft), mode }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Error desconocido');
      }
      onChanged?.(true);
      setMode(null);
      await openDescription();
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openDescription}
        className="mt-1 inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-50"
      >
        {hasDescription === false ? '📄 Agregar descripción' : '📄 Ver descripción'}
      </button>

      {open && (
        <Modal open title={`Descripción de ${issueKey}`} onClose={() => setOpen(false)}>
          <div className="space-y-4 text-left">
            <h3 className="text-base font-semibold text-slate-900">{summary}</h3>

            {loading ? (
              <p className="text-sm text-slate-400">Cargando descripción…</p>
            ) : error ? (
              <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>
            ) : (
              <>
                {description?.content?.length ? (
                  <RichTextView adf={description} className="break-words rounded-2xl bg-slate-50 p-4" />
                ) : (
                  <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-400">Esta tarea no tiene descripción.</p>
                )}

                {mode ? (
                  <div className="space-y-2 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3">
                    <p className="text-xs font-medium text-indigo-700">
                      {mode === 'append' ? 'Se agregará al final de lo que ya hay:' : 'Esto reemplazará toda la descripción:'}
                    </p>
                    <RichTextEditor
                      key={editorKey}
                      value={draft}
                      onChange={setDraft}
                      minHeight={120}
                      maxHeight={320}
                      placeholder="Escribe aquí…"
                    />
                    {saveError && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{saveError}</p>}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setMode(null)}
                        className="flex-1 rounded-xl border border-slate-200 bg-white py-2 text-sm text-slate-600 hover:bg-slate-50"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={saveEdit}
                        disabled={saving || !draft || isEmptyDoc(draft)}
                        className="flex-1 rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {saving ? 'Guardando…' : 'Guardar'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit('append')}
                      className="rounded-xl border-2 border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:border-indigo-300"
                    >
                      + Agregar texto al final
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit('replace')}
                      className="rounded-xl border-2 border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:border-slate-300"
                    >
                      ✏️ Reemplazar todo
                    </button>
                    {hasRichContent && (
                      <span className="text-xs text-amber-600">
                        ⚠ Esta descripción tiene imágenes, tablas u otros elementos — "Reemplazar todo" los borraría.
                      </span>
                    )}
                  </div>
                )}

                <a
                  href={jiraIssueUrl(issueKey)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-sm font-medium text-indigo-600 hover:text-indigo-700"
                >
                  Abrir en Jira ↗
                </a>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
