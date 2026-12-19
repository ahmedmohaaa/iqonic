import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download, Users, ArrowUpDown, ArrowUp, ArrowDown,
  Building2, HardHat, Clock, PauseCircle, CheckCircle2, Activity,
} from 'lucide-react';
import {
  projectStatus, PROJECT_STATUS, taskStats, num, fmtDate,
  buildCSV, downloadCSV, stamp,
} from '../reportData';

/* ═══════════════════════════════════════════════════════════
   التبويب 3: المهندسون (Resource-Centric)
   المهندس هو المحور · مشاريعه · دوره · أيامه وأوقاته · حالة كل مشروع
   ═══════════════════════════════════════════════════════════ */

const AVAILABILITY = {
  BLOCKED:   { label: 'Blocked',   chip: 'rose',  Icon: PauseCircle },
  LOADED:    { label: 'Loaded',    chip: 'amber', Icon: Activity },
  AVAILABLE: { label: 'Available', chip: 'ok',    Icon: CheckCircle2 },
};

export default function EngineersTab({ projects, showExtended }) {
  const [grouped, setGrouped] = useState(false);
  const [dept, setDept] = useState('');
  const [avail, setAvail] = useState('');
  const [sort, setSort] = useState({ key: 'netDays', dir: 'desc' });

  /* ═══ فهرس المهندسين من فرق الإشراف + إسنادات المهام ═══ */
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
      } else {
        const e = map.get(key);
        if (!e.username && info.username) e.username = info.username;
        if (!e.department && info.department) e.department = info.department;
        if (!e.role && info.role) e.role = info.role;
      }
      return map.get(key);
    };

    (projects || []).forEach((p) => {
      (p.team || []).forEach((m) => {
        if (m.engineerId == null) return;
        const e = ensure(m.engineerId, m);
        const tasks = (p.tasks || []).filter((t) => String(t.assigned_to) === String(m.engineerId));
        e.rows.push({
          p,
          role: m.isPM ? 'PM' : (m.roleDisplay || m.role || '—'),
          source: 'team',
          tasks,
          stats: taskStats(tasks),
        });
      });

      const extra = new Map();
      (p.tasks || []).forEach((t) => {
        if (t.assigned_to == null) return;
        const k = String(t.assigned_to);
        if ((p.team || []).some((m) => String(m.engineerId) === k)) return;
        if (!extra.has(k)) extra.set(k, []);
        extra.get(k).push(t);
      });
      extra.forEach((tasks, k) => {
        const e = ensure(k, { name: tasks[0]?.assigned_to_name || `User #${k}` });
        e.rows.push({ p, role: 'Task Assignee', source: 'tasks', tasks, stats: taskStats(tasks) });
      });
    });

    return [...map.values()].map((e) => {
      const allTasks = e.rows.flatMap((r) => r.tasks);
      const stats = taskStats(allTasks);
      const ongoing = allTasks.filter((t) => !['COMPLETED', 'APPROVED'].includes(t.status)).length;
      const heldNow = allTasks.filter((t) => t.is_on_hold || t.status === 'ON_HOLD').length;
      const state = heldNow > 0 ? 'BLOCKED' : ongoing > 0 ? 'LOADED' : 'AVAILABLE';
      const starts = allTasks.map((t) => t.start_date).filter(Boolean).sort();
      const ends = allTasks.map((t) => t.end_date || t.approval_date).filter(Boolean).sort();
      return {
        ...e,
        stats,
        projectsCount: e.rows.length,
        activeProjects: e.rows.filter((r) => projectStatus(r.p) === 'ACTIVE').length,
        holdProjects: e.rows.filter((r) => projectStatus(r.p) === 'ON_HOLD').length,
        closedProjects: e.rows.filter((r) => projectStatus(r.p) === 'CLOSED').length,
        ongoing, heldNow, state,
        firstStart: starts[0] || null,
        lastEnd: ends.length ? ends[ends.length - 1] : null,
      };
    });
  }, [projects]);

  const departments = useMemo(
    () => [...new Set(engineers.map((e) => e.department).filter(Boolean))].sort(),
    [engineers]
  );

  const visible = useMemo(() => {
    const list = engineers.filter((e) => {
      if (dept && e.department !== dept) return false;
      if (avail && e.state !== avail) return false;
      return true;
    });
    const dir = sort.dir === 'asc' ? 1 : -1;
    const val = (e) => {
      switch (sort.key) {
        case 'name': return (e.name || '').toLowerCase();
        case 'projects': return e.projectsCount;
        case 'tasks': return e.stats.total;
        case 'done': return e.stats.done;
        case 'netDays': return e.stats.netDays;
        case 'holdDays': return e.stats.holdDays;
        case 'progress': return e.stats.avgProgress;
        case 'ongoing': return e.ongoing;
        default: return e.stats.netDays;
      }
    };
    return [...list].sort((a, b) => {
      const x = val(a); const y = val(b);
      if (typeof x === 'string') return x.localeCompare(y) * dir;
      return (x - y) * dir;
    });
  }, [engineers, dept, avail, sort]);

  const maxNet = Math.max(1, ...visible.map((e) => e.stats.netDays));

  const totals = useMemo(() => ({
    engineers: visible.length,
    projects: visible.reduce((s, e) => s + e.projectsCount, 0),
    tasks: visible.reduce((s, e) => s + e.stats.total, 0),
    done: visible.reduce((s, e) => s + e.stats.done, 0),
    netDays: visible.reduce((s, e) => s + e.stats.netDays, 0),
    holdDays: visible.reduce((s, e) => s + e.stats.holdDays, 0),
    blocked: visible.filter((e) => e.state === 'BLOCKED').length,
    available: visible.filter((e) => e.state === 'AVAILABLE').length,
    top: visible.length ? visible.reduce((a, b) => (b.stats.netDays > a.stats.netDays ? b : a)) : null,
  }), [visible]);

  /* ═══ الصفوف: مهندس × مشروع (أو مهندس مجمّع) ═══ */
  const rows = useMemo(() => {
    const out = [];
    visible.forEach((e) => {
      if (grouped) {
        out.push({
          key: e.id, e, grouped: true,
          p: null, role: [...new Set(e.rows.map((r) => r.role))].join(' / '),
          stats: e.stats,
        });
        return;
      }
      const sorted = [...e.rows].sort((a, b) => String(a.p.project_no).localeCompare(String(b.p.project_no)));
      sorted.forEach((r, i) => {
        out.push({ key: `${e.id}-${r.p.id}-${i}`, e, p: r.p, role: r.role, source: r.source, stats: r.stats });
      });
      if (!e.rows.length) out.push({ key: `${e.id}-none`, e, p: null, role: '—', stats: e.stats });
    });
    return out;
  }, [visible, grouped]);

  const columns = useMemo(() => {
    const core = [
      { key: 'eng', label: 'Engineer', value: (r) => r.e.name },
      { key: 'pno', label: 'Project No', value: (r) => (r.grouped ? r.e.rows.map((x) => x.p.project_no).join(' | ') : (r.p?.project_no || '—')) },
      { key: 'pname', label: 'Project Name', value: (r) => (r.grouped ? r.e.rows.map((x) => x.p.name).join(' | ') : (r.p?.name || '—')) },
      { key: 'role', label: 'Role', value: (r) => r.role },
      { key: 'tasks', label: 'Tasks (done/total)', value: (r) => `${r.stats.done}/${r.stats.total}` },
      { key: 'net', label: 'Net Days', value: (r) => r.stats.netDays },
      { key: 'hold', label: 'Hold Days', value: (r) => r.stats.holdDays },
      { key: 'first', label: 'First Start', value: (r) => r.stats.firstStart || '—' },
      { key: 'last', label: 'Last End', value: (r) => r.stats.lastEnd || '—' },
      { key: 'prog', label: 'Avg Progress', value: (r) => `${r.stats.avgProgress}%` },
      { key: 'pstatus', label: 'Project Status', value: (r) => (r.grouped ? `${r.e.activeProjects} active / ${r.e.holdProjects} hold / ${r.e.closedProjects} closed` : (r.p ? PROJECT_STATUS[projectStatus(r.p)].label : '—')) },
      { key: 'avail', label: 'Availability', value: (r) => AVAILABILITY[r.e.state].label },
    ];
    const ext = [
      { key: 'uname', label: 'Username', value: (r) => r.e.username || '—' },
      { key: 'dept', label: 'Department', value: (r) => r.e.department || '—' },
      { key: 'ongoing', label: 'Ongoing Tasks', value: (r) => r.e.ongoing },
      { key: 'heldnow', label: 'On Hold Now', value: (r) => r.e.heldNow },
      { key: 'totaldays', label: 'Total Days', value: (r) => r.stats.totalDays },
      { key: 'loc', label: 'Location', value: (r) => (r.grouped ? '—' : (r.p?.location || '—')) },
      { key: 'client', label: 'Client', value: (r) => (r.grouped ? '—' : (r.p?.client_name || '—')) },
    ];
    return showExtended ? [...core, ...ext] : core;
  }, [showExtended]);

  const doExport = () => downloadCSV(`engineers-report-${stamp()}.csv`, buildCSV(columns, rows));

  const toggleSort = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }));

  const SortTh = ({ k, label, num: isNum }) => (
    <th className={isNum ? 'ur-num' : ''}>
      <button className={`ur-sort ${sort.key === k ? 'on' : ''}`} onClick={() => toggleSort(k)}>
        {label}
        {sort.key === k
          ? (sort.dir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)
          : <ArrowUpDown size={11} />}
      </button>
    </th>
  );

  return (
    <>
      {/* ═══ ملخص الموارد ═══ */}
      <div className="ur-sum">
        <div className="ur-sum-card t-sky">
          <span className="ur-sum-ic"><Users size={15} /></span>
          <div>
            <span className="ur-sum-l">Engineers</span>
            <span className="ur-sum-v">{totals.engineers}</span>
            <span className="ur-sum-s">{totals.projects} assignments</span>
          </div>
        </div>
        <div className="ur-sum-card t-emerald">
          <span className="ur-sum-ic"><CheckCircle2 size={15} /></span>
          <div>
            <span className="ur-sum-l">Tasks Done</span>
            <span className="ur-sum-v">{totals.done}/{totals.tasks}</span>
            <span className="ur-sum-s">{totals.tasks ? Math.round((totals.done / totals.tasks) * 100) : 0}% complete</span>
          </div>
        </div>
        <div className="ur-sum-card t-amber">
          <span className="ur-sum-ic"><Clock size={15} /></span>
          <div>
            <span className="ur-sum-l">Net Working Days</span>
            <span className="ur-sum-v">{totals.netDays}</span>
            <span className="ur-sum-s">{totals.holdDays} hold days</span>
          </div>
        </div>
        <div className="ur-sum-card t-rose">
          <span className="ur-sum-ic"><PauseCircle size={15} /></span>
          <div>
            <span className="ur-sum-l">Blocked</span>
            <span className="ur-sum-v">{totals.blocked}</span>
            <span className="ur-sum-s">{totals.available} available</span>
          </div>
        </div>
        <div className="ur-sum-card t-violet">
          <span className="ur-sum-ic"><HardHat size={15} /></span>
          <div>
            <span className="ur-sum-l">Heaviest Load</span>
            <span className="ur-sum-v ur-sum-name">{totals.top ? totals.top.name : '—'}</span>
            <span className="ur-sum-s">{totals.top ? `${totals.top.stats.netDays} net days` : 'no data'}</span>
          </div>
        </div>
      </div>

      {/* ═══ شريط أدوات التبويب ═══ */}
      <div className="ur-toolbar">
        <span className="ur-toolbar-info">
          <b>{rows.length}</b> rows · <b>{visible.length}</b> engineers
          {grouped ? ' · grouped per engineer' : ' · one row per project'}
        </span>
        <div className="ur-tools">
          <select className="ur-select" value={dept} onChange={(e) => setDept(e.target.value)}>
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <div className="ur-seg">
            {[
              { v: '', label: 'All' },
              { v: 'LOADED', label: 'Loaded' },
              { v: 'BLOCKED', label: 'Blocked' },
              { v: 'AVAILABLE', label: 'Available' },
            ].map((o) => (
              <button key={o.v || 'all'} className={avail === o.v ? 'on' : ''} onClick={() => setAvail(o.v)}>
                {o.label}
              </button>
            ))}
          </div>
          <button className={`ur-btn ${grouped ? 'solid' : 'ghost'}`} onClick={() => setGrouped((v) => !v)}>
            <Building2 size={15} /> {grouped ? 'Expand projects' : 'Group per engineer'}
          </button>
          <button className="ur-btn solid" onClick={doExport} disabled={!rows.length}>
            <Download size={15} /> Export CSV (Excel)
          </button>
        </div>
      </div>

      {/* ═══ الجدول ═══ */}
      {!rows.length ? (
        <div className="ur-empty"><Users size={26} /> No engineers match the current filters.</div>
      ) : (
        <div className="ur-table-wrap">
          <table className="ur-table">
            <thead>
              <tr>
                <th className="ur-sticky">
                  <button className={`ur-sort ${sort.key === 'name' ? 'on' : ''}`} onClick={() => toggleSort('name')}>
                    Engineer
                    {sort.key === 'name'
                      ? (sort.dir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)
                      : <ArrowUpDown size={11} />}
                  </button>
                </th>
                <th>Project</th>
                <th>Role</th>
                <SortTh k="tasks" label="Tasks" num />
                <SortTh k="netDays" label="Net Days" num />
                <SortTh k="holdDays" label="Hold Days" num />
                <th>First Start</th>
                <th>Last End</th>
                <SortTh k="progress" label="Progress" />
                <th>Project Status</th>
                <th>Availability</th>
                {showExtended && <th>Department</th>}
                {showExtended && <th>Ongoing</th>}
                {showExtended && <th>Held Now</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const av = AVAILABILITY[r.e.state];
                const AvIcon = av.Icon;
                const st = r.p ? PROJECT_STATUS[projectStatus(r.p)] : null;
                const load = Math.round((r.e.stats.netDays / maxNet) * 100);
                return (
                  <tr key={r.key} className={i % 2 ? 'ur-alt' : ''}>
                    <td className="ur-sticky">
                      <div className="ur-person">
                        <span className="ur-avatar">{(r.e.name || '?').trim()[0]?.toUpperCase()}</span>
                        <div className="ur-person-txt">
                          <span className="ur-strong ur-clip">{r.e.name}</span>
                          <span className="ur-sub ur-mono">{r.e.username ? `@${r.e.username}` : (r.e.department || '—')}</span>
                          <span className="ur-load" title={`${r.e.stats.netDays} net days`}>
                            <i style={{ width: `${load}%` }} />
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      {r.grouped ? (
                        <div className="ur-plist">
                          {r.e.rows.map((x) => (
                            <Link key={x.p.id} className="ur-plink" to={`/projects/${x.p.id}`}>
                              <span className="ur-mono">#{x.p.project_no}</span> {x.p.name}
                            </Link>
                          ))}
                          {!r.e.rows.length && <span className="ur-muted">No projects</span>}
                        </div>
                      ) : r.p ? (
                        <>
                          <Link className="ur-link ur-mono" to={`/projects/${r.p.id}`}>#{r.p.project_no}</Link>
                          <div className="ur-strong ur-clip">{r.p.name}</div>
                          {r.p.location && <div className="ur-sub">{r.p.location}</div>}
                        </>
                      ) : <span className="ur-muted">—</span>}
                    </td>
                    <td>
                      <span className={`ur-chip ${r.role === 'PM' ? 'violet' : r.source === 'tasks' ? 'amber' : 'sky'}`}>
                        {r.role}
                      </span>
                    </td>
                    <td className="ur-num ur-mono ur-strong">{r.stats.done}/{r.stats.total}</td>
                    <td className="ur-num ur-mono ur-strong">{r.stats.netDays}</td>
                    <td className="ur-num ur-mono">{r.stats.holdDays || <span className="ur-muted">0</span>}</td>
                    <td className="ur-mono">{fmtDate(r.stats.firstStart)}</td>
                    <td className="ur-mono">{fmtDate(r.stats.lastEnd)}</td>
                    <td>
                      <div className="ur-cellbar">
                        <span className="ur-bar"><i style={{ width: `${r.stats.avgProgress}%` }} /></span>
                        <em>{r.stats.avgProgress}%</em>
                      </div>
                    </td>
                    <td>
                      {r.grouped ? (
                        <div className="ur-mini-chips">
                          <span className="ur-chip ok">{r.e.activeProjects} active</span>
                          {r.e.holdProjects > 0 && <span className="ur-chip hold">{r.e.holdProjects} hold</span>}
                          {r.e.closedProjects > 0 && <span className="ur-chip off">{r.e.closedProjects} closed</span>}
                        </div>
                      ) : st ? <span className={st.cls}>{st.label}</span> : <span className="ur-muted">—</span>}
                    </td>
                    <td>
                      <span className={`ur-chip ${av.chip}`}><AvIcon size={10} /> {av.label}</span>
                    </td>
                    {showExtended && <td>{r.e.department || '—'}</td>}
                    {showExtended && <td className="ur-num ur-mono">{r.e.ongoing}</td>}
                    {showExtended && <td className="ur-num ur-mono">{r.e.heldNow}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
