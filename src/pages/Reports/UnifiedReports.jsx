import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Search, X, RefreshCw, Loader2, AlertCircle, Building2,
  DollarSign, Users, Columns3,
} from 'lucide-react';
import { loadReportDataset, filterProjects, projectStatus } from './reportData';
import ProjectsTab from './tabs/ProjectsTab';
import FinanceTab from './tabs/FinanceTab';
import EngineersTab from './tabs/EngineersTab';

export default function UnifiedReports() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [enriching, setEnriching] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState('');

  const [tab, setTab] = useState('projects');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [scope, setScope] = useState('');
  const [showExtended, setShowExtended] = useState(false);

  /* ═══ الصلاحيات (مطابقة للباك-إند) ═══ */
  const role = user?.role;
  const dept = user?.department;
  const isMgmt = role === 'GM' || role === 'AGM';
  const isAcc = role === 'ACCOUNTANT';
  const isMgmtSec = role === 'SECRETARY' && dept === 'Management';
  const isSupMgr = role === 'SUP_MGR' || role === 'PM' || user?.username === 'ahmed.zabady';

  const canSeeMoney = isMgmt || isAcc || isMgmtSec;
  const canSeeFinanceTab = canSeeMoney || isSupMgr;

  const load = useCallback(async () => {
    setLoading(true); setError(''); setEnriching(false);
    setProgress({ done: 0, total: 0 });
    try {
      await loadReportDataset({
        onBase: (base) => { setProjects(base); setLoading(false); },
        onPatch: (next) => setProjects(next),
        onProgress: (p) => { setEnriching(true); setProgress(p); },
      });
      setEnriching(false);
    } catch (e) {
      setError(
        e?.response?.status === 403
          ? 'You do not have permission to load reports.'
          : 'Failed to load report data.'
      );
      setLoading(false); setEnriching(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(
    () => filterProjects(projects, { query, status, scope }),
    [projects, query, status, scope]
  );

  const counts = useMemo(() => ({
    all: projects.length,
    active: projects.filter((p) => projectStatus(p) === 'ACTIVE').length,
    closed: projects.filter((p) => projectStatus(p) === 'CLOSED').length,
    hold: projects.filter((p) => projectStatus(p) === 'ON_HOLD').length,
  }), [projects]);

  const badges = useMemo(() => {
    const invoices = filtered.reduce(
      (s, p) => s + (p.invoices?.length || 0) + (p.supervisionInvoices?.length || 0), 0
    );
    const people = new Set();
    filtered.forEach((p) => {
      (p.team || []).forEach((m) => m.engineerId != null && people.add(String(m.engineerId)));
      (p.tasks || []).forEach((t) => t.assigned_to != null && people.add(String(t.assigned_to)));
    });
    return { projects: filtered.length, finance: invoices, engineers: people.size };
  }, [filtered]);

  const TABS = [
    { id: 'projects', label: 'Projects', Icon: Building2, show: true, badge: badges.projects },
    { id: 'finance', label: 'Finance', Icon: DollarSign, show: canSeeFinanceTab, badge: badges.finance },
    { id: 'engineers', label: 'Engineers', Icon: Users, show: true, badge: badges.engineers },
  ].filter((t) => t.show);

  useEffect(() => {
    if (!TABS.some((t) => t.id === tab)) setTab('projects');
  }, [TABS, tab]);

  const tabProps = {
    projects: filtered,
    allProjects: projects,
    query, status, scope,
    showExtended,
    canSeeMoney,
    user,
  };

  return (
    <div className="ur" dir="ltr" lang="en">
      <style>{UR_CSS}</style>

      <header className="ur-head">
        <div>
          <span className="ur-kicker">REPORTS · UNIFIED</span>
          <h1>Unified Reports</h1>
          <p>
            Three views over one dataset — projects, finance and engineers.
            Search across name, number, engineer, location or contractor, then export the active tab.
          </p>
        </div>
        <button className="ur-btn ghost" onClick={load} disabled={loading || enriching}>
          <RefreshCw size={15} className={(loading || enriching) ? 'ur-spin' : ''} /> Refresh
        </button>
      </header>

      {/* ═══ شريط الفلترة العلوي المشترك ═══ */}
      <section className="ur-bar">
        <div className="ur-search">
          <Search size={17} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Global search — project name / number / engineer / location / contractor…"
          />
          {query && (
            <button className="ur-clear" onClick={() => setQuery('')} title="Clear"><X size={14} /></button>
          )}
        </div>

        <select className="ur-select" value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="">All Scopes</option>
          <option value="DESIGN">Design</option>
          <option value="SUPERVISION">Supervision</option>
          <option value="BOTH">Shared</option>
        </select>

        <button
          className={`ur-btn ${showExtended ? 'solid' : 'ghost'}`}
          onClick={() => setShowExtended((v) => !v)}
          title="Toggle extra data columns"
        >
          <Columns3 size={15} /> {showExtended ? 'Fewer columns' : 'More columns'}
        </button>
      </section>

      {/* ═══ فلتر الحالة السريع ═══ */}
      <section className="ur-status">
        {[
          { v: '',        label: 'All',     n: counts.all,    cls: 'on-gray' },
          { v: 'ACTIVE',  label: 'Active',  n: counts.active, cls: 'on-green' },
          { v: 'CLOSED',  label: 'Closed',  n: counts.closed, cls: 'on-slate' },
          { v: 'ON_HOLD', label: 'On Hold', n: counts.hold,   cls: 'on-amber' },
        ].map((o) => (
          <button
            key={o.v || 'all'}
            className={`ur-pill ${status === o.v ? o.cls : ''}`}
            onClick={() => setStatus(o.v)}
          >
            {o.label} <em>{o.n}</em>
          </button>
        ))}
        <span className="ur-shown">Showing <b>{filtered.length}</b> of {projects.length} projects</span>
      </section>

      {error && <div className="ur-alert"><AlertCircle size={16} /> {error}</div>}

      {enriching && (
        <div className="ur-progress">
          <Loader2 size={14} className="ur-spin" />
          Enriching project details… {progress.done}/{progress.total}
          <span className="ur-progress-bar">
            <i style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
          </span>
        </div>
      )}

      {/* ═══ التبويبات ═══ */}
      <nav className="ur-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`ur-tab ${tab === t.id ? 'on' : ''}`}
            onClick={() => setTab(t.id)}
          >
            <t.Icon size={15} /> {t.label} <em>{t.badge}</em>
          </button>
        ))}
      </nav>

      <div className="ur-panel">
        {loading ? (
          <div className="ur-empty"><Loader2 size={22} className="ur-spin" /> Loading report data…</div>
        ) : (
          <>
            {tab === 'projects' && <ProjectsTab {...tabProps} />}
            {tab === 'finance' && canSeeFinanceTab && <FinanceTab {...tabProps} />}
            {tab === 'engineers' && <EngineersTab {...tabProps} />}
          </>
        )}
      </div>
    </div>
  );
}

