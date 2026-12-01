import { useEffect, useState } from 'react';
import ReportView from './components/ReportView';
import IssuesView from './components/IssuesView';
import MeetingsView from './components/MeetingsView';
import QAPanelView from './components/QAPanelView';
import FiltersView from './components/FiltersView';
import SprintPicker from './components/SprintPicker';
import useLocalStorageState from './hooks/useLocalStorageState';

const TABS = [
  { id: 'board', label: 'Tablero', emoji: '🗂️' },
  { id: 'qa', label: 'Panel QA', emoji: '🧭' },
  { id: 'filters', label: 'Filtros JS', emoji: '🔎' },
  { id: 'report', label: 'Reporte', emoji: '📊' },
  { id: 'meetings', label: 'Reuniones', emoji: '📅' },
];

export default function App() {
  const [savedTab, setTab] = useLocalStorageState('jira-qa:tab', 'board');
  // Una pestaña guardada que ya no existe (como la antigua "Crear tarea") abre el Tablero.
  const tab = TABS.some((t) => t.id === savedTab) ? savedTab : 'board';
  const [theme, setTheme] = useLocalStorageState('jira-qa:theme', 'light');
  const isDark = theme === 'dark';
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const [health, setHealth] = useState(null);

  const [sprints, setSprints] = useState([]);
  const [sprintsLoading, setSprintsLoading] = useState(true);
  const [sprintsError, setSprintsError] = useState(null);
  const [selectedSprintId, setSelectedSprintId] = useLocalStorageState('jira-qa:selectedSprintId', null);

  const [epics, setEpics] = useState([]);
  const [epicsLoading, setEpicsLoading] = useState(true);

  const [me, setMe] = useState(null);
  // Proyectos que sigue esta persona como QA (se guardan solo en su navegador).
  const [qaProjects, setQaProjects] = useLocalStorageState('jira-qa:qaProjects', []);

  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);

  useEffect(() => {
    fetch('/api/health').then((r) => r.json()).then(setHealth).catch(() => {});

    fetch('/api/me')
      .then((r) => r.json())
      .then((data) => setMe(data.accountId ? data : null))
      .catch(() => setMe(null));

    fetch('/api/sprints')
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setSprints(data);
        setSelectedSprintId((current) => {
          if (current && data.some((s) => s.id === current)) return current;
          const active = data.find((s) => s.state === 'active');
          return (active || data[0])?.id ?? null;
        });
      })
      .catch((err) => setSprintsError(err.message))
      .finally(() => setSprintsLoading(false));

    fetch('/api/epics')
      .then((r) => r.json())
      .then((data) => setEpics(Array.isArray(data) ? data : []))
      .catch(() => setEpics([]))
      .finally(() => setEpicsLoading(false));

    fetch('/api/users/assignable')
      .then((r) => r.json())
      .then((data) => setUsers(Array.isArray(data) ? data : []))
      .catch(() => setUsers([]))
      .finally(() => setUsersLoading(false));
  }, []);

  const sprint = sprints.find((s) => s.id === selectedSprintId) || null;

  const shared = {
    health,
    sprints,
    sprintsLoading,
    sprintsError,
    sprint,
    selectedSprintId,
    epics,
    epicsLoading,
    users,
    usersLoading,
    me,
    qaProjects,
    setQaProjects,
  };

  return (
    <div className="app-bg min-h-screen font-sans text-slate-800">
      <div className="w-full px-4 py-5">
        {/* z-10 mantiene el selector de sprint por encima del contenido. No usar
            backdrop-blur aquí: encierra los elementos "fixed" dentro del encabezado. */}
        <header className="relative z-10 mb-5 rounded-3xl border border-white bg-white shadow-lg shadow-indigo-100/60 ring-1 ring-slate-200/70">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-3xl bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#fff]/15 text-xl ring-1 ring-white/30">
                ✨
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-white">Jira Automation QA</h1>
                <p className="text-sm text-indigo-100">Crea, gestiona y reporta cualquier sprint sin salir de esta pantalla.</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setTheme(isDark ? 'light' : 'dark')}
                className="rounded-full bg-[#fff]/15 px-4 py-1.5 text-sm font-medium text-white ring-1 ring-white/30 transition hover:bg-[#fff]/25"
              >
                {isDark ? '☀️ Modo claro' : '🌙 Modo oscuro'}
              </button>
              <SprintPicker
                sprints={sprints}
                loading={sprintsLoading}
                value={selectedSprintId ?? ''}
                onChange={setSelectedSprintId}
              />
            </div>
          </div>

          {sprintsError && (
            <p className="bg-red-50 px-5 py-2 text-sm text-red-600">No se pudieron cargar los sprints: {sprintsError}</p>
          )}

          <nav className="flex flex-wrap gap-1 px-3 py-2">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                  tab === t.id
                    ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <span>{t.emoji}</span>
                {t.label}
              </button>
            ))}
          </nav>
        </header>

        {tab === 'board' && <IssuesView {...shared} />}
        {tab === 'qa' && <QAPanelView {...shared} />}
        {tab === 'filters' && <FiltersView {...shared} />}
        {tab === 'report' && <ReportView {...shared} />}
        {tab === 'meetings' && <MeetingsView />}
      </div>
    </div>
  );
}
