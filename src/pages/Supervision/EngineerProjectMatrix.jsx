import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import {
  Search, X, RefreshCw, Loader2, Building2, User, Users, Hash, MapPin,
  Calendar, Clock, Layers, AlertCircle, ChevronDown, ExternalLink,
  HardHat, TrendingUp, PauseCircle, CheckCircle2, ArrowLeftRight,
} from 'lucide-react';

/* ═══════════════════════════════════════════════════════════
   Engineer ↔ Projects Matrix — صفحة زيادي (مدير الإشراف)
   وضعان:
     By Project  : اختر مشروعاً → المهندسون عليه + إحصاءاتهم
     By Engineer : اختر مهندساً → مشاريعه + نسبته وأيامه وأوقاته
   شريط بحث مثبت أعلى كل قائمة
   ═══════════════════════════════════════════════════════════ */

const DONE_STATUSES = ['COMPLETED', 'APPROVED'];

const num = (v) => Number(v || 0);

/** إحصاءات مجموعة مهام (لمهندس على مشروع معيّن) */
const computeStats = (tasks) => {
  const list = tasks || [];
  const total = list.length;
  const done = list.filter((t) => DONE_STATUSES.includes(t.status)).length;
  const onHold = list.filter((t) => t.is_on_hold || t.status === 'ON_HOLD').length;
  const avgProgress = total
    ? Math.round(list.reduce((s, t) => s + num(t.progress_percentage), 0) / total)
    : 0;
  const netDays = list.reduce(
    (s, t) => s + num(t.net_duration_days ?? t.duration_days), 0
  );
  const totalDays = list.reduce(
    (s, t) => s + num(t.total_duration_days ?? t.duration_days), 0
  );
  const holdDays = list.reduce((s, t) => s + num(t.total_hold_days), 0);
  const starts = list.map((t) => t.start_date).filter(Boolean).sort();
  const ends = list.map((t) => t.end_date || t.approval_date).filter(Boolean).sort();
  return {
    total, done, onHold, avgProgress, netDays, totalDays, holdDays,
    firstStart: starts[0] || null,
    lastEnd: ends.length ? ends[ends.length - 1] : null,
  };
};

/** جلب كل مشاريع الإشراف (كل الصفحات) */
const fetchSupervisionList = async () => {
  let all = [];
  let page = 1;
  let hasNext = true;
  while (hasNext && page <= 30) {
    const res = await apiClient.get('projects/supervision/', { params: { page_size: 100, page } });
    const data = res?.data;
    if (Array.isArray(data)) { all = all.concat(data); break; }
    all = all.concat(data?.results || []);
    hasNext = Boolean(data?.next);
    page += 1;
  }
  return all;
};

