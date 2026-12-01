import { useEffect, useRef, useState } from 'react';
import useComments from '../hooks/useComments';
import { CommentList, CommentComposer } from './CommentsThread';
import RichTextView from './RichTextView';
import RichTextEditor from './RichTextEditor';
import { tiptapToAdf, isEmptyDoc } from '../lib/adf';
import TimerLogger from './TimerLogger';
import StatusPicker from './StatusPicker';
import PriorityEditor from './PriorityEditor';
import LabelsEditor from './LabelsEditor';
import useLocalStorageState from '../hooks/useLocalStorageState';
import { jiraIssueUrl } from '../lib/workflow';

const OLD_SERVER_MESSAGE =
  'El servidor local no reconoce esta acción: tiene una versión vieja. Cierra la terminal de la app y ábrela de nuevo con Iniciar-App.bat.';

function formatDetail({ value, kind }) {
  if (!value) return '—';
  if (kind === 'date') {
    // Se arma a mano para no correr la fecha un día por la zona horaria.
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }
  if (kind === 'datetime') {
    return new Date(value).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
  }
  return value;
}

/**
 * Panel lateral con el detalle completo de una tarea: datos, descripción,
 * adjuntos, tareas relacionadas y comentarios. Va acoplado a la derecha, sin
 * tapar la pantalla, para seguir trabajando con la tabla. `refreshToken` cambia
 * cuando la tarea se edita en la tabla y hace que se vuelva a consultar.
 */
