import { useState } from 'react';
import Modal from './Modal';
import RichTextView from './RichTextView';
import { jiraIssueUrl } from '../lib/workflow';

const OLD_SERVER_MESSAGE =
  'El servidor local no reconoce esta acción: tiene una versión vieja. Cierra la terminal de la app y ábrela de nuevo con Iniciar-App.bat.';

/** Botón "Ver descripción": abre una ventana de solo lectura con la descripción en Jira. */
export default function DescriptionButton({ issueKey, summary }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [description, setDescription] = useState(null);
  const [error, setError] = useState(null);

  // Se pide cada vez que se abre, para mostrar siempre la versión actual de Jira.
  async function openDescription() {
    setOpen(true);
    setLoading(true);
    setError(null);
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

  return (
    <>
      <button
        type="button"
        onClick={openDescription}
        className="mt-1 inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-50"
      >
        📄 Ver descripción
      </button>

      {open && (
        <Modal open title={`Descripción de ${issueKey}`} onClose={() => setOpen(false)}>
          <div className="space-y-4 text-left">
            <h3 className="text-base font-semibold text-slate-900">{summary}</h3>

            {loading ? (
              <p className="text-sm text-slate-400">Cargando descripción…</p>
            ) : error ? (
              <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>
            ) : description?.content?.length ? (
              <RichTextView adf={description} className="break-words rounded-2xl bg-slate-50 p-4" />
            ) : (
              <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-400">Esta tarea no tiene descripción.</p>
            )}

            <a
              href={jiraIssueUrl(issueKey)}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-sm font-medium text-indigo-600 hover:text-indigo-700"
            >
              Abrir en Jira ↗
            </a>
          </div>
        </Modal>
      )}
    </>
  );
}
