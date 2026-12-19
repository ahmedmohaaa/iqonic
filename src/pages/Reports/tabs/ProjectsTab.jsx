import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Building2, ChevronDown } from 'lucide-react';
import {
  projectStatus, PROJECT_STATUS, taskStats, fmtDate, buildCSV, downloadCSV, stamp,
} from '../reportData';

/* ═══════════════════════════════════════════════════════════
   التبويب 1: المشاريع (Project-Centric)
   صف لكل (مشروع × مهندس) و (مشروع × مقاول) — تكرار واضح
   ═══════════════════════════════════════════════════════════ */

export default function ProjectsTab({ projects, showExtended }) {
  const [grouped, setGrouped] = useState(false);   // دمج مرن اختياري

  const rows = useMemo(() => {
    const out = [];
    (projects || []).forEach((p) => {
      const people = [];

      // مهندسو فريق الإشراف
      (p.team || []).forEach((m) => {
        const tasks = (p.tasks || []).filter((t) => String(t.assigned_to) === String(m.engineerId));
        people.push({
          kind: 'Engineer',
          name: m.name,
          sub: m.username ? `@${m.username}` : m.department,
          role: m.isPM ? 'PM' : (m.roleDisplay || m.role || '—'),
          stats: taskStats(tasks),
        });
      });

      // مهندسو المهام غير الموجودين بالفريق (مراجعة تصميمية وغيرها)
      const extra = new Map();
      (p.tasks || []).forEach((t) => {
        if (t.assigned_to == null) return;
        const key = String(t.assigned_to);
        if ((p.team || []).some((m) => String(m.engineerId) === key)) return;
        if (!extra.has(key)) extra.set(key, []);
        extra.get(key).push(t);
      });
      extra.forEach((tasks, key) => {
        people.push({
          kind: 'Engineer',
          name: tasks[0]?.assigned_to_name || `User #${key}`,
          sub: 'Task assignee',
          role: 'Task Assignee',
          stats: taskStats(tasks),
        });
      });

      // المقاولون
      (p.contractors || []).forEach((c) => {
        people.push({
          kind: 'Contractor',
          name: c.name || '—',
          sub: [c.contact_person, c.phone].filter(Boolean).join(' · '),
          role: 'Contractor',
          stats: taskStats([]),
        });
      });

      if (!people.length) {
        out.push({ key: `${p.id}-none`, p, person: null, stats: taskStats(p.tasks) });
        return;
      }

      if (grouped) {
        // دمج مرن: صف واحد لكل مشروع مع سرد الأسماء
        out.push({
          key: `${p.id}-grp`, p, grouped: true,
          person: {
            kind: 'All',
            name: people.map((x) => x.name).join(' · '),
            sub: `${people.length} linked`,
            role: [...new Set(people.map((x) => x.role))].join(' / '),
            stats: taskStats(p.tasks),
          },
          stats: taskStats(p.tasks),
        });
        return;
      }

      people.forEach((person, i) => {
        out.push({ key: `${p.id}-${person.kind}-${i}`, p, person, stats: person.stats });
      });
    });
    return out;
  }, [projects, grouped]);

  /* ═══ الأعمدة ═══ */
  const coreColumns = [
    { key: 'no',    label: 'Project No',  value: (r) => r.p.project_no,
      render: (r) => <Link className="ur-link ur-mono" to={`/projects/${r.p.id}`}>{r.p.project_no}</Link> },
    { key: 'name',  label: 'Project Name', value: (r) => r.p.name,
      render: (r) => <span className="ur-strong">{r.p.name}</span> },
    { key: 'loc',   label: 'Location',    value: (r) => r.p.location || '—' },
    { key: 'client',label: 'Client',      value: (r) => r.p.client_name || '—' },
    { key: 'scope', label: 'Scope',       value: (r) => r.p.scope,
      render: (r) => <span className="ur-chip sky">{r.p.scope}</span> },
    { key: 'kind',  label: 'Type',        value: (r) => r.person?.kind || '—',
      render: (r) => r.person
        ? <span className={`ur-chip ${r.person.kind === 'Contractor' ? 'violet' : 'sky'}`}>{r.person.kind}</span>
        : <span className="ur-muted">—</span> },
    { key: 'person',label: 'Engineer / Contractor', value: (r) => r.person?.name || '—',
      render: (r) => r.person
        ? <><span className="ur-strong">{r.person.name}</span>
            {r.person.sub && <div className="ur-muted" style={{ fontSize: 10 }}>{r.person.sub}</div>}</>
        : <span className="ur-muted">Unassigned</span> },
    { key: 'role',  label: 'Role',        value: (r) => r.person?.role || '—' },
    { key: 'tasks', label: 'Tasks',       value: (r) => `${r.stats.done}/${r.stats.total}`,
      render: (r) => <span className="ur-mono">{r.stats.done}/{r.stats.total}</span> },
    { key: 'net',   label: 'Net Days',    value: (r) => r.stats.netDays,
      render: (r) => <span className="ur-mono ur-strong">{r.stats.netDays}</span> },
    { key: 'hold',  label: 'Hold Days',   value: (r) => r.stats.holdDays,
      render: (r) => <span className="ur-mono">{r.stats.holdDays}</span> },
    { key: 'first', label: 'First Start', value: (r) => r.stats.firstStart || '—',
      render: (r) => <span className="ur-mono">{fmtDate(r.stats.firstStart)}</span> },
    { key: 'last',  label: 'Last End',    value: (r) => r.stats.lastEnd || '—',
      render: (r) => <span className="ur-mono">{fmtDate(r.stats.lastEnd)}</span> },
    { key: 'permit',label: 'Permit Status', value: (r) => r.p.permit_status || '—',
      render: (r) => (r.p.permit_status || '—').replace(/_/g, ' ') },
    { key: 'comm',  label: 'Commencement', value: (r) => r.p.commencement_status || '—',
      render: (r) => (r.p.commencement_status || '—').replace(/_/g, ' ') },
    { key: 'status',label: 'Project Status', value: (r) => PROJECT_STATUS[projectStatus(r.p)].label,
      render: (r) => {
        const s = PROJECT_STATUS[projectStatus(r.p)];
        return <span className={s.cls}>{s.label}</span>;
      } },
    { key: 'prio',  label: 'Priority',    value: (r) => r.p.priority || '—' },
    { key: 'start', label: 'Start Date',  value: (r) => r.p.start_date || '—',
      render: (r) => <span className="ur-mono">{fmtDate(r.p.start_date)}</span> },
    { key: 'end',   label: 'End Date',    value: (r) => r.p.end_date || '—',
      render: (r) => <span className="ur-mono">{fmtDate(r.p.end_date)}</span> },
    { key: 'prog',  label: 'Progress',    value: (r) => r.p.progress_percentage || '0%' },
  ];

  const extendedColumns = [
    { key: 'atype', label: 'Application Type', value: (r) => r.p.application_type_display || r.p.application_type || '—' },
    { key: 'appno', label: 'Application No',   value: (r) => r.p.application_no || '—' },
    { key: 'pin',   label: 'PIN No',           value: (r) => r.p.pin_no || '—' },
    { key: 'owner', label: 'Owner',            value: (r) => r.p.owner || '—' },
    { key: 'supcon',label: 'Sup. Consultant',  value: (r) => r.p.supervision_consultant || '—' },
    { key: 'pno',   label: 'Permit No',        value: (r) => r.p.permit_no || '—' },
    { key: 'pdate', label: 'Permit Date',      value: (r) => r.p.permit_date || '—' },
    { key: 'pdead', label: 'Permit Deadline',  value: (r) => r.p.permit_deadline || '—' },
    { key: 'btype', label: 'Building Type',    value: (r) => r.p.building_type || '—' },
    { key: 'floors',label: 'Floors',           value: (r) => r.p.floors ?? '—' },
    { key: 'plot',  label: 'Plot Area',        value: (r) => r.p.plot_area || '—' },
    { key: 'bua',   label: 'BUA',              value: (r) => r.p.bua || '—' },
    { key: 'aps',   label: 'Apartments',       value: (r) => r.p.apartments ?? '—' },
    { key: 'shops', label: 'Shops',            value: (r) => r.p.shops ?? '—' },
    { key: 'park',  label: 'Parking',          value: (r) => r.p.parking || '—' },
    { key: 'dsgn',  label: 'Design Company',   value: (r) => r.p.design_company || '—' },
    { key: 'dur',   label: 'Duration (days)',  value: (r) => r.p.duration_days ?? '—' },
    { key: 'holdr', label: 'Hold Reason',      value: (r) => r.p.hold_reason || '—' },
    { key: 'holdd', label: 'Hold Date',        value: (r) => r.p.hold_date || '—' },
  ];

  const columns = showExtended ? [...coreColumns, ...extendedColumns] : coreColumns;

  const doExport = () => {
    const csv = buildCSV(columns, rows);
    downloadCSV(`projects-report-${stamp()}.csv`, csv);
  };

  return (
    <>
      <div className="ur-toolbar">
        <span className="ur-toolbar-info">
          <b>{rows.length}</b> rows · <b>{projects.length}</b> projects
          {grouped ? ' · grouped by project' : ' · one row per engineer / contractor'}
        </span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className={`ur-btn ${grouped ? 'solid' : 'ghost'}`} onClick={() => setGrouped((v) => !v)}>
            <ChevronDown size={15} /> {grouped ? 'Expand rows' : 'Group by project'}
          </button>
          <button className="ur-btn solid" onClick={doExport} disabled={!rows.length}>
            <Download size={15} /> Export CSV (Excel)
          </button>
        </div>
      </div>

      {!rows.length ? (
        <div className="ur-empty"><Building2 size={26} /> No projects match the current filters.</div>
      ) : (
        <div className="ur-table-wrap">
          <table className="ur-table">
            <thead>
              <tr>{columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key} className={i % 2 ? 'ur-alt' : ''}>
                  {columns.map((c) => (
                    <td key={c.key}>{c.render ? c.render(r) : c.value(r)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