export default function EngineerProjectMatrix() {
  const { user } = useAuth();
  const [mode, setMode] = useState('engineer');      // 'engineer' | 'project'
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [enriching, setEnriching] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState('');

  const [projectQuery, setProjectQuery] = useState('');
  const [engineerQuery, setEngineerQuery] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [selectedEngineerId, setSelectedEngineerId] = useState(null);
  const [openRow, setOpenRow] = useState(null);

  /* ── التحميل: القائمة أولاً ثم الإثراء بالتفاصيل ── */
  const load = useCallback(async () => {
    setLoading(true); setError(''); setEnriching(false);
    try {
      const list = await fetchSupervisionList();
      const base = list.map((p) => ({
        id: p.id,
        project_no: p.project_no,
        name: p.name,
        client_name: p.client_name,
        location: p.location,
        is_active: p.is_active,
        scope: p.scope,
        start_date: p.start_date,
        end_date: p.end_date,
        application_no: p.application_no,
        pin_no: p.pin_no,
        priority: p.priority,
        permit_status: p.permit_status,
        progress_percentage: p.progress_percentage,
        team: [], tasks: [], _loaded: false, _failed: false,
      }));
      setProjects(base);
      setLoading(false);
      if (!base.length) return;

      setEnriching(true);
      setProgress({ done: 0, total: base.length });

      const BATCH = 4;
      let doneCount = 0;
      for (let i = 0; i < base.length; i += BATCH) {
        const batch = base.slice(i, i + BATCH);
        const results = await Promise.all(
          batch.map((p) =>
            apiClient.get(`projects/${p.id}/`)
              .then((r) => ({ id: p.id, data: r.data }))
              .catch(() => ({ id: p.id, data: null }))
          )
        );
        setProjects((prev) =>
          prev.map((p) => {
            const hit = results.find((r) => String(r.id) === String(p.id));
            if (!hit) return p;
            if (!hit.data) return { ...p, _loaded: true, _failed: true };
            const d = hit.data;
            return {
              ...p,
              team: (d.supervision_team || []).map((a) => ({
                assignmentId: a.id,
                engineerId: a.engineer ?? a.engineer_id ?? null,
                name: a.engineer_name || a.engineer_username || '—',
                username: a.engineer_username,
                role: a.engineer_role,
                department: a.engineer_department,
                roleDisplay: a.role_display || a.role,
                isPM: Boolean(a.is_pm),
              })),
              tasks: d.tasks || [],
              progress_percentage: d.progress_percentage ?? p.progress_percentage,
              end_date: d.end_date ?? p.end_date,
              _loaded: true,
            };
          })
        );
        doneCount += batch.length;
        setProgress({ done: Math.min(doneCount, base.length), total: base.length });
      }
      setEnriching(false);
    } catch (e) {
      setError(
        e?.response?.status === 403
          ? 'You do not have permission to view supervision projects.'
          : 'Failed to load supervision projects.'
      );
      setProjects([]);
      setLoading(false);
      setEnriching(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /* ── فهرس المهندسين (من فرق الإشراف + من المهام المسندة) ── */
  const engineers = useMemo(() => {
    const map = new Map();
    const ensure = (id, info) => {
      const key = String(id);
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          name: info.name || '—',
          username: info.username || '',
          role: info.role || '',
          department: info.department || '',
          rows: [],
        });
      }
      return map.get(key);
    };

    projects.forEach((p) => {
      // 1) أعضاء فريق الإشراف
      p.team.forEach((m) => {
        if (m.engineerId == null) return;
        const eng = ensure(m.engineerId, m);
        const tasks = p.tasks.filter((t) => String(t.assigned_to) === String(m.engineerId));
        eng.rows.push({
          project: p, source: 'team',
          roleDisplay: m.roleDisplay, isPM: m.isPM,
          tasks, stats: computeStats(tasks),
        });
      });
      // 2) مهندسو المهام (مراجعة تصميمية وغيرها) غير الموجودين بالفريق
      p.tasks.forEach((t) => {
        if (t.assigned_to == null) return;
        const key = String(t.assigned_to);
        const already = p.team.some((m) => String(m.engineerId) === key);
        if (already) return;
        let eng = map.get(key);
        if (!eng) {
          eng = ensure(key, {
            name: t.assigned_to_name, username: '', role: '', department: '',
          });
        }
        let row = eng.rows.find((r) => String(r.project.id) === String(p.id) && r.source === 'tasks');
        if (!row) {
          row = { project: p, source: 'tasks', roleDisplay: 'Task Assignee', isPM: false, tasks: [], stats: null };
          eng.rows.push(row);
        }
        row.tasks.push(t);
        row.stats = computeStats(row.tasks);
      });
    });

    return [...map.values()]
      .map((e) => ({
        ...e,
        totalTasks: e.rows.reduce((s, r) => s + r.stats.total, 0),
        projectsCount: e.rows.length,
      }))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [projects]);

  /* ── فلاتر البحث ── */
  const filteredProjects = useMemo(() => {
    const q = projectQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) =>
      [p.name, p.project_no, p.client_name, p.location, p.application_no,
       p.pin_no, p.scope, p.priority, p.permit_status, p.start_date]
        .filter(Boolean).join(' ').toLowerCase().includes(q)
    );
  }, [projects, projectQuery]);

  const filteredEngineers = useMemo(() => {
    const q = engineerQuery.trim().toLowerCase();
    if (!q) return engineers;
    return engineers.filter((e) =>
      [e.name, e.username, e.role, e.department]
        .filter(Boolean).join(' ').toLowerCase().includes(q)
    );
  }, [engineers, engineerQuery]);

  const selectedProject = useMemo(
    () => projects.find((p) => String(p.id) === String(selectedProjectId)) || null,
    [projects, selectedProjectId]
  );
  const selectedEngineer = useMemo(
    () => engineers.find((e) => String(e.id) === String(selectedEngineerId)) || null,
    [engineers, selectedEngineerId]
  );

  /* ── صفوف اللوحة اليمنى حسب الوضع ── */
  const detailRows = useMemo(() => {
    if (mode === 'project') {
      if (!selectedProject) return [];
      const p = selectedProject;
      const rows = p.team.map((m) => {
        const tasks = p.tasks.filter((t) => String(t.assigned_to) === String(m.engineerId));
        return {
          key: `eng-${m.engineerId}`,
          title: m.name,
          subtitle: [m.username, m.department].filter(Boolean).join(' · '),
          badge: m.isPM ? 'PM' : (m.roleDisplay || m.role),
          badgeTone: m.isPM ? 'violet' : 'sky',
          tasks, stats: computeStats(tasks),
        };
      });
      // مهندسو مهام خارج الفريق
      const extra = new Map();
      p.tasks.forEach((t) => {
        if (t.assigned_to == null) return;
        const key = String(t.assigned_to);
        if (p.team.some((m) => String(m.engineerId) === key)) return;
        if (!extra.has(key)) extra.set(key, []);
        extra.get(key).push(t);
      });
      extra.forEach((tasks, key) => {
        rows.push({
          key: `ext-${key}`,
          title: tasks[0]?.assigned_to_name || `User #${key}`,
          subtitle: 'Task assignee (not in supervision team)',
          badge: 'Tasks', badgeTone: 'amber',
          tasks, stats: computeStats(tasks),
        });
      });
      return rows;
    }
    if (!selectedEngineer) return [];
    return selectedEngineer.rows.map((r) => ({
      key: `proj-${r.project.id}`,
      title: `${r.project.project_no} — ${r.project.name}`,
      subtitle: [r.project.client_name, r.project.location].filter(Boolean).join(' · '),
      badge: r.isPM ? 'PM' : (r.roleDisplay || (r.source === 'team' ? 'Team' : 'Tasks')),
      badgeTone: r.isPM ? 'violet' : r.source === 'team' ? 'sky' : 'amber',
      tasks: r.tasks, stats: r.stats,
      projectId: r.project.id,
    }));
  }, [mode, selectedProject, selectedEngineer]);

  const detailTotals = useMemo(() => {
    const s = detailRows.reduce((acc, r) => ({
      tasks: acc.tasks + r.stats.total,
      done: acc.done + r.stats.done,
      netDays: acc.netDays + r.stats.netDays,
      holdDays: acc.holdDays + r.stats.holdDays,
    }), { tasks: 0, done: 0, netDays: 0, holdDays: 0 });
    s.avgProgress = detailRows.length
      ? Math.round(detailRows.reduce((a, r) => a + r.stats.avgProgress, 0) / detailRows.length)
      : 0;
    return s;
  }, [detailRows]);

  const listQuery = mode === 'project' ? projectQuery : engineerQuery;
  const setListQuery = mode === 'project' ? setProjectQuery : setEngineerQuery;
  const listCount = mode === 'project' ? filteredProjects.length : filteredEngineers.length;
  const listTotal = mode === 'project' ? projects.length : engineers.length;

  return (
    <div className="epm" dir="ltr" lang="en">
      <style>{EPM_CSS}</style>

      {/* Header */}
      <header className="epm-head">
        <div>
          <span className="epm-kicker">SUPERVISION · MATRIX</span>
          <h1>Engineer ↔ Projects</h1>
          <p>
            Pick a project to see its engineers, or pick an engineer to see all their projects —
            with progress, working days, hold days and dates for each.
          </p>
        </div>
        <button className="epm-btn ghost" onClick={load} disabled={loading || enriching}>
          <RefreshCw size={15} className={(loading || enriching) ? 'epm-spin' : ''} /> Refresh
        </button>
      </header>

      {/* Mode switch */}
      <div className="epm-modes">
        <button
          className={`epm-mode ${mode === 'engineer' ? 'on' : ''}`}
          onClick={() => { setMode('engineer'); setOpenRow(null); }}
        >
          <User size={16} /> By Engineer
          <em>{engineers.length}</em>
        </button>
        <ArrowLeftRight size={16} className="epm-swap" />
        <button
          className={`epm-mode ${mode === 'project' ? 'on' : ''}`}
          onClick={() => { setMode('project'); setOpenRow(null); }}
        >
          <Building2 size={16} /> By Project
          <em>{projects.length}</em>
        </button>
      </div>

      {error && <div className="epm-alert"><AlertCircle size={16} /> {error}</div>}

      {enriching && (
        <div className="epm-progress">
          <Loader2 size={14} className="epm-spin" />
          Loading project details… {progress.done}/{progress.total}
          <span className="epm-progress-bar">
            <i style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
          </span>
        </div>
      )}

      <div className="epm-grid">
        {/* ══════════ LEFT LIST —搜索在最上方 ══════════ */}
        <aside className="epm-list">
          {/* ✅ شريط البحث مثبت أعلى القائمة */}
          <div className="epm-list-search">
            <Search size={16} />
            <input
              value={listQuery}
              onChange={(e) => setListQuery(e.target.value)}
              placeholder={mode === 'project'
                ? 'Search project name, number, client, location…'
                : 'Search engineer name, username, role, department…'}
            />
            {listQuery && (
              <button className="epm-clear" onClick={() => setListQuery('')} title="Clear">
                <X size={14} />
              </button>
            )}
          </div>

          <div className="epm-list-count">
            <b>{listCount}</b> of {listTotal} {mode === 'project' ? 'projects' : 'engineers'}
          </div>

          <div className="epm-list-items">
            {loading ? (
              <div className="epm-empty"><Loader2 size={20} className="epm-spin" /> Loading…</div>
            ) : listCount === 0 ? (
              <div className="epm-empty">
                {mode === 'project' ? <Building2 size={24} /> : <Users size={24} />}
                Nothing matches your search.
                {listQuery && (
                  <button className="epm-btn ghost" onClick={() => setListQuery('')}>Clear search</button>
                )}
              </div>
            ) : mode === 'project' ? (
              filteredProjects.map((p) => {
                const on = String(p.id) === String(selectedProjectId);
                return (
                  <button key={p.id} className={`epm-item ${on ? 'on' : ''}`}
                    onClick={() => { setSelectedProjectId(p.id); setOpenRow(null); }}>
                    <div className="epm-item-top">
                      <span className="epm-no"><Hash size={11} /> {p.project_no}</span>
                      <span className={`epm-chip ${p.is_active ? 'ok' : 'off'}`}>
                        {p.is_active ? 'Active' : 'Closed'}
                      </span>
                    </div>
                    <div className="epm-name">{p.name}</div>
                    <div className="epm-meta">
                      {p.client_name && <span><User size={11} /> {p.client_name}</span>}
                      {p.location && <span><MapPin size={11} /> {p.location}</span>}
                    </div>
                    <div className="epm-meta">
                      <span><Users size={11} /> {p.team.length} engineers</span>
                      <span><Layers size={11} /> {p.tasks.length} tasks</span>
                      {!p._loaded && <span className="epm-pending">loading…</span>}
                      {p._failed && <span className="epm-failed">no access</span>}
                    </div>
                  </button>
                );
              })
            ) : (
              filteredEngineers.map((e) => {
                const on = String(e.id) === String(selectedEngineerId);
                return (
                  <button key={e.id} className={`epm-item ${on ? 'on' : ''}`}
                    onClick={() => { setSelectedEngineerId(e.id); setOpenRow(null); }}>
                    <div className="epm-item-top">
                      <span className="epm-avatar">{(e.name || '?').trim()[0]?.toUpperCase()}</span>
                      <span className="epm-chip role">{e.role || '—'}</span>
                    </div>
                    <div className="epm-name">{e.name}</div>
                    <div className="epm-meta">
                      {e.username && <span className="epm-mono">@{e.username}</span>}
                      {e.department && <span><HardHat size={11} /> {e.department}</span>}
                    </div>
                    <div className="epm-meta">
                      <span><Building2 size={11} /> {e.projectsCount} projects</span>
                      <span><Layers size={11} /> {e.totalTasks} tasks</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* ══════════ RIGHT DETAIL ══════════ */}
        <main className="epm-detail">
          {mode === 'project' && !selectedProject && (
            <div className="epm-empty big">
              <Building2 size={34} />
              Select a project from the list to see its engineers and their figures.
            </div>
          )}
          {mode === 'engineer' && !selectedEngineer && (
            <div className="epm-empty big">
              <User size={34} />
              Select an engineer from the list to see all their projects, progress and days.
            </div>
          )}

          {((mode === 'project' && selectedProject) || (mode === 'engineer' && selectedEngineer)) && (
            <>
              <div className="epm-detail-head">
                <div>
                  <h2>
                    {mode === 'project'
                      ? `${selectedProject.project_no} — ${selectedProject.name}`
                      : selectedEngineer.name}
                  </h2>
                  <div className="epm-detail-meta">
                    {mode === 'project' ? (
                      <>
                        {selectedProject.client_name && <span><User size={12} /> {selectedProject.client_name}</span>}
                        {selectedProject.location && <span><MapPin size={12} /> {selectedProject.location}</span>}
                        <Link className="epm-link" to={`/projects/${selectedProject.id}`}>
                          <ExternalLink size={12} /> Project page
                        </Link>
                      </>
                    ) : (
                      <>
                        {selectedEngineer.username && <span className="epm-mono">@{selectedEngineer.username}</span>}
                        {selectedEngineer.role && <span><HardHat size={12} /> {selectedEngineer.role}</span>}
                        {selectedEngineer.department && <span><Layers size={12} /> {selectedEngineer.department}</span>}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Totals */}
              <div className="epm-totals">
                <Total icon={<Layers size={14} />} label={mode === 'project' ? 'Engineers' : 'Projects'} value={detailRows.length} tone="sky" />
                <Total icon={<CheckCircle2 size={14} />} label="Tasks Done" value={`${detailTotals.done}/${detailTotals.tasks}`} tone="emerald" />
                <Total icon={<TrendingUp size={14} />} label="Avg Progress" value={`${detailTotals.avgProgress}%`} tone="violet" />
                <Total icon={<Clock size={14} />} label="Net Days" value={detailTotals.netDays} tone="amber" />
                <Total icon={<PauseCircle size={14} />} label="Hold Days" value={detailTotals.holdDays} tone="rose" />
              </div>

              {/* Rows */}
              {detailRows.length === 0 ? (
                <div className="epm-empty">
                  <Users size={26} />
                  {mode === 'project'
                    ? 'No engineers assigned to this project yet.'
                    : 'No projects found for this engineer.'}
                </div>
              ) : (
                <div className="epm-rows">
                  {detailRows.map((r) => {
                    const open = openRow === r.key;
                    return (
                      <div key={r.key} className={`epm-row ${open ? 'open' : ''}`}>
                        <button className="epm-row-main" onClick={() => setOpenRow(open ? null : r.key)}>
                          <div className="epm-row-id">
                            <span className="epm-row-title">{r.title}</span>
                            {r.subtitle && <span className="epm-row-sub">{r.subtitle}</span>}
                          </div>
                          <span className={`epm-badge t-${r.badgeTone}`}>{r.badge}</span>
                          <div className="epm-row-prog">
                            <span className="epm-bar"><i style={{ width: `${r.stats.avgProgress}%` }} /></span>
                            <em>{r.stats.avgProgress}%</em>
                          </div>
                          <div className="epm-row-nums">
                            <span><b>{r.stats.done}</b>/{r.stats.total} tasks</span>
                            <span className="epm-days">{r.stats.netDays}d</span>
                            {r.stats.holdDays > 0 && <span className="epm-hold">{r.stats.holdDays}d hold</span>}
                          </div>
                          <ChevronDown size={17} className={`epm-chev ${open ? 'rot' : ''}`} />
                        </button>

                        {open && (
                          <div className="epm-row-body">
                            <div className="epm-dates">
                              <span><Calendar size={12} /> First start: <b>{r.stats.firstStart || '—'}</b></span>
                              <span><Calendar size={12} /> Last end: <b>{r.stats.lastEnd || '—'}</b></span>
                              <span><Clock size={12} /> Total days: <b>{r.stats.totalDays}</b></span>
                              <span><PauseCircle size={12} /> On hold now: <b>{r.stats.onHold}</b></span>
                              {r.projectId && (
                                <Link className="epm-link" to={`/projects/${r.projectId}`}>
                                  <ExternalLink size={12} /> Open project
                                </Link>
                              )}
                            </div>

                            {r.tasks.length === 0 ? (
                              <p className="epm-note">No tasks assigned on this project.</p>
                            ) : (
                              <table className="epm-table">
                                <thead>
                                  <tr>
                                    <th>Task</th>
                                    <th>Stage</th>
                                    <th>Status</th>
                                    <th>Progress</th>
                                    <th>Start</th>
                                    <th>End</th>
                                    <th>Net</th>
                                    <th>Hold</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {r.tasks.map((t) => (
                                    <tr key={t.id}>
                                      <td>
                                        <Link to={`/tasks/${t.id}`} className="epm-task-link">
                                          {t.title || t.discipline_name || `#${t.id}`}
                                        </Link>
                                        {t.work_type_display && <span className="epm-wt">{t.work_type_display}</span>}
                                      </td>
                                      <td>{t.stage || '—'}</td>
                                      <td>
                                        <span className={`epm-st st-${(t.status || '').toLowerCase()}`}>
                                          {(t.status || '—').replace(/_/g, ' ')}
                                        </span>
                                      </td>
                                      <td className="epm-mono">{num(t.progress_percentage)}%</td>
                                      <td className="epm-mono">{t.start_date || '—'}</td>
                                      <td className="epm-mono">{t.end_date || t.approval_date || '—'}</td>
                                      <td className="epm-mono">{num(t.net_duration_days ?? t.duration_days)}d</td>
                                      <td className="epm-mono">{num(t.total_hold_days)}d</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function Total({ icon, label, value, tone }) {
  return (
    <div className={`epm-total t-${tone}`}>
      <span className="epm-total-ic">{icon}</span>
      <div>
        <span className="epm-total-l">{label}</span>
        <span className="epm-total-v">{value}</span>
      </div>
    </div>
  );
}

const EPM_CSS = `
.epm{ padding:24px clamp(14px,3vw,36px) 60px; color:#0f172a;
  font-family:'Space Grotesk','Segoe UI',system-ui,-apple-system,sans-serif;
  direction:ltr; text-align:left; }
.epm-head{ display:flex; justify-content:space-between; align-items:flex-end; gap:16px; flex-wrap:wrap;
  padding-bottom:16px; border-bottom:1px solid #e2e8f0; }
.epm-kicker{ font-size:10.5px; letter-spacing:.24em; font-weight:700; color:#d97706; }
.epm-head h1{ font-size:clamp(22px,3.4vw,32px); font-weight:700; margin:6px 0 4px; }
.epm-head p{ margin:0; font-size:13px; color:#64748b; max-width:70ch; }
.epm-btn{ display:inline-flex; align-items:center; gap:6px; font-family:inherit; font-size:12.5px;
  font-weight:600; padding:8px 13px; border-radius:9px; cursor:pointer; transition:.2s; text-decoration:none; }
.epm-btn.ghost{ background:#fff; border:1px solid #cbd5e1; color:#334155; }
.epm-btn.ghost:hover{ background:#f8fafc; border-color:#94a3b8; }
.epm-btn:disabled{ opacity:.55; cursor:not-allowed; }

.epm-modes{ display:flex; align-items:center; gap:10px; margin-top:16px; flex-wrap:wrap; }
.epm-mode{ display:inline-flex; align-items:center; gap:8px; font-family:inherit; font-size:13.5px;
  font-weight:700; padding:10px 18px; border-radius:11px; cursor:pointer; transition:.2s;
  background:#fff; border:2px solid #cbd5e1; color:#475569; }
.epm-mode:hover{ border-color:#94a3b8; }
.epm-mode.on{ background:#0b1f3c; border-color:#0b1f3c; color:#fff; }
.epm-mode em{ font-style:normal; font-size:11px; font-weight:700; padding:1px 8px; border-radius:99px;
  background:rgba(148,163,184,.25); }
.epm-mode.on em{ background:rgba(255,255,255,.22); }
.epm-swap{ color:#94a3b8; }

.epm-alert{ display:flex; align-items:center; gap:8px; margin-top:14px; font-size:13px; font-weight:600;
  color:#92400e; background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:10px 13px; }
.epm-progress{ display:flex; align-items:center; gap:9px; margin-top:12px; font-size:12px;
  color:#475569; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:8px 12px; }
.epm-progress-bar{ flex:1; max-width:220px; height:5px; border-radius:99px; background:#e2e8f0; overflow:hidden; }
.epm-progress-bar i{ display:block; height:100%; background:#0ea5e9; transition:width .3s; }

.epm-grid{ display:grid; grid-template-columns:330px 1fr; gap:16px; margin-top:16px; align-items:start; }
@media(max-width:1000px){ .epm-grid{ grid-template-columns:1fr; } }

/* ── LEFT LIST ── */
.epm-list{ background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:12px;
  display:flex; flex-direction:column; gap:10px; max-height:78vh; }
.epm-list-search{ position:relative; display:flex; align-items:center; gap:8px;
  border:2px solid #cbd5e1; border-radius:10px; padding:0 10px; background:#fff; flex:none; }
.epm-list-search:focus-within{ border-color:#0ea5e9; box-shadow:0 0 0 3px rgba(14,165,233,.12); }
.epm-list-search svg{ color:#94a3b8; flex:none; }
.epm-list-search input{ flex:1; border:none; outline:none; background:none; padding:10px 0;
  font-family:inherit; font-size:13px; font-weight:500; color:#0f172a; min-width:0; }
.epm-clear{ background:none; border:none; color:#94a3b8; cursor:pointer; display:grid; place-items:center; }
.epm-clear:hover{ color:#dc2626; }
.epm-list-count{ font-size:11.5px; color:#64748b; flex:none; }
.epm-list-count b{ color:#0f172a; }
.epm-list-items{ display:flex; flex-direction:column; gap:8px; overflow-y:auto; padding-right:4px; }
.epm-list-items::-webkit-scrollbar{ width:7px; }
.epm-list-items::-webkit-scrollbar-thumb{ background:#cbd5e1; border-radius:9px; }

.epm-item{ text-align:left; background:#fff; border:1px solid #e2e8f0; border-left:3px solid #cbd5e1;
  border-radius:11px; padding:11px 12px; cursor:pointer; font-family:inherit; transition:.18s; }
.epm-item:hover{ border-color:#7dd3fc; box-shadow:0 3px 10px rgba(14,165,233,.08); }
.epm-item.on{ border-color:#0ea5e9; border-left-color:#0ea5e9; background:#f0f9ff; }
.epm-item-top{ display:flex; justify-content:space-between; align-items:center; gap:8px; }
.epm-no{ display:inline-flex; align-items:center; gap:4px; font-size:11px; font-weight:700; color:#0284c7; }
.epm-avatar{ width:24px; height:24px; border-radius:7px; display:grid; place-items:center;
  background:linear-gradient(145deg,#0284c7,#0ea5e9); color:#fff; font-size:11px; font-weight:700; }
.epm-chip{ font-size:9.5px; font-weight:700; padding:2px 7px; border-radius:99px; }
.epm-chip.ok{ background:#d1fae5; color:#065f46; }
.epm-chip.off{ background:#e2e8f0; color:#475569; }
.epm-chip.role{ background:#ede9fe; color:#6d28d9; }
.epm-name{ font-size:13.5px; font-weight:700; margin:6px 0 3px; }
.epm-meta{ display:flex; flex-wrap:wrap; gap:9px; font-size:10.5px; color:#64748b; margin-top:2px; }
.epm-meta span{ display:inline-flex; align-items:center; gap:4px; }
.epm-mono{ font-family:'JetBrains Mono',ui-monospace,monospace; }
.epm-pending{ color:#0284c7; }
.epm-failed{ color:#dc2626; }

/* ── RIGHT DETAIL ── */
.epm-detail{ min-width:0; }
.epm-detail-head{ background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:14px 16px; margin-bottom:12px; }
.epm-detail-head h2{ margin:0; font-size:18px; font-weight:700; }
.epm-detail-meta{ display:flex; flex-wrap:wrap; gap:12px; margin-top:6px; font-size:12px; color:#64748b; align-items:center; }
.epm-detail-meta span{ display:inline-flex; align-items:center; gap:4px; }
.epm-link{ display:inline-flex; align-items:center; gap:4px; color:#0284c7; font-weight:600; text-decoration:none; font-size:12px; }
.epm-link:hover{ text-decoration:underline; }

.epm-totals{ display:grid; grid-template-columns:repeat(5,1fr); gap:10px; margin-bottom:12px; }
@media(max-width:900px){ .epm-totals{ grid-template-columns:repeat(2,1fr); } }
.epm-total{ display:flex; align-items:center; gap:9px; background:#fff; border:1px solid #e2e8f0;
  border-top:3px solid #94a3b8; border-radius:11px; padding:10px 12px; }
.epm-total-ic{ width:28px; height:28px; border-radius:8px; display:grid; place-items:center; background:#f1f5f9; color:#475569; flex:none; }
.epm-total-l{ display:block; font-size:9.5px; color:#64748b; font-weight:600; letter-spacing:.04em; text-transform:uppercase; }
.epm-total-v{ display:block; font-size:17px; font-weight:700; line-height:1.1; }
.epm-total.t-sky{ border-top-color:#0ea5e9; } .epm-total.t-sky .epm-total-ic{ background:#e0f2fe; color:#0284c7; } .epm-total.t-sky .epm-total-v{ color:#0284c7; }
.epm-total.t-emerald{ border-top-color:#10b981; } .epm-total.t-emerald .epm-total-ic{ background:#d1fae5; color:#059669; } .epm-total.t-emerald .epm-total-v{ color:#059669; }
.epm-total.t-violet{ border-top-color:#8b5cf6; } .epm-total.t-violet .epm-total-ic{ background:#ede9fe; color:#7c3aed; } .epm-total.t-violet .epm-total-v{ color:#7c3aed; }
.epm-total.t-amber{ border-top-color:#f59e0b; } .epm-total.t-amber .epm-total-ic{ background:#fef3c7; color:#d97706; } .epm-total.t-amber .epm-total-v{ color:#d97706; }
.epm-total.t-rose{ border-top-color:#ef4444; } .epm-total.t-rose .epm-total-ic{ background:#fee2e2; color:#dc2626; } .epm-total.t-rose .epm-total-v{ color:#dc2626; }

.epm-rows{ display:flex; flex-direction:column; gap:9px; }
.epm-row{ background:#fff; border:1px solid #e2e8f0; border-radius:12px; overflow:hidden; }
.epm-row.open{ border-color:#7dd3fc; }
.epm-row-main{ width:100%; display:flex; align-items:center; gap:12px; padding:12px 14px;
  background:none; border:none; cursor:pointer; font-family:inherit; text-align:left; }
.epm-row-main:hover{ background:#f8fafc; }
.epm-row-id{ flex:1; min-width:0; }
.epm-row-title{ display:block; font-size:13.5px; font-weight:700; }
.epm-row-sub{ display:block; font-size:10.5px; color:#64748b; margin-top:2px; }
.epm-badge{ font-size:10px; font-weight:700; padding:3px 9px; border-radius:99px; white-space:nowrap; }
.epm-badge.t-sky{ background:#e0f2fe; color:#0284c7; }
.epm-badge.t-violet{ background:#ede9fe; color:#6d28d9; }
.epm-badge.t-amber{ background:#fef3c7; color:#b45309; }
.epm-row-prog{ width:120px; display:flex; align-items:center; gap:7px; flex:none; }
.epm-bar{ flex:1; height:6px; border-radius:99px; background:#e2e8f0; overflow:hidden; }
.epm-bar i{ display:block; height:100%; background:linear-gradient(90deg,#0ea5e9,#10b981); transition:width .5s; }
.epm-row-prog em{ font-style:normal; font-size:11px; font-weight:700; color:#475569; min-width:32px; text-align:right; }
.epm-row-nums{ display:flex; align-items:center; gap:10px; font-size:11px; color:#64748b; flex:none; }
.epm-row-nums b{ color:#059669; }
.epm-days{ font-weight:700; color:#d97706; }
.epm-hold{ font-weight:700; color:#dc2626; }
.epm-chev{ color:#94a3b8; transition:transform .25s; flex:none; }
.epm-chev.rot{ transform:rotate(180deg); }
@media(max-width:760px){ .epm-row-prog,.epm-row-nums{ display:none; } }

.epm-row-body{ border-top:1px solid #e2e8f0; padding:12px 14px; background:#f8fafc; }
.epm-dates{ display:flex; flex-wrap:wrap; gap:14px; font-size:11.5px; color:#475569; margin-bottom:10px; align-items:center; }
.epm-dates span{ display:inline-flex; align-items:center; gap:5px; }
.epm-note{ font-size:12px; color:#64748b; margin:0; }
.epm-table{ width:100%; border-collapse:collapse; font-size:11.5px; background:#fff; border-radius:9px; overflow:hidden; }
.epm-table th{ background:#f1f5f9; color:#475569; font-size:9.5px; text-transform:uppercase;
  letter-spacing:.05em; padding:8px 9px; text-align:left; white-space:nowrap; }
.epm-table td{ padding:8px 9px; border-top:1px solid #f1f5f9; vertical-align:top; }
.epm-task-link{ color:#0284c7; font-weight:600; text-decoration:none; }
.epm-task-link:hover{ text-decoration:underline; }
.epm-wt{ display:block; font-size:9.5px; color:#0284c7; margin-top:2px; }
.epm-st{ font-size:9.5px; font-weight:700; padding:2px 7px; border-radius:99px; background:#e2e8f0; color:#475569; white-space:nowrap; }
.epm-st.st-approved,.epm-st.st-completed{ background:#d1fae5; color:#065f46; }
.epm-st.st-on_going{ background:#fef3c7; color:#92400e; }
.epm-st.st-on_hold{ background:#fee2e2; color:#991b1b; }

.epm-empty{ display:flex; flex-direction:column; align-items:center; gap:10px; text-align:center;
  color:#94a3b8; background:#fff; border:1px dashed #cbd5e1; border-radius:12px; padding:30px 18px; font-size:13px; }
.epm-empty.big{ padding:60px 24px; }
.epm-spin{ animation:epm-spin .9s linear infinite; }
@keyframes epm-spin{ to{ transform:rotate(360deg); } }
`;
