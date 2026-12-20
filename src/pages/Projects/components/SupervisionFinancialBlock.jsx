import { useState, useEffect } from 'react';
import {
  getSupervisionInvoices,
  createSupervisionInvoice,
  getSupervisionStatistics,
  updateSupervisionInvoice,   // ✅ NEW
  deleteSupervisionInvoice,   // ✅ NEW
} from '../../../api/services/financials';
import { useAuth } from '../../../context/AuthContext';
import { Calendar, Plus, Pencil, Trash2, Wallet, RefreshCw, AlertCircle } from 'lucide-react';
import { ModalWrapper, StatusBadge } from './DesignFinancialBlock'; // Reusing helpers

// ✅ NEW: تنسيق رقمي بدون أي رمز عملة
const num = (v) => Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

const SupervisionFinancialBlock = ({ projectId, onChanged, projectLabel }) => {
const { isAccountant, canViewSupervisionFinance } = useAuth();
const canEdit = Boolean(canViewSupervisionFinance?.() && isAccountant());

  const [invoices, setInvoices] = useState([]);
  const [stats, setStats] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  // ✅ NEW
  const [editing, setEditing] = useState(null);
  const [paying, setPaying] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fetchData = () => {
    if (!projectId) return;
    setError('');
    getSupervisionInvoices(projectId)
      .then(res => setInvoices(res.data.results || res.data || []))
      .catch((e) => { setInvoices([]); setError(e?.response?.status === 403 ? 'You do not have access to supervision finance.' : 'Failed to load invoices.'); });
    getSupervisionStatistics(projectId)
      .then(res => setStats(res.data))
      .catch(() => setStats(null));
  };

  useEffect(() => { fetchData(); }, [projectId]);

  // ✅ NEW: إبلاغ الأب بعد أي تغيير (مزامنة)
  const refreshAll = () => { fetchData(); onChanged?.(); };

  // ✅ NEW: حذف
  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteSupervisionInvoice(deleting.id);
      setDeleting(null);
      refreshAll();
    } catch (e) {
      alert(e?.response?.data?.detail || 'Unable to delete this invoice.');
    } finally { setBusy(false); }
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-sm" dir="ltr" lang="en">
      <div className="flex justify-between items-center mb-4 gap-3 flex-wrap">
        <h2 className="text-lg font-bold text-gray-800 flex items-center">
          <Calendar className="mr-2 text-purple-600" /> Supervision Monthly Invoices
          {projectLabel && <span className="ml-2 text-sm font-semibold text-gray-500">· {projectLabel}</span>}
        </h2>
        <div className="flex items-center gap-2">
          {/* ✅ NEW: زر تحديث */}
          <button onClick={fetchData} className="px-3 py-1 rounded text-sm border border-gray-300 text-gray-700 flex items-center hover:bg-gray-50">
            <RefreshCw size={15} className="mr-1" /> Refresh
          </button>
          {canEdit && (
            <button onClick={() => setShowAddModal(true)} className="bg-purple-600 text-white px-3 py-1 rounded text-sm bg-purple-700 flex items-center">
              <Plus size={16} className="mr-1"/> Add Monthly Invoice
            </button>
          )}
        </div>
      </div>

      {/* ✅ NEW: رسالة خطأ واضحة */}
      {error && (
        <div className="mb-4 flex items-center gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded p-3">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {/* Statistics — ✅ تم حذف رمز الدولار */}
      {stats && (
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="p-3 bg-purple-50 rounded text-center">
            <p className="text-xs text-gray-600">Total Collected</p>
            <p className="text-xl font-bold text-purple-700">{num(stats.total_collected_supervision)}</p>
          </div>
          <div className="p-3 bg-red-50 rounded text-center">
            <p className="text-xs text-gray-600">Total Outstanding</p>
            <p className="text-xl font-bold text-red-700">{num(stats.total_outstanding_supervision)}</p>
          </div>
          <div className="p-3 bg-blue-50 rounded text-center">
            <p className="text-xs text-gray-600">Overdue Invoices</p>
            <p className="text-xl font-bold text-blue-700">{stats.overdue_count}</p>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50 text-gray-600 uppercase text-xs">
            <tr>
              <th className="p-3">Month / Name</th>
              <th className="p-3">Issue Date</th>
              <th className="p-3">Due Date</th>
              <th className="p-3">Amount</th>
              {/* ✅ NEW */}
              <th className="p-3">Paid</th>
              <th className="p-3">Remaining</th>
              <th className="p-3">Status</th>
              {canEdit && <th className="p-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {invoices.length === 0 ? (
              <tr><td colSpan={canEdit ? 8 : 7} className="p-6 text-center text-gray-500">No monthly invoices yet.</td></tr>
            ) : invoices.map(inv => {
              const amount = Number(inv.amount || 0);
              const paid = Number(inv.amount_paid || 0);
              const remaining = Math.max(amount - paid, 0);
              return (
              <tr key={inv.id} className={`border-b ${inv.status === 'OVERDUE' ? 'bg-red-50' : ''}`}>
                <td className="p-3 font-medium">{inv.month_name}</td>
                <td className="p-3">{inv.issue_date || '—'}</td>
                {/* ✅ Due Date اختياري */}
                <td className="p-3">{inv.due_date || <span className="text-gray-400">Not set</span>}</td>
                {/* ✅ بدون رمز عملة */}
                <td className="p-3 font-semibold">{num(inv.amount)}</td>
                <td className="p-3 text-emerald-700 font-semibold">{num(paid)}</td>
                <td className="p-3 text-amber-700 font-semibold">{num(remaining)}</td>
                <td className="p-3"><StatusBadge status={inv.status} /></td>
                {canEdit && (
                  <td className="p-3">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => setPaying(inv)} title="Record payment"
                        className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50 border border-emerald-200">
                        <Wallet size={14} />
                      </button>
                      <button onClick={() => setEditing(inv)} title="Edit"
                        className="p-1.5 rounded text-blue-700 hover:bg-blue-50 border border-blue-200">
                        <Pencil size={14} />
                      </button>
                      <button onClick={() => setDeleting(inv)} title="Delete"
                        className="p-1.5 rounded text-red-700 hover:bg-red-50 border border-red-200">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showAddModal && <AddSupervisionInvoiceModal projectId={projectId} onClose={() => setShowAddModal(false)} onSuccess={refreshAll} />}

      {/* ✅ NEW: تعديل */}
      {editing && (
        <AddSupervisionInvoiceModal
          projectId={projectId}
          invoice={editing}
          onClose={() => setEditing(null)}
          onSuccess={refreshAll}
        />
      )}

      {/* ✅ NEW: تسجيل دفعة */}
      {paying && (
        <RecordPaymentModal
          invoice={paying}
          onClose={() => setPaying(null)}
          onSuccess={refreshAll}
        />
      )}

      {/* ✅ NEW: تأكيد الحذف */}
      {deleting && (
        <ModalWrapper title="Delete Monthly Invoice" onClose={() => setDeleting(null)}>
          <div className="space-y-4">
            <div className="bg-red-50 border border-red-200 rounded p-3 text-sm text-red-800">
              Delete <b>{deleting.month_name}</b> — amount {num(deleting.amount)}?
              <div className="text-xs mt-1">This action cannot be undone.</div>
            </div>
            <div className="flex justify-end space-x-2">
              <button onClick={() => setDeleting(null)} className="px-4 py-2 border rounded text-gray-600">Cancel</button>
              <button onClick={confirmDelete} disabled={busy} className="px-4 py-2 bg-red-600 text-white rounded disabled:opacity-50">
                {busy ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </ModalWrapper>
      )}
    </div>
  );
};

// ✅ UPDATED: يعمل للإنشاء والتعديل — Due Date اختياري
const AddSupervisionInvoiceModal = ({ projectId, invoice, onClose, onSuccess }) => {
  const isEdit = Boolean(invoice);
  const [formData, setFormData] = useState({
    month_name: invoice?.month_name || '',
    issue_date: invoice?.issue_date || '',
    due_date: invoice?.due_date || '',
    amount: invoice?.amount ?? ''
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    // ✅ لا نُرسل تواريخ فارغة (تسبب 400)
    const payload = {
      month_name: formData.month_name,
      amount: Number(formData.amount),
    };
    if (formData.issue_date) payload.issue_date = formData.issue_date; else if (isEdit) payload.issue_date = null;
    if (formData.due_date) payload.due_date = formData.due_date; else if (isEdit) payload.due_date = null;

    try {
      if (isEdit) await updateSupervisionInvoice(invoice.id, payload);
      else await createSupervisionInvoice(projectId, payload);
      onSuccess();
      onClose();
    } catch (e2) {
      const d = e2?.response?.data;
      setErr(d?.detail || (d && typeof d === 'object' ? Object.values(d).flat().join(' ') : 'Save failed.'));
    } finally { setBusy(false); }
  };

  return (
    <ModalWrapper title={isEdit ? 'Edit Supervision Monthly Invoice' : 'Add Supervision Monthly Invoice'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" dir="ltr" lang="en">
        {err && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{err}</div>}
        <div>
          <label className="block text-sm font-medium mb-1">Month / Invoice Name *</label>
          <input required type="text" placeholder="e.g. October 2023" value={formData.month_name} onChange={e => setFormData({...formData, month_name: e.target.value})} className="w-full border rounded p-2 text-sm" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Issue Date</label>
            <input type="date" value={formData.issue_date} onChange={e => setFormData({...formData, issue_date: e.target.value})} className="w-full border rounded p-2 text-sm" />
          </div>
          <div>
            {/* ✅ Due Date اختياري — أزلنا required */}
            <label className="block text-sm font-medium mb-1">
              Due Date <span className="text-xs font-normal text-gray-500">(Optional)</span>
            </label>
            <input type="date" value={formData.due_date} onChange={e => setFormData({...formData, due_date: e.target.value})} className="w-full border rounded p-2 text-sm" />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Amount *</label>
          <input required type="number" step="0.01" value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} className="w-full border rounded p-2 text-sm" />
        </div>
        <div className="flex justify-end space-x-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border rounded text-gray-600">Cancel</button>
          <button type="submit" disabled={busy} className="px-4 py-2 bg-purple-600 text-white rounded bg-purple-700 disabled:opacity-50">
            {busy ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Invoice'}
          </button>
        </div>
      </form>
    </ModalWrapper>
  );
};

// ✅ NEW: تسجيل دفعة على فاتورة شهرية
const RecordPaymentModal = ({ invoice, onClose, onSuccess }) => {
  const amount = Number(invoice.amount || 0);
  const already = Number(invoice.amount_paid || 0);
  const remaining = Math.max(amount - already, 0);
  const [value, setValue] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const add = Number(value || 0);
    const total = already + add;
    const status = total >= amount && amount > 0 ? 'PAID' : total > 0 ? 'PARTIALLY_PAID' : invoice.status;
    try {
      await updateSupervisionInvoice(invoice.id, {
        amount_paid: total,
        payment_date: date || null,
        status,
      });
      onSuccess(); onClose();
    } catch (e2) {
      setErr(e2?.response?.data?.detail || 'Unable to record payment.');
    } finally { setBusy(false); }
  };

  return (
    <ModalWrapper title={`Record Payment — ${invoice.month_name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" dir="ltr" lang="en">
        {err && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{err}</div>}
        <div className="grid grid-cols-3 gap-3 text-center text-sm">
          <div className="p-2 bg-gray-50 rounded"><div className="text-xs text-gray-500">Amount</div><b>{num(amount)}</b></div>
          <div className="p-2 bg-emerald-50 rounded"><div className="text-xs text-gray-500">Paid</div><b className="text-emerald-700">{num(already)}</b></div>
          <div className="p-2 bg-amber-50 rounded"><div className="text-xs text-gray-500">Remaining</div><b className="text-amber-700">{num(remaining)}</b></div>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Payment Amount *</label>
          <input required type="number" step="0.01" min="0.01" max={remaining || undefined}
            value={value} onChange={e => setValue(e.target.value)} className="w-full border rounded p-2 text-sm" placeholder={`Max ${num(remaining)}`} />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Payment Date</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-full border rounded p-2 text-sm" />
        </div>
        <div className="flex justify-end space-x-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border rounded text-gray-600">Cancel</button>
          <button type="submit" disabled={busy} className="px-4 py-2 bg-emerald-600 text-white rounded disabled:opacity-50">
            {busy ? 'Saving…' : 'Save Payment'}
          </button>
        </div>
      </form>
    </ModalWrapper>
  );
};

export default SupervisionFinancialBlock;
