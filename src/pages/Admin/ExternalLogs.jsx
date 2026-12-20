import { useState, useEffect } from 'react';
import { getExternalLogs } from '../../api/services/admin';
import { useAuth } from '../../context/AuthContext';
import { 
  FileText, ExternalLink, Search, Filter, 
  AlertCircle, Clock, Loader, Plus,
  Globe, RefreshCw, Building2
} from 'lucide-react';
import AddExternalLogModal from './AddExternalLogModal';

const ExternalLogs = () => {
  const { user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterProject, setFilterProject] = useState('');

  // ✅ تحديد scope المستخدم:
  // - أحمد زبادى + SUP_MGR + PM → يرون فقط مشاريع SUPERVISION
  // - ناصر/نسرين/فهمى (GM, AGM, DESIGN_MGR) → يرون فقط مشاريع DESIGN
  const getUserScope = () => {
    const role = user?.role;
    const username = user?.username;
    
    // ✅ قسم الإشراف: أحمد زبادى + مديرو الإشراف (SUP_MGR / PM)
    if (username === 'ahmed.zabady' || role === 'SUP_MGR' || role === 'PM') {
      return 'SUPERVISION';
    }
    
    // ✅ قسم التصميم: الإدارة العليا (GM, AGM) + مدير التصميم
    if (role === 'GM' || role === 'AGM' || role === 'DESIGN_MGR') {
      return 'DESIGN';
    }
    
    return '';
  };

  const userScope = getUserScope();

  // نفس قاعدة الكتابة في CanManageExternalLogs (والباك-إند يفرضها أيضًا)
  const canAddLog =
    ['GM', 'AGM', 'DESIGN_MGR', 'SUP_MGR'].includes(user?.role) ||
    user?.username === 'ahmed.zabady';

  useEffect(() => {
    fetchLogs();
  }, [userScope]);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = { page_size: 200 };
      // ✅ UPDATED: sub_type بدل log_type — القيمة المُرسلة هي sub_type فعلاً
      if (filterType) params.sub_type = filterType;
      if (filterProject && filterProject !== '__general__') params.project = filterProject;
      
      // ✅ فلترة حسب قسم المستخدم (التصميم / الإشراف)
      if (userScope) {
        params.scope = userScope;
      }
      
      const res = await getExternalLogs(params);
      let list = res.data.results || res.data || [];
      list = Array.isArray(list) ? [...list] : [];

      // ═══════════════════════════════════════════════════════════
      //  ✅ FIX: السجلات الجديدة كانت لا تظهر لسببين
      //     1) سجل عام (project = null) → فلتر scope يستثنيه
      //     2) سجل على مشروع BOTH → فلتر scope=DESIGN/SUPERVISION يستثنيه
      //     الحل: جلب إضافي بدون scope ودمج هاتين الحالتين فقط
      //     (لا يوسّع صلاحية الرؤية لأي سجل خاص بقسم آخر)
      // ═══════════════════════════════════════════════════════════
      if (userScope) {
        try {
          const extraRes = await getExternalLogs({ page_size: 200 });
          const extraList = extraRes.data.results || extraRes.data || [];
          const seen = new Set(list.map((l) => l.id));
          (Array.isArray(extraList) ? extraList : [])
            .filter((l) => (!l.project || l.project_scope === 'BOTH') && !seen.has(l.id))
            .forEach((l) => list.push(l));
        } catch {
          /* الجلب الإضافي مكمّل — لا يُفشل التحميل الأساسي */
        }
      }

      // ✅ NEW: الأحدث أولاً حتى يظهر السجل المضاف فوراً في_top
      list.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      setLogs(list);
    } catch (err) {
      console.error('Failed to fetch external logs', err);
    } finally {
      setLoading(false);
    }
  };

  // ✅ تطبيق الفلترة محلياً (Search + Filter Type)
  const filteredLogs = logs.filter(log => {
    // فلتر البحث
    const matchesSearch = 
      log.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.url?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.project_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.project_no?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.log_type?.toLowerCase().includes(searchQuery.toLowerCase());
    
    // ✅ فلتر النوع (PENDING_DOCUMENTS / CRITICAL / All)
    const matchesType = !filterType || log.sub_type === filterType;

    // ✅ NEW: فلتر المشروع (يشمل خيار السجلات العامة)
    const matchesProject =
      !filterProject ||
      (filterProject === '__general__'
        ? !log.project
        : String(log.project) === String(filterProject));
    
    return matchesSearch && matchesType && matchesProject;
  });

  // ✅ NEW: مشاريع موجودة فعلاً في السجلات — لقائمة فلتر المشروع
  const projectChoices = (() => {
    const map = new Map();
    logs.forEach((l) => {
      if (!l.project) return;
      const key = String(l.project);
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          label: `${l.project_no || `#${key}`}${l.project_name ? ` — ${l.project_name}` : ''}`,
        });
      }
    });
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  })();

  const generalCount = logs.filter((l) => !l.project).length;

  const getSubTypeColor = (subType) => {
    const colors = {
      PENDING_DOCUMENTS: 'bg-yellow-100 text-yellow-800',
      CRITICAL: 'bg-red-100 text-red-800',
    };
    return colors[subType] || 'bg-gray-100 text-gray-800';
  };

  const getSubTypeIcon = (subType) => {
    if (subType === 'CRITICAL') return <AlertCircle size={16} className="text-red-500" />;
    return <Clock size={16} className="text-yellow-500" />;
  };

  // ✅ نص يوضح للمستخدم أي قسم يرى
  const scopeLabel = userScope === 'SUPERVISION' 
    ? 'Supervision Projects' 
    : userScope === 'DESIGN' 
      ? 'Design Projects' 
      : '';

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center">
            <FileText className="mr-2 text-primary" size={28} />
            External Logs
          </h1>
          <p className="text-sm text-gray-500">
            Track external documents and critical issues
            {scopeLabel && (
              <span className={`ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${
                userScope === 'SUPERVISION' 
                  ? 'bg-emerald-100 text-emerald-700' 
                  : 'bg-sky-100 text-sky-700'
              }`}>
                {scopeLabel}
              </span>
            )}
          </p>
        </div>
        {canAddLog && (
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="bg-primary text-white px-4 py-2 rounded-lg bg-blue-800 flex items-center"
          >
            <Plus size={18} className="mr-1" /> Add External Log
          </button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-lg shadow-sm border-l-4 border-yellow-500">
          <p className="text-xs text-gray-500 uppercase">Pending Documents</p>
          <p className="text-2xl font-bold text-yellow-700 mt-1">
            {logs.filter(l => l.sub_type === 'PENDING_DOCUMENTS').length}
          </p>
        </div>
        <div className="bg-white p-5 rounded-lg shadow-sm border-l-4 border-red-500">
          <p className="text-xs text-gray-500 uppercase">Critical Issues</p>
          <p className="text-2xl font-bold text-red-700 mt-1">
            {logs.filter(l => l.sub_type === 'CRITICAL').length}
          </p>
        </div>
        <div className="bg-white p-5 rounded-lg shadow-sm border-l-4 border-blue-500">
          <p className="text-xs text-gray-500 uppercase">Total Logs</p>
          <p className="text-2xl font-bold text-blue-700 mt-1">{logs.length}</p>
          {/* ✅ NEW: عدّاد السجلات العامة */}
          {generalCount > 0 && (
            <p className="text-[11px] text-gray-500 mt-1 inline-flex items-center gap-1">
              <Globe size={11} /> {generalCount} general (no project)
            </p>
          )}
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white p-4 rounded-lg shadow-sm flex flex-wrap items-center gap-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
          <input
            type="text"
            placeholder="Search logs..."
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
            <option value="">All Types</option>
            <option value="PENDING_DOCUMENTS">Pending Documents</option>
            <option value="CRITICAL">Critical Issues</option>
          </select>
        </div>

        {/* ✅ NEW: فلتر المشروع + السجلات العامة */}
        <div className="flex items-center space-x-2">
          <Building2 size={18} className="text-gray-500" />
          <select
            value={filterProject}
            onChange={(e) => setFilterProject(e.target.value)}
            className="border-2 border-gray-400 rounded-lg p-2 text-sm font-semibold text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 max-w-[240px]"
          >
            <option value="">All Projects</option>
            <option value="__general__">General (no project)</option>
            {projectChoices.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </div>

        {/* ✅ NEW: زر تحديث يدوي */}
        <button
          type="button"
          onClick={fetchLogs}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 border-2 border-gray-300 rounded-lg text-sm font-semibold text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 transition"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* Logs List */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader className="animate-spin text-primary" size={32} />
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-lg shadow-sm">
          <FileText className="mx-auto text-gray-300 mb-3" size={48} />
          <p className="text-gray-500">No external logs found.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredLogs.map(log => (
            <div key={log.id} className="bg-white rounded-lg shadow-sm border border-gray-100 p-5">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center space-x-3">
                  {getSubTypeIcon(log.sub_type)}
                  <div>
                    <h3 className="font-semibold text-gray-800">{log.log_type || 'External Log'}</h3>
                    
                    {/* ✅ عرض رقم المشروع + اسمه بشكل كامل ومنظم */}
                    <div className="mt-1">
                      <p className="text-xs text-gray-500 flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-gray-600">Project:</span>
                        {log.project_no && (
                          <span className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded text-gray-800 font-bold">
                            {log.project_no}
                          </span>
                        )}
                        {log.project_name && (
                          <span className="text-gray-700 font-medium">
                            {log.project_name}
                          </span>
                        )}
                        {!log.project_no && !log.project_name && log.project_id && (
                          <span className="text-gray-500 italic">
                            ID: {log.project_id}
                          </span>
                        )}
                        {!log.project_no && !log.project_name && !log.project_id && (
                          <span className="text-gray-400 italic">N/A</span>
                        )}
                        {/* ✅ NEW: شارة السجل العام / المشترك */}
                        {!log.project && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 font-bold">
                            <Globe size={10} /> General
                          </span>
                        )}
                        {log.project_scope === 'BOTH' && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                            Shared
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                </div>
                <span className={`px-2 py-1 rounded-full text-xs font-semibold ${getSubTypeColor(log.sub_type)}`}>
                  {log.sub_type === 'PENDING_DOCUMENTS' ? 'Pending' : 'Critical'}
                </span>
              </div>
              
              {log.description && (
                <p className="text-sm text-gray-600 mb-3">{log.description}</p>
              )}
              
              {log.url && (
                <a 
                  href={log.url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="inline-flex items-center text-sm text-primary text-blue-800 font-semibold"
                >
                  <ExternalLink size={14} className="mr-1" /> View Document
                </a>
              )}
              
              <div className="mt-3 pt-3 border-t text-xs text-gray-500">
                Created: {log.created_at ? new Date(log.created_at).toLocaleDateString() : 'N/A'}
              </div>
            </div>
          ))}
        </div>
      )}

      <AddExternalLogModal 
        isOpen={isAddModalOpen} 
        onClose={() => setIsAddModalOpen(false)} 
        onLogAdded={fetchLogs} 
        userScope={userScope}
      />
    </div>
  );
};

export default ExternalLogs;
