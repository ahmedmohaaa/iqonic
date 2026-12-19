import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import apiClient from '../../api/axios';
import {
  Search, X, RefreshCw, Loader2, AlertTriangle, Building2,
  Hash, MapPin, User, Layers, CheckCircle2, HardHat,
} from 'lucide-react';

/* ═══════════════════════════════════════════════════════════
   SupervisionProjectSelect — قائمة مشاريع الإشراف مكتفية بذاتها
   تجلب بياناتها بنفسها من projects/supervision/ فلا تتأثر بأي
   حالة أب مكسورة أو فلتر internal_review غير مناسب لمهام الإشراف
   ═══════════════════════════════════════════════════════════ */

const SCOPE_LABEL = { SUPERVISION: 'Supervision', BOTH: 'Shared', DESIGN: 'Design' };

const normalize = (p) => ({
  id: p.id,
  project_no: p.project_no ?? '',
  name: p.name ?? '',
  client_name: p.client_name ?? p.client_details?.name ?? '',
  location: p.location ?? '',
  scope: p.scope ?? 'SUPERVISION',
  is_active: p.is_active !== false,
  priority: p.priority ?? '',
  permit_status: p.permit_status ?? '',
  commencement_status: p.commencement_status ?? '',
  start_date: p.start_date ?? null,
  internal_design_review_required: Boolean(
    p.internal_design_review_required ?? p.internal_review_required ?? p.has_internal_review
  ),
});

const fetchPages = async (url, params) => {
  let all = [];
  let page = 1;
  let hasNext = true;
  while (hasNext && page <= 25) {
    const res = await apiClient.get(url, { params: { ...params, page, page_size: 100 } });
    const d = res?.data;
    if (Array.isArray(d)) { all = all.concat(d); break; }
    all = all.concat(d?.results || d?.projects || []);
    hasNext = Boolean(d?.next);
    page += 1;
  }
  return all;
};

