import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download, DollarSign, ChevronDown, Lock, TrendingUp,
  AlertOctagon, Wallet, CheckCircle2, FileText, Layers,
} from 'lucide-react';
import {
  projectStatus, PROJECT_STATUS, num, fmtDate, fmtMoney,
  buildCSV, downloadCSV, stamp,
} from '../reportData';

/* ═══════════════════════════════════════════════════════════
   التبويب 2: المالية (Finance-Centric)
   المشروع ورقمه · الدفعات وحالة كل دفعة · أعمدة الحالات بالنسب
   Draft / Issued / Overdue / Collected · الإجماليات التراكمية
   ═══════════════════════════════════════════════════════════ */

const INV_STATUS = {
  DRAFT:          { label: 'Draft',          chip: 'slate',  hue: '#64748b' },
  ISSUED:         { label: 'Issued',         chip: 'sky',    hue: '#0ea5e9' },
  PARTIALLY_PAID: { label: 'Partially Paid', chip: 'amber',  hue: '#f59e0b' },
  PAID:           { label: 'Collected',      chip: 'ok',     hue: '#10b981' },
  OVERDUE:        { label: 'Overdue',        chip: 'rose',   hue: '#ef4444' },
  CANCELLED:      { label: 'Cancelled',      chip: 'muted',  hue: '#94a3b8' },
};
const statusMeta = (s) => INV_STATUS[s] || { label: s || '—', chip: 'muted', hue: '#94a3b8' };

/** يوحّد فاتورة التصميم / فاتورة الإشراف / النسخة المُقيّدة (نسب فقط) */
const normalizeInvoice = (inv, stream) => {
  const design = stream === 'design';
  const hasAmounts = design
    ? inv.total_amount !== undefined && inv.total_amount !== null
    : inv.amount !== undefined && inv.amount !== null;

  const total = design ? num(inv.total_amount) : num(inv.amount);
  const paid = design
    ? (inv.collected_amount != null
        ? num(inv.collected_amount)
        : (inv.payments || []).reduce((s, p) => s + num(p.amount_paid), 0))
    : num(inv.amount_paid);

  const pct = hasAmounts
    ? (total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0)
    : num(inv.collection_percentage);

  const payments = design
    ? (inv.payments || [])
    : (num(inv.amount_paid) > 0
        ? [{ payment_date: inv.payment_date, amount_paid: inv.amount_paid }]
        : []);

  return {
    id: inv.id,
    stream,
    title: design
      ? (inv.title || inv.milestone_type_display || 'Invoice')
      : (inv.month_name || 'Monthly invoice'),
    milestone: design ? (inv.milestone_type_display || inv.milestone_type || '—') : 'Monthly',
    status: inv.status || 'DRAFT',
    issue_date: inv.issue_date || null,
    due_date: inv.due_date || null,
    payments,
    total, paid,
    remaining: Math.max(total - paid, 0),
    pct, hasAmounts,
    delayed: num(inv.delayed_days),
  };
};

