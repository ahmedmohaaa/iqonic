import apiClient from '../../api/axios';

/* ═══════════════════════════════════════════════════════════
   طبقة بيانات التقارير الموحدة
   مصدر واحد لكل التبويبات — لا تكرار جلب ولا تعارض
   ═══════════════════════════════════════════════════════════ */

export const PROJECT_STATUS = {
  ACTIVE:  { label: 'Active',   cls: 'ur-chip ok' },
  CLOSED:  { label: 'Closed',   cls: 'ur-chip off' },
  ON_HOLD: { label: 'On Hold',  cls: 'ur-chip hold' },
};

/** حالة المشروع: On Hold تسبق Closed تسبق Active */
export const projectStatus = (p) => {
  if (p?.is_on_hold) return 'ON_HOLD';
  if (p?.is_active === false) return 'CLOSED';
  return 'ACTIVE';
};

export const num = (v) => Number(v || 0);

export const fmtDate = (v) => {
  if (!v) return '—';
  try {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return String(v);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch { return String(v); }
};

export const fmtMoney = (v) =>
  num(v).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** إحصاءات مجموعة مهام (أيام + أوقات + إنجاز) */
export const taskStats = (tasks) => {
  const list = tasks || [];
  const total = list.length;
  const done = list.filter((t) => ['COMPLETED', 'APPROVED'].includes(t.status)).length;
  const onHold = list.filter((t) => t.is_on_hold || t.status === 'ON_HOLD').length;
  const avgProgress = total
    ? Math.round(list.reduce((s, t) => s + num(t.progress_percentage), 0) / total)
    : 0;
  const netDays = list.reduce((s, t) => s + num(t.net_duration_days ?? t.duration_days), 0);
  const totalDays = list.reduce((s, t) => s + num(t.total_duration_days ?? t.duration_days), 0);
  const holdDays = list.reduce((s, t) => s + num(t.total_hold_days), 0);
  const starts = list.map((t) => t.start_date).filter(Boolean).sort();
  const ends = list.map((t) => t.end_date || t.approval_date).filter(Boolean).sort();
  return {
    total, done, onHold, avgProgress, netDays, totalDays, holdDays,
    firstStart: starts[0] || null,
    lastEnd: ends.length ? ends[ends.length - 1] : null,
  };
};

/** جلب كل المشاريع (كل الصفحات) */
const fetchAllProjects = async () => {
  let all = [];
  let page = 1;
  let hasNext = true;
  while (hasNext && page <= 30) {
    const res = await apiClient.get('projects/', { params: { page_size: 100, page } });
    const d = res?.data;
    if (Array.isArray(d)) { all = all.concat(d); break; }
    all = all.concat(d?.results || []);
    hasNext = Boolean(d?.next);
    page += 1;
  }
  return all;
};

/** تطبيع مشروع واحد من القائمة + التفاصيل */
const normalize = (base, detail) => {
  const d = detail || {};
  const contractors = Array.isArray(d.contractors_details) && d.contractors_details.length
    ? d.contractors_details
    : (d.contractor_details ? [d.contractor_details] : []);

  return {
    id: base.id,
    project_no: d.project_no ?? base.project_no ?? '',
    name: d.name ?? base.name ?? '',
    location: d.location ?? base.location ?? '',
    client_name: d.client_name ?? base.client_name ?? '',
    contractor_name: d.contractor_name ?? base.contractor_name ?? '',
    scope: d.scope ?? base.scope ?? '',
    is_active: d.is_active ?? base.is_active,
    priority: d.priority ?? base.priority ?? '',
    start_date: d.start_date ?? base.start_date ?? null,
    end_date: d.end_date ?? base.end_date ?? null,
    duration_days: d.duration_days ?? base.duration_days ?? 0,
    permit_status: d.permit_status ?? base.permit_status ?? '',
    commencement_status: d.commencement_status ?? base.commencement_status ?? '',
    application_type: d.application_type ?? base.application_type ?? '',
    application_type_display: d.application_type_display ?? base.application_type_display ?? '',
    progress_percentage: d.progress_percentage ?? base.progress_percentage ?? '0%',
    // حقول Hold (تعمل سواء طُبّقت أم لا)
    is_on_hold: Boolean(d.is_on_hold ?? base.is_on_hold ?? false),
    hold_reason: d.hold_reason ?? base.hold_reason ?? '',
    hold_date: d.hold_date ?? base.hold_date ?? null,
    hasHoldFields: (d.is_on_hold !== undefined) || (base.is_on_hold !== undefined),
    // بيانات السكرتيرة
    application_no: d.application_no ?? '',
    pin_no: d.pin_no ?? '',
    owner: d.owner ?? '',
    supervision_consultant: d.supervision_consultant ?? '',
    permit_no: d.permit_no ?? '',
    permit_date: d.permit_date ?? null,
    permit_deadline: d.permit_deadline ?? null,
    building_type: d.building_type ?? '',
    floors: d.floors ?? '',
    plot_area: d.plot_area ?? '',
    bua: d.bua ?? '',
    apartments: d.apartments ?? '',
    shops: d.shops ?? '',
    parking: d.parking ?? '',
    design_company: d.design_company ?? base.design_company ?? '',
    description: d.description ?? '',
    // العلاقات
    contractors: contractors.map((c) => ({
      id: c.id, name: c.name, contact_person: c.contact_person,
      phone: c.phone, email: c.email,
    })),
    team: (d.supervision_team || []).map((a) => ({
      engineerId: a.engineer ?? a.engineer_id ?? null,
      name: a.engineer_name || a.engineer_username || '—',
      username: a.engineer_username || '',
      role: a.engineer_role || '',
      department: a.engineer_department || '',
      roleDisplay: a.role_display || a.role || '',
      isPM: Boolean(a.is_pm),
    })),
    tasks: d.tasks || [],
    invoices: d.invoices || [],
    supervisionInvoices: d.supervision_invoices || [],
    lifecycle: d.lifecycle_stages || [],
    _loaded: Boolean(detail),
    _failed: detail === null,
  };
};

/**
 * جلب مجموعة التقارير كاملة
 * القائمة أولاً (تظهر فوراً) ثم الإثراء بالتفاصيل على دفعات
 */
export const loadReportDataset = async ({ onBase, onPatch, onProgress } = {}) => {
  const list = await fetchAllProjects();
  const base = list.map((p) => normalize(p, undefined));
  onBase?.(base);
  if (!base.length) return base;

  const BATCH = 4;
  let done = 0;
  const result = [...base];

  for (let i = 0; i < base.length; i += BATCH) {
    const batch = base.slice(i, i + BATCH);
    const settled = await Promise.all(
      batch.map((p) =>
        apiClient.get(`projects/${p.id}/`)
          .then((r) => ({ id: p.id, detail: r.data }))
          .catch(() => ({ id: p.id, detail: null }))
      )
    );
    settled.forEach(({ id, detail }) => {
      const idx = result.findIndex((x) => String(x.id) === String(id));
      if (idx >= 0) result[idx] = normalize(result[idx], detail);
    });
    done += batch.length;
    onProgress?.({ done: Math.min(done, base.length), total: base.length });
    onPatch?.([...result]);
  }
  return result;
};

/** بحث شامل + فلتر الحالة + فلتر القسم */
export const filterProjects = (projects, { query = '', status = '', scope = '' } = {}) => {
  const q = query.trim().toLowerCase();
  return (projects || []).filter((p) => {
    if (status && projectStatus(p) !== status) return false;
    if (scope && p.scope !== scope) return false;
    if (!q) return true;
    const hay = [
      p.name, p.project_no, p.location, p.client_name, p.contractor_name,
      p.application_no, p.pin_no, p.owner, p.supervision_consultant,
      p.design_company, p.permit_no, p.scope, p.priority,
      p.permit_status, p.commencement_status, p.application_type_display,
      p.start_date, p.end_date, p.hold_reason,
      ...(p.contractors || []).map((c) => [c.name, c.contact_person, c.phone, c.email].join(' ')),
      ...(p.team || []).map((m) => [m.name, m.username, m.roleDisplay, m.department].join(' ')),
      ...(p.tasks || []).map((t) => [t.title, t.assigned_to_name, t.discipline_name].join(' ')),
    ].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  });
};

/* ═══ تصدير CSV متوافق مع Excel (BOM للعربية) ═══ */
export const buildCSV = (columns, rows) => {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = columns.map((c) => esc(c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => esc(c.value(r))).join(',')).join('\r\n');
  return `\uFEFF${head}\r\n${body}`;
};

export const downloadCSV = (filename, csv) => {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const stamp = () => new Date().toISOString().slice(0, 10);