export default function SupervisionProjectSelect({
  value = '',
  onChange,
  onSelect,
  name = 'project',
  required = false,
  disabled = false,
  label = 'Supervision Project',
  placeholder = '— Select Supervision Project —',
  projects: incoming = [],
  includeShared = true,
  reviewOnly = false,
  helpText,
}) {
  const [own, setOwn] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let rows = [];
      try {
        rows = await fetchPages('projects/supervision/', { is_active: 'true' });
      } catch (e) {
        if (e?.response?.status !== 403 && e?.response?.status !== 404) throw e;
        rows = await fetchPages('projects/filter/', { scope: 'SUPERVISION,BOTH', is_active: 'true' });
      }
      if (!aliveRef.current) return;
      setOwn(rows.map(normalize));
    } catch (e) {
      if (!aliveRef.current) return;
      setOwn([]);
      setError(
        e?.response?.status === 403
          ? 'Your account cannot read supervision projects.'
          : 'Could not load supervision projects.'
      );
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /* دمج قائمة الأب (إن وُجدت) مع القائمة الذاتية — لا تُفرَغ أبداً */
  const pool = useMemo(() => {
    const map = new Map();
    [...(incoming || []).map(normalize), ...own].forEach((p) => {
      if (p.id == null) return;
      const key = String(p.id);
      map.set(key, { ...(map.get(key) || {}), ...p });
    });
    return [...map.values()]
      .filter((p) => p.is_active)
      .filter((p) => (includeShared ? true : p.scope === 'SUPERVISION'))
      .filter((p) => (reviewOnly ? p.internal_design_review_required : true))
      .sort((a, b) => String(a.project_no).localeCompare(String(b.project_no), undefined, { numeric: true }));
  }, [incoming, own, includeShared, reviewOnly]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter((p) =>
      [p.project_no, p.name, p.client_name, p.location, p.priority, p.permit_status, SCOPE_LABEL[p.scope]]
        .filter(Boolean).join(' ').toLowerCase().includes(q)
    );
  }, [pool, query]);

  const selected = useMemo(
    () => pool.find((p) => String(p.id) === String(value)) || null,
    [pool, value]
  );

  const emit = (nextId) => {
    const project = pool.find((p) => String(p.id) === String(nextId)) || null;
    if (typeof onChange === 'function') {
      onChange({ target: { name, value: nextId, type: 'select-one' }, currentTarget: { name, value: nextId } });
    }
    if (typeof onSelect === 'function') onSelect(project);
  };

  const selectedKept = selected || (value && !pool.length ? null : null);
  const showPinned = selected && !filtered.some((p) => String(p.id) === String(selected.id));

  return (
    <div className={`sps ${focused ? 'sps-focus' : ''} ${disabled ? 'sps-off' : ''}`} dir="ltr" lang="en">
      <style>{SPS_CSS}</style>

      <div className="sps-head">
        <label className="sps-label" htmlFor={`sps-${name}`}>
          <HardHat size={13} /> {label} {required && <b>*</b>}
        </label>
        <div className="sps-head-right">
          <span className="sps-count">
            {loading ? '…' : <><b>{filtered.length}</b> / {pool.length}</>}
          </span>
          <button type="button" className="sps-icon" onClick={load} disabled={loading} title="Reload projects">
            <RefreshCw size={13} className={loading ? 'sps-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="sps-search">
        <Search size={14} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by number, name, client or location…"
          disabled={disabled || loading}
        />
        {query && (
          <button type="button" className="sps-clear" onClick={() => setQuery('')} title="Clear search">
            <X size={13} />
          </button>
        )}
      </div>

      <div className="sps-select-wrap">
        <select
          id={`sps-${name}`}
          name={name}
          className="sps-select"
          value={value ?? ''}
          required={required}
          disabled={disabled || loading}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => emit(e.target.value)}
        >
          <option value="">{loading ? 'Loading supervision projects…' : placeholder}</option>

          {showPinned && (
            <option value={selected.id}>
              #{selected.project_no} — {selected.name} (current)
            </option>
          )}

          {filtered.map((p) => (
            <option key={p.id} value={p.id}>
              #{p.project_no} — {p.name}
              {p.client_name ? ` · ${p.client_name}` : ''}
              {p.scope === 'BOTH' ? ' · Shared' : ''}
            </option>
          ))}

          {!loading && filtered.length === 0 && (
            <option value="" disabled>
              {query ? 'No project matches your search' : 'No active supervision projects available'}
            </option>
          )}
        </select>
        <span className="sps-caret" aria-hidden="true">▾</span>
      </div>

      {error && (
        <div className="sps-alert">
          <AlertTriangle size={13} />
          <span>{error}</span>
          <button type="button" onClick={load}>Retry</button>
        </div>
      )}

      {!loading && !error && pool.length === 0 && (
        <div className="sps-empty">
          <Building2 size={20} />
          <p>No active supervision project is assigned to your account yet.</p>
          <button type="button" onClick={load}>Reload</button>
        </div>
      )}

      {selectedKept}

      {selected && (
        <div className="sps-card">
          <div className="sps-card-top">
            <span className="sps-no"><Hash size={11} /> {selected.project_no}</span>
            <span className={`sps-chip ${selected.scope === 'BOTH' ? 'shared' : 'sup'}`}>
              <Layers size={10} /> {SCOPE_LABEL[selected.scope] || selected.scope}
            </span>
            {selected.internal_design_review_required && (
              <span className="sps-chip review"><CheckCircle2 size={10} /> Design review</span>
            )}
            {selected.priority && (
              <span className={`sps-chip prio-${String(selected.priority).toLowerCase()}`}>{selected.priority}</span>
            )}
          </div>
          <div className="sps-name">{selected.name}</div>
          <div className="sps-meta">
            {selected.client_name && <span><User size={11} /> {selected.client_name}</span>}
            {selected.location && <span><MapPin size={11} /> {selected.location}</span>}
            {selected.commencement_status && (
              <span><CheckCircle2 size={11} /> {String(selected.commencement_status).replace(/_/g, ' ')}</span>
            )}
          </div>
        </div>
      )}

      {helpText && <p className="sps-help">{helpText}</p>}
    </div>
  );
}

