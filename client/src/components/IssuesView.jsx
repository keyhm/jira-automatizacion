import { useEffect, useMemo, useState } from 'react';
import FilterBar from './FilterBar';
import StatusPicker from './StatusPicker';
import TimeEditor from './TimeEditor';
import EpicChanger from './EpicChanger';
import AssigneeChanger from './AssigneeChanger';
import DueDateChanger from './DueDateChanger';
import SummaryEditor from './SummaryEditor';
import CommentsPanel from './CommentsPanel';
import BulkActionBar from './BulkActionBar';
import EstimateEditor from './EstimateEditor';
import CreateTaskView from './CreateTaskView';
import Modal from './Modal';
import DescriptionButton from './DescriptionButton';
import Stopwatch from './Stopwatch';
import IssueDrawer from './IssueDrawer';
import useDetailPanel from '../hooks/useDetailPanel';
import { isRowClick } from '../lib/rowClick';
import { AlertChips, LinksList } from './IssueTable';
import { computeAlerts, isInProgress, statusKey, statusMeta } from '../lib/workflow';
import useLocalStorageState from '../hooks/useLocalStorageState';

export default function IssuesView({
  health,
  epics,
  epicsLoading,
  users,
  usersLoading,
  sprints,
  sprint,
  selectedSprintId,
}) {
  const [detailKey, setDetailKey] = useDetailPanel();
  const [createOpen, setCreateOpen] = useState(false);
  const [createDone, setCreateDone] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [source, setSource] = useLocalStorageState('jira-qa:board:source', 'sprint');
  const [epicKey, setEpicKey] = useLocalStorageState('jira-qa:board:epicKey', '');
  const [assigneeAccountId, setAssigneeAccountId] = useLocalStorageState('jira-qa:board:assigneeAccountId', '');
  const [status, setStatus] = useLocalStorageState('jira-qa:board:status', '');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ field: null, dir: 'asc' });

  const [selected, setSelected] = useState(new Set());
  const [movedNotice, setMovedNotice] = useState(null);

  useEffect(() => {
    if (source === 'sprint' && !selectedSprintId) return;
    const url = source === 'backlog' ? '/api/backlog' : `/api/sprint/issues?sprintId=${selectedSprintId}`;

    setLoading(true);
    setError(null);
    setSelected(new Set());
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setIssues(data.issues);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [source, selectedSprintId, reloadKey]);

  function handleCreateResult(results) {
    setCreateDone(Boolean(results));
    if (results?.some((r) => r.ok)) setReloadKey((k) => k + 1);
  }

  function closeCreate() {
    setCreateOpen(false);
    // Un borrador sin enviar se conserva; si ya se envió, la próxima vez abre en blanco.
    if (createDone) {
      setFormKey((k) => k + 1);
      setCreateDone(false);
    }
  }

  const statuses = useMemo(() => [...new Set(issues.map((i) => i.status))], [issues]);

  const alertsByKey = useMemo(() => computeAlerts(issues), [issues]);

  // El estado se guarda en el navegador y puede dejar de existir (cambio de
  // sprint o de flujo en Jira). En ese caso se ignora, para que el filtro
  // aplicado sea siempre el mismo que muestra el selector.
  const activeStatus = statuses.includes(status) ? status : '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return issues.filter((issue) => {
      if (epicKey && issue.epic?.key !== epicKey) return false;
      if (assigneeAccountId && issue.assignee?.accountId !== assigneeAccountId) return false;
      if (activeStatus && issue.status !== activeStatus) return false;
      if (q && !issue.key.toLowerCase().includes(q) && !issue.summary.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [issues, epicKey, assigneeAccountId, activeStatus, search]);

   const sorted = useMemo(() => {
    if (!sort.field) return filtered;
    const getters = {
      key: (i) => i.key,
      epic: (i) => i.epic?.summary || i.epic?.name || i.epic?.key || '',
      assignee: (i) => i.assignee?.displayName || i.assignee?.name || '',
      time: (i) => i.secondsLogged || 0,
      estimate: (i) => i.originalSeconds || 0,
      status: (i) => i.status || '',
      dueDate: (i) => i.dueDate || '',
      comments: (i) => i.commentCount || 0,
    };
    
    const get = getters[sort.field];
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      // Los valores vacios (sin asignado, sin fecha) siempre al final
      if (va === '' && vb !== '') return 1;
      if (vb === '' && va !== '') return -1;
      if (typeof va === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb), 'es', { numeric: true }) * dir;
    });
  }, [filtered, sort]);

  function toggleSort(field) {
    setSort((prev) =>
      prev.field !== field ? { field, dir: 'asc' } : { field, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
    );
  }
  function updateIssueStatus(key, newStatus, newStatusCategory) {
    setIssues((prev) =>
      prev.map((i) => (i.key === key ? { ...i, status: newStatus, statusCategory: newStatusCategory } : i))
    );
  }

  function updateIssueEstimate(key, values) {
    setIssues((prev) => prev.map((i) => (i.key === key ? { ...i, ...values } : i)));
  }

  function updateIssueTime(key, seconds) {
    setIssues((prev) => prev.map((i) => (i.key === key ? { ...i, secondsLogged: seconds } : i)));
  }

  function updateIssueEpic(key, newEpic) {
    setIssues((prev) => prev.map((i) => (i.key === key ? { ...i, epic: newEpic } : i)));
  }

  function updateIssueAssignee(key, newAssignee) {
    setIssues((prev) => prev.map((i) => (i.key === key ? { ...i, assignee: newAssignee } : i)));
  }

  function updateIssueCommentCount(key, count) {
    setIssues((prev) => prev.map((i) => (i.key === key ? { ...i, commentCount: count } : i)));
  }

  function updateIssueHasDescription(key, has) {
    setIssues((prev) => prev.map((i) => (i.key === key ? { ...i, hasDescription: has } : i)));
  }

  function updateIssueDueDate(key, newDueDate) {
    setIssues((prev) => prev.map((i) => (i.key === key ? { ...i, dueDate: newDueDate } : i)));
  }

  function updateIssueSummary(key, newSummary) {
    setIssues((prev) => prev.map((i) => (i.key === key ? { ...i, summary: newSummary } : i)));
  }

  function toggleSelected(key) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelected((prev) =>
      prev.size === filtered.length ? new Set() : new Set(filtered.map((i) => i.key))
    );
  }

  function handleBulkStatusApplied(keys, newStatus) {
    setIssues((prev) => prev.map((i) => (keys.includes(i.key) ? { ...i, status: newStatus } : i)));
    setSelected((prev) => {
      const next = new Set(prev);
      keys.forEach((k) => next.delete(k));
      return next;
    });
  }

  function handleBulkMoved(keys, destination) {
    setIssues((prev) => prev.filter((i) => !keys.includes(i.key)));
    setMovedNotice(`${keys.length} issue(s) movido(s) a ${destination}.`);
    setTimeout(() => setMovedNotice(null), 5000);
  }

  const sourceLabel = source === 'backlog' ? 'el backlog' : `el sprint ${sprint?.name || ''}`.trim();

  const createModal = (
    <Modal open={createOpen} title="Crear tarea" onClose={closeCreate}>
      <CreateTaskView
        key={formKey}
        health={health}
        sprint={sprint}
        epics={epics}
        epicsLoading={epicsLoading}
        users={users}
        usersLoading={usersLoading}
        onResult={handleCreateResult}
      />
    </Modal>
  );

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <SourceToggle source={source} onChange={setSource} />
      <button
        type="button"
        onClick={() => setCreateOpen(true)}
        className="rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 px-5 py-2.5 text-sm font-medium text-white shadow-lg shadow-indigo-200 transition hover:opacity-90"
      >
        ✨ Crear tarea
      </button>
    </div>
  );

  // El modal va en la misma posición en ambos casos para que React no lo reinicie.
  if (error) {
    return (
      <>
        <div className="space-y-4">
          {toolbar}
          <p className="rounded-2xl bg-red-50 px-4 py-3 text-center text-sm text-red-600">{error}</p>
        </div>
        {createModal}
      </>
    );
  }

  return (
    <>
    <div className="space-y-4">
      {movedNotice && (
        <p className="rounded-xl bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{movedNotice}</p>
      )}

      {toolbar}

      {selected.size > 0 && (
        <BulkActionBar
          selectedKeys={[...selected]}
          sprints={sprints}
          source={source}
          onClear={() => setSelected(new Set())}
          onStatusApplied={handleBulkStatusApplied}
          onMoved={handleBulkMoved}
        />
      )}

      {loading ? (
        <p className="py-10 text-center text-slate-400">Cargando issues de {sourceLabel}…</p>
      ) : (
        <>
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm">🔍</span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por ID o texto (ej: JS-8172)"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm shadow-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
          />
        </div>
        <select
          value={activeStatus}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 shadow-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
        >
          <option value="">Todos los estados</option>
          {statuses.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <FilterBar
        epics={epics}
        users={users}
        epicKey={epicKey}
        assigneeAccountId={assigneeAccountId}
        onEpicChange={setEpicKey}
        onAssigneeChange={setAssigneeAccountId}
      />

      <p className="px-1 text-xs text-slate-500">
        Mostrando <strong className="text-slate-800">{filtered.length}</strong> de {issues.length} tareas
      </p>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-lg shadow-slate-200/50">
        <table className="w-full min-w-[1080px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && selected.size === filtered.length}
                  onChange={toggleSelectAll}
                  className="rounded border-slate-300"
                />
              </th>
              <SortableTh field="key" label="Issue" sort={sort} onSort={toggleSort} />
              <SortableTh field="epic" label="Proyecto" sort={sort} onSort={toggleSort} />
              <SortableTh field="assignee" label="Asignado" sort={sort} onSort={toggleSort} />
              <SortableTh field="time" label="Tiempo" sort={sort} onSort={toggleSort} />
              <SortableTh field="estimate" label="Estimación" sort={sort} onSort={toggleSort} />
              <SortableTh field="status" label="Estado" sort={sort} onSort={toggleSort} />
              <SortableTh field="dueDate" label="Vence" sort={sort} onSort={toggleSort} />
              <SortableTh field="comments" label="Comentarios" sort={sort} onSort={toggleSort} />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sorted.map((issue) => (
              <tr
                key={issue.key}
                onClick={(e) => isRowClick(e) && setDetailKey(issue.key)}
                className={`cursor-pointer align-top transition-colors ${
                  detailKey === issue.key
                    ? 'bg-indigo-100/70'
                    : selected.has(issue.key)
                      ? 'bg-indigo-50'
                      : 'even:bg-slate-50/60 hover:bg-indigo-50/50'
                }`}
              >
                <td className="relative px-4 py-3">
                  {/* Franja de color según el estado, para ubicar las tareas de un vistazo. */}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-0 left-0 w-1 ${statusMeta(issue.status, issue.statusCategory).bar}`}
                  />
                  <input
                    type="checkbox"
                    checked={selected.has(issue.key)}
                    onChange={() => toggleSelected(issue.key)}
                    className="rounded border-slate-300"
                  />
                </td>
                <td className="w-2/5 min-w-80 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setDetailKey(issue.key)}
                    title="Ver detalle completo"
                    className="mb-1 inline-block rounded-md bg-indigo-50 px-1.5 py-0.5 text-xs font-semibold text-indigo-700 hover:underline"
                  >
                    {issue.key}
                  </button>
                  <SummaryEditor
                    issueKey={issue.key}
                    summary={issue.summary}
                    onChanged={(newSummary) => updateIssueSummary(issue.key, newSummary)}
                  />
                  <DescriptionButton
                    issueKey={issue.key}
                    summary={issue.summary}
                    hasDescription={issue.hasDescription}
                    onChanged={(has) => updateIssueHasDescription(issue.key, has)}
                  />
                  <AlertChips codes={alertsByKey[issue.key]} />
                  <LinksList links={issue.links} />
                </td>
                <td className="px-4 py-3">
                  <EpicChanger
                    issueKey={issue.key}
                    epic={issue.epic}
                    epics={epics}
                    onChanged={(newEpic) => updateIssueEpic(issue.key, newEpic)}
                  />
                </td>
                <td className="px-4 py-3">
                  <AssigneeChanger
                    issueKey={issue.key}
                    assignee={issue.assignee}
                    users={users}
                    onChanged={(newAssignee) => updateIssueAssignee(issue.key, newAssignee)}
                  />
                </td>
                <td className="px-4 py-3">
                  <TimeEditor
                    issueKey={issue.key}
                    secondsLogged={issue.secondsLogged}
                    onTotalChanged={(seconds) => updateIssueTime(issue.key, seconds)}
                  />
                </td>
                <td className="px-4 py-3">
                  <EstimateEditor
                    issueKey={issue.key}
                    originalSeconds={issue.originalSeconds}
                    remainingSeconds={issue.remainingSeconds}
                    secondsLogged={issue.secondsLogged}
                    isDone={statusKey(issue.status, issue.statusCategory) === 'done'}
                    onChanged={(values) => updateIssueEstimate(issue.key, values)}
                  />
                </td>
                <td className="px-4 py-3">
                  <StatusPicker
                    key={issue.status}
                    issueKey={issue.key}
                    status={issue.status}
                    statusCategory={issue.statusCategory}
                    onChanged={(newStatus, newCategory) => updateIssueStatus(issue.key, newStatus, newCategory)}
                  />
                  {isInProgress(issue.status) && (
                    <div>
                      <Stopwatch key={issue.status} issueKey={issue.key} />
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <DueDateChanger
                    issueKey={issue.key}
                    dueDate={issue.dueDate}
                    isDone={issue.statusCategory === 'done'}
                    onChanged={(newDueDate) => updateIssueDueDate(issue.key, newDueDate)}
                  />
                </td>
                <td className="px-4 py-3">
                  <CommentsPanel
                    issueKey={issue.key}
                    commentCount={issue.commentCount}
                    onCountChanged={(count) => updateIssueCommentCount(issue.key, count)}
                  />
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                  No hay issues que coincidan con los filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
        </>
      )}
    </div>
    {createModal}
    {detailKey && (
      <IssueDrawer
        key={detailKey}
        issueKey={detailKey}
        summary={issues.find((i) => i.key === detailKey)?.summary}
        refreshToken={JSON.stringify(issues.find((i) => i.key === detailKey))}
        onClose={() => setDetailKey(null)}
        onCommentCountChanged={(count) => updateIssueCommentCount(detailKey, count)}
        onIssueChanged={(patch) =>
          setIssues((prev) => prev.map((i) => (i.key === detailKey ? { ...i, ...patch } : i)))
        }
      />
    )}
    </>
  );
}

function SourceToggle({ source, onChange }) {
  const options = [
    { value: 'sprint', label: 'Sprint', emoji: '🏃' },
    { value: 'backlog', label: 'Backlog', emoji: '📚' },
  ];

  return (
    <div className="inline-flex rounded-full bg-white/70 p-1 shadow-sm ring-1 ring-slate-200">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition ${
            source === o.value ? 'bg-indigo-600 text-white shadow' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <span>{o.emoji}</span>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function SortableTh({ field, label, sort, onSort }) {
  const active = sort.field === field;
  return (
    <th
      className="px-4 py-3"
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={`inline-flex items-center gap-1 uppercase tracking-wide transition hover:text-slate-600 ${
          active ? 'text-indigo-600' : ''
        }`}
      >
        {label}
        <span className="text-[10px]">{active ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
      </button>
    </th>
  );
}
