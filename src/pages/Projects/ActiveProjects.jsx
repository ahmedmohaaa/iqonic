import { useState, useEffect } from 'react';
import { getGlobalFilterProjects } from '../../api/services/projects';
import apiClient from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { 
  FolderKanban, Search, Filter, Loader, 
  Flag, Calendar, AlertCircle, TrendingUp, 
  Clock, Edit, Eye, FileText, Plus,
  PauseCircle, PlayCircle, X, AlertTriangle
} from 'lucide-react';
import GlobalFilterBar from '../../components/GlobalFilterBar';
import { getScopeRestriction } from '../../utils/projectScope';

const ActiveProjects = () => {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    scope: '',
    priority: '',
    permit_status: '',
    stage: '',
    on_hold: '',          // ✅ NEW: '' = All | 'false' = Active | 'true' = On Hold
    start_date_from: '',
    start_date_to: '',
    q: '',
  });
  const [pagination, setPagination] = useState({ count: 0, next: null, previous: null });
  const [currentPage, setCurrentPage] = useState(1);

  // ═══════════════════════════════════════════════════════════
  //  ✅ NEW: حالات مودال الـ Hold
  // ═══════════════════════════════════════════════════════════
  const [holdTarget, setHoldTarget] = useState(null);
  const [holdReason, setHoldReason] = useState('');
  const [holdDate, setHoldDate] = useState(new Date().toISOString().slice(0, 10));
  const [holdBusy, setHoldBusy] = useState(false);
  const [holdError, setHoldError] = useState('');

  // ✅ زر التعديل لسكرتيرة التصميم وسكرتيرة الإشراف فقط — لا أحد غيرهما
  const isDeptSecretary =
    user?.role === 'SECRETARY' && ['Design', 'Supervision'].includes(user?.department);

  // ═══════════════════════════════════════════════════════════
  //  ✅ NEW: زر إنشاء مشروع — لسكتارية التصميم / الإشراف / الإدارة
  //     مطابق لـ CanCreateProject في permissions.py
  // ═══════════════════════════════════════════════════════════
  const canCreateProject =
    user?.role === 'SECRETARY' &&
    ['Design', 'Supervision', 'Management'].includes(user?.department);

  // ═══════════════════════════════════════════════════════════
  //  ✅ NEW: من يستطيع وضع/رفع التوقف — مطابق لـ ProjectHoldAPIView
  // ═══════════════════════════════════════════════════════════
  const canHoldProject = (project) => {
    const r = user?.role;
    const d = user?.department;
    const s = project?.scope;
    if (['GM', 'AGM'].includes(r)) return true;
    if (r === 'DESIGN_MGR') return ['DESIGN', 'BOTH'].includes(s);
    if (['SUP_MGR', 'PM'].includes(r)) return ['SUPERVISION', 'BOTH'].includes(s);
    if (r === 'SECRETARY') {
      if (d === 'Management') return true;
      if (d === 'Design') return ['DESIGN', 'BOTH'].includes(s);
      if (d === 'Supervision') return ['SUPERVISION', 'BOTH'].includes(s);
    }
    return false;
  };

  // ------------------------------------------------------------------------
  // نظام شامل للتحقق من الصلاحيات (يقرأ كل بيانات المستخدم للبحث عن المنصب)
  // ------------------------------------------------------------------------
  const checkPermissions = () => {
    if (!user) return false;
    
    // 1. التحقق من الصلاحيات المباشرة (إن وجدت)
    if (user.is_superuser || user.is_staff || user.is_manager || user.isAdmin) return true;

    // 2. تحويل جميع بيانات المستخدم لنص للبحث فيها (يحل مشكلة البيانات المتداخلة)
    const userDataString = JSON.stringify(user).toLowerCase();
    
    // قائمة الكلمات الدلالية للمناصب المسموح لها
    const allowedRoles = [
      'manager', 'assistant', 'secretary', 'admin',
      'مدير', 'مساعد', 'سكرتير', 'سكرتيرة'
    ];
    
    // إذا كان نص بيانات المستخدم يحتوي على أي كلمة من القائمة السابقة، سيتم إظهار الأزرار
    return allowedRoles.some(role => userDataString.includes(role));
  };

  const hasActionPermissions = checkPermissions();

  // ✅ زر التعديل لا يظهر لناصر (GM) ولا نسرين (AGM)
  const canEditProject = !['GM', 'AGM'].includes(user?.role);
  // ------------------------------------------------------------------------

  useEffect(() => {
    fetchProjects();
  }, [filters, currentPage]);

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const params = {
        ...filters,
        is_active: 'true',
        page: currentPage,
      };

      // ═══════════════════════════════════════════════════════════
      //  ✅ NEW: فلتر Lifecycle Stage محذوف من هذه الصفحة
      //     لا نُرسل stage أبداً حتى لو بقيت قيمة قديمة في الحالة
      // ═══════════════════════════════════════════════════════════
      delete params.stage;

      const restriction = getScopeRestriction(user);
      if (restriction) params.scope = restriction;

      const res = await getGlobalFilterProjects(params);
      
      setProjects(res.data.results || res.data);
      setPagination({
        count: res.data.count || 0,
        next: res.data.next,
        previous: res.data.previous,
      });
    } catch (err) {
      console.error('Failed to fetch active projects', err);
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
    setCurrentPage(1);
  };

  // ═══════════════════════════════════════════════════════════
  //  ✅ NEW: فتح مودال الـ Hold (يعمل للحالتين: توقف / استئناف)
  // ═══════════════════════════════════════════════════════════
  const openHoldModal = (project) => {
    setHoldError('');
    setHoldReason(project.hold_reason || '');
    setHoldDate(project.hold_date || new Date().toISOString().slice(0, 10));
    setHoldTarget(project);
  };

  const closeHoldModal = () => {
    if (holdBusy) return;
    setHoldTarget(null);
    setHoldError('');
  };

  const submitHold = async () => {
    if (!holdTarget) return;
    if (!holdReason.trim()) { setHoldError('Hold reason is required.'); return; }
    setHoldBusy(true); setHoldError('');
    try {
      await apiClient.patch(`projects/${holdTarget.id}/hold/`, {
        action: 'hold',
        hold_reason: holdReason.trim(),
        hold_date: holdDate || null,
      });
      setHoldTarget(null);
      fetchProjects();
    } catch (err) {
      setHoldError(err?.response?.data?.detail || 'Failed to put this project on hold.');
    } finally { setHoldBusy(false); }
  };

  const submitResume = async () => {
    if (!holdTarget) return;
    setHoldBusy(true); setHoldError('');
    try {
      await apiClient.patch(`projects/${holdTarget.id}/hold/`, { action: 'resume' });
      setHoldTarget(null);
      fetchProjects();
    } catch (err) {
      setHoldError(err?.response?.data?.detail || 'Failed to resume this project.');
    } finally { setHoldBusy(false); }
  };

  // دالة لترتيب المشاريع محلياً (نشط أولاً، ثم حسب الأولوية URGENT -> LOW)
  const getSortedProjects = (projectsList) => {
    const priorityWeights = { URGENT: 1, HIGH: 2, MEDIUM: 3, LOW: 4 };

    return [...projectsList].sort((a, b) => {
      if (a.is_active && !b.is_active) return -1;
      if (!a.is_active && b.is_active) return 1;

      const priorityA = priorityWeights[a.priority?.toUpperCase()] || 5; 
      const priorityB = priorityWeights[b.priority?.toUpperCase()] || 5;

      return priorityA - priorityB;
    });
  };

  const sortedProjects = getSortedProjects(projects);
  const totalPages = Math.ceil(pagination.count / 20);

  // ✅ NEW: تبديل سريع لحالة التوقف (يعمل فوراً بجانب الفلتر الكبير)
  const setHoldFilter = (val) => {
    setFilters((prev) => ({ ...prev, on_hold: val }));
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      {/* ✅ UPDATED: gap-4 flex-wrap لمحاذاة سليمة على كل المقاسات */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center">
            <FolderKanban className="mr-2 text-primary" size={28} />
            Active Projects
          </h1>
          <p className="text-sm text-gray-500">
            Showing active projects sorted by priority
          </p>
        </div>

        {/* ═══════════════════════════════════════════════════════
            ✅ NEW: غلاف يجمع العدّاد + زر الإنشاء بمحاذاة واحدة
               (العدّاد كما هو حرفياً — لم يُحذف منه أي حرف)
            ═══════════════════════════════════════════════════════ */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="bg-green-50 border border-green-200 px-4 py-2 rounded-lg flex items-center">
            <TrendingUp className="text-green-600 mr-2" size={18} />
            <span className="text-sm text-green-800 font-semibold">
              {pagination.count} Active Project{pagination.count !== 1 ? 's' : ''}
            </span>
          </div>

          {/* ✅ NEW: زر إنشاء مشروع — لون واحد نظيف + محاذاة مضبوطة */}
          {canCreateProject && (
            <Link
              to="/projects/create"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-800 text-white text-sm font-semibold hover:bg-blue-900 transition shadow-sm whitespace-nowrap"
            >
              <Plus size={18} /> New Project
            </Link>
          )}
        </div>
      </div>

      {/* Global Filter Bar */}
      {/* ✅ UPDATED: hideStage — إخفاء فلتر Lifecycle Stage من هذه الصفحة فقط */}
      <GlobalFilterBar onFilterChange={handleFilterChange} initialFilters={filters} hideStage />

      {/* ═══════════════════════════════════════════════════════
          ✅ NEW: تبديل سريع — All / Active / On Hold
             (يعمل الآن، ويُدمج بالفلتر الكبير عند تحديث GlobalFilterBar)
          ═══════════════════════════════════════════════════════ */}
      <div className="bg-white p-3 rounded-lg shadow-sm flex items-center gap-2 flex-wrap">
        <span className="text-xs font-bold text-gray-500 uppercase tracking-wide flex items-center gap-1.5 mr-1">
          <PauseCircle size={13} /> On Hold Status
        </span>
        {[
          { val: '',      label: 'All',     cls: 'bg-gray-900 text-white border-gray-900' },
          { val: 'false', label: 'Active',  cls: 'bg-emerald-600 text-white border-emerald-600' },
          { val: 'true',  label: 'On Hold', cls: 'bg-amber-600 text-white border-amber-600' },
        ].map((opt) => {
          const on = (filters.on_hold || '') === opt.val;
          return (
            <button
              key={opt.val || 'all'}
              type="button"
              onClick={() => setHoldFilter(opt.val)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold border transition ${
                on ? opt.cls : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50 hover:border-gray-400'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader className="animate-spin text-primary" size={32} />
        </div>
      ) : sortedProjects.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-lg shadow-sm">
          <FolderKanban className="mx-auto text-gray-300 mb-3" size={48} />
          <p className="text-gray-500">No active projects found matching your filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {sortedProjects.map(project => (
            <div key={project.id} className="bg-white rounded-lg shadow transition flex flex-col border-t-4 border-primary hover:shadow-xl">
              
              {/* تفاصيل المشروع */}
              <div className="p-5 block grow">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="font-bold text-lg text-gray-800">{project.name}</h3>
                    <p className="text-sm text-gray-500">{project.project_no}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`px-2 py-1 text-xs rounded-full ${project.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {project.is_active ? 'Active' : 'Closed'}
                    </span>
                    {/* ✅ NEW: شارة التوقف */}
                    {project.is_on_hold && (
                      <span className="px-2 py-1 text-xs rounded-full bg-amber-100 text-amber-800 font-semibold inline-flex items-center gap-1">
                        <PauseCircle size={11} /> On Hold
                      </span>
                    )}
                  </div>
                </div>
                
                <div className="space-y-2 text-sm text-gray-600">
                  <p><span className="font-semibold">Client:</span> {project.client_name}</p>
                  <p><span className="font-semibold">Scope:</span> {project.scope}</p>

                  {/* ✅ نوع الطلب (Application Type) - جديد */}
                  {project.application_type && (
                    <p className="flex items-center gap-1.5 text-xs text-gray-600">
                      <FileText size={12} className="text-violet-500" />
                      <span className="font-semibold">
                        {project.application_type_display || project.application_type}
                      </span>
                    </p>
                  )}

                  <div className="flex items-center text-gray-500">
                    <Calendar size={14} className="mr-1" />
                    <span>Start: {project.start_date || 'TBD'}</span>
                  </div>

                  {/* ✅ NEW: سبب وتاريخ التوقف ظاهران على الكارت */}
                  {project.is_on_hold && (
                    <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-2">
                      <p className="text-xs font-bold text-amber-800 flex items-center gap-1">
                        <PauseCircle size={12} /> Hold: {project.hold_date || '—'}
                      </p>
                      {project.hold_reason && (
                        <p className="text-xs text-amber-700 mt-1 line-clamp-2">{project.hold_reason}</p>
                      )}
                    </div>
                  )}
                </div>

                {/* شارة الأولوية */}
                {project.priority && (
                  <div className={`mt-3 flex items-center text-sm font-semibold ${
                    project.priority.toUpperCase() === 'URGENT' ? 'text-red-600' :
                    project.priority.toUpperCase() === 'HIGH' ? 'text-orange-500' :
                    project.priority.toUpperCase() === 'MEDIUM' ? 'text-yellow-600' :
                    'text-blue-500'
                  }`}>
                    <AlertCircle size={16} className="mr-1" /> {project.priority} Priority
                  </div>
                )}
              </div>

              {/* قسم الأزرار */}
              <div className="border-t border-gray-100 p-3 bg-gray-50 flex flex-col gap-2 rounded-b-lg">
                
                {/* زر التفاصيل للجميع */}
                <Link 
                  to={`/projects/${project.id}`}
                  className="flex justify-center items-center gap-1 px-3 py-2 text-xs font-medium bg-emerald-100 text-emerald-700 hover:bg-emerald-200 rounded transition w-full"
                >
                  <Eye size={14} /> Project Details
                </Link>

                {/* أزرار الإدارة المخصصة (تظهر للمدير والمساعد والسكرتارية فقط) */}
                {hasActionPermissions && (
                  <div className="flex justify-between gap-2 pt-1 border-t border-gray-200 mt-1">

                    {/* ═══════════════════════════════════════════════════
                        ✅ UPDATED: زر Hold بدل Timeline (نفس المكان)
                           كود Timeline محفوظ بالأسفل (معطّل) للرجوع إليه
                        ═══════════════════════════════════════════════════ */}
                    {canHoldProject(project) ? (
                      <button
                        type="button"
                        onClick={() => openHoldModal(project)}
                        className={`flex flex-1 justify-center items-center gap-1 px-2 py-1.5 text-xs font-medium rounded transition ${
                          project.is_on_hold
                            ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                            : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                        }`}
                      >
                        {project.is_on_hold ? <><PlayCircle size={14} /> Held</> : <><PauseCircle size={14} /> Hold</>}
                      </button>
                    ) : (
                      <span className="flex flex-1 justify-center items-center gap-1 px-2 py-1.5 text-xs font-medium bg-gray-100 text-gray-400 rounded">
                        <PauseCircle size={14} /> Hold
                      </span>
                    )}

                    {/* ⬇️ كود Timeline الأصلي محفوظ — أعِد تفعيله بإزالة التعليق
                    <Link 
                      to={`/projects/${project.id}/timeline`}
                      className="flex flex-1 justify-center items-center gap-1 px-2 py-1.5 text-xs font-medium bg-blue-100 text-blue-700 hover:bg-blue-200 rounded transition"
                    >
                      <Clock size={14} /> Timeline
                    </Link>
                    */}
                    
                    <Link 
                      to={`/projects/${project.id}/priority`}
                      className="flex flex-1 justify-center items-center gap-1 px-2 py-1.5 text-xs font-medium bg-purple-100 text-purple-700 hover:bg-purple-200 rounded transition"
                    >
                      <Flag size={14} /> Priority
                    </Link>

                    {isDeptSecretary && (
                      <Link 
                        to={`/projects/${project.id}/edit`}
                        className="flex flex-1 justify-center items-center gap-1 px-2 py-1.5 text-xs font-medium bg-gray-200 text-gray-700 hover:bg-gray-300 rounded transition"
                      >
                        <Edit size={14} /> Edit
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between bg-white p-4 rounded-lg shadow-sm border border-gray-200">
          <p className="text-sm font-semibold text-gray-900">
            Page <span className="font-bold text-blue-800">{currentPage}</span> of{' '}
            <span className="font-bold text-blue-800">{totalPages}</span>
          </p>
          <div className="flex space-x-2">
            <button
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={!pagination.previous}
              className="px-4 py-1.5 border border-gray-300 rounded-lg text-sm font-semibold text-gray-800 bg-gray-50 hover:bg-gray-100 hover:border-gray-400 transition disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-gray-50 disabled:hover:border-gray-300"
            >
              Previous
            </button>
            <button
              onClick={() => setCurrentPage(prev => prev + 1)}
              disabled={!pagination.next}
              className="px-4 py-1.5 border border-blue-800 rounded-lg text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 transition disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-blue-800"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════
          ✅ NEW: مودال صغير — سبب التوقف وتاريخه / أو استئناف
          ═══════════════════════════════════════════════════════ */}
      {holdTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={closeHoldModal}>
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className={`flex items-center justify-between px-4 py-3 ${holdTarget.is_on_hold ? 'bg-amber-600' : 'bg-blue-800'}`}>
              <h3 className="text-white font-bold text-sm flex items-center gap-2">
                {holdTarget.is_on_hold ? <><PlayCircle size={16} /> Project On Hold</> : <><PauseCircle size={16} /> Put Project On Hold</>}
              </h3>
              <button onClick={closeHoldModal} className="text-white/80 hover:text-white" disabled={holdBusy}>
                <X size={18} />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="text-sm">
                <p className="font-bold text-gray-900">{holdTarget.name}</p>
                <p className="text-xs text-gray-500">{holdTarget.project_no} · {holdTarget.scope}</p>
              </div>

              {holdError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2 flex items-start gap-1.5">
                  <AlertTriangle size={13} className="mt-0.5 flex-shrink-0" /> <span>{holdError}</span>
                </div>
              )}

              {holdTarget.is_on_hold ? (
                <>
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-bold text-amber-800">Hold Date: {holdTarget.hold_date || '—'}</p>
                    <p className="text-xs text-amber-700 mt-1 whitespace-pre-wrap">{holdTarget.hold_reason || '—'}</p>
                  </div>
                  <p className="text-xs text-gray-500">Lifting the hold keeps the project active and records the action in Audit Logs.</p>
                  <div className="flex justify-end gap-2 pt-1">
                    <button onClick={closeHoldModal} disabled={holdBusy}
                      className="px-3 py-1.5 border border-gray-300 rounded text-sm text-gray-700 bg-gray-50 hover:bg-gray-100 disabled:opacity-50">
                      Cancel
                    </button>
                    <button onClick={submitResume} disabled={holdBusy}
                      className="px-3 py-1.5 bg-emerald-600 text-white rounded text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5">
                      <PlayCircle size={14} /> {holdBusy ? 'Resuming…' : 'Resume Project'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Hold Reason *</label>
                    <textarea
                      rows={3}
                      value={holdReason}
                      onChange={(e) => setHoldReason(e.target.value)}
                      placeholder="Why is this project on hold?"
                      className="w-full border-2 border-gray-300 text-gray-900 color-gray-700 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Hold Date</label>
                    <input
                      type="date"
                      value={holdDate}
                      onChange={(e) => setHoldDate(e.target.value)}
                      className="w-full border-2 border-gray-300 color-gray-700 text-gray-900 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-500"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button onClick={closeHoldModal} disabled={holdBusy}
                      className="px-3 py-1.5 border border-gray-300 rounded text-sm text-gray-700 bg-gray-50 hover:bg-gray-100 disabled:opacity-50">
                      Cancel
                    </button>
                    <button onClick={submitHold} disabled={holdBusy || !holdReason.trim()}
                      className="px-3 py-1.5 bg-amber-600 text-white rounded text-sm font-semibold hover:bg-amber-700 disabled:opacity-50 inline-flex items-center gap-1.5">
                      <PauseCircle size={14} /> {holdBusy ? 'Saving…' : 'Confirm Hold'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ActiveProjects;