const SPS_CSS = `
.sps{ --key:#7c3aed; --sky:#0ea5e9; --ok:#059669; --amber:#d97706; --rose:#dc2626;
  --line:#dbe3ec; --mut:#64748b; --ink:#0f172a;
  display:flex; flex-direction:column; gap:8px;
  font-family:'Space Grotesk','Segoe UI',system-ui,-apple-system,sans-serif;
  direction:ltr; text-align:left; }
.sps *{ box-sizing:border-box; }
.sps-off{ opacity:.6; pointer-events:none; }

.sps-head{ display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }
.sps-label{ display:inline-flex; align-items:center; gap:6px; font-size:11.5px; font-weight:700;
  letter-spacing:.04em; text-transform:uppercase; color:#334155; }
.sps-label b{ color:var(--rose); }
.sps-head-right{ display:inline-flex; align-items:center; gap:7px; }
.sps-count{ font-size:11px; color:var(--mut); font-family:'JetBrains Mono',ui-monospace,monospace; }
.sps-count b{ color:var(--key); }
.sps-icon{ width:26px; height:26px; display:grid; place-items:center; border:1px solid var(--line);
  background:#fff; border-radius:8px; color:var(--mut); cursor:pointer; transition:.2s; }
.sps-icon:hover:not(:disabled){ border-color:var(--key); color:var(--key); background:#faf5ff; }
.sps-icon:disabled{ opacity:.5; cursor:not-allowed; }
.sps-spin{ animation:sps-spin .9s linear infinite; }
@keyframes sps-spin{ to{ transform:rotate(360deg); } }

.sps-search{ display:flex; align-items:center; gap:8px; background:#fff; border:1.5px solid var(--line);
  border-radius:10px; padding:0 10px; transition:.2s; }
.sps-search:focus-within{ border-color:var(--sky); box-shadow:0 0 0 3px rgba(14,165,233,.14); }
.sps-search svg{ color:#94a3b8; flex:none; }
.sps-search input{ flex:1; min-width:0; border:none; outline:none; background:none; padding:9px 0;
  font-family:inherit; font-size:12.5px; font-weight:500; color:var(--ink); }
.sps-clear{ background:none; border:none; color:#94a3b8; cursor:pointer; display:grid; place-items:center; }
.sps-clear:hover{ color:var(--rose); }

.sps-select-wrap{ position:relative; }
.sps-select{ width:100%; appearance:none; -webkit-appearance:none; background:#fff;
  border:2px solid var(--line); border-radius:11px; padding:11px 34px 11px 12px;
  font-family:inherit; font-size:13px; font-weight:600; color:var(--ink); cursor:pointer;
  outline:none; transition:.2s; }
.sps-select:hover:not(:disabled){ border-color:#b9c5d3; }
.sps-focus .sps-select{ border-color:var(--key); box-shadow:0 0 0 3px rgba(124,58,237,.14); }
.sps-select:disabled{ background:#f8fafc; cursor:not-allowed; }
.sps-caret{ position:absolute; inset-inline-end:12px; top:50%; transform:translateY(-50%);
  color:var(--key); font-size:12px; pointer-events:none; }
.sps-select::-webkit-scrollbar{ width:10px; }
.sps-select::-webkit-scrollbar-track{ background:#f1f5f9; }
.sps-select::-webkit-scrollbar-thumb{ background:#c4b5fd; border-radius:99px; border:2px solid #f1f5f9; }

.sps-alert{ display:flex; align-items:center; gap:8px; font-size:11.5px; font-weight:600; color:#92400e;
  background:#fffbeb; border:1px solid #fde68a; border-radius:9px; padding:8px 10px; }
.sps-alert span{ flex:1; }
.sps-alert button{ font-family:inherit; font-size:11px; font-weight:700; color:#92400e;
  background:#fef3c7; border:1px solid #fcd34d; border-radius:7px; padding:3px 9px; cursor:pointer; }
.sps-alert button:hover{ background:#fde68a; }

.sps-empty{ display:flex; flex-direction:column; align-items:center; gap:7px; text-align:center;
  color:#94a3b8; background:#fff; border:1px dashed var(--line); border-radius:11px; padding:18px 14px; }
.sps-empty p{ margin:0; font-size:12px; max-width:44ch; line-height:1.6; }
.sps-empty button{ font-family:inherit; font-size:11.5px; font-weight:700; color:var(--key);
  background:#faf5ff; border:1px solid #ddd6fe; border-radius:8px; padding:5px 12px; cursor:pointer; }
.sps-empty button:hover{ background:#ede9fe; }

.sps-card{ background:linear-gradient(135deg,#faf5ff,#f0f9ff); border:1px solid #ddd6fe;
  border-inline-start:3px solid var(--key); border-radius:11px; padding:10px 12px; }
.sps-card-top{ display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.sps-no{ display:inline-flex; align-items:center; gap:4px; font-family:'JetBrains Mono',ui-monospace,monospace;
  font-size:11px; font-weight:700; color:var(--key); }
.sps-chip{ display:inline-flex; align-items:center; gap:4px; font-size:9.5px; font-weight:700;
  padding:2px 8px; border-radius:99px; white-space:nowrap; }
.sps-chip.sup{ background:#e0f2fe; color:#0284c7; }
.sps-chip.shared{ background:#d1fae5; color:#065f46; }
.sps-chip.review{ background:#ede9fe; color:#6d28d9; }
.sps-chip.prio-urgent{ background:#fee2e2; color:#991b1b; }
.sps-chip.prio-high{ background:#ffedd5; color:#9a3412; }
.sps-chip.prio-medium{ background:#fef3c7; color:#92400e; }
.sps-chip.prio-low{ background:#dcfce7; color:#166534; }
.sps-name{ font-size:13.5px; font-weight:700; color:var(--ink); margin-top:6px; }
.sps-meta{ display:flex; flex-wrap:wrap; gap:11px; margin-top:5px; font-size:10.5px; color:var(--mut); }
.sps-meta span{ display:inline-flex; align-items:center; gap:4px; }

.sps-help{ margin:0; font-size:11px; color:var(--mut); line-height:1.6; }

@media (prefers-reduced-motion:reduce){ .sps-spin{ animation:none; } }
`;
