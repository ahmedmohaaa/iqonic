import { useState, useEffect } from 'react';
import {
  getContractors, getContractorProjects,
  updateContractor, deleteContractor,   // ✅ FIX: كانا غير مستوردين → الحذف يفشل دائماً
} from '../../api/services/contractors';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { 
  Building2, Search, Filter, Loader, Plus, 
  Phone, Mail, User, FolderOpen, Archive, 
  Activity, AlertCircle, Pencil, Trash2, X, Save
} from 'lucide-react';
import AddContractorModal from './components/AddContractorModal';

// ✅ FIX: ألوان ثابتة — Tailwind يحذف الكلاسات الديناميكية عند البناء
const STAT_COLORS = {
  blue:   { border: 'border-blue-500',   bg: 'bg-blue-100',   text: 'text-blue-600' },
  green:  { border: 'border-green-500',  bg: 'bg-green-100',  text: 'text-green-600' },
  gray:   { border: 'border-gray-500',   bg: 'bg-gray-100',   text: 'text-gray-600' },
  purple: { border: 'border-purple-500', bg: 'bg-purple-100', text: 'text-purple-600' },
};

const ContractorsDirectory = () => {
  const { user } = useAuth();
  const [contractors, setContractors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [stats, setStats] = useState({});

  // ✅ NEW: حالات التعديل والحذف
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [busy, setBusy] = useState(false);

  const canManage = ['GM', 'AGM', 'DESIGN_MGR', 'SUP_MGR', 'PM', 'SECRETARY'].includes(user?.role);

  useEffect(() => {
    fetchContractors();
  }, []);

  const fetchContractors = async () => {
    setLoading(true);
    try {
      const res = await getContractors();
      const contractorsList = res.data.results || res.data;
      setContractors(contractorsList);
      
      // جلب إحصائيات كل مقاول
      const statsObj = {};
      await Promise.all(
        contractorsList.map(async (contractor) => {
          try {
            const projRes = await getContractorProjects(contractor.id);
            const projects = projRes.data.results || projRes.data;
            const active = projects.filter(p => p.is_active).length;
            const closed = projects.filter(p => !p.is_active).length;
            statsObj[contractor.id] = {
              total: projects.length,
              active,
              closed,
              projects
            };
          } catch (err) {
            statsObj[contractor.id] = { total: 0, active: 0, closed: 0, projects: [] };
          }
        })
      );
      setStats(statsObj);
    } catch (err) {
      console.error('Failed to fetch contractors', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredContractors = contractors.filter(c => {
    // ✅ FIX: حماية من null (كانت تُسقط الصفحة بالكامل)
    const q = searchQuery.toLowerCase();
    const matchesSearch = 
      (c.name || '').toLowerCase().includes(q) ||
      (c.contact_person || '').toLowerCase().includes(q) ||
      (c.phone || '').includes(searchQuery) ||
      (c.email || '').toLowerCase().includes(q);
    
    const matchesFilter = !filterType || 
      (filterType === 'active' && stats[c.id]?.active > 0) ||
      (filterType === 'inactive' && stats[c.id]?.total === 0);
    
    return matchesSearch && matchesFilter;
  });

  // ✅ UPDATED: يفتح مودال تأكيد بدل confirm المتصفح
  const handleDelete = (contractor) => {
    setDeleteError('');
    setDeleting(contractor);
  };

  // ✅ NEW: الحذف الفعلي + عرض سبب الفشل الحقيقي من الباك-إند
  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true); setDeleteError('');
    try {
      await deleteContractor(deleting.id);
      setContractors(prev => prev.filter(c => c.id !== deleting.id));
      setStats(prev => {
        const next = { ...prev };
        delete next[deleting.id];
        return next;
      });
      setDeleting(null);
    } catch (err) {
      const d = err.response?.data;
      setDeleteError(
        d?.detail ||
        (typeof d === 'string' ? d : '') ||
        (err.response?.status === 403
          ? 'You do not have permission to delete contractors.'
          : 'This contractor is linked to projects and cannot be deleted. Remove the link first.')
      );
    } finally {
      setBusy(false);
    }
  };

  // ✅ NEW: فتح مودال التعديل
  const handleEdit = (contractor) => setEditing(contractor);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center">
            <Building2 className="mr-2 text-primary" size={28} />
            Contractors Directory
          </h1>
          <p className="text-sm text-gray-500">Manage contractors and view their project statistics</p>
        </div>
{user?.role === 'SECRETARY' && ['Supervision', 'Design'].includes(user?.department) && (
          <button 
            onClick={() => setShowAddModal(true)}
            className="bg-primary text-white px-4 py-2 rounded-lg bg-blue-800 flex items-center"
          >
            <Plus size={18} className="mr-1" /> Add Contractor
          </button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard 
          icon={<Building2 />} 
          title="Total Contractors" 
          value={contractors.length} 
          color="blue" 
        />
        <StatCard 
          icon={<Activity />} 
          title="Active Contractors" 
          value={contractors.filter(c => stats[c.id]?.active > 0).length} 
          color="green" 
        />
        <StatCard 
          icon={<Archive />} 
          title="Inactive Contractors" 
          value={contractors.filter(c => stats[c.id]?.total === 0).length} 
          color="gray" 
        />
        <StatCard 
          icon={<FolderOpen />} 
          title="Total Projects" 
          value={Object.values(stats).reduce((sum, s) => sum + s.total, 0)} 
          color="purple" 
        />
      </div>

      {/* Search & Filters */}
      <div className="bg-white p-4 rounded-lg shadow-sm flex flex-wrap items-center gap-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
          <input
            type="text"
            placeholder="Search by name, contact person, phone, or email..."
            className="w-full pl-10 pr-4 py-2 border-2 border-gray-400 rounded-lg text-gray-900 font-semibold placeholder-gray-500 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-500"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center space-x-2">
          <Filter size={18} className="text-gray-500" />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="border-2 border-gray-400 rounded-lg p-2 text-sm font-semibold text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">All Contractors</option>
            <option value="active">With Active Projects</option>
            <option value="inactive">Without Projects</option>
          </select>
        </div>
        {/* ✅ NEW: زر تحديث */}
        <button
          onClick={fetchContractors}
          className="px-3 py-2 border-2 border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          Refresh
        </button>
      </div>

      {/* Contractors Grid */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader className="animate-spin text-primary" size={32} />
        </div>
      ) : filteredContractors.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-lg shadow-sm">
          <Building2 className="mx-auto text-gray-300 mb-3" size={48} />
          <p className="text-gray-500">No contractors found.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredContractors.map(contractor => (
            <ContractorCard 
              key={contractor.id} 
              contractor={contractor} 
              stats={stats[contractor.id] || { total: 0, active: 0, closed: 0 }}
              canManage={canManage}
              onDelete={() => handleDelete(contractor)}
              onEdit={() => handleEdit(contractor)}
            />
          ))}
        </div>
      )}

      {/* Add Modal */}
      {showAddModal && (
        <AddContractorModal 
          onClose={() => setShowAddModal(false)} 
          onSuccess={() => { setShowAddModal(false); fetchContractors(); }}
        />
      )}

      {/* ✅ NEW: Edit Modal */}
      {editing && (
        <EditContractorModal
          contractor={editing}
          onClose={() => setEditing(null)}
          onSuccess={() => { setEditing(null); fetchContractors(); }}
        />
      )}

      {/* ✅ NEW: Delete Confirmation Modal */}
      {deleting && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => !busy && setDeleting(null)}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                  <Trash2 className="text-red-600" size={24} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Delete Contractor</h3>
                  <p className="text-sm text-gray-500">This action cannot be undone</p>
                </div>
              </div>

              <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                <p className="text-sm text-red-800">
                  Are you sure you want to delete <b>{deleting.name}</b>?
                </p>
                {(stats[deleting.id]?.total || 0) > 0 && (
                  <p className="text-xs text-red-700 mt-2 flex items-start gap-1">
                    <AlertCircle size={13} className="mt-0.5 flex-shrink-0" />
                    This contractor is linked to {stats[deleting.id].total} project(s).
                    Deletion may be blocked by the server.
                  </p>
                )}
              </div>

              {deleteError && (
                <div className="mb-4 text-sm text-red-700 bg-red-50 border border-red-300 rounded p-3 flex items-start gap-2">
                  <AlertCircle size={15} className="mt-0.5 flex-shrink-0" />
                  <span>{deleteError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setDeleting(null)}
                  disabled={busy}
                  className="px-4 py-2 border border-gray-300 rounded text-gray-800 bg-gray-50 hover:bg-gray-100 font-medium transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  disabled={busy}
                  className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 font-semibold transition disabled:opacity-50"
                >
                  {busy ? 'Deleting…' : 'Delete Contractor'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Contractor Card Component
const ContractorCard = ({ contractor, stats, canManage, onDelete, onEdit }) => {
  return (
    <div className="bg-white rounded-lg shadow-sm shadow-md transition border border-gray-100 overflow-hidden">
      <div className="p-5">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
              <Building2 className="text-primary" size={24} />
            </div>
            <div>
              <h3 className="font-bold text-gray-800">{contractor.name}</h3>
              {contractor.contact_person && (
                <p className="text-xs text-gray-500 flex items-center">
                  <User size={12} className="mr-1" /> {contractor.contact_person}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Contact Info */}
        <div className="space-y-2 text-sm text-gray-600 mb-4">
          {contractor.phone && (
            <p className="flex items-center">
              <Phone size={14} className="mr-2 text-gray-400" /> {contractor.phone}
            </p>
          )}
          {contractor.email && (
            <p className="flex items-center">
              <Mail size={14} className="mr-2 text-gray-400" /> {contractor.email}
            </p>
          )}
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-3 gap-2 pt-4 border-t">
          <div className="text-center">
            <p className="text-lg font-bold text-gray-800">{stats.total}</p>
            <p className="text-[10px] text-gray-500">Total</p>
          </div>
          <div className="text-center">
            <p className="text-lg font-bold text-green-600">{stats.active}</p>
            <p className="text-[10px] text-gray-500">Active</p>
          </div>
          <div className="text-center">
            <p className="text-lg font-bold text-gray-500">{stats.closed}</p>
            <p className="text-[10px] text-gray-500">Closed</p>
          </div>
        </div>
      </div>

      <div className="bg-gray-50 px-5 py-3 border-t flex justify-between items-center gap-2">
        <Link 
          to={`/contractors/${contractor.id}`}
          className="text-primary text-blue-800 text-sm font-semibold flex items-center"
        >
          View Details <FolderOpen size={16} className="ml-1" />
        </Link>
        {canManage && (
          <div className="flex items-center gap-1">
            {/* ✅ NEW: زر التعديل */}
            <button
              onClick={onEdit}
              title="Edit contractor"
              className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
            >
              <Pencil size={16} />
            </button>
            <button 
              onClick={onDelete}
              title="Delete contractor"
              className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
            >
              <Trash2 size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// ✅ NEW: مودال تعديل المقاول (مستقل — لا يعتمد على AddContractorModal)
const EditContractorModal = ({ contractor, onClose, onSuccess }) => {
  const [form, setForm] = useState({
    name: contractor.name || '',
    contact_person: contractor.contact_person || '',
    phone: contractor.phone || '',
    email: contractor.email || '',
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await updateContractor(contractor.id, {
        name: form.name,
        contact_person: form.contact_person,
        phone: form.phone,
        email: form.email,
      });
      onSuccess();
    } catch (e2) {
      const d = e2.response?.data;
      setErr(
        d?.detail ||
        (d && typeof d === 'object' ? Object.values(d).flat().join(' ') : '') ||
        'Failed to update contractor.'
      );
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => !busy && onClose()}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <Pencil size={18} className="text-blue-700" /> Edit Contractor
          </h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-700">
            <X size={20} />
          </button>
        </div>

        {err && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2 flex items-start gap-2">
            <AlertCircle size={15} className="mt-0.5 flex-shrink-0" /> <span>{err}</span>
          </div>
        )}

        <div>
          <label className="block text-sm font-semibold mb-1">Contractor Name *</label>
          <input required value={form.name} onChange={set('name')}
            className="w-full border-2 border-gray-300 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600" />
        </div>
        <div>
          <label className="block text-sm font-semibold mb-1">Contact Person</label>
          <input value={form.contact_person} onChange={set('contact_person')}
            className="w-full border-2 border-gray-300 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600" />
        </div>
        <div>
          <label className="block text-sm font-semibold mb-1">Phone</label>
          <input value={form.phone} onChange={set('phone')}
            className="w-full border-2 border-gray-300 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600" />
        </div>
        <div>
          <label className="block text-sm font-semibold mb-1">Email</label>
          <input type="email" value={form.email} onChange={set('email')}
            className="w-full border-2 border-gray-300 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600" />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} disabled={busy}
            className="px-4 py-2 border border-gray-300 rounded text-gray-700 bg-gray-50 hover:bg-gray-100 font-medium disabled:opacity-50">
            Cancel
          </button>
          <button type="submit" disabled={busy}
            className="px-4 py-2 bg-blue-800 text-white rounded font-semibold hover:bg-blue-900 flex items-center gap-2 disabled:opacity-50">
            <Save size={16} /> {busy ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};

// Stat Card Component
const StatCard = ({ icon, title, value, color }) => {
  // ✅ FIX: كلاسات ثابتة بدل الديناميكية (كانت تُلغى عند بناء Tailwind)
  const c = STAT_COLORS[color] || STAT_COLORS.blue;
  return (
    <div className={`bg-white p-5 rounded-lg shadow-sm border-l-4 ${c.border} flex items-center`}>
      <div className={`p-3 ${c.bg} rounded-full mr-4 ${c.text}`}>{icon}</div>
      <div>
        <p className="text-xs text-gray-500 uppercase">{title}</p>
        <p className="text-2xl font-bold text-gray-800">{value}</p>
      </div>
    </div>
  );
};

export default ContractorsDirectory;