const UR_CSS = `
.ur{ padding:24px clamp(14px,3vw,36px) 60px; color:#0f172a;
  font-family:'Space Grotesk','Segoe UI',system-ui,-apple-system,sans-serif;
  direction:ltr; text-align:left; }
.ur-head{ display:flex; justify-content:space-between; align-items:flex-end; gap:16px; flex-wrap:wrap;
  padding-bottom:16px; border-bottom:1px solid #e2e8f0; }
.ur-kicker{ font-size:10.5px; letter-spacing:.24em; font-weight:700; color:#7c3aed; }
.ur-head h1{ font-size:clamp(22px,3.4vw,32px); font-weight:700; margin:6px 0 4px; }
.ur-head p{ margin:0; font-size:13px; color:#64748b; max-width:78ch; }
.ur-btn{ display:inline-flex; align-items:center; gap:6px; font-family:inherit; font-size:12.5px;
  font-weight:600; padding:8px 13px; border-radius:9px; cursor:pointer; transition:.2s; white-space:nowrap; }
.ur-btn.ghost{ background:#fff; border:1px solid #cbd5e1; color:#334155; }
.ur-btn.ghost:hover{ background:#f8fafc; border-color:#94a3b8; }
.ur-btn.solid{ background:#7c3aed; border:1px solid #7c3aed; color:#fff; }
.ur-btn.solid:hover{ background:#6d28d9; }
.ur-btn:disabled{ opacity:.55; cursor:not-allowed; }

.ur-bar{ display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:16px; }
.ur-search{ flex:1; min-width:280px; display:flex; align-items:center; gap:8px; background:#fff;
  border:2px solid #cbd5e1; border-radius:11px; padding:0 12px; }
.ur-search:focus-within{ border-color:#7c3aed; box-shadow:0 0 0 3px rgba(124,58,237,.12); }
.ur-search svg{ color:#94a3b8; flex:none; }
.ur-search input{ flex:1; border:none; outline:none; background:none; padding:11px 0;
  font-family:inherit; font-size:13.5px; font-weight:500; color:#0f172a; min-width:0; }
.ur-clear{ background:none; border:none; color:#94a3b8; cursor:pointer; display:grid; place-items:center; }
.ur-clear:hover{ color:#dc2626; }
.ur-select{ background:#fff; border:1px solid #cbd5e1; border-radius:9px; padding:9px 12px;
  font-family:inherit; font-size:12.5px; font-weight:600; color:#334155; cursor:pointer; }

.ur-status{ display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-top:12px; }
.ur-pill{ display:inline-flex; align-items:center; gap:7px; font-family:inherit; font-size:12.5px;
  font-weight:700; padding:7px 14px; border-radius:99px; cursor:pointer; transition:.2s;
  background:#fff; border:1.5px solid #cbd5e1; color:#475569; }
.ur-pill:hover{ border-color:#94a3b8; }
.ur-pill em{ font-style:normal; font-size:10.5px; font-weight:700; padding:1px 7px; border-radius:99px; background:#f1f5f9; }
.ur-pill.on-gray{ background:#0f172a; border-color:#0f172a; color:#fff; }
.ur-pill.on-green{ background:#059669; border-color:#059669; color:#fff; }
.ur-pill.on-slate{ background:#475569; border-color:#475569; color:#fff; }
.ur-pill.on-amber{ background:#d97706; border-color:#d97706; color:#fff; }
.ur-pill.on-gray em,.ur-pill.on-green em,.ur-pill.on-slate em,.ur-pill.on-amber em{ background:rgba(255,255,255,.22); }
.ur-shown{ margin-left:auto; font-size:12px; color:#64748b; }
.ur-shown b{ color:#0f172a; }

.ur-alert{ display:flex; align-items:center; gap:8px; margin-top:14px; font-size:13px; font-weight:600;
  color:#92400e; background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:10px 13px; }
.ur-progress{ display:flex; align-items:center; gap:9px; margin-top:12px; font-size:12px;
  color:#475569; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:8px 12px; }
.ur-progress-bar{ flex:1; max-width:240px; height:5px; border-radius:99px; background:#e2e8f0; overflow:hidden; }
.ur-progress-bar i{ display:block; height:100%; background:#7c3aed; transition:width .3s; }

.ur-tabs{ display:flex; gap:6px; margin-top:18px; border-bottom:1px solid #e2e8f0; flex-wrap:wrap; }
.ur-tab{ display:inline-flex; align-items:center; gap:7px; padding:10px 16px; background:none; border:none;
  border-bottom:2px solid transparent; font-family:inherit; font-size:13px; font-weight:700;
  color:#64748b; cursor:pointer; transition:.2s; }
.ur-tab:hover{ color:#334155; }
.ur-tab.on{ color:#7c3aed; border-bottom-color:#7c3aed; }
.ur-tab em{ font-style:normal; font-size:10px; font-weight:700; padding:1px 7px; border-radius:99px; background:#f1f5f9; color:#64748b; }
.ur-tab.on em{ background:#ede9fe; color:#6d28d9; }

.ur-panel{ margin-top:14px; }
.ur-empty{ display:flex; flex-direction:column; align-items:center; gap:10px; text-align:center;
  color:#94a3b8; background:#fff; border:1px dashed #cbd5e1; border-radius:12px; padding:44px 20px; font-size:13px; }
.ur-spin{ animation:ur-spin .9s linear infinite; }
@keyframes ur-spin{ to{ transform:rotate(360deg); } }

/* ═══ بطاقات الملخص ═══ */
.ur-sum{ display:grid; grid-template-columns:repeat(5,1fr); gap:10px; margin-bottom:12px; }
@media(max-width:1100px){ .ur-sum{ grid-template-columns:repeat(3,1fr); } }
@media(max-width:680px){ .ur-sum{ grid-template-columns:repeat(2,1fr); } }
.ur-sum-card{ display:flex; align-items:flex-start; gap:10px; background:#fff; border:1px solid #e2e8f0;
  border-top:3px solid #94a3b8; border-radius:12px; padding:12px 13px; }
.ur-sum-ic{ width:30px; height:30px; border-radius:9px; display:grid; place-items:center; flex:none;
  background:#f1f5f9; color:#475569; }
.ur-sum-l{ display:block; font-size:9.5px; font-weight:700; letter-spacing:.05em; text-transform:uppercase; color:#64748b; }
.ur-sum-v{ display:block; font-size:20px; font-weight:700; line-height:1.15; margin-top:2px; }
.ur-sum-name{ font-size:14px; }
.ur-sum-s{ display:block; font-size:10.5px; color:#94a3b8; margin-top:2px; }
.ur-sum-bar{ display:block; height:5px; border-radius:99px; background:#e2e8f0; overflow:hidden; margin-top:6px; }
.ur-sum-bar i{ display:block; height:100%; background:linear-gradient(90deg,#8b5cf6,#10b981); }
.ur-sum-card.t-sky{ border-top-color:#0ea5e9; } .ur-sum-card.t-sky .ur-sum-ic{ background:#e0f2fe; color:#0284c7; } .ur-sum-card.t-sky .ur-sum-v{ color:#0284c7; }
.ur-sum-card.t-emerald{ border-top-color:#10b981; } .ur-sum-card.t-emerald .ur-sum-ic{ background:#d1fae5; color:#059669; } .ur-sum-card.t-emerald .ur-sum-v{ color:#059669; }
.ur-sum-card.t-amber{ border-top-color:#f59e0b; } .ur-sum-card.t-amber .ur-sum-ic{ background:#fef3c7; color:#d97706; } .ur-sum-card.t-amber .ur-sum-v{ color:#d97706; }
.ur-sum-card.t-rose{ border-top-color:#ef4444; } .ur-sum-card.t-rose .ur-sum-ic{ background:#fee2e2; color:#dc2626; } .ur-sum-card.t-rose .ur-sum-v{ color:#dc2626; }
.ur-sum-card.t-violet{ border-top-color:#8b5cf6; } .ur-sum-card.t-violet .ur-sum-ic{ background:#ede9fe; color:#7c3aed; } .ur-sum-card.t-violet .ur-sum-v{ color:#7c3aed; }

/* ═══ توزيع الحالات ═══ */
.ur-dist{ background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:12px 14px; margin-bottom:12px; }
.ur-dist-title{ display:inline-flex; align-items:center; gap:6px; font-size:10px; font-weight:700;
  letter-spacing:.08em; text-transform:uppercase; color:#64748b; }
.ur-dist-track{ display:flex; gap:3px; height:26px; margin-top:8px; }
.ur-dist-seg{ display:grid; place-items:center; border-radius:6px; color:#fff; font-size:11px;
  font-weight:700; min-width:26px; transition:flex-grow .4s; }
.ur-dist-empty{ display:grid; place-items:center; width:100%; background:#f8fafc; border:1px dashed #e2e8f0;
  border-radius:6px; color:#94a3b8; font-size:11.5px; }
.ur-dist-legend{ display:flex; flex-wrap:wrap; gap:12px; margin-top:9px; }
.ur-dist-key{ display:inline-flex; align-items:center; gap:5px; font-size:10.5px; color:#64748b; }
.ur-dist-key i{ width:9px; height:9px; border-radius:3px; display:inline-block; }
.ur-dist-key b{ color:#0f172a; }

/* ═══ شريط الأدوات ═══ */
.ur-toolbar{ display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px; }
.ur-toolbar-info{ font-size:12px; color:#64748b; }
.ur-toolbar-info b{ color:#0f172a; }
.ur-tools{ display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
.ur-seg{ display:inline-flex; background:#f1f5f9; border:1px solid #e2e8f0; border-radius:9px; padding:3px; }
.ur-seg button{ border:none; background:none; font-family:inherit; font-size:11.5px; font-weight:700;
  color:#64748b; padding:6px 12px; border-radius:7px; cursor:pointer; transition:.2s; }
.ur-seg button:hover{ color:#0f172a; }
.ur-seg button.on{ background:#fff; color:#7c3aed; box-shadow:0 1px 3px rgba(0,0,0,.07); }
.ur-lock-inline{ display:inline-flex; align-items:center; gap:4px; color:#b45309; font-weight:700; }
.ur-note{ display:flex; align-items:center; gap:8px; font-size:12px; color:#92400e; background:#fffbeb;
  border:1px solid #fde68a; border-radius:10px; padding:9px 12px; margin-bottom:10px; }

/* ═══ الجدول ═══ */
.ur-table-wrap{ background:#fff; border:1px solid #e2e8f0; border-radius:12px; overflow:auto; max-height:70vh; }
.ur-table-wrap::-webkit-scrollbar{ width:10px; height:10px; }
.ur-table-wrap::-webkit-scrollbar-track{ background:#f8fafc; }
.ur-table-wrap::-webkit-scrollbar-thumb{ background:#c4b5fd; border-radius:9px; border:2px solid #f8fafc; }
.ur-table-wrap::-webkit-scrollbar-thumb:hover{ background:#8b5cf6; }
.ur-table{ width:100%; border-collapse:separate; border-spacing:0; font-size:12px; }
.ur-table th{ position:sticky; top:0; z-index:3; background:#f1f5f9; color:#475569; font-size:9.5px;
  text-transform:uppercase; letter-spacing:.05em; font-weight:700; padding:10px 11px; text-align:left;
  white-space:nowrap; border-bottom:1px solid #e2e8f0; }
.ur-table th.ur-num{ text-align:right; }
.ur-table td{ padding:9px 11px; border-bottom:1px solid #f1f5f9; vertical-align:top; color:#0f172a; }
.ur-table td.ur-num{ text-align:right; }
.ur-table tbody tr:hover td{ background:#f8fafc; }
.ur-table tbody tr.ur-alt td{ background:#fcfcfd; }
.ur-table tbody tr.ur-open td{ background:#faf5ff; }
.ur-sticky{ position:sticky; left:0; z-index:2; background:#fff; box-shadow:1px 0 0 #e2e8f0; min-width:190px; }
.ur-table th.ur-sticky{ z-index:4; background:#f1f5f9; }
.ur-table tbody tr.ur-alt td.ur-sticky{ background:#fcfcfd; }
.ur-table tbody tr:hover td.ur-sticky{ background:#f8fafc; }
.ur-table tbody tr.ur-open td.ur-sticky{ background:#faf5ff; }
.ur-mono{ font-family:'JetBrains Mono',ui-monospace,monospace; }
.ur-strong{ font-weight:700; }
.ur-muted{ color:#94a3b8; }
.ur-ok{ color:#059669; font-weight:700; }
.ur-warn{ color:#d97706; font-weight:700; }
.ur-clip{ max-width:230px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ur-sub{ display:block; font-size:10px; color:#94a3b8; margin-top:2px; }
.ur-ml{ margin-left:6px; }
.ur-lock{ display:inline-grid; place-items:center; color:#cbd5e1; }

.ur-chip{ display:inline-flex; align-items:center; gap:4px; font-size:9.5px; font-weight:700;
  padding:2px 8px; border-radius:99px; white-space:nowrap; }
.ur-chip.ok{ background:#d1fae5; color:#065f46; }
.ur-chip.off{ background:#e2e8f0; color:#475569; }
.ur-chip.hold{ background:#fef3c7; color:#92400e; }
.ur-chip.sky{ background:#e0f2fe; color:#0284c7; }
.ur-chip.violet{ background:#ede9fe; color:#6d28d9; }
.ur-chip.rose{ background:#fee2e2; color:#991b1b; }
.ur-chip.slate{ background:#f1f5f9; color:#475569; }
.ur-chip.amber{ background:#fef3c7; color:#b45309; }
.ur-chip.muted{ background:#f8fafc; color:#94a3b8; }
.ur-mini-chips{ display:flex; flex-wrap:wrap; gap:4px; }
.ur-link{ color:#0284c7; font-weight:600; text-decoration:none; }
.ur-link:hover{ text-decoration:underline; }

.ur-cellbar{ display:flex; align-items:center; gap:7px; min-width:104px; }
.ur-bar{ flex:1; height:6px; border-radius:99px; background:#e2e8f0; overflow:hidden; }
.ur-bar i{ display:block; height:100%; border-radius:99px; background:linear-gradient(90deg,#0ea5e9,#10b981); transition:width .5s; }
.ur-cellbar em{ font-style:normal; font-size:10.5px; font-weight:700; color:#475569; min-width:32px; text-align:right; }

.ur-bucket{ display:flex; flex-direction:column; align-items:flex-end; gap:2px; min-width:56px; }
.ur-bucket-n{ font-family:'JetBrains Mono',ui-monospace,monospace; font-size:14px; font-weight:700; line-height:1; }
.ur-bucket-n.t-zero{ color:#cbd5e1; }
.ur-bucket-n.t-slate{ color:#475569; }
.ur-bucket-n.t-sky{ color:#0284c7; }
.ur-bucket-n.t-rose{ color:#dc2626; }
.ur-bucket-n.t-ok{ color:#059669; }
.ur-bucket-p{ font-size:9.5px; color:#94a3b8; font-weight:700; }
.ur-bucket-bar{ width:46px; height:3px; border-radius:99px; background:#f1f5f9; overflow:hidden; }
.ur-bucket-bar i{ display:block; height:100%; }

.ur-icon-btn{ width:26px; height:26px; display:grid; place-items:center; border:1px solid #e2e8f0;
  background:#fff; border-radius:7px; color:#64748b; cursor:pointer; transition:.2s; }
.ur-icon-btn:hover:not(:disabled){ border-color:#8b5cf6; color:#7c3aed; background:#faf5ff; }
.ur-icon-btn:disabled{ opacity:.4; cursor:not-allowed; }
.ur-rot{ transform:rotate(180deg); }
.ur-icon-btn svg{ transition:transform .25s; }

.ur-detail-row td{ background:#f8fafc !important; padding:0 !important; }
.ur-detail{ padding:12px 14px; }
.ur-detail-h{ display:flex; align-items:center; gap:6px; font-size:10.5px; font-weight:700;
  letter-spacing:.06em; text-transform:uppercase; color:#64748b; margin-bottom:8px; }
.ur-invtable{ width:100%; border-collapse:collapse; font-size:11.5px; background:#fff;
  border:1px solid #e2e8f0; border-radius:9px; overflow:hidden; }
.ur-invtable th{ background:#f1f5f9; color:#475569; font-size:9px; text-transform:uppercase;
  letter-spacing:.05em; font-weight:700; padding:7px 9px; text-align:left; white-space:nowrap; }
.ur-invtable th.ur-num{ text-align:right; }
.ur-invtable td{ padding:7px 9px; border-top:1px solid #f1f5f9; }
.ur-invtable td.ur-num{ text-align:right; }

.ur-sort{ display:inline-flex; align-items:center; gap:4px; background:none; border:none; padding:0;
  font-family:inherit; font-size:9.5px; font-weight:700; letter-spacing:.05em; text-transform:uppercase;
  color:#64748b; cursor:pointer; }
.ur-sort:hover{ color:#7c3aed; }
.ur-sort.on{ color:#7c3aed; }

.ur-person{ display:flex; align-items:flex-start; gap:8px; }
.ur-avatar{ width:26px; height:26px; border-radius:8px; display:grid; place-items:center; flex:none;
  background:linear-gradient(145deg,#7c3aed,#0ea5e9); color:#fff; font-size:11px; font-weight:700; }
.ur-person-txt{ min-width:0; }
.ur-load{ display:block; width:100%; max-width:150px; height:3px; border-radius:99px; background:#f1f5f9; overflow:hidden; margin-top:4px; }
.ur-load i{ display:block; height:100%; background:linear-gradient(90deg,#8b5cf6,#f59e0b); }
.ur-plist{ display:flex; flex-direction:column; gap:3px; max-width:280px; }
.ur-plink{ font-size:11px; color:#0284c7; text-decoration:none; }
.ur-plink:hover{ text-decoration:underline; }
`;
