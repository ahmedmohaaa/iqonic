import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import SupervisionFinancialBlock from '../Projects/components/SupervisionFinancialBlock';
import {
  Search, Building2, MapPin, Hash, User, RefreshCw, Loader2,
  AlertCircle, ExternalLink, Calendar, Layers, X,
} from 'lucide-react';

/* ═══════════════════════════════════════════════════════════
   Supervision Financials — صفحة مالية مستقلة للإشراف
   بحث فوري + نفس بلوك المالية المستخدم في تفاصيل المشروع
   ⇒ المزامنة ثنائية الاتجاه مضمونة (نفس المكوّن ونفس الـ API)
   ═══════════════════════════════════════════════════════════ */

// ✅ جلب كل مشاريع الإشراف (كل الصفحات) — بحث محلي يشمل الموقع وأي معلومة
const fetchAllSupervisionProjects = async () => {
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

const SCOPE_LABEL = { SUPERVISION: 'Supervision', BOTH: 'Shared', DESIGN: 'Design' };

export default function SupervisionFinancials() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [onlyActive, setOnlyActive] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const list = await fetchAllSupervisionProjects();
      setProjects(list);
      if (list.length && !selectedId) setSelectedId(list[0].id);
    } catch (e) {
      setProjects([]);
      setError(e?.response?.status === 403
        ? 'You do not have permission to view supervision projects.'
        : 'Failed to load supervision projects.');
    } finally { setLoading(false); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  // ✅ بحث شامل: اسم / رقم / طلب / PIN / عميل / موقع / حالة / أولوية / نوع الطلب
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (onlyActive && !p.is_active) return false;
      if (!q) return true;
      const haystack = [
        p.name, p.project_no, p.application_no, p.pin_no,
        p.client_name, p.location, p.scope, p.priority,
        p.permit_status, p.application_type, p.application_type_display,
        p.start_date, p.design_company, p.contractor_name,
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [projects, query, onlyActive]);

  const selected = useMemo(
    () => projects.find((p) => String(p.id) === String(selectedId)) || null,
    [projects, selectedId]
  );

  return (
    <div className="sf-root" dir="ltr" lang="en">
      <style>{SF_CSS}</style>

      {/* Header */}
      <header className="sf-head">
        <div className="sf-head-left">
          <span className="sf-kicker">SUPERVISION · FINANCE</span>
          <h1>Supervision Monthly Payments</h1>
          <p>
            Search any supervision project by name, number, client, location or any detail —
            then manage its monthly invoices right here.
          </p>
        </div>
        <div className="sf-head-right">
          <div className="sf-count">
            <b>{filtered.length}</b>
            <span>/ {projects.length} projects</span>
          </div>
          <button className="sf-btn ghost" onClick={load} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'sf-spin' : ''} /> Refresh
          </button>
        </div>
      </header>

      {/* Search bar */}
      <section className="sf-toolbar">
        <div className="sf-search">
          <Search size={17} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by project name, number, client, location, permit, priority…"
          />
          {query && (
            <button className="sf-clear" onClick={() => setQuery('')} title="Clear">
              <X size={15} />
            </button>
          )}
        </div>
        <label className="sf-toggle">
          <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} />
          Active only
        </label>
      </section>

      {error && (
        <div className="sf-alert"><AlertCircle size={16} /> {error}</div>
      )}

      {/* Two panes */}
      <div className="sf-grid">
        {/* Projects list */}
        <aside className="sf-list">
          {loading ? (
            <div className="sf-empty"><Loader2 size={22} className="sf-spin" /> Loading projects…</div>
          ) : filtered.length === 0 ? (
            <div className="sf-empty">
              <Building2 size={26} />
              No projects match your search.
              {(query || onlyActive) && (
                <button className="sf-btn ghost" onClick={() => { setQuery(''); setOnlyActive(false); }}>
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            filtered.map((p) => {
              const on = String(p.id) === String(selectedId);
              return (
                <button
                  key={p.id}
                  className={`sf-item ${on ? 'on' : ''}`}
                  onClick={() => setSelectedId(p.id)}
                >
                  <div className="sf-item-top">
                    <span className="sf-no"><Hash size={11} /> {p.project_no}</span>
                    <span className={`sf-chip ${p.is_active ? 'ok' : 'off'}`}>
                      {p.is_active ? 'Active' : 'Closed'}
                    </span>
                  </div>
                  <div className="sf-name">{p.name}</div>
                  <div className="sf-meta">
                    {p.client_name && <span><User size={11} /> {p.client_name}</span>}
                    {p.location && <span><MapPin size={11} /> {p.location}</span>}
                  </div>
                  <div className="sf-meta">
                    <span><Layers size={11} /> {SCOPE_LABEL[p.scope] || p.scope}</span>
                    {p.start_date && <span><Calendar size={11} /> {p.start_date}</span>}
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Financial block — نفس مكوّن تفاصيل المشروع */}
        <main className="sf-detail">
          {!selected ? (
            <div className="sf-empty big">
              <Building2 size={34} />
              Select a project from the list to view and manage its monthly invoices.
            </div>
          ) : (
            <>
              <div className="sf-detail-head">
                <div>
                  <h2>{selected.name}</h2>
                  <div className="sf-detail-meta">
                    <span><Hash size={12} /> {selected.project_no}</span>
                    {selected.client_name && <span><User size={12} /> {selected.client_name}</span>}
                    {selected.location && <span><MapPin size={12} /> {selected.location}</span>}
                  </div>
                </div>
                <Link className="sf-btn solid" to={`/projects/${selected.id}`}>
                  <ExternalLink size={14} /> Project Details
                </Link>
              </div>

              {/* ✅ نفس البلوك — أي تعديل هنا ينعكس في تفاصيل المشروع والعكس */}
              <SupervisionFinancialBlock
                key={`${selected.id}-${reloadKey}`}
                projectId={selected.id}
                projectLabel={selected.project_no}
                onChanged={() => setReloadKey((k) => k + 0)}
              />

              <p className="sf-note">
                Changes here are saved to the same records shown in the project details page —
                both views stay in sync.
              </p>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

const SF_CSS = `
.sf-root{ padding:24px clamp(14px,3vw,36px) 60px; color:#0f172a;
  font-family:'Space Grotesk','Segoe UI',system-ui,-apple-system,sans-serif;
  direction:ltr; text-align:left; }
.sf-head{ display:flex; justify-content:space-between; align-items:flex-end; gap:16px; flex-wrap:wrap;
  padding-bottom:16px; border-bottom:1px solid #e2e8f0; }
.sf-kicker{ font-size:10.5px; letter-spacing:.24em; font-weight:700; color:#7c3aed; }
.sf-head h1{ font-size:clamp(22px,3.4vw,32px); font-weight:700; margin:6px 0 4px; }
.sf-head p{ margin:0; font-size:13px; color:#64748b; max-width:62ch; }
.sf-head-right{ display:flex; align-items:center; gap:12px; }
.sf-count{ text-align:right; }
.sf-count b{ display:block; font-size:24px; font-weight:700; color:#7c3aed; line-height:1; }
.sf-count span{ font-size:11px; color:#64748b; }
.sf-btn{ display:inline-flex; align-items:center; gap:6px; font-family:inherit; font-size:12.5px;
  font-weight:600; padding:8px 13px; border-radius:9px; cursor:pointer; transition:.2s; text-decoration:none; }
.sf-btn.ghost{ background:#fff; border:1px solid #cbd5e1; color:#334155; }
.sf-btn.ghost:hover{ background:#f8fafc; border-color:#94a3b8; }
.sf-btn.solid{ background:#7c3aed; border:1px solid #7c3aed; color:#fff; }
.sf-btn.solid:hover{ background:#6d28d9; }
.sf-btn:disabled{ opacity:.55; cursor:not-allowed; }
.sf-toolbar{ display:flex; gap:12px; align-items:center; flex-wrap:wrap; margin-top:16px; }
.sf-search{ flex:1; min-width:260px; display:flex; align-items:center; gap:9px; background:#fff;
  border:2px solid #cbd5e1; border-radius:11px; padding:0 12px; color:#64748b; transition:.2s; }
.sf-search:focus-within{ border-color:#7c3aed; box-shadow:0 0 0 3px rgba(124,58,237,.12); }
.sf-search input{ flex:1; border:none; outline:none; background:none; padding:11px 0;
  font-family:inherit; font-size:13.5px; color:#0f172a; font-weight:500; }
.sf-clear{ background:none; border:none; color:#94a3b8; cursor:pointer; display:grid; place-items:center; }
.sf-clear:hover{ color:#dc2626; }
.sf-toggle{ display:inline-flex; align-items:center; gap:7px; font-size:12.5px; font-weight:600;
  color:#334155; background:#fff; border:1px solid #cbd5e1; border-radius:9px; padding:9px 12px; cursor:pointer; }
.sf-toggle input{ accent-color:#7c3aed; }
.sf-alert{ display:flex; align-items:center; gap:8px; margin-top:14px; font-size:13px; font-weight:600;
  color:#92400e; background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:10px 13px; }
.sf-grid{ display:grid; grid-template-columns:340px 1fr; gap:16px; margin-top:16px; align-items:start; }
@media(max-width:980px){ .sf-grid{ grid-template-columns:1fr; } }
.sf-list{ display:flex; flex-direction:column; gap:9px; max-height:74vh; overflow-y:auto; padding-right:4px; }
.sf-list::-webkit-scrollbar{ width:7px; }
.sf-list::-webkit-scrollbar-thumb{ background:#cbd5e1; border-radius:9px; }
.sf-item{ text-align:left; background:#fff; border:1px solid #e2e8f0; border-left:3px solid #cbd5e1;
  border-radius:12px; padding:12px 13px; cursor:pointer; font-family:inherit; transition:.18s; }
.sf-item:hover{ border-color:#c4b5fd; box-shadow:0 4px 12px rgba(124,58,237,.07); }
.sf-item.on{ border-color:#7c3aed; border-left-color:#7c3aed; background:#faf5ff; }
.sf-item-top{ display:flex; justify-content:space-between; align-items:center; gap:8px; }
.sf-no{ display:inline-flex; align-items:center; gap:4px; font-size:11px; font-weight:700; color:#7c3aed; }
.sf-chip{ font-size:9.5px; font-weight:700; padding:2px 7px; border-radius:99px; }
.sf-chip.ok{ background:#d1fae5; color:#065f46; }
.sf-chip.off{ background:#e2e8f0; color:#475569; }
.sf-name{ font-size:14px; font-weight:700; margin:6px 0 4px; color:#0f172a; }
.sf-meta{ display:flex; flex-wrap:wrap; gap:10px; font-size:11px; color:#64748b; margin-top:3px; }
.sf-meta span{ display:inline-flex; align-items:center; gap:4px; }
.sf-detail{ min-width:0; }
.sf-detail-head{ display:flex; justify-content:space-between; align-items:flex-start; gap:12px;
  flex-wrap:wrap; background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:14px 16px; margin-bottom:12px; }
.sf-detail-head h2{ margin:0; font-size:18px; font-weight:700; }
.sf-detail-meta{ display:flex; flex-wrap:wrap; gap:12px; margin-top:6px; font-size:12px; color:#64748b; }
.sf-detail-meta span{ display:inline-flex; align-items:center; gap:4px; }
.sf-note{ font-size:11.5px; color:#64748b; margin-top:10px; }
.sf-empty{ display:flex; flex-direction:column; align-items:center; gap:10px; text-align:center;
  color:#94a3b8; background:#fff; border:1px dashed #cbd5e1; border-radius:12px; padding:34px 18px; font-size:13px; }
.sf-empty.big{ padding:60px 24px; }
.sf-spin{ animation:sf-spin .9s linear infinite; }
@keyframes sf-spin{ to{ transform:rotate(360deg); } }
`;