const pctOf = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export default function FinanceTab({ projects, canSeeMoney, showExtended }) {
  const [stream, setStream] = useState('all');       // all | design | supervision
  const [hideEmpty, setHideEmpty] = useState(true);
  const [openRow, setOpenRow] = useState(null);

  /* ═══ بناء الصفوف ═══ */
  const rows = useMemo(() => {
    const out = [];
    (projects || []).forEach((p) => {
      const design = (p.invoices || []).map((i) => normalizeInvoice(i, 'design'));
      const sup = (p.supervisionInvoices || []).map((i) => normalizeInvoice(i, 'supervision'));
      const list = stream === 'design' ? design : stream === 'supervision' ? sup : [...design, ...sup];

      if (!list.length && hideEmpty) return;

      const active = list.filter((i) => i.status !== 'CANCELLED');
      const bucket = (statuses) => active.filter((i) => statuses.includes(i.status));

      const b = {
        draft: bucket(['DRAFT']),
        issued: bucket(['ISSUED', 'PARTIALLY_PAID']),
        overdue: bucket(['OVERDUE']),
        collected: bucket(['PAID']),
        cancelled: list.filter((i) => i.status === 'CANCELLED'),
      };

      const amountsAvailable = active.length > 0 && active.every((i) => i.hasAmounts);
      const totalInvoiced = active.reduce((s, i) => s + i.total, 0);
      const collected = active.reduce((s, i) => s + i.paid, 0);
      const outstanding = Math.max(totalInvoiced - collected, 0);
      const overdueAmount = b.overdue.reduce((s, i) => s + i.total, 0);
      const collectionPct = pctOf(collected, totalInvoiced);

      const payDates = list
        .flatMap((i) => i.payments.map((x) => x.payment_date))
        .filter(Boolean).sort();
      const dueDates = active
        .filter((i) => i.status !== 'PAID' && i.due_date)
        .map((i) => i.due_date).sort();

      const share = (arr) => ({
        n: arr.length,
        countPct: pctOf(arr.length, active.length),
        value: arr.reduce((s, i) => s + i.total, 0),
        valuePct: pctOf(arr.reduce((s, i) => s + i.total, 0), totalInvoiced),
      });

      out.push({
        key: String(p.id),
        p, list, active, b,
        streams: [design.length ? 'Design' : null, sup.length ? 'Supervision' : null].filter(Boolean),
        amountsAvailable,
        totalInvoiced, collected, outstanding, overdueAmount, collectionPct,
        draft: share(b.draft),
        issued: share(b.issued),
        overdue: share(b.overdue),
        collectedBucket: share(b.collected),
        cancelledN: b.cancelled.length,
        lastPayment: payDates.length ? payDates[payDates.length - 1] : null,
        nextDue: dueDates[0] || null,
      });
    });
    return out;
  }, [projects, stream, hideEmpty]);

  /* ═══ الإجماليات التراكمية ═══ */
  const totals = useMemo(() => {
    const usable = rows.filter((r) => r.amountsAvailable);
    const t = {
      invoiced: usable.reduce((s, r) => s + r.totalInvoiced, 0),
      collected: usable.reduce((s, r) => s + r.collected, 0),
      outstanding: usable.reduce((s, r) => s + r.outstanding, 0),
      overdue: usable.reduce((s, r) => s + r.overdueAmount, 0),
      invoices: rows.reduce((s, r) => s + r.list.length, 0),
      restricted: rows.length - usable.length,
      projectsWithMoney: usable.length,
    };
    t.collectionPct = pctOf(t.collected, t.invoiced);
    t.byStatus = Object.keys(INV_STATUS).map((k) => ({
      key: k,
      ...INV_STATUS[k],
      n: rows.reduce((s, r) => s + r.list.filter((i) => i.status === k).length, 0),
    }));
    t.maxStatus = Math.max(1, ...t.byStatus.map((x) => x.n));
    return t;
  }, [rows]);

  /* ═══ أعمدة التصدير ═══ */
  const columns = useMemo(() => {
    const money = (v, ok) => (ok ? v : 'restricted');
    const core = [
      { key: 'no', label: 'Project No', value: (r) => r.p.project_no },
      { key: 'name', label: 'Project Name', value: (r) => r.p.name },
      { key: 'scope', label: 'Scope', value: (r) => r.p.scope },
      { key: 'stream', label: 'Stream', value: (r) => r.streams.join(' + ') || '—' },
      { key: 'inv', label: 'Invoices', value: (r) => r.list.length },
      { key: 'draft_n', label: 'Draft (n)', value: (r) => r.draft.n },
      { key: 'draft_p', label: 'Draft %', value: (r) => `${r.draft.valuePct}%` },
      { key: 'issued_n', label: 'Issued (n)', value: (r) => r.issued.n },
      { key: 'issued_p', label: 'Issued %', value: (r) => `${r.issued.valuePct}%` },
      { key: 'over_n', label: 'Overdue (n)', value: (r) => r.overdue.n },
      { key: 'over_p', label: 'Overdue %', value: (r) => `${r.overdue.valuePct}%` },
      { key: 'coll_n', label: 'Collected (n)', value: (r) => r.collectedBucket.n },
      { key: 'coll_p', label: 'Collected %', value: (r) => `${r.collectedBucket.valuePct}%` },
      { key: 'canc', label: 'Cancelled', value: (r) => r.cancelledN },
      { key: 'total', label: 'Total Invoiced', value: (r) => money(r.totalInvoiced, r.amountsAvailable) },
      { key: 'paid', label: 'Collected Amount', value: (r) => money(r.collected, r.amountsAvailable) },
      { key: 'out', label: 'Outstanding', value: (r) => money(r.outstanding, r.amountsAvailable) },
      { key: 'overamt', label: 'Overdue Amount', value: (r) => money(r.overdueAmount, r.amountsAvailable) },
      { key: 'cpct', label: 'Collection %', value: (r) => `${r.collectionPct}%` },
      { key: 'status', label: 'Project Status', value: (r) => PROJECT_STATUS[projectStatus(r.p)].label },
    ];
    const ext = [
      { key: 'last', label: 'Last Payment', value: (r) => r.lastPayment || '—' },
      { key: 'due', label: 'Next Due', value: (r) => r.nextDue || '—' },
      { key: 'client', label: 'Client', value: (r) => r.p.client_name || '—' },
      { key: 'loc', label: 'Location', value: (r) => r.p.location || '—' },
    ];
    return showExtended ? [...core, ...ext] : core;
  }, [showExtended]);

  const doExport = () => downloadCSV(`finance-report-${stamp()}.csv`, buildCSV(columns, rows));

  const StatusCell = ({ share, tone }) => (
    <div className="ur-bucket">
      <span className={`ur-bucket-n ${share.n ? `t-${tone}` : 't-zero'}`}>{share.n}</span>
      <span className="ur-bucket-p">{share.valuePct}%</span>
      <span className="ur-bucket-bar">
        <i style={{ width: `${share.valuePct}%`, background: INV_STATUS[tone === 'ok' ? 'PAID' : tone === 'rose' ? 'OVERDUE' : tone === 'slate' ? 'DRAFT' : 'ISSUED'].hue }} />
      </span>
    </div>
  );

  return (
    <>
      {/* ═══ ملخص تراكمي ═══ */}
      <div className="ur-sum">
        <div className="ur-sum-card t-sky">
          <span className="ur-sum-ic"><FileText size={15} /></span>
          <div>
            <span className="ur-sum-l">Total Invoiced</span>
            <span className="ur-sum-v">{fmtMoney(totals.invoiced)}</span>
            <span className="ur-sum-s">{totals.invoices} invoices</span>
          </div>
        </div>
        <div className="ur-sum-card t-emerald">
          <span className="ur-sum-ic"><CheckCircle2 size={15} /></span>
          <div>
            <span className="ur-sum-l">Collected</span>
            <span className="ur-sum-v">{fmtMoney(totals.collected)}</span>
            <span className="ur-sum-s">{totals.collectionPct}% of invoiced</span>
          </div>
        </div>
        <div className="ur-sum-card t-amber">
          <span className="ur-sum-ic"><Wallet size={15} /></span>
          <div>
            <span className="ur-sum-l">Outstanding</span>
            <span className="ur-sum-v">{fmtMoney(totals.outstanding)}</span>
            <span className="ur-sum-s">{100 - totals.collectionPct}% remaining</span>
          </div>
        </div>
        <div className="ur-sum-card t-rose">
          <span className="ur-sum-ic"><AlertOctagon size={15} /></span>
          <div>
            <span className="ur-sum-l">Overdue</span>
            <span className="ur-sum-v">{fmtMoney(totals.overdue)}</span>
            <span className="ur-sum-s">{totals.byStatus.find((x) => x.key === 'OVERDUE')?.n || 0} invoices</span>
          </div>
        </div>
        <div className="ur-sum-card t-violet">
          <span className="ur-sum-ic"><TrendingUp size={15} /></span>
          <div>
            <span className="ur-sum-l">Collection Rate</span>
            <span className="ur-sum-v">{totals.collectionPct}%</span>
            <span className="ur-sum-bar"><i style={{ width: `${totals.collectionPct}%` }} /></span>
          </div>
        </div>
      </div>

      {/* ═══ توزيع الحالات ═══ */}
      <div className="ur-dist">
        <span className="ur-dist-title"><Layers size={13} /> Status distribution</span>
        <div className="ur-dist-track">
          {totals.byStatus.filter((s) => s.n > 0).map((s) => (
            <span
              key={s.key}
              className="ur-dist-seg"
              style={{ flexGrow: s.n, background: s.hue }}
              title={`${s.label}: ${s.n}`}
            >
              {s.n}
            </span>
          ))}
          {totals.invoices === 0 && <span className="ur-dist-empty">No invoices in the current selection</span>}
        </div>
        <div className="ur-dist-legend">
          {totals.byStatus.map((s) => (
            <span key={s.key} className="ur-dist-key">
              <i style={{ background: s.hue }} /> {s.label} <b>{s.n}</b>
            </span>
          ))}
        </div>
      </div>

      {/* ═══ شريط أدوات التبويب ═══ */}
      <div className="ur-toolbar">
        <span className="ur-toolbar-info">
          <b>{rows.length}</b> project rows · <b>{totals.invoices}</b> invoices
          {totals.restricted > 0 && <> · <span className="ur-lock-inline"><Lock size={11} /> {totals.restricted} restricted</span></>}
        </span>
        <div className="ur-tools">
          <div className="ur-seg">
            {[
              { v: 'all', label: 'All' },
              { v: 'design', label: 'Design' },
              { v: 'supervision', label: 'Supervision' },
            ].map((o) => (
              <button key={o.v} className={stream === o.v ? 'on' : ''} onClick={() => setStream(o.v)}>
                {o.label}
              </button>
            ))}
          </div>
          <button className={`ur-btn ${hideEmpty ? 'solid' : 'ghost'}`} onClick={() => setHideEmpty((v) => !v)}>
            {hideEmpty ? 'Hide empty' : 'Show empty'}
          </button>
          <button className="ur-btn solid" onClick={doExport} disabled={!rows.length}>
            <Download size={15} /> Export CSV (Excel)
          </button>
        </div>
      </div>

      {!canSeeMoney && (
        <div className="ur-note">
          <Lock size={13} />
          Full figures are limited to management and the accountant. Rows you are not authorised for show percentages only.
        </div>
      )}

      {/* ═══ الجدول ═══ */}
      {!rows.length ? (
        <div className="ur-empty"><DollarSign size={26} /> No invoices match the current filters.</div>
      ) : (
        <div className="ur-table-wrap">
          <table className="ur-table">
            <thead>
              <tr>
                <th className="ur-sticky">Project</th>
                <th>Stream</th>
                <th className="ur-num">Invoices</th>
                <th className="ur-num">Draft</th>
                <th className="ur-num">Issued</th>
                <th className="ur-num">Overdue</th>
                <th className="ur-num">Collected</th>
                <th className="ur-num">Cancelled</th>
                <th className="ur-num">Total Invoiced</th>
                <th className="ur-num">Collected Amt</th>
                <th className="ur-num">Outstanding</th>
                <th>Collection</th>
                {showExtended && <th>Last Payment</th>}
                {showExtended && <th>Next Due</th>}
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const open = openRow === r.key;
                const st = PROJECT_STATUS[projectStatus(r.p)];
                return (
                  <>
                    <tr key={r.key} className={`${i % 2 ? 'ur-alt' : ''} ${open ? 'ur-open' : ''}`}>
                      <td className="ur-sticky">
                        <Link className="ur-link ur-mono" to={`/projects/${r.p.id}`}>{r.p.project_no}</Link>
                        <div className="ur-strong ur-clip">{r.p.name}</div>
                      </td>
                      <td>
                        {r.streams.length
                          ? r.streams.map((s) => (
                              <span key={s} className={`ur-chip ${s === 'Design' ? 'sky' : 'violet'}`}>{s}</span>
                            ))
                          : <span className="ur-muted">—</span>}
                      </td>
                      <td className="ur-num ur-mono ur-strong">{r.list.length}</td>
                      <td className="ur-num"><StatusCell share={r.draft} tone="slate" /></td>
                      <td className="ur-num"><StatusCell share={r.issued} tone="sky" /></td>
                      <td className="ur-num"><StatusCell share={r.overdue} tone="rose" /></td>
                      <td className="ur-num"><StatusCell share={r.collectedBucket} tone="ok" /></td>
                      <td className="ur-num ur-mono">{r.cancelledN || <span className="ur-muted">0</span>}</td>
                      <td className="ur-num ur-mono ur-strong">
                        {r.amountsAvailable ? fmtMoney(r.totalInvoiced) : <span className="ur-lock"><Lock size={11} /></span>}
                      </td>
                      <td className="ur-num ur-mono ur-ok">
                        {r.amountsAvailable ? fmtMoney(r.collected) : <span className="ur-lock"><Lock size={11} /></span>}
                      </td>
                      <td className="ur-num ur-mono ur-warn">
                        {r.amountsAvailable ? fmtMoney(r.outstanding) : <span className="ur-lock"><Lock size={11} /></span>}
                      </td>
                      <td>
                        <div className="ur-cellbar">
                          <span className="ur-bar"><i style={{ width: `${r.collectionPct}%` }} /></span>
                          <em>{r.collectionPct}%</em>
                        </div>
                      </td>
                      {showExtended && <td className="ur-mono">{fmtDate(r.lastPayment)}</td>}
                      {showExtended && <td className="ur-mono">{fmtDate(r.nextDue)}</td>}
                      <td><span className={st.cls}>{st.label}</span></td>
                      <td>
                        <button
                          className="ur-icon-btn"
                          onClick={() => setOpenRow(open ? null : r.key)}
                          title={open ? 'Collapse payments' : 'Show payments'}
                          disabled={!r.list.length}
                        >
                          <ChevronDown size={16} className={open ? 'ur-rot' : ''} />
                        </button>
                      </td>
                    </tr>

                    {open && (
                      <tr key={`${r.key}-detail`} className="ur-detail-row">
                        <td colSpan={showExtended ? 16 : 14}>
                          <div className="ur-detail">
                            <div className="ur-detail-h">
                              <FileText size={13} /> Recorded payments — {r.p.project_no} · {r.p.name}
                            </div>
                            <table className="ur-invtable">
                              <thead>
                                <tr>
                                  <th>Invoice / Month</th>
                                  <th>Milestone</th>
                                  <th>Stream</th>
                                  <th>Status</th>
                                  <th className="ur-num">Amount</th>
                                  <th className="ur-num">Paid</th>
                                  <th className="ur-num">Remaining</th>
                                  <th>Paid %</th>
                                  <th>Issue</th>
                                  <th>Due</th>
                                  <th className="ur-num">Payments</th>
                                </tr>
                              </thead>
                              <tbody>
                                {r.list.map((inv) => {
                                  const m = statusMeta(inv.status);
                                  return (
                                    <tr key={`${inv.stream}-${inv.id}`}>
                                      <td className="ur-strong">{inv.title}</td>
                                      <td>{inv.milestone}</td>
                                      <td>
                                        <span className={`ur-chip ${inv.stream === 'design' ? 'sky' : 'violet'}`}>
                                          {inv.stream === 'design' ? 'Design' : 'Supervision'}
                                        </span>
                                      </td>
                                      <td><span className={`ur-chip ${m.chip}`}>{m.label}</span></td>
                                      <td className="ur-num ur-mono">{inv.hasAmounts ? fmtMoney(inv.total) : <Lock size={11} />}</td>
                                      <td className="ur-num ur-mono ur-ok">{inv.hasAmounts ? fmtMoney(inv.paid) : <Lock size={11} />}</td>
                                      <td className="ur-num ur-mono ur-warn">{inv.hasAmounts ? fmtMoney(inv.remaining) : <Lock size={11} />}</td>
                                      <td>
                                        <div className="ur-cellbar">
                                          <span className="ur-bar"><i style={{ width: `${inv.pct}%`, background: m.hue }} /></span>
                                          <em>{inv.pct}%</em>
                                        </div>
                                      </td>
                                      <td className="ur-mono">{fmtDate(inv.issue_date)}</td>
                                      <td className="ur-mono">
                                        {fmtDate(inv.due_date)}
                                        {inv.delayed > 0 && <span className="ur-chip rose ur-ml">{inv.delayed}d late</span>}
                                      </td>
                                      <td className="ur-num ur-mono">{inv.payments.length}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