export default function IssueDrawer({
  issueKey,
  summary,
  refreshToken,
  onClose,
  onCommentCountChanged,
  onIssueChanged,
}) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  // Se incrementa tras editar desde el panel, para volver a leer la tarea de Jira.
  const [version, setVersion] = useState(0);
  const [detailsOpen, setDetailsOpen] = useLocalStorageState('jira-qa:detail:open', true);
  const thread = useComments(issueKey, onCommentCountChanged);

  const [descMode, setDescMode] = useState(null); // null | 'append' | 'replace'
  const [descDraft, setDescDraft] = useState(null);
  const [descEditorKey, setDescEditorKey] = useState(0);
  const [descSaving, setDescSaving] = useState(false);
  const [descError, setDescError] = useState(null);

  function startDescEdit(mode) {
    setDescMode(mode);
    setDescDraft(null);
    setDescEditorKey((k) => k + 1);
    setDescError(null);
  }

  async function saveDescription() {
    if (!descDraft || isEmptyDoc(descDraft)) return;
    setDescSaving(true);
    setDescError(null);
    try {
      const res = await fetch(`/api/issues/${issueKey}/description`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adf: tiptapToAdf(descDraft), mode: descMode }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Error desconocido');
      }
      setDescMode(null);
      onIssueChanged({ hasDescription: true });
      setVersion((v) => v + 1); // vuelve a pedir el detalle, trae la descripción ya actualizada
    } catch (err) {
      setDescError(err.message);
    } finally {
      setDescSaving(false);
    }
  }

  /** Refleja un cambio en el panel y, si la tabla lo muestra (`rowPatch`), en la fila. */
  function applyChange(detailPatch, rowPatch) {
    setDetail((prev) => ({ ...prev, ...detailPatch }));
    if (rowPatch) onIssueChanged(rowPatch);
    setVersion((v) => v + 1);
  }

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/issues/${issueKey}/detail`)
      .then(async (res) => {
        const data = await res.json().catch(() => {
          throw new Error(OLD_SERVER_MESSAGE);
        });
        if (!res.ok) throw new Error(data.error || 'Error desconocido');
        if (!data.status) throw new Error(OLD_SERVER_MESSAGE);
        if (!cancelled) {
          setDetail(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    thread.load();
    return () => {
      cancelled = true;
    };
    // El panel se vuelve a montar por cada tarea (key={issueKey}).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issueKey, refreshToken, version]);

  useEffect(() => {
    document.body.classList.add('has-side-panel');

    function handleKeyDown(e) {
      // Si hay una ventana emergente abierta, Esc la cierra a ella y no al panel.
      const modalOpen = [...document.querySelectorAll('[aria-modal="true"]')].some((el) => el.offsetParent);
      if (e.key === 'Escape' && !modalOpen) onCloseRef.current();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.classList.remove('has-side-panel');
    };
  }, []);

  // z-[5]: por debajo de los menús de la tabla (z-10 / z-20) y de las ventanas.
  return (
      <aside
        aria-label={`Detalle de ${issueKey}`}
        className="side-panel fixed inset-y-0 right-0 z-[5] flex flex-col border-l border-slate-200 bg-white text-left text-sm shadow-xl"
      >
        <header className="flex items-start justify-between gap-3 bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 px-6 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-indigo-100">
              {issueKey}
              {detail?.type ? ` · ${detail.type}` : ''}
            </p>
            <h2 className="text-lg font-semibold leading-snug text-white">{detail?.summary || summary}</h2>
            <a
              href={jiraIssueUrl(issueKey)}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-block text-sm font-medium text-white underline underline-offset-2"
            >
              Abrir en Jira ↗
            </a>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-[#fff]/20"
          >
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">
          {error ? (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>
          ) : !detail ? (
            <p className="text-sm text-slate-400">Cargando detalle…</p>
          ) : (
            <>
              <Section title="Cronómetro (tiempo en «En progreso»)">
                <TimerLogger
                  key={detail.status.name}
                  issueKey={issueKey}
                  onLogged={(times) => applyChange({}, times)}
                />
              </Section>

              <Section title="Detalles" open={detailsOpen} onToggle={() => setDetailsOpen(!detailsOpen)}>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
                  <Field label="Estado">
                    <StatusPicker
                      key={detail.status.name}
                      issueKey={issueKey}
                      status={detail.status.name}
                      statusCategory={detail.status.category}
                      onChanged={(name, category) =>
                        applyChange({ status: { name, category } }, { status: name, statusCategory: category })
                      }
                    />
                  </Field>
                  <Field label="Prioridad">
                    <PriorityEditor
                      issueKey={issueKey}
                      priority={detail.priority}
                      options={detail.priorityOptions}
                      onChanged={(priority) => applyChange({ priority })}
                    />
                  </Field>
                  <div className="min-w-0 sm:col-span-2">
                    <Field label="Etiquetas">
                      <LabelsEditor
                        key={detail.labels.join(' ')}
                        issueKey={issueKey}
                        labels={detail.labels}
                        editable={detail.labelsEditable}
                        onChanged={(labels) => applyChange({ labels })}
                      />
                    </Field>
                  </div>
                  {detail.details.map((d, i) => (
                    <div key={`${d.label}-${i}`} className="min-w-0">
                      <dt className="text-xs text-slate-400">{d.label}</dt>
                      <dd className="break-words text-sm font-medium text-slate-800">{formatDetail(d)}</dd>
                    </div>
                  ))}
                </dl>
              </Section>

              <Section title="Descripción">
                <div className="space-y-3">
                  {detail.description?.content?.length ? (
                    <RichTextView adf={detail.description} className="break-words" />
                  ) : (
                    <p className="text-sm text-slate-400">Esta tarea no tiene descripción.</p>
                  )}

                  {descMode ? (
                    <div className="space-y-2 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3">
                      <p className="text-xs font-medium text-indigo-700">
                        {descMode === 'append' ? 'Se agregará al final de lo que ya hay:' : 'Esto reemplazará toda la descripción:'}
                      </p>
                      <RichTextEditor
                        key={descEditorKey}
                        value={descDraft}
                        onChange={setDescDraft}
                        minHeight={100}
                        maxHeight={280}
                        placeholder="Escribe aquí…"
                      />
                      {descError && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{descError}</p>}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setDescMode(null)}
                          className="flex-1 rounded-xl border border-slate-200 bg-white py-2 text-sm text-slate-600 hover:bg-slate-50"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={saveDescription}
                          disabled={descSaving || !descDraft || isEmptyDoc(descDraft)}
                          className="flex-1 rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {descSaving ? 'Guardando…' : 'Guardar'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => startDescEdit('append')}
                        className="rounded-xl border-2 border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:border-indigo-300"
                      >
                        + Agregar texto al final
                      </button>
                      <button
                        type="button"
                        onClick={() => startDescEdit('replace')}
                        className="rounded-xl border-2 border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-300"
                      >
                        ✏️ Reemplazar todo
                      </button>
                    </div>
                  )}
                </div>
              </Section>

              {detail.attachments.length > 0 && (
                <Section title={`Adjuntos (${detail.attachments.length})`}>
                  <ul className="space-y-1 text-sm">
                    {detail.attachments.map((a) => (
                      <li key={a.id}>
                        <a
                          href={`/api/attachments/${a.id}/content`}
                          target="_blank"
                          rel="noreferrer"
                          className="break-all font-medium text-indigo-600 hover:underline"
                        >
                          📎 {a.filename}
                        </a>
                        <span className="text-xs text-slate-400">
                          {' '}· {Math.max(1, Math.round(a.size / 1024))} KB{a.author ? ` · ${a.author}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              <RelatedList title="Subtareas" items={detail.subtasks} />
              <RelatedList title="Tareas enlazadas" items={detail.links} />
            </>
          )}

          <Section title={`Comentarios${thread.comments ? ` (${thread.comments.length})` : ''}`}>
            <div className="space-y-3">
              <CommentComposer thread={thread} />
              <CommentList thread={thread} />
            </div>
          </Section>
        </div>
      </aside>
  );
}

/** Sección del panel. Con `onToggle` se puede contraer (el contenido sigue montado). */
function Section({ title, open = true, onToggle, children }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-slate-900">
        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            className="flex w-full items-center gap-2 rounded-lg py-1 text-left hover:bg-slate-50"
          >
            <span aria-hidden="true" className="w-4 text-slate-400">{open ? '▾' : '▸'}</span>
            {title}
          </button>
        ) : (
          title
        )}
      </h3>
      <div className={open ? undefined : 'hidden'}>{children}</div>
    </section>
  );
}

function Field({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="mb-1 text-xs text-slate-400">{label}</dt>
      <dd className="break-words text-sm font-medium text-slate-800">{children}</dd>
    </div>
  );
}

function RelatedList({ title, items }) {
  if (items.length === 0) return null;
  return (
    <Section title={title}>
      <ul className="space-y-1.5 text-sm text-slate-600">
        {items.map((item, i) => (
          <li key={`${item.key}-${i}`}>
            <span className="text-xs text-slate-400">{item.relation} </span>
            <a
              href={jiraIssueUrl(item.key)}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-indigo-600 hover:underline"
            >
              {item.key}
            </a>{' '}
            {item.summary} <span className="text-xs text-slate-400">· {item.status}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
